'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { validateRuntimeConfig } = require('../config/runtimeConfig');
const User = require('../models/user');
const Customization = require('../models/customization');
const { createPaymentVerificationController } = require('../controllers/paymentController');
const { verifyWebhookSignature } = require('../controllers/paymentWebhookController');
const { __testOnly: { createPaymentRepository } } = require('../repositories/paymentRepository');
const authMiddleware = require('../middleware/authMiddleware');
const jwt = require('jsonwebtoken');

const orderId = '64b000000000000000000501';
const customerId = '64b000000000000000000502';
const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
});
const stub = (t, target, key, value) => {
    const original = target[key];
    target[key] = value;
    t.after(() => { target[key] = original; });
};

test('runtime configuration supplies the configured port and defaults safely', () => {
    const env = {
        MONGODB_URI: 'mongodb://localhost/test', JWT_SECRET: 'test-secret',
        RAZORPAY_KEY_ID: 'rzp_test', RAZORPAY_KEY_SECRET: 'secret',
        RAZORPAY_MAX_AMOUNT_PAISE: '1000000'
    };
    assert.equal(validateRuntimeConfig(env).port, 5000);
    assert.equal(validateRuntimeConfig({ ...env, PORT: '4100' }).port, 4100);
    assert.throws(() => validateRuntimeConfig({ ...env, PORT: 'invalid' }), /PORT/);
});

test('payment verification verifies ownership, provider signature and captured payment before recording', async () => {
    const calls = [];
    const controller = createPaymentVerificationController({
        PaymentRepository: {
            async findPaymentAttemptByProviderOrder(id) {
                assert.equal(id, 'order_test_1');
                return { orderId, customerId, amountMinor: 12500, currency: 'INR' };
            },
            async recordVerifiedCapture(input) { calls.push(input); return { payment: {}, orderStatus: 'Paid' }; }
        },
        Provider: {
            verifyPaymentSignature: () => true,
            async fetchPayment() {
                return { id: 'pay_test_1', order_id: 'order_test_1', amount: 12500, currency: 'INR', status: 'captured' };
            }
        }
    });
    const res = response();
    await controller({
        params: { orderId }, user: { _id: customerId },
        body: { razorpay_order_id: 'order_test_1', razorpay_payment_id: 'pay_test_1', razorpay_signature: 'valid' }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.payment.orderStatus, 'Paid');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].providerOrderId, 'order_test_1');
});

test('payment verification rejects another customer before consulting Razorpay', async () => {
    let providerCalled = false;
    const controller = createPaymentVerificationController({
        PaymentRepository: { async findPaymentAttemptByProviderOrder() { return { orderId, customerId, amountMinor: 12500, currency: 'INR' }; } },
        Provider: { verifyPaymentSignature() { providerCalled = true; return true; } }
    });
    const res = response();
    await controller({
        params: { orderId }, user: { _id: '64b000000000000000000999' },
        body: { razorpay_order_id: 'order_test_1', razorpay_payment_id: 'pay_test_1', razorpay_signature: 'valid' }
    }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(providerCalled, false);
});

test('verified capture synchronizes the canonical Order status and is idempotent', async () => {
    const payment = {
        _id: '64b000000000000000000503', orderId, customerId, amountMinor: 12500,
        currency: 'INR', status: 'created', razorpayOrderId: 'order_test_2', __v: 0
    };
    const order = { _id: orderId, status: 'Awaiting_Payment', payment: {} };
    class PaymentModel {
        static findOne(filter) {
            const record = (!filter._id || String(filter._id) === payment._id)
                && (!filter.razorpayOrderId || filter.razorpayOrderId === payment.razorpayOrderId)
                ? payment : null;
            const query = {
                select() { return query; },
                lean: async () => record && { ...record },
                then: (resolve, reject) => Promise.resolve(record).then(resolve, reject)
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
    class OrderModel {
        static findById() {
            const query = { select() { return query; }, lean: async () => ({ ...order, payment: { ...order.payment } }) };
            return query;
        }
        static async findOneAndUpdate(filter, update) {
            if (filter._id !== orderId || !filter.status.$in.includes(order.status)) return null;
            order.status = update.$set.status;
            order.payment = Object.fromEntries(Object.entries(update.$set)
                .filter(([key]) => key.startsWith('payment.'))
                .map(([key, value]) => [key.slice(8), value]));
            return order;
        }
    }
    const repository = createPaymentRepository(PaymentModel, () => new Date('2026-11-29T00:00:00Z'), OrderModel);
    const input = { providerOrderId: 'order_test_2', paymentId: 'pay_test_2', amount: 12500, currency: 'INR' };
    const first = await repository.recordVerifiedCapture(input);
    const second = await repository.recordVerifiedCapture(input);
    assert.equal(first.orderStatus, 'Paid');
    assert.equal(second.orderStatus, 'Paid');
    assert.equal(payment.status, 'captured');
    assert.equal(order.status, 'Paid');
    assert.equal(order.payment.razorpayPaymentId, 'pay_test_2');
});

test('webhook signature accepts only the HMAC of exact raw bytes', () => {
    const raw = Buffer.from('{"event":"payment.captured"}');
    const signature = crypto.createHmac('sha256', 'webhook-secret').update(raw).digest('hex');
    assert.equal(verifyWebhookSignature(raw, signature, 'webhook-secret'), true);
    assert.equal(verifyWebhookSignature(Buffer.from(raw.toString() + ' '), signature, 'webhook-secret'), false);
});

test('disabled users are rejected by authenticated requests', async t => {
    const previousSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'middleware-test-secret';
    t.after(() => {
        if (previousSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = previousSecret;
    });
    const user = { isActive: false, role: 'customer', passwordChangedAt: null };
    stub(t, User, 'findById', () => ({ select: async () => user }));
    const res = response();
    let nextCalled = false;
    await authMiddleware({
        headers: { authorization: `Bearer ${jwt.sign({ userId: customerId }, process.env.JWT_SECRET)}` },
        cookies: {}
    }, res, () => { nextCalled = true; });
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
});

test('customer cannot change customization review status', async t => {
    let lookedUp = false;
    stub(t, Customization, 'findOne', async () => { lookedUp = true; return { status: 'pending' }; });
    const controller = require('../controllers/customizationController').updateCustomization;
    const res = response();
    await controller({ params: { id: '64b000000000000000000503' }, user: { _id: customerId }, body: { status: 'approved' } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(lookedUp, false);
});
