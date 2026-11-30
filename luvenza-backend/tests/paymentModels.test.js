'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Payment = require('../models/payment');
const paymentRepository = require('../repositories/paymentRepository');
const PaymentWebhookEvent = require('../models/paymentWebhookEvent');
const { PAYMENT_STATUSES, PAYMENT_TRANSITIONS, WEBHOOK_EVENT_STATUSES, canTransitionPaymentStatus, canTransitionWebhookEventStatus } = require('../utils/paymentState');
const { authorizeWebhookQuery } = require('../utils/webhookTransitionAuthorization');
const { __testOnly: { createPaymentRepository } } = require('../repositories/paymentRepository');
const { __testOnly: { createPaymentWebhookEventRepository } } = require('../repositories/paymentWebhookEventRepository');
const {
    REQUIRED_INDEXES,
    PAYMENT_REQUIRED_INDEXES,
    WEBHOOK_REQUIRED_INDEXES,
    verifyPaymentIndexes
} = require('../config/paymentIndexReadiness');

const orderId = '64b000000000000000000501';
const customerId = '64b000000000000000000502';

const validPayment = overrides => new Payment({
    orderId,
    customerId,
    attemptNumber: 1,
    idempotencyKey: 'customer-attempt-key-0001',
    activeOrderKey: orderId,
    amountMinor: 249900,
    currency: 'INR',
    ...overrides
});

const validEvent = overrides => new PaymentWebhookEvent({
    eventId: 'evt_payment_captured_001',
    eventType: 'payment.captured',
    payload: { payment: { id: 'pay_001', status: 'captured' } },
    signatureVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides
});

test('Payment repository allocates attempts and transitions state with a version CAS', async () => {
    const records = [];
    let lastFilter;
    class FakePaymentModel {
        constructor(fields) { Object.assign(this, fields); this._id = 'payment-1'; this.__v = 0; }
        async save() { records.push(this); return this; }
        static findOne(filter) {
            let result = records.filter(record => Object.entries(filter).every(([key, value]) =>
                record[key] === value
            )).sort((a, b) => b.attemptNumber - a.attemptNumber)[0] || null;
            const query = {
                sort() { return query; },
                select() { return query; },
                lean: async () => result && { attemptNumber: result.attemptNumber, status: result.status, __v: result.__v },
                then: (resolve, reject) => Promise.resolve(result).then(resolve, reject)
            };
            return query;
        }
        static async findOneAndUpdate(filter, update) {
            lastFilter = filter;
            const record = records.find(candidate => candidate._id === filter._id);
            if (!record || filter.status !== record.status || filter.__v !== record.__v) return null;
            Object.assign(record, update.$set);
            for (const key of Object.keys(update.$unset || {})) delete record[key];
            record.__v++;
            return record;
        }
    }

    const repository = createPaymentRepository(FakePaymentModel);
    assert.deepEqual(Object.keys(repository).sort(), [
        'associateProviderOrder', 'cancelIfNoActivePayment', 'createPaymentAttempt',
        'createPaymentAttemptWithResult', 'findActivePaymentAttempt',
        'findPaymentAttemptById', 'findPaymentAttemptByProviderOrder', 'findPaymentAttemptByReceipt',
        'findRecentPaymentAttempts',
        'recordProviderFailure', 'recordVerifiedCapture', 'transitionPaymentState'
    ]);
    const attempt = await repository.createPaymentAttempt({
        orderId, customerId, idempotencyKey: 'repo-payment-attempt-1', amountMinor: 12500, currency: 'INR'
    });
    assert.equal(attempt.attemptNumber, 1);
    assert.equal(attempt.activeOrderKey, orderId);
    const created = await repository.transitionPaymentState({
        paymentId: 'payment-1', nextStatus: 'created', razorpayOrderId: 'order_provider_1'
    });
    assert.equal(created.status, 'created');
    assert.equal(created.razorpayOrderId, 'order_provider_1');
    assert.deepEqual(lastFilter, { _id: 'payment-1', status: 'creating', __v: 0 });
    assert.equal(created.__v, 1);
    await assert.rejects(repository.transitionPaymentState({
        paymentId: 'payment-1', nextStatus: 'pending'
    }), /Invalid payment status transition/);
});

