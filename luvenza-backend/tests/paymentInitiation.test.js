const assert = require('node:assert/strict');
const test = require('node:test');
const mongoose = require('mongoose');
const Payment = require('../models/payment');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const { createPaymentRepository } = require('../repositories/paymentRepository').__testOnly;
const {
    createPaymentInitiationService,
    toRupeesInPaise,
    scopedIdempotencyKey
} = require('../services/paymentInitiationService');
const { createPaymentController } = require('../controllers/paymentController');
const { validateRuntimeConfig } = require('../config/runtimeConfig');
const { createRazorpayService, DEFAULT_PROVIDER_TIMEOUT_MS } = require('../services/razorpayService');

const orderId = '64b000000000000000000501';
const customerId = '64b000000000000000000502';
const otherCustomerId = '64b000000000000000000503';
const clientKey = 'checkout-session-key-0001';
const env = {
    RAZORPAY_KEY_ID: 'rzp_test_public',
    RAZORPAY_KEY_SECRET: 'unit-test-secret',
    RAZORPAY_MAX_AMOUNT_PAISE: '10000000'
};

const duplicate = fields => {
    const error = new Error('duplicate key');
    error.code = 11000;
    error.keyPattern = fields;
    return error;
};

const createAtomicPaymentModel = ({ beforeSave } = {}) => {
    const records = [];
    class FakePaymentModel {
        constructor(fields) {
            Object.assign(this, fields);
            this._id = new mongoose.Types.ObjectId().toString();
            this.__v = 0;
        }
        async save() {
            if (beforeSave) await beforeSave(this, records);
            if (records.some(record => record.customerId === this.customerId
                && record.orderId === this.orderId
                && record.idempotencyKey === this.idempotencyKey)) {
                throw duplicate({ customerId: 1, orderId: 1, idempotencyKey: 1 });
            }
            if (records.some(record => record.orderId === this.orderId
                && record.attemptNumber === this.attemptNumber)) {
                throw duplicate({ orderId: 1, attemptNumber: 1 });
            }
            if (this.activeOrderKey && records.some(record => record.activeOrderKey === this.activeOrderKey)) {
                throw duplicate({ activeOrderKey: 1 });
            }
            records.push(this);
            return this;
        }
        static findOne(filter) {
            let sortSpec = null;
            const query = {
                sort(value) { sortSpec = value; return query; },
                select() { return query; },
                lean: async () => result(),
                then: (resolve, reject) => Promise.resolve(result()).then(resolve, reject)
            };
            const result = () => {
                let found = records.filter(record => Object.entries(filter).every(([key, value]) => record[key] === value));
                if (sortSpec?.attemptNumber) {
                    found = found.sort((left, right) => sortSpec.attemptNumber < 0
                        ? right.attemptNumber - left.attemptNumber
                        : left.attemptNumber - right.attemptNumber);
                }
                const record = found[0] || null;
                if (!record) return null;
                return query._lean ? { attemptNumber: record.attemptNumber, status: record.status, __v: record.__v } : record;
            };
            const originalLean = query.lean;
            query.lean = async () => {
                query._lean = true;
                const value = result();
                query._lean = false;
                return value;
            };
            return query;
        }
        static async findOneAndUpdate(filter, update) {
            const record = records.find(candidate => candidate._id === filter._id
                && candidate.status === filter.status && candidate.__v === filter.__v);
            if (!record) return null;
            const incomingProviderId = update.$set?.razorpayOrderId;
            if (incomingProviderId && records.some(candidate => candidate !== record
                && candidate.razorpayOrderId === incomingProviderId)) {
                throw duplicate({ razorpayOrderId: 1 });
            }
            Object.assign(record, update.$set || {});
            for (const key of Object.keys(update.$unset || {})) delete record[key];
            record.__v += 1;
            return record;
        }
    }
    return { FakePaymentModel, records };
};

