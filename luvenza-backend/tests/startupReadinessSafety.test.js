'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

// These models are imported without opening a connection. This suite must stay
// isolated from Atlas and proves their schema options disable model auto-init.
const Payment = require('../models/payment');
const PaymentWebhookEvent = require('../models/paymentWebhookEvent');
const Order = require('../models/order');
const Cart = require('../models/cart');
const {
    PAYMENT_REQUIRED_INDEXES,
    WEBHOOK_REQUIRED_INDEXES,
    verifyPaymentIndexes
} = require('../config/paymentIndexReadiness');
const { verifyCheckoutIndex } = require('../config/checkoutIndexReadiness');
const customerOrders = require('../controllers/orderController');
const { createPaymentInitiationService } = require('../services/paymentInitiationService');
const { __testOnly: { createPaymentRepository } } = require('../repositories/paymentRepository');

const objectId = '64b000000000000000000701';
const customerId = '64b000000000000000000702';

const indexesFrom = requirements => requirements.map(requirement => ({
    name: requirement.name,
    key: requirement.key,
    unique: requirement.unique,
    sparse: requirement.sparse,
    partialFilterExpression: requirement.partialFilterExpression
}));

const readOnlyCollection = (collectionName, indexes) => {
    const calls = [];
    return {
        collectionName,
        calls,
        listIndexes() {
            calls.push('listIndexes');
            return { toArray: async () => indexes };
        },
        createCollection() { calls.push('createCollection'); throw new Error('must not create'); },
        createIndex() { calls.push('createIndex'); throw new Error('must not create'); },
        createIndexes() { calls.push('createIndexes'); throw new Error('must not create'); },
        syncIndexes() { calls.push('syncIndexes'); throw new Error('must not synchronize'); }
    };
};

test('readiness-controlled models disable collection and index auto-creation', async () => {
    for (const model of [Payment, PaymentWebhookEvent, Order]) {
        assert.equal(model.schema.options.autoCreate, false, `${model.modelName} autoCreate`);
        assert.equal(model.schema.options.autoIndex, false, `${model.modelName} autoIndex`);
        await assert.doesNotReject(() => model.init());
    }

    // Cart is deliberately not in these explicit readiness gates and keeps its
    // existing Mongoose-managed collection/index initialization behavior.
    assert.notEqual(Cart.schema.options.autoCreate, false);
    assert.equal(mongoose.connection.readyState, 0);
});

test('payment, webhook and checkout readiness inspect metadata without writes', async () => {
    const paymentCollection = readOnlyCollection(
        'payments',
        indexesFrom(PAYMENT_REQUIRED_INDEXES)
    );
    const webhookCollection = readOnlyCollection(
        'paymentwebhookevents',
        indexesFrom(WEBHOOK_REQUIRED_INDEXES)
    );
    const orderCollection = readOnlyCollection('orders', [{
        name: 'uniq_order_customer_checkout_key',
        key: { customerId: 1, checkoutKey: 1 },
        unique: true,
        partialFilterExpression: { checkoutKey: { $type: 'string' } }
    }]);

    assert.equal(await verifyPaymentIndexes(paymentCollection, webhookCollection), true);
    assert.equal(await verifyCheckoutIndex(orderCollection), true);
    assert.deepEqual(paymentCollection.calls, ['listIndexes']);
    assert.deepEqual(webhookCollection.calls, ['listIndexes']);
    assert.deepEqual(orderCollection.calls, ['listIndexes']);
});

test('missing readiness-controlled collections fail with a clear coded error', async () => {
    const missing = collectionName => ({
        collectionName,
        listIndexes: () => ({
            toArray: async () => {
                throw Object.assign(new Error('namespace absent'), {
                    code: 26,
                    codeName: 'NamespaceNotFound'
                });
            }
        })
    });

    await assert.rejects(
        verifyPaymentIndexes(missing('payments'), readOnlyCollection(
            'paymentwebhookevents', indexesFrom(WEBHOOK_REQUIRED_INDEXES)
        )),
        error => error.code === 'PAYMENT_INDEX_NOT_READY'
            && /payments.*does not exist/.test(error.message)
    );
    await assert.rejects(
        verifyCheckoutIndex(missing('orders')),
        error => error.code === 'CHECKOUT_INDEX_NOT_READY'
            && /orders.*does not exist/.test(error.message)
    );
});

test('customer Order APIs never fall back to legacy userId ownership', async t => {
    let filter;
    const originalFind = Order.find;
    Order.find = query => {
        filter = query;
        return { sort: async () => [{ _id: objectId, userId: customerId, status: 'Pending' }] };
    };
    t.after(() => { Order.find = originalFind; });

    const response = {
        statusCode: 200,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
    await customerOrders.getMyOrders({ user: { _id: customerId } }, response);

    assert.deepEqual(filter, { customerId });
    assert.equal(response.body.orders.length, 1);
    assert.equal(Order.schema.path('userId'), undefined);
    assert.equal(Order.schema.path('customerId').isRequired, true);
});

test('payment initiation rejects an Order that only has legacy userId', async () => {
    let repositoryCalls = 0;
    const service = createPaymentInitiationService({
        OrderModel: {
            async findOne(filter) {
                assert.deepEqual(filter, { _id: objectId, customerId });
                return null;
            }
        },
        PaymentRepository: {
            async createPaymentAttemptWithResult() { repositoryCalls += 1; }
        },
        Provider: {},
        env: { RAZORPAY_MAX_AMOUNT_PAISE: '1000000' }
    });

    await assert.rejects(
        service.initiatePayment({ orderId: objectId, customerId, idempotencyKey: 'legacy-owner-key-01' }),
        error => error.statusCode === 404 && error.code === 'ORDER_NOT_FOUND'
    );
    assert.equal(repositoryCalls, 0);
});

test('an ambiguous historical reservation blocks a second local payment attempt', async () => {
    let saveCalls = 0;
    const ambiguous = {
        orderId: objectId,
        customerId,
        idempotencyKey: 'historical-ambiguous-key',
        activeOrderKey: objectId,
        status: 'ambiguous'
    };
    const query = value => ({
        sort() { return this; },
        then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); }
    });
    class FakePaymentModel {
        constructor() { saveCalls += 1; }
        async save() { saveCalls += 1; }
        static findOne(filter) {
            if (filter.activeOrderKey === objectId) return query(ambiguous);
            return query(null);
        }
    }
    const repository = createPaymentRepository(FakePaymentModel);

    await assert.rejects(repository.createPaymentAttemptWithResult({
        orderId: objectId,
        customerId,
        idempotencyKey: 'new-idempotency-key-01',
        amountMinor: 12500,
        currency: 'INR'
    }), error => error.code === 'ACTIVE_PAYMENT_SESSION');
    assert.equal(saveCalls, 0);
});