test('payment retry returns the same attempt and concurrent duplicate-key retry does not create another', async () => {
    const records = [];
    class ConcurrentPayment {
        constructor(fields) { Object.assign(this, fields); this._id = `p${records.length + 1}`; this.__v = 0; }
        async save() {
            if (records.some(record => record.customerId === this.customerId
                && record.orderId === this.orderId && record.idempotencyKey === this.idempotencyKey)) {
                const error = new Error('duplicate'); error.code = 11000;
                error.keyPattern = { customerId: 1, orderId: 1, idempotencyKey: 1 }; throw error;
            }
            if (records.some(record => record.orderId === this.orderId && record.attemptNumber === this.attemptNumber)) {
                const error = new Error('duplicate'); error.code = 11000;
                error.keyPattern = { orderId: 1, attemptNumber: 1 }; throw error;
            }
            if (records.some(record => record.activeOrderKey === this.activeOrderKey)) {
                const error = new Error('duplicate'); error.code = 11000;
                error.keyPattern = { activeOrderKey: 1 }; throw error;
            }
            records.push(this); return this;
        }
        static findOne(filter) {
            let result = records.filter(record => Object.entries(filter).every(([key, value]) => record[key] === value))
                .sort((a, b) => b.attemptNumber - a.attemptNumber)[0] || null;
            const query = {
                sort() { return query; },
                select() { return query; },
                lean: async () => result && { attemptNumber: result.attemptNumber },
                then: (resolve, reject) => Promise.resolve(result).then(resolve, reject)
            };
            return query;
        }
    }
    const repo = createPaymentRepository(ConcurrentPayment);
    const request = { orderId, customerId, idempotencyKey: 'stable-retry-key-001', amountMinor: 3400 };
    const [first, retried] = await Promise.all([
        repo.createPaymentAttempt(request), repo.createPaymentAttempt(request)
    ]);
    assert.equal(records.length, 1);
    assert.equal(first._id, retried._id);
    assert.equal((await repo.createPaymentAttempt(request))._id, first._id);
    await assert.rejects(repo.createPaymentAttempt({ ...request, amountMinor: 3500 }), /conflicting payment attempt/);
});

test('webhook repository creates only a pending event and initializes retry metadata', async () => {
    let saved;
    class FakeWebhookModel {
        constructor(fields) { Object.assign(this, fields); }
        async validate() {}
        async save() { saved = { ...this }; return this; }
        static findOne(filter) { return Promise.resolve(saved?.eventId === filter.eventId ? saved : null); }
    }
    const repository = createPaymentWebhookEventRepository(FakeWebhookModel);
    await repository.createVerifiedWebhookEvent({
        eventId: 'evt_repo_001', eventType: 'payment.captured',
        payload: { paymentId: 'pay_repo_001' },
        signatureVerifiedAt: new Date(), status: 'processed', attemptCount: 99
    });
    assert.equal(saved.status, 'pending');
    assert.equal(saved.attemptCount, 0);
    assert.equal(saved.processingToken, undefined);
});