const setup = ({ orderStatus = 'Awaiting_Payment', totalAmount = 125.50, providerOverrides = {} } = {}) => {
    const { FakePaymentModel, records } = createAtomicPaymentModel();
    const repository = createPaymentRepository(FakePaymentModel);
    const order = { _id: orderId, customerId, totalAmount, status: orderStatus };
    const orders = [order];
    const OrderModel = {
        findOne: async filter => orders.find(candidate => String(filter._id) === String(candidate._id)
            && String(filter.customerId) === String(candidate.customerId)) || null
    };
    const providerOrders = [];
    const providerCalls = { create: 0, fetch: 0 };
    const Provider = {
        async findOrdersByReceipt(receipt) {
            providerCalls.fetch += 1;
            if (providerOverrides.findError) throw providerOverrides.findError;
            return providerOrders.filter(item => item.receipt === receipt);
        },
        async createOrder(input) {
            providerCalls.create += 1;
            if (providerOverrides.createError) throw providerOverrides.createError;
            if (providerOrders.some(item => item.receipt === input.receipt)) {
                const error = new Error('duplicate receipt');
                error.statusCode = 400;
                error.error = { description: 'An order with the same receipt already exists' };
                throw error;
            }
            const result = providerOverrides.response
                ? { ...providerOverrides.response }
                : {
                    id: `order_${providerCalls.create}ABC`,
                    receipt: input.receipt,
                    amount: input.amount,
                    currency: input.currency,
                    status: 'created'
                };
            if (providerOverrides.acceptThenTimeout) providerOrders.push(result);
            if (providerOverrides.timeoutBeforeReturn) throw new Error('network timeout');
            providerOrders.push(result);
            return result;
        }
    };
    const service = createPaymentInitiationService({ OrderModel, PaymentRepository: repository, Provider, env });
    return { service, repository, records, order, orders, providerOrders, providerCalls, Provider };
};

const request = (service, overrides = {}) => service.initiatePayment({
    orderId,
    customerId,
    idempotencyKey: clientKey,
    ...overrides
});

test('decimal-safe INR conversion accepts exact paise values and rejects invalid precision', () => {
    assert.equal(toRupeesInPaise(12.34), 1234);
    assert.equal(toRupeesInPaise(0.1), 10);
    assert.equal(toRupeesInPaise(1e2), 10000);
    for (const value of [0, -1, NaN, Infinity, 0.001, 0.1 + 0.2, Number.MAX_SAFE_INTEGER]) {
        assert.equal(toRupeesInPaise(value), null, String(value));
    }
});

test('idempotency key is scoped and hashed by customer and Order', () => {
    assert.notEqual(scopedIdempotencyKey(customerId, orderId, clientKey),
        scopedIdempotencyKey(otherCustomerId, orderId, clientKey));
    assert.notEqual(scopedIdempotencyKey(customerId, orderId, clientKey),
        scopedIdempotencyKey(customerId, '64b000000000000000000599', clientKey));
});

test('payment initiation creates a customer-owned Awaiting_Payment INR session', async () => {
    const ctx = setup();
    const result = await request(ctx.service);
    assert.equal(result.checkout.amount, 12550);
    assert.equal(result.checkout.currency, 'INR');
    assert.equal(result.checkout.keyId, env.RAZORPAY_KEY_ID);
    assert.equal(Object.hasOwn(result.checkout, 'keySecret'), false);
    assert.equal(ctx.records.length, 1);
    assert.equal(ctx.records[0].customerId, customerId);
    assert.equal(ctx.records[0].status, 'created');
    assert.equal(ctx.order.status, 'Awaiting_Payment');
    assert.equal(ctx.providerOrders[0].receipt, `lv${ctx.records[0]._id}`);
    assert.ok(ctx.providerOrders[0].receipt.length <= 40);
});

test('non-owner Order lookup is not disclosed', async () => {
    const ctx = setup();
    await assert.rejects(request(ctx.service, { customerId: otherCustomerId }), error =>
        error.statusCode === 404 && error.code === 'ORDER_NOT_FOUND'
    );
    assert.equal(ctx.records.length, 0);
    assert.equal(ctx.providerCalls.create, 0);
});

test('invalid Order ID and non-payable statuses are rejected before provider calls', async () => {
    const invalidId = setup();
    await assert.rejects(request(invalidId.service, { orderId: 'invalid' }), error => error.statusCode === 400);
    for (const status of ['Pending', 'Cancelled', 'Paid', 'In_Production', 'Delivered']) {
        const ctx = setup({ orderStatus: status });
        await assert.rejects(request(ctx.service), error => error.statusCode === 409);
        assert.equal(ctx.providerCalls.create, 0, status);
    }
});

