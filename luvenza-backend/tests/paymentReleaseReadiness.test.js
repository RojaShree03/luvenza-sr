'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Payment = require('../models/payment');
const Order = require('../models/order');
const { createPaymentWebhookController } = require('../controllers/paymentWebhookController');
const { CAPTURE_EVENTS } = require('../controllers/paymentWebhookController');
const { __testOnly: { createPaymentRepository } } = require('../repositories/paymentRepository');

const webhookSecret = 'release-readiness-test-secret';
const orderId = '64b000000000000000000601';
const customerId = '64b000000000000000000602';
const providerOrderId = 'order_release001';
const providerPaymentId = 'pay_release001';

const makeResponse = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
});

const makeWebhookRequest = (event, eventId = 'evt_release_001', signatureOverride) => {
    const rawBody = Buffer.from(JSON.stringify(event));
    const signature = signatureOverride || crypto.createHmac('sha256', webhookSecret)
        .update(rawBody).digest('hex');
    const headers = {
        'x-razorpay-signature': signature,
        'x-razorpay-event-id': eventId
    };
    return { body: rawBody, get: name => headers[name.toLowerCase()] };
};

const makeCaptureEvent = (eventType, changes = {}) => ({
    entity: 'event',
    event: eventType,
    payload: {
        payment: {
            entity: {
                id: providerPaymentId,
                order_id: providerOrderId,
                amount: 12500,
                currency: 'INR',
                status: 'captured'
            }
        },
        order: {
            entity: {
                id: providerOrderId,
                amount: 12500,
                currency: 'INR',
                status: 'paid'
            }
        }
    },
    ...changes
});

const makeWebhookFixture = ({
    eventType = 'payment.captured',
    providerPaymentChanges = {},
    attemptChanges = {},
    repository
} = {}) => {
    const state = { events: new Map(), created: 0, claims: 0, captures: [] };
    const WebhookRepository = {
        async createVerifiedWebhookEvent(input) {
            state.created++;
            if (!state.events.has(input.eventId)) state.events.set(input.eventId, { ...input, status: 'pending' });
            return state.events.get(input.eventId);
        },
        async claimWebhookEvent({ eventId }) {
            state.claims++;
            const event = state.events.get(eventId);
            if (event.status !== 'pending') return null;
            event.status = 'processing';
            return { event, processingToken: 'test-lease-token' };
        }
    };
    const PaymentRepository = repository || {
        async findPaymentAttemptByProviderOrder() {
            return {
                orderId,
                customerId,
                amountMinor: 12500,
                currency: 'INR',
                status: 'created',
                ...attemptChanges
            };
        },
        async recordVerifiedCapture(input) {
            state.captures.push(input);
            return { orderStatus: 'Paid' };
        }
    };
    const Provider = {
        async fetchPayment(id) {
            return {
                id,
                order_id: providerOrderId,
                amount: 12500,
                currency: 'INR',
                status: 'captured',
                ...providerPaymentChanges
            };
        }
    };
    const processEvent = async ({ claim, applyBusinessEffects }) => {
        try {
            await applyBusinessEffects(claim.event.payload);
            claim.event.status = 'processed';
            return { status: 'processed' };
        } catch (error) {
            claim.event.status = 'failed';
            claim.event.lastError = error.message;
            return { status: 'failed' };
        }
    };
    const controller = createPaymentWebhookController({
        PaymentRepository,
        WebhookRepository,
        Provider,
        processEvent,
        webhookSecret: () => webhookSecret
    });
    return { state, controller };
};

for (const eventType of CAPTURE_EVENTS) {
    test(`${eventType} webhook uses the verified capture workflow`, async () => {
        const { state, controller } = makeWebhookFixture({ eventType });
        const res = makeResponse();
        await controller(makeWebhookRequest(makeCaptureEvent(eventType)), res);
        assert.equal(res.statusCode, 200);
        assert.equal(res.body.processed, true);
        assert.equal(state.created, 1);
        assert.equal(state.captures.length, 1);
        assert.deepEqual(state.captures[0], {
            providerOrderId,
            paymentId: providerPaymentId,
            amount: 12500,
            currency: 'INR',
            verifiedAt: state.captures[0].verifiedAt
        });
        assert.ok(state.captures[0].verifiedAt instanceof Date);
    });
}

test('duplicate capture webhook delivery is durably claimed only once', async () => {
    const { state, controller } = makeWebhookFixture({ eventType: 'order.paid' });
    const event = makeCaptureEvent('order.paid');
    const first = makeResponse();
    const duplicate = makeResponse();
    await controller(makeWebhookRequest(event, 'evt_duplicate_capture'), first);
    await controller(makeWebhookRequest(event, 'evt_duplicate_capture'), duplicate);
    assert.equal(first.body.processed, true);
    assert.equal(duplicate.body.duplicate, true);
    assert.equal(state.created, 2);
    assert.equal(state.claims, 2);
    assert.equal(state.captures.length, 1);
});