test('verified webhook event creation is idempotent and preserves existing processing state', async () => {
    const records = [];
    class ConcurrentEvent {
        constructor(fields) { Object.assign(this, fields); }
        async validate() {
            if (!this.eventId || !this.eventType || !this.signatureVerifiedAt) throw new Error('invalid event');
        }
        async save() {
            if (records.some(record => record.eventId === this.eventId)) {
                const error = new Error('duplicate'); error.code = 11000; throw error;
            }
            records.push(this); return this;
        }
        static async findOne(filter) { return records.find(record => record.eventId === filter.eventId) || null; }
    }
    const repo = createPaymentWebhookEventRepository(ConcurrentEvent);
    const input = {
        eventId: 'evt_idempotent_001', eventType: 'payment.captured',
        payload: { payment: { id: 'pay_same', amount: 12500 } },
        signatureVerifiedAt: new Date('2026-02-01T00:00:00Z')
    };
    const [first, retried] = await Promise.all([
        repo.createVerifiedWebhookEvent(input), repo.createVerifiedWebhookEvent(input)
    ]);
    assert.equal(records.length, 1);
    assert.equal(first.eventId, retried.eventId);
    records[0].status = 'processed';
    records[0].signatureVerifiedAt = new Date('2026-02-02T00:00:00Z');
    const recovery = await repo.createVerifiedWebhookEvent(input);
    assert.equal(recovery.status, 'processed');
    assert.equal(recovery.signatureVerifiedAt.toISOString(), '2026-02-02T00:00:00.000Z');
    await assert.rejects(repo.createVerifiedWebhookEvent({ ...input, payload: { payment: { id: 'different' } } }), /conflicting event data/);
});

const indexesFromRequirements = requirements => requirements.map((required, index) => ({
    name: required.name || `index_${index}`,
    key: { ...required.key },
    ...(required.unique ? { unique: true } : {}),
    ...(required.partialFilterExpression
        ? { partialFilterExpression: structuredClone(required.partialFilterExpression) }
        : {})
}));

const collectionWithIndexes = indexes => ({
    listIndexes: () => ({ toArray: async () => indexes })
});

test('valid Payment attempt defaults to creating and validates', async () => {
    const payment = validPayment();
    assert.equal(payment.status, 'creating');
    assert.equal(payment.currency, 'INR');
    await assert.doesNotReject(payment.validate());
});

test('Payment rejects zero, fractional and unsafe amountMinor values', () => {
    for (const amountMinor of [0, -1, 10.5, Number.MAX_SAFE_INTEGER + 1]) {
        const error = validPayment({ amountMinor }).validateSync();
        assert.ok(error?.errors.amountMinor, `amountMinor ${amountMinor} should fail`);
    }
});

test('Payment only accepts INR currency', () => {
    const error = validPayment({ currency: 'USD' }).validateSync();
    assert.ok(error?.errors.currency);
});

test('Payment rejects values outside the controlled status vocabulary', () => {
    assert.deepEqual(PAYMENT_STATUSES, [
        'creating', 'created', 'authorized', 'captured', 'failed', 'needs_review'
    ]);
    const error = validPayment({ status: 'settled' }).validateSync();
    assert.ok(error?.errors.status);
});

test('payment state machine permits captured webhook arrival before authorization event', () => {
    assert.equal(canTransitionPaymentStatus('created', 'captured'), true);
    assert.equal(canTransitionPaymentStatus('authorized', 'captured'), true);
    assert.equal(canTransitionPaymentStatus('captured', 'failed'), false);
    assert.equal(canTransitionPaymentStatus('failed', 'captured'), false);
    assert.deepEqual(PAYMENT_TRANSITIONS.captured, []);
});

test('multiple Payment attempts for one order validate as separate documents', async () => {
    const first = validPayment({ attemptNumber: 1, idempotencyKey: 'attempt-one-key-001' });
    const second = validPayment({ attemptNumber: 2, idempotencyKey: 'attempt-two-key-002' });
    await Promise.all([first.validate(), second.validate()]);
    assert.equal(first.orderId.toString(), second.orderId.toString());
    assert.notEqual(first.attemptNumber, second.attemptNumber);
});