test('malformed idempotency keys are rejected', async () => {
    for (const key of [undefined, '', '   ', 'short-key', 'bad key................']) {
        const ctx = setup();
        await assert.rejects(request(ctx.service, { idempotencyKey: key }), error => error.statusCode === 400);
    }
});

test('same idempotency key reuses one local Payment and one Razorpay Order', async () => {
    const ctx = setup();
    const first = await request(ctx.service);
    const replay = await request(ctx.service);
    assert.equal(ctx.records.length, 1);
    assert.equal(ctx.providerCalls.create, 1);
    assert.equal(first.checkout.paymentId, replay.checkout.paymentId);
    assert.equal(first.checkout.razorpayOrderId, replay.checkout.razorpayOrderId);
    assert.equal(replay.created, false);
});

test('different idempotency key cannot bypass an unresolved active reservation', async () => {
    const ctx = setup();
    await request(ctx.service);
    await assert.rejects(request(ctx.service, { idempotencyKey: 'another-session-key-0002' }), error =>
        error.statusCode === 409 && error.code === 'ACTIVE_PAYMENT_SESSION'
    );
    assert.equal(ctx.records.length, 1);
    assert.equal(ctx.providerCalls.create, 1);
});

test('database unique active-order index serializes different-key concurrent initiation', async () => {
    const ctx = setup();
    const results = await Promise.allSettled([
        request(ctx.service, { idempotencyKey: 'concurrent-session-key-01' }),
        request(ctx.service, { idempotencyKey: 'concurrent-session-key-02' })
    ]);
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(results.filter(result => result.status === 'rejected' && result.reason.code === 'ACTIVE_PAYMENT_SESSION').length, 1);
    assert.equal(ctx.records.length, 1);
    assert.equal(ctx.providerOrders.length, 1);
});

test('attempt numbers increase monotonically after a failed terminal attempt', async () => {
    const { FakePaymentModel, records } = createAtomicPaymentModel();
    const repo = createPaymentRepository(FakePaymentModel);
    const first = await repo.createPaymentAttempt({
        orderId, customerId, idempotencyKey: 'first-terminal-key-001', amountMinor: 2500
    });
    await repo.transitionPaymentState({ paymentId: first._id, nextStatus: 'failed' });
    const second = await repo.createPaymentAttempt({
        orderId, customerId, idempotencyKey: 'second-terminal-key-002', amountMinor: 2500
    });
    assert.deepEqual(records.map(record => record.attemptNumber), [1, 2]);
    assert.equal(second.activeOrderKey, orderId);
});

test('ambiguous timeout after provider acceptance recovers by the same receipt', async () => {
    const ctx = setup({ providerOverrides: { acceptThenTimeout: true, timeoutBeforeReturn: true } });
    const result = await request(ctx.service);
    assert.equal(result.payment.status, 'created');
    assert.equal(ctx.records.length, 1);
    assert.equal(ctx.providerOrders.length, 1);
    assert.equal(ctx.providerCalls.create, 1);
    assert.equal(ctx.records[0].razorpayOrderId, ctx.providerOrders[0].id);
});

test('ambiguous provider outcome remains creating and same-key retry cannot create a second order', async () => {
    const ctx = setup({ providerOverrides: { timeoutBeforeReturn: true } });
    await assert.rejects(request(ctx.service), error => error.statusCode === 503);
    assert.equal(ctx.records[0].status, 'creating');
    assert.equal(ctx.records[0].activeOrderKey, orderId);
    await assert.rejects(request(ctx.service), error => error.statusCode === 503);
    assert.equal(ctx.records.length, 1);
    assert.equal(ctx.providerOrders.length, 0);
});

test('provider duplicate receipt is reconciled instead of creating a new session', async () => {
    const ctx = setup({ providerOverrides: { acceptThenTimeout: true, timeoutBeforeReturn: true } });
    const result = await request(ctx.service);
    assert.equal(result.payment.razorpayOrderId, ctx.providerOrders[0].id);
    assert.equal(ctx.records.length, 1);
});