test('invalid webhook signature has no durable or payment side effects', async () => {
    const { state, controller } = makeWebhookFixture();
    const res = makeResponse();
    await controller(makeWebhookRequest(makeCaptureEvent('payment.captured'), 'evt_bad_signature', '0'.repeat(64)), res);
    assert.equal(res.statusCode, 400);
    assert.equal(state.created, 0);
    assert.equal(state.captures.length, 0);
});

for (const mismatch of [
    { name: 'provider amount', providerPaymentChanges: { amount: 12499 } },
    { name: 'provider currency', providerPaymentChanges: { currency: 'USD' } },
    { name: 'local attempt amount', attemptChanges: { amountMinor: 12499 } },
    { name: 'local attempt currency', attemptChanges: { currency: 'USD' } }
]) {
    test(`capture webhook rejects ${mismatch.name} mismatch`, async () => {
        const { state, controller } = makeWebhookFixture(mismatch);
        const res = makeResponse();
        await controller(makeWebhookRequest(makeCaptureEvent('payment.captured')), res);
        assert.equal(res.statusCode, 500);
        assert.equal(state.captures.length, 0);
    });
}

test('verified capture after cancellation records payment evidence without reopening the Order', async () => {
    const payment = {
        _id: '64b000000000000000000603',
        orderId,
        customerId,
        amountMinor: 12500,
        currency: 'INR',
        status: 'created',
        razorpayOrderId: providerOrderId,
        activeOrderKey: orderId,
        __v: 0
    };
    const order = { _id: orderId, status: 'Cancelled', payment: {}, assignedTailor: undefined };
    class FakePaymentModel {
        static findOne(filter) {
            const match = (!filter._id || String(filter._id) === payment._id)
                && (!filter.razorpayOrderId || filter.razorpayOrderId === payment.razorpayOrderId);
            const query = {
                select() { return query; },
                lean: async () => match ? { ...payment } : null,
                then: (resolve, reject) => Promise.resolve(match ? payment : null).then(resolve, reject)
            };
            return query;
        }
        static async findOneAndUpdate(filter, update) {
            if (filter._id !== payment._id || filter.status !== payment.status || filter.__v !== payment.__v) return null;
            Object.assign(payment, update.$set);
            payment.__v++;
            return payment;
        }
    }
    class FakeOrderModel {
        static findById() {
            const query = {
                select() { return query; },
                lean: async () => ({ ...order, payment: { ...order.payment } })
            };
            return query;
        }
        static async findOneAndUpdate(filter, update) {
            if (filter._id !== orderId || !filter.status.$in.includes(order.status)) return null;
            const clauses = filter.$and || [];
            const allows = clauses.every(clause => {
                if (!clause.$or) return true;
                return clause.$or.some(condition => Object.entries(condition).every(([key, value]) => {
                    const path = key.split('.')[1];
                    const existing = order.payment[path];
                    return value?.$exists === false ? existing === undefined : existing === value;
                }));
            });
            if (!allows) return null;
            for (const [path, value] of Object.entries(update.$set)) {
                if (path.startsWith('payment.')) order.payment[path.slice('payment.'.length)] = value;
                else order[path] = value;
            }
            return order;
        }
    }
    const paymentRepository = createPaymentRepository(
        FakePaymentModel,
        () => new Date('2026-11-29T12:00:00Z'),
        FakeOrderModel
    );
    const { controller } = makeWebhookFixture({ eventType: 'order.paid', repository: paymentRepository });
    const res = makeResponse();
    await controller(makeWebhookRequest(makeCaptureEvent('order.paid'), 'evt_late_capture'), res);
    assert.equal(res.statusCode, 200);
    assert.equal(order.status, 'Cancelled');
    assert.equal(order.assignedTailor, undefined);
    assert.equal(order.payment.razorpayPaymentId, providerPaymentId);
    assert.equal(payment.status, 'captured');
});

test('Razorpay is a direct dependency and manifest dependency ranges match the lockfile root', () => {
    const manifest = require('../package.json');
    const lock = require('../package-lock.json');
    const manifestDependencies = manifest.dependencies || {};
    const lockDependencies = lock.packages?.['']?.dependencies || {};
    assert.equal(manifestDependencies.razorpay, '^2.9.8');
    assert.deepEqual(lockDependencies, manifestDependencies);
});