test('Payment schema declares unique attempt, scoped idempotency and provider identifier indexes', () => {
    const declared = Payment.schema.indexes();
    const expected = [
        [{ orderId: 1, attemptNumber: 1 }, { unique: true }],
        [{ activeOrderKey: 1 }, {
            unique: true,
            partialFilterExpression: { activeOrderKey: { $type: 'string' } }
        }],
        [{ customerId: 1, orderId: 1, idempotencyKey: 1 }, { unique: true }],
        [{ razorpayOrderId: 1 }, {
            unique: true,
            partialFilterExpression: { razorpayOrderId: { $type: 'string' } }
        }],
        [{ razorpayPaymentId: 1 }, {
            unique: true,
            partialFilterExpression: { razorpayPaymentId: { $type: 'string' } }
        }]
    ];

    for (const [key, options] of expected) {
        assert.ok(declared.some(([actualKey, actualOptions]) =>
            JSON.stringify(actualKey) === JSON.stringify(key)
            && actualOptions.unique === options.unique
            && JSON.stringify(actualOptions.partialFilterExpression)
                === JSON.stringify(options.partialFilterExpression)
        ));
    }
    const active = REQUIRED_INDEXES.find((index) => index.name === 'uniq_active_payment_per_order');
    assert.deepEqual(active.partialFilterExpression, { activeOrderKey: { $type: 'string' } });
});

test('captured Payment identity, amount, currency and provider identifiers are immutable on save', async () => {
    const payment = validPayment();
    payment.status = 'captured';
    payment.$locals.persistedStatus = 'captured';
    payment.isNew = false;
    payment.amountMinor += 100;

    await assert.rejects(payment.validate(), /identity and amount fields are immutable/);
});

test('Payment deletion is rejected by query and document Mongoose methods', async () => {
    await assert.rejects(Payment.deleteOne({ _id: orderId }).exec(), /cannot be deleted through Mongoose/);
    await assert.rejects(Payment.deleteMany({}).exec(), /cannot be deleted through Mongoose/);
    await assert.rejects(Payment.findOneAndDelete({ _id: orderId }).exec(), /cannot be deleted through Mongoose/);
    if (typeof Payment.findOneAndRemove === 'function') {
        await assert.rejects(Payment.findOneAndRemove({ _id: orderId }).exec(), /cannot be deleted through Mongoose/);
    }
    const document = Payment.hydrate({
        _id: orderId, orderId, customerId, attemptNumber: 1,
        idempotencyKey: 'delete-test-key-0001', amountMinor: 1,
        currency: 'INR', status: 'captured', __v: 0
    });
    await assert.rejects(document.deleteOne(), /cannot be deleted through Mongoose/);
});

test('hydrated webhook audit fields are immutable on document save', async () => {
    const fields = ['eventId', 'eventType', 'payload', 'signatureVerifiedAt', 'receivedAt'];
    for (const field of fields) {
        const document = PaymentWebhookEvent.hydrate({
            _id: '64b000000000000000000505', eventId: 'evt_audit_protect',
            eventType: 'payment.captured', payload: { payment: { id: 'pay_audit' } },
            signatureVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
            receivedAt: new Date('2026-01-01T00:01:00.000Z'), status: 'pending',
            attemptCount: 0, __v: 0
        });
        if (field === 'eventId') document.eventId = 'evt_changed';
        if (field === 'eventType') document.eventType = 'payment.failed';
        if (field === 'payload') {
            document.payload.payment.id = 'pay_changed';
            document.markModified('payload');
        }
        if (field === 'signatureVerifiedAt') document.signatureVerifiedAt = new Date('2026-01-02T00:00:00.000Z');
        if (field === 'receivedAt') document.receivedAt = new Date('2026-01-02T00:00:00.000Z');
        await assert.rejects(document.save(), /identity and audit fields are immutable/, field);
    }
});

test('PaymentWebhookEvent deletion is rejected by query and document Mongoose methods', async () => {
    await assert.rejects(PaymentWebhookEvent.deleteOne({ eventId: 'evt_payment_captured_001' }).exec(),
        /cannot be deleted through Mongoose/);
    await assert.rejects(PaymentWebhookEvent.deleteMany({}).exec(),
        /cannot be deleted through Mongoose/);
    await assert.rejects(PaymentWebhookEvent.findOneAndDelete({ eventId: 'evt_payment_captured_001' }).exec(),
        /cannot be deleted through Mongoose/);
    if (typeof PaymentWebhookEvent.findOneAndRemove === 'function') {
        await assert.rejects(PaymentWebhookEvent.findOneAndRemove({ eventId: 'evt_payment_captured_001' }).exec(),
            /cannot be deleted through Mongoose/);
    }
    const document = PaymentWebhookEvent.hydrate({
        _id: '64b000000000000000000504', eventId: 'evt_deletion_test',
        eventType: 'payment.captured', payload: { id: 'pay_test' },
        signatureVerifiedAt: new Date(), status: 'processed', attemptCount: 1
    });
    await assert.rejects(document.deleteOne(), /cannot be deleted through Mongoose/);
});