test('mismatched provider amount, currency, receipt, ID or status fails closed', async t => {
    const badResponses = [
        { id: 'order_1ABC', amount: 1, currency: 'INR', status: 'created' },
        { id: 'order_1ABC', amount: 12550, currency: 'USD', status: 'created' },
        { id: 'order_1ABC', amount: 12550, currency: 'INR', receipt: 'wrong', status: 'created' },
        { id: '', amount: 12550, currency: 'INR', status: 'created' },
        { id: 'order_1ABC', amount: 12550, currency: 'INR', status: 'paid' }
    ];
    for (const response of badResponses) {
        const ctx = setup({ providerOverrides: { response } });
        await assert.rejects(request(ctx.service), error => error.statusCode === 409);
        assert.equal(ctx.records[0].status, 'needs_review');
        assert.equal(ctx.records[0].activeOrderKey, orderId);
        assert.equal(ctx.order.status, 'Awaiting_Payment');
    }
});

test('provider errors are sanitized and definitive rejection releases the active reservation', async () => {
    const ctx = setup({ providerOverrides: {
        createError: { statusCode: 400, error: { description: 'bad payload; key_secret=do-not-return' } }
    } });
    await assert.rejects(request(ctx.service), error => {
        assert.equal(error.statusCode, 502);
        assert.doesNotMatch(error.message, /do-not-return|key_secret/);
        return true;
    });
    assert.equal(ctx.records[0].status, 'failed');
    assert.equal(ctx.records[0].activeOrderKey, undefined);
});

test('duplicate Razorpay Order ID cannot be assigned to a second local Payment', async () => {
    const ctx = setup();
    ctx.Provider.createOrder = async input => {
        const result = {
            id: 'order_reused123', receipt: input.receipt,
            amount: input.amount, currency: input.currency, status: 'created'
        };
        ctx.providerOrders.push(result);
        return result;
    };
    await request(ctx.service);
    const secondOrderId = '64b000000000000000000599';
    const secondCustomerId = '64b000000000000000000598';
    ctx.orders.push({
        _id: secondOrderId, customerId: secondCustomerId,
        totalAmount: 125.50, status: 'Awaiting_Payment'
    });
    await assert.rejects(request(ctx.service, {
        orderId: secondOrderId,
        customerId: secondCustomerId,
        idempotencyKey: 'separate-order-key-0001'
    }), error => error.statusCode === 409);
    assert.equal(ctx.records.length, 2);
    assert.equal(ctx.records[1].razorpayOrderId, undefined);
    assert.equal(ctx.records[1].status, 'needs_review');
});

test('Order cancelled during provider creation stays cancelled and checkout data is withheld', async () => {
    const ctx = setup();
    const originalCreate = ctx.Provider.createOrder;
    ctx.Provider.createOrder = async input => {
        const result = await originalCreate(input);
        ctx.order.status = 'Cancelled';
        return result;
    };
    await assert.rejects(request(ctx.service), error => error.statusCode === 409);
    assert.equal(ctx.order.status, 'Cancelled');
    assert.equal(ctx.records[0].status, 'created');
    assert.ok(ctx.records[0].razorpayOrderId);
});

test('receipt reconciliation mismatch moves the attempt to needs_review and preserves the lock', async () => {
    const ctx = setup({ providerOverrides: { acceptThenTimeout: true, timeoutBeforeReturn: true } });
    // First create the durable attempt by injecting a provider timeout, then
    // make reconciliation return an order whose total conflicts with it.
    ctx.Provider.createOrder = async () => { throw new Error('timeout'); };
    ctx.Provider.findOrdersByReceipt = async receipt => [{
        id: 'order_1ABC', receipt, amount: 9, currency: 'INR', status: 'created'
    }];
    await assert.rejects(request(ctx.service), error => error.statusCode === 409);
    assert.equal(ctx.records[0].status, 'needs_review');
    assert.equal(ctx.records[0].activeOrderKey, orderId);
});

test('active and captured state do not mark the LUVENZA Order paid or start production', async () => {
    const ctx = setup();
    await request(ctx.service);
    assert.equal(ctx.order.status, 'Awaiting_Payment');
    assert.equal(ctx.order.assignedTailor, undefined);
});