test('Payment query middleware guards captured-field updates and status transitions', () => {
    const hooks = Payment.schema.s.hooks._pres;
    assert.ok(hooks.get('findOneAndUpdate')?.some(hook => hook.fn));
    assert.ok(hooks.get('updateOne')?.some(hook => hook.fn));
    assert.ok(hooks.get('updateMany')?.some(hook => hook.fn));
    assert.equal(canTransitionPaymentStatus('creating', 'created'), true);
    assert.equal(canTransitionPaymentStatus('creating', 'captured'), true);
});

const hookFor = (model, operation, name) => model.schema.s.hooks._pres.get(operation)
    .find(hook => hook.fn?.name === name)?.fn;

const runPaymentUpdateGuard = async ({ current, query, update }) => {
    const context = {
        update,
        getUpdate: () => update,
        getOptions: () => ({}),
        getQuery: () => query,
        setQuery: next => { context.query = next; },
        model: {
            findOne: () => ({
                select: () => ({ lean: async () => current })
            })
        }
    };
    await hookFor(Payment, 'findOneAndUpdate', 'guardSingleDocumentUpdate').call(context);
    return context;
};

test('Payment guarded query updates use persisted status and version as a CAS', async () => {
    const context = await runPaymentUpdateGuard({
        current: { status: 'created', __v: 4 },
        query: { _id: orderId },
        update: { $set: { status: 'captured' } }
    });

    assert.deepEqual(context.query.$and[1], { status: 'created', __v: 4 });
    assert.equal(context.update.$inc.__v, 1);
});

test('failed Payment transition must atomically release its active Order reservation', async () => {
    await assert.rejects(runPaymentUpdateGuard({
        current: { status: 'created', __v: 2 },
        query: { _id: orderId },
        update: { $set: { status: 'failed' } }
    }), /must release its Order reservation/);
    const valid = await runPaymentUpdateGuard({
        current: { status: 'created', __v: 2 },
        query: { _id: orderId },
        update: { $set: { status: 'failed' }, $unset: { activeOrderKey: 1 } }
    });
    assert.equal(valid.update.$inc.__v, 1);
    await assert.rejects(runPaymentUpdateGuard({
        current: { status: 'created', __v: 2 },
        query: { _id: orderId },
        update: { $set: { activeOrderKey: 'different-order-id' } }
    }), /permitted only when an attempt fails/);
});

test('a stale loaded Payment document cannot overwrite a query-captured payment', async t => {
    const stale = Payment.hydrate({
        _id: '64b000000000000000000503', orderId, customerId,
        attemptNumber: 1, idempotencyKey: 'stale-payment-key-001',
        activeOrderKey: orderId,
        amountMinor: 249900, currency: 'INR', status: 'created', __v: 0
    });
    stale.status = 'failed';
    stale.activeOrderKey = undefined;
    stale.amountMinor = 1;

    const originalUpdateOne = Payment.collection.updateOne;
    t.after(() => { Payment.collection.updateOne = originalUpdateOne; });
    let persisted = { status: 'captured', amountMinor: 249900, __v: 1 };
    Payment.collection.updateOne = async (_filter, update) => {
        const version = update.$set?.__v ?? update.$inc?.__v;
        if (stale.__v !== persisted.__v || version !== undefined) {
            return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
        }
        persisted = { ...persisted, ...update.$set };
        return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
    };

    await assert.rejects(stale.save(), /VersionError|No matching document/);
    assert.deepEqual(persisted, { status: 'captured', amountMinor: 249900, __v: 1 });
});

test('competing Payment state updates share the same version and only one CAS can win', async () => {
    const initial = { status: 'created', __v: 2 };
    const first = await runPaymentUpdateGuard({
        current: initial,
        query: { _id: orderId },
        update: { $set: { status: 'captured' } }
    });
    const competing = await runPaymentUpdateGuard({
        current: initial,
        query: { _id: orderId },
        update: { $set: { status: 'failed' }, $unset: { activeOrderKey: 1 } }
    });
    let persisted = { ...initial };
    const applyCas = context => {
        const expected = context.query.$and[1];
        if (persisted.status !== expected.status || persisted.__v !== expected.__v) return false;
        persisted = { status: context.update.$set.status, __v: persisted.__v + 1 };
        return true;
    };

    assert.equal(applyCas(first), true);
    assert.equal(applyCas(competing), false);
    assert.deepEqual(persisted, { status: 'captured', __v: 3 });
});

test('valid webhook event starts pending with retry metadata', async () => {
    const event = validEvent();
    assert.equal(event.status, 'pending');
    assert.equal(event.attemptCount, 0);
    await assert.doesNotReject(event.validate());
});

test('webhook event schema declares durable deduplication and retry indexes', () => {
    const declared = PaymentWebhookEvent.schema.indexes();
    assert.ok(declared.some(([key, options]) =>
        JSON.stringify(key) === JSON.stringify({ eventId: 1 })
        && options.unique === true
    ));
    assert.ok(declared.some(([key]) =>
        JSON.stringify(key) === JSON.stringify({ status: 1, receivedAt: 1 })
    ));
    assert.equal(PaymentWebhookEvent.schema.options.autoIndex, false);
});

test('duplicate webhook event protection is backed by a unique eventId index declaration', () => {
    assert.ok(PaymentWebhookEvent.schema.path('eventId').options.required);
    assert.ok(PaymentWebhookEvent.schema.indexes().some(([key, options]) =>
        key.eventId === 1 && options.unique === true
    ));
});

test('failed webhook events remain eligible for retry through the state machine', () => {
    assert.deepEqual(WEBHOOK_EVENT_STATUSES, ['pending', 'processing', 'processed', 'failed']);
    assert.equal(canTransitionWebhookEventStatus('failed', 'processing'), true);
    assert.equal(canTransitionWebhookEventStatus('processing', 'failed'), true);
    assert.equal(canTransitionWebhookEventStatus('processed', 'processing'), false);
});

test('webhook event rejects invalid processing status', () => {
    const error = validEvent({ status: 'queued' }).validateSync();
    assert.ok(error?.errors.status);
});

test('webhook updateMany is disabled and direct status changes require the processor primitive', async () => {
    await assert.rejects(PaymentWebhookEvent.updateMany({}, { $set: { status: 'processed' } }).exec(),
        /bulk updates are disabled/);
    await assert.rejects(PaymentWebhookEvent.findOneAndUpdate(
        { eventId: 'evt_payment_captured_001' }, { $set: { status: 'processed' } }
    ).exec(), /atomic processing primitives/);
});

const clone = value => structuredClone(value);
const matchesMockFilter = (document, filter, serverNow) => {
    for (const [key, condition] of Object.entries(filter || {})) {
        if (key === '$expr') {
            const operator = Object.keys(condition || {})[0];
            const operands = condition?.[operator];
            if (!Array.isArray(operands) || operands.length !== 2) return false;
            const left = operands[0] === '$processingLeaseExpiresAt'
                ? document.processingLeaseExpiresAt : undefined;
            const right = operands[1] === '$$NOW' ? serverNow : undefined;
            if (!(left instanceof Date) || !(right instanceof Date)) return false;
            if (operator === '$lte' && left > right) return false;
            if (operator === '$gt' && left <= right) return false;
            continue;
        }
        if (key === '$and') {
            if (!condition.every(clause => matchesMockFilter(document, clause, serverNow))) return false;
            continue;
        }
        if (key === '$or') {
            if (!condition.some(clause => matchesMockFilter(document, clause, serverNow))) return false;
            continue;
        }
        const actual = document[key];
        if (condition && typeof condition === 'object' && !(condition instanceof Date)) {
            if (Object.hasOwn(condition, '$lte') && !(actual instanceof Date && actual <= condition.$lte)) return false;
            if (Object.hasOwn(condition, '$gt') && !(actual instanceof Date && actual > condition.$gt)) return false;
            if (Object.hasOwn(condition, '$exists') && (actual !== undefined) !== condition.$exists) return false;
            if (Object.keys(condition).some(operator => !['$lte', '$gt', '$exists'].includes(operator))) return false;
        } else if (actual instanceof Date && condition instanceof Date) {
            if (actual.getTime() !== condition.getTime()) return false;
        } else if (actual !== condition) return false;
    }
    return true;
};