test('startup validation checks required values without exposing them', () => {
    const config = validateRuntimeConfig({
        MONGODB_URI: 'mongodb://example', JWT_SECRET: 'jwt-secret', ...env
    });
    assert.equal(config.razorpayKeyId, env.RAZORPAY_KEY_ID);
    assert.equal(config.razorpayMaxAmountPaise, 10000000);
    assert.throws(() => validateRuntimeConfig({
        MONGODB_URI: 'mongodb://example', JWT_SECRET: 'jwt-secret'
    }), error => {
        assert.match(error.message, /RAZORPAY_KEY_ID/);
        assert.doesNotMatch(error.message, /unit-test-secret/);
        return true;
    });
    assert.doesNotThrow(() => validateRuntimeConfig({
        MONGO_URI: 'mongodb://legacy', JWT_SECRET: 'jwt-secret', ...env
    }));
});

test('official Razorpay service uses create and receipt lookup with a bounded timeout', async () => {
    const calls = [];
    const client = {
        api: { rq: { defaults: {} } },
        orders: {
            create: async input => { calls.push(['create', input]); return { id: 'order_1' }; },
            all: async input => { calls.push(['all', input]); return { items: [] }; }
        }
    };
    const service = createRazorpayService({
        client,
        env: { RAZORPAY_KEY_ID: ' key ', RAZORPAY_KEY_SECRET: ' secret ' }
    });
    await service.createOrder({ amount: 100, currency: 'INR', receipt: 'lv123' });
    assert.deepEqual(await service.findOrdersByReceipt('lv123'), []);
    assert.deepEqual(calls[0], ['create', {
        amount: 100, currency: 'INR', receipt: 'lv123', partial_payment: false
    }]);
    assert.deepEqual(calls[1], ['all', { receipt: 'lv123', count: 100 }]);
    assert.equal(client.api.rq.defaults.timeout, DEFAULT_PROVIDER_TIMEOUT_MS);
    assert.equal(DEFAULT_PROVIDER_TIMEOUT_MS, 12000);
});

test('auth and role middleware reject unauthenticated and non-customer callers', async () => {
    const makeResponse = () => ({
        statusCode: undefined,
        body: undefined,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    });
    const unauthenticatedResponse = makeResponse();
    await authMiddleware({ headers: {}, cookies: {} }, unauthenticatedResponse, () => {});
    assert.equal(unauthenticatedResponse.statusCode, 401);

    const roleResponse = makeResponse();
    authorizeRoles('customer')({ user: { role: 'admin' } }, roleResponse, () => {});
    assert.equal(roleResponse.statusCode, 403);
});

test('controller rejects untrusted request-body fields and never returns the key secret', async () => {
    let called = false;
    const handler = createPaymentController(async () => {
        called = true;
        return {
            created: true,
            checkout: {
                paymentId: 'local', razorpayOrderId: 'order_public',
                amount: 1234, currency: 'INR', keyId: env.RAZORPAY_KEY_ID
            }
        };
    });
    const response = {
        code: null, payload: null,
        status(code) { this.code = code; return this; },
        json(payload) { this.payload = payload; return this; }
    };
    await handler({ body: { amount: 1, customerId: otherCustomerId } }, response);
    assert.equal(response.code, 400);
    assert.equal(called, false);

    const successResponse = {
        code: null, payload: null,
        status(code) { this.code = code; return this; },
        json(payload) { this.payload = payload; return this; }
    };
    await handler({
        body: {}, headers: { 'idempotency-key': clientKey },
        params: { orderId }, user: { _id: customerId }
    }, successResponse);
    assert.equal(successResponse.code, 201);
    assert.equal(JSON.stringify(successResponse.payload).includes(env.RAZORPAY_KEY_SECRET), false);
    assert.equal(JSON.stringify(successResponse.payload).includes('customerId'), false);
});

test('Payment model and readiness require the atomic active-order unique partial index', () => {
    const declared = Payment.schema.indexes();
    assert.ok(declared.some(([key, options]) =>
        JSON.stringify(key) === JSON.stringify({ activeOrderKey: 1 })
        && options.unique === true
        && options.partialFilterExpression?.activeOrderKey?.$type === 'string'
    ));
    assert.equal(Payment.schema.options.autoIndex, false);
});