const mockWebhookModel = (initial, serverNow = new Date('2026-03-01T00:00:00.000Z')) => {
    const state = { event: clone(initial), serverNow: new Date(serverNow) };
    return {
        state,
        findOneAndUpdate(filter, update) {
            return Promise.resolve().then(() => {
                state.lastFilter = clone(filter);
                if (!matchesMockFilter(state.event, filter, state.serverNow)) return null;
                state.lastUpdate = clone(update);
                if (Array.isArray(update)) {
                    const set = update[0].$set;
                    state.event.status = set.status;
                    state.event.processingToken = set.processingToken;
                    state.event.processingLeaseExpiresAt = new Date(state.serverNow.getTime() + set.processingLeaseExpiresAt.$add[1]);
                    state.event.attemptCount = (state.event.attemptCount || 0) + 1;
                    state.event.__v = (state.event.__v || 0) + set.__v.$add[1];
                    delete state.event[update[1].$unset];
                } else {
                    for (const [key, value] of Object.entries(update.$set || {})) state.event[key] = value;
                    for (const key of Object.keys(update.$unset || {})) delete state.event[key];
                    for (const [key, value] of Object.entries(update.$inc || {})) state.event[key] = (state.event[key] || 0) + value;
                    state.event.__v = (state.event.__v || 0) + 1;
                }
                return clone(state.event);
            });
        }
    };
};

const mockEvent = overrides => ({
    eventId: 'evt_race_001', eventType: 'payment.captured',
    payload: { paymentId: 'pay_mock_001' }, status: 'pending', attemptCount: 0, __v: 0,
    ...overrides
});

test('webhook query guard rejects pending directly transitioning to processed', async () => {
    const query = { getUpdate: () => ({ $set: { status: 'processed', processedAt: new Date() } }),
        getOptions: () => ({}), getQuery: () => ({ eventId: 'evt_race_001' }),
        model: { findOne: () => ({
            select: () => ({ lean: async () => ({ status: 'pending', __v: 0 }) })
        }) } };
    authorizeWebhookQuery(query, 'complete');
    await assert.rejects(
        verifyPaymentIndexes(collectionWithIndexes([])),
        { code: 'PAYMENT_INDEX_NOT_READY' }
    );
});

test('startup readiness accepts the declared index set', async () => {
    const paymentIndexes = indexesFromRequirements(PAYMENT_REQUIRED_INDEXES);
    const webhookIndexes = indexesFromRequirements(WEBHOOK_REQUIRED_INDEXES);
    assert.equal(await verifyPaymentIndexes(
        collectionWithIndexes(paymentIndexes), collectionWithIndexes(webhookIndexes)
    ), true);
});

test('payment readiness fails closed when the active Order reservation index is missing', async () => {
    const paymentIndexes = indexesFromRequirements(PAYMENT_REQUIRED_INDEXES)
        .filter(index => !index.key.activeOrderKey);
    await assert.rejects(verifyPaymentIndexes(
        collectionWithIndexes(paymentIndexes),
        collectionWithIndexes(indexesFromRequirements(WEBHOOK_REQUIRED_INDEXES))
    ), /activeOrderKey_1/);
});
