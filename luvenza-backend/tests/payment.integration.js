'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { prepareIntegrationProcess } = require('../config/integrationBootstrap');
const { assertIntegrationDatabase, validateIntegrationConfig, INTEGRATION_DATABASE_NAME } = require('../config/integrationConfig');
const { verifyCollectionContracts, duplicatePreflight } = require('../config/integrationDatabaseContracts');
const { verifyCheckoutIndex } = require('../config/checkoutIndexReadiness');
const { verifyPaymentIndexReadiness } = require('../repositories/paymentIndexReadinessRepository');
const User = require('../models/user');
const Product = require('../models/product');
const Cart = require('../models/cart');
const Measurement = require('../models/measurement');
const Customization = require('../models/customization');
const Order = require('../models/order');
const Payment = require('../models/payment');
const PaymentWebhookEvent = require('../models/paymentWebhookEvent');
const { addToCart } = require('../controllers/cartController');
const measurementController = require('../controllers/measurementController');
const { createCustomization } = require('../controllers/customizationController');
const { placeOrder } = require('../controllers/orderController');
const adminOrders = require('../controllers/adminOrderController');
const authorizeRoles = require('../middleware/roleMiddleware');
const { createPaymentInitiationService } = require('../services/paymentInitiationService');
const { createRazorpayService } = require('../services/razorpayService');
const { createPaymentVerificationController } = require('../controllers/paymentController');
const { createPaymentWebhookController } = require('../controllers/paymentWebhookController');
const webhookRepository = require('../repositories/paymentWebhookEventRepository');
const authMiddleware = require('../middleware/authMiddleware');

const { config: integrationConfig } = prepareIntegrationProcess();
if (typeof process.env.JWT_SECRET !== 'string' || process.env.JWT_SECRET.length < 16) {
    throw new Error('Integration JWT_SECRET must contain at least 16 characters.');
}
const testKeySecret = 'integration-only-signing-secret';
const webhookSecret = 'integration-only-webhook-secret';
const runId = `${Date.now().toString(36)}-${crypto.randomUUID()}`;
const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
});
const call = async (handler, req) => {
    const res = response();
    await handler(req, res);
    return res;
};
const callAsUser = async (handler, req, allowedRoles = []) => {
    const res = response();
    const secret = process.env.JWT_SECRET;
    if (typeof secret !== 'string' || secret.length < 16) {
        throw new Error('Integration JWT_SECRET must contain at least 16 characters.');
    }
    const authenticatedRequest = {
        ...req,
        headers: {
            ...(req.headers || {}),
            authorization: `Bearer ${jwt.sign({ userId: String(req.user._id) }, secret)}`
        },
        cookies: {}
    };
    let authenticated = false;
    await authMiddleware(authenticatedRequest, res, () => { authenticated = true; });
    if (!authenticated) return res;
    if (allowedRoles.length) {
        let authorized = false;
        authorizeRoles(...allowedRoles)(authenticatedRequest, res, () => { authorized = true; });
        if (!authorized) return res;
    }
    await handler(authenticatedRequest, res);
    return res;
};
const callAdminStatus = async (req) => {
    return callAsUser(adminOrders.updateOrderStatus, req, ['admin']);
};
const idempotencyKey = () => `it-${crypto.randomUUID()}`;

let counter = 0;
const makeCustomerProduct = async label => {
    counter += 1;
    const suffix = `${runId}-${counter}-${label}`;
    const customer = await User.create({
        name: `Integration ${label}`,
        email: `${suffix}@example.invalid`,
        phone: `9000${String(counter).padStart(6, '0')}`,
        password: `synthetic-${crypto.randomUUID()}`,
        role: 'customer',
        isActive: true
    });
    const product = await Product.create({
        productName: `Integration garment ${suffix}`,
        pricing: { newPrice: 125, strikePrice: 150, discountPercentage: 16 },
        shortContent: ['synthetic integration fixture'],
        features: ['synthetic fabric'],
        availableSizes: ['M'],
        longDescription: 'Synthetic integration-only garment fixture.'
    });
    return { customer, product };
};

const seedCheckout = async label => {
    const { customer, product } = await makeCustomerProduct(label);
    const measurement = await Measurement.create({
        userId: customer._id,
        profileName: `Synthetic ${label}`,
        measurements: { height: 160, bust: 88, waist: 70, hip: 94, unit: 'cm' }
    });
    const customRes = await callAsUser(createCustomization, {
        user: { _id: customer._id },
        body: {
            productId: product._id,
            measurementId: measurement._id,
            customizationName: `Synthetic style ${label}`,
            designOptions: { fabric: { name: 'Linen', visual: 'linen' } }
        }
    }, ['customer']);
    assert.equal(customRes.statusCode, 201, 'customer customization fixture');
    const customization = customRes.body.customization;
    const cartRes = await callAsUser(addToCart, {
        user: { _id: customer._id },
        body: { productId: String(product._id), customizationId: String(customization._id), quantity: 1, selectedSize: 'M' }
    }, ['customer']);
    assert.equal(cartRes.statusCode, 201, 'cart fixture');
    assert.equal(cartRes.body.cart.items[0].designSnapshot.fabric.visual, 'linen', 'cart retains selected design');
    assert.equal(cartRes.body.cart.items[0].measurementSnapshot.bust, 88, 'cart retains owned measurements');
    const checkoutKey = `checkout-${crypto.randomUUID()}`;
    const checkoutRes = await callAsUser(placeOrder, {
        user: { _id: customer._id },
        headers: { 'idempotency-key': checkoutKey }
    }, ['customer']);
    assert.equal(checkoutRes.statusCode, 201, 'checkout fixture');
    assert.equal(checkoutRes.body.order.items[0].designSnapshot.fabric.visual, 'linen', 'order retains selected design');
    assert.equal(checkoutRes.body.order.items[0].measurementSnapshot.bust, 88, 'order retains owned measurements');
    return { customer, product, measurement, customization, cart: cartRes.body.cart, order: checkoutRes.body.order, checkoutKey };
};

const approveForPayment = async order => {
    const admin = await User.create({
        name: `Integration Admin ${runId}`,
        email: `admin-${runId}-${counter}-${crypto.randomUUID()}@example.invalid`,
        phone: `8000${String(counter).padStart(6, '0')}`,
        password: `synthetic-${crypto.randomUUID()}`,
        role: 'admin',
        isActive: true,
        isApproved: true
    });
    let res = await callAdminStatus({
        params: { id: String(order._id) }, user: { _id: admin._id }, body: { status: 'Approved' }
    });
    assert.equal(res.statusCode, 200, 'admin approval transition');
    res = await callAdminStatus({
        params: { id: String(order._id) }, user: { _id: admin._id }, body: { status: 'Awaiting_Payment' }
    });
    assert.equal(res.statusCode, 200, 'admin payment eligibility transition');
    return Order.findById(order._id);
};

const mockProvider = () => {
    const orders = new Map();
    let createMode = async input => ({
        id: `order_${crypto.randomUUID().replaceAll('-', '')}`,
        receipt: input.receipt,
        amount: input.amount,
        currency: input.currency,
        status: 'created'
    });
    const provider = {
        async createOrder(input) {
            const order = await createMode(input);
            if (order) orders.set(order.receipt, order);
            return order;
        },
        async findOrdersByReceipt(receipt) { return [...orders.values()].filter(order => order.receipt === receipt); },
        async fetchOrder(id) { return [...orders.values()].find(order => order.id === id); },
        async fetchPayment(paymentId) {
            return { id: paymentId, order_id: paymentState.orderId, amount: paymentState.amount, currency: paymentState.currency, status: paymentState.status };
        },
        verifyPaymentSignature: input => createRazorpayService({ env: { RAZORPAY_KEY_SECRET: testKeySecret } })
            .verifyPaymentSignature(input),
        setCreateMode(value) { createMode = value; },
        setPaymentState(value) { paymentState = value; },
        orders
    };
    let paymentState = {};
    return provider;
};

const initiate = async (fixture, provider = mockProvider(), key = idempotencyKey()) => {
    await approveForPayment(fixture.order);
    const service = createPaymentInitiationService({
        Provider: provider,
        env: { RAZORPAY_KEY_ID: 'rzp_test_integration', RAZORPAY_MAX_AMOUNT_PAISE: '1000000' }
    });
    const result = await service.initiatePayment({
        orderId: String(fixture.order._id), customerId: String(fixture.customer._id), idempotencyKey: key
    });
    return { result, provider, service, payment: await Payment.findById(result.payment._id) };
};

const signedWebhook = async ({ provider, payment, eventType = 'payment.captured', eventId = crypto.randomUUID(), providerPaymentId = `pay_${crypto.randomUUID().replaceAll('-', '')}`, status = 'captured', amount = payment.amountMinor, currency = payment.currency }) => {
    provider.setPaymentState({
        orderId: payment.razorpayOrderId, amount, currency, status
    });
    const raw = Buffer.from(JSON.stringify({
        id: eventId,
        event: eventType,
        payload: { payment: { entity: {
            id: providerPaymentId,
            order_id: payment.razorpayOrderId,
            amount,
            currency,
            status
        } } }
    }));
    const signature = crypto.createHmac('sha256', webhookSecret).update(raw).digest('hex');
    const handler = createPaymentWebhookController({
        Provider: provider,
        webhookSecret: () => webhookSecret
    });
    const res = await call(handler, {
        body: raw,
        get(name) {
            if (name === 'X-Razorpay-Signature') return signature;
            if (name === 'X-Razorpay-Event-Id') return eventId;
        }
    });
    return { res, providerPaymentId, eventId };
};

test.before(async () => {
    await mongoose.connect(integrationConfig.mongodbUri, {
        dbName: integrationConfig.databaseName,
        autoCreate: false,
        autoIndex: false,
        serverSelectionTimeoutMS: 12000
    });
    assertIntegrationDatabase(mongoose.connection);
    const contracts = await verifyCollectionContracts(mongoose.connection.db);
    assert.equal(contracts.ready, true, 'all provisioned collection and index contracts must be ready');
    assert.equal(await verifyCheckoutIndex(Order.collection), true);
    assert.equal(await verifyPaymentIndexReadiness(), true);
});

test.after(async () => {
    // Synthetic records are retained for audit evidence; never auto-delete them.
    await mongoose.disconnect();
});

test('01 database identity is the dedicated integration target', () => {
    assert.equal(mongoose.connection.name, 'luvenza_integration_test');
});

test('02 environment isolation rejects the legacy development database target', () => {
    assert.throws(() => validateIntegrationConfig({
        LUVENZA_INTEGRATION_MODE: '1',
        INTEGRATION_MONGODB_URI: 'mongodb://127.0.0.1/luvenza'
    }), /must be exactly luvenza_integration_test/);
    assert.equal(INTEGRATION_DATABASE_NAME, 'luvenza_integration_test');
});

test('03 collection and unique-index contracts are provisioned and duplicate-free', async () => {
    assert.equal((await verifyCollectionContracts(mongoose.connection.db)).ready, true);
    assert.equal((await duplicatePreflight(mongoose.connection.db)).ready, true);
});

test('04 customer can create a product customization, add product to Cart, and checkout a Pending Order', async () => {
    const fixture = await seedCheckout('full-workflow');
    assert.equal(fixture.customization.userId.toString(), fixture.customer._id.toString());
    assert.equal(fixture.customization.productId.toString(), fixture.product._id.toString());
    assert.equal(fixture.cart.items.length, 1);
    assert.equal(fixture.order.status, 'Pending');
    assert.equal(fixture.order.totalAmount, 125);
    assert.equal(fixture.order.customizationId.toString(), fixture.customization._id.toString());
    assert.equal(fixture.order.items[0].customizationId.toString(), fixture.customization._id.toString());
});

test('05 repeating checkout with the same key returns the one persisted Order', async () => {
    const fixture = await seedCheckout('checkout-retry');
    const retry = await callAsUser(placeOrder, {
        user: { _id: fixture.customer._id },
        headers: { 'idempotency-key': fixture.checkoutKey }
    }, ['customer']);
    assert.equal(retry.statusCode, 200);
    assert.equal(String(retry.body.order._id), String(fixture.order._id));
    assert.equal(await Order.countDocuments({ customerId: fixture.customer._id }), 1);
});

test('06 payment initiation is unavailable until authorized admin transitions Pending to Awaiting_Payment', async () => {
    const fixture = await seedCheckout('approval-required');
    const service = createPaymentInitiationService({ Provider: mockProvider(), env: { RAZORPAY_MAX_AMOUNT_PAISE: '1000000' } });
    await assert.rejects(service.initiatePayment({
        orderId: String(fixture.order._id), customerId: String(fixture.customer._id), idempotencyKey: idempotencyKey()
    }), error => error.code === 'ORDER_NOT_PAYABLE');
});

test('customer authentication cannot invoke the admin Order approval transition', async () => {
    const fixture = await seedCheckout('customer-cannot-approve');
    const res = await callAsUser(adminOrders.updateOrderStatus, {
        params: { id: String(fixture.order._id) },
        user: { _id: fixture.customer._id },
        body: { status: 'Approved' }
    }, ['admin']);
    assert.equal(res.statusCode, 403);
    assert.equal((await Order.findById(fixture.order._id)).status, 'Pending');
});

test('07 admin approval is required and enables payment only after the authenticated canonical transition', async () => {
    const fixture = await seedCheckout('admin-transition');
    const approved = await approveForPayment(fixture.order);
    assert.equal(approved.status, 'Awaiting_Payment');
});

test('06 payment initiation creates a local attempt and matching mocked provider Order', async () => {
    const fixture = await seedCheckout('initiation');
    const { result, payment } = await initiate(fixture);
    assert.equal(result.checkout.amount, 12500);
    assert.equal(result.checkout.currency, 'INR');
    assert.equal(payment.status, 'created');
    assert.equal(payment.razorpayOrderId, result.checkout.razorpayOrderId);
});

test('07 same idempotency key replays the existing attempt without another provider Order', async () => {
    const fixture = await seedCheckout('idempotent-replay');
    const provider = mockProvider();
    const key = idempotencyKey();
    const first = await initiate(fixture, provider, key);
    const second = await first.service.initiatePayment({ orderId: String(fixture.order._id), customerId: String(fixture.customer._id), idempotencyKey: key });
    assert.equal(second.payment._id.toString(), first.result.payment._id.toString());
    assert.equal(provider.orders.size, 1);
});

test('08 concurrent identical requests converge on one durable Payment attempt', async () => {
    const fixture = await seedCheckout('concurrent-idempotency');
    await approveForPayment(fixture.order);
    const provider = mockProvider();
    const service = createPaymentInitiationService({ Provider: provider, env: { RAZORPAY_KEY_ID: 'rzp_test_integration', RAZORPAY_MAX_AMOUNT_PAISE: '1000000' } });
    const key = idempotencyKey();
    const run = () => service.initiatePayment({ orderId: String(fixture.order._id), customerId: String(fixture.customer._id), idempotencyKey: key });
    const results = await Promise.all([run(), run()]);
    assert.equal(results[0].payment._id.toString(), results[1].payment._id.toString());
    assert.equal(await Payment.countDocuments({ orderId: fixture.order._id }), 1);
});

test('09 a distinct concurrent request cannot reserve a second active payment session', async () => {
    const fixture = await seedCheckout('active-session');
    const first = await initiate(fixture);
    await assert.rejects(first.service.initiatePayment({
        orderId: String(fixture.order._id), customerId: String(fixture.customer._id), idempotencyKey: idempotencyKey()
    }), error => error.code === 'ACTIVE_PAYMENT_SESSION');
});

test('10 captured payment verification requires a valid server signature and provider capture evidence', async () => {
    const fixture = await seedCheckout('verification-success');
    const context = await initiate(fixture);
    const paymentId = `pay_${crypto.randomUUID().replaceAll('-', '')}`;
    context.provider.setPaymentState({ orderId: context.payment.razorpayOrderId, amount: context.payment.amountMinor, currency: 'INR', status: 'captured' });
    const signature = crypto.createHmac('sha256', testKeySecret).update(`${context.payment.razorpayOrderId}|${paymentId}`).digest('hex');
    const controller = createPaymentVerificationController({
        Provider: { ...context.provider, async fetchPayment(id) { return { id, order_id: context.payment.razorpayOrderId, amount: context.payment.amountMinor, currency: 'INR', status: 'captured' }; } }
    });
    const res = await callAsUser(controller, { params: { orderId: String(fixture.order._id) }, user: { _id: fixture.customer._id }, body: { razorpay_order_id: context.payment.razorpayOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature } }, ['customer']);
    assert.equal(res.statusCode, 200);
    assert.equal((await Payment.findById(context.payment._id)).status, 'captured');
    assert.equal((await Order.findById(fixture.order._id)).status, 'Paid');
});

test('11 invalid payment signature is rejected without changing Payment or Order', async () => {
    const fixture = await seedCheckout('verification-signature-failure');
    const context = await initiate(fixture);
    const controller = createPaymentVerificationController({ Provider: { ...context.provider, verifyPaymentSignature: () => false } });
    const res = await call(controller, { params: { orderId: String(fixture.order._id) }, user: { _id: fixture.customer._id }, body: { razorpay_order_id: context.payment.razorpayOrderId, razorpay_payment_id: 'pay_invalid', razorpay_signature: '0'.repeat(64) } });
    assert.equal(res.statusCode, 400);
    assert.equal((await Payment.findById(context.payment._id)).status, 'created');
});

test('12 provider amount mismatch is rejected by payment verification', async () => {
    const fixture = await seedCheckout('verification-amount-mismatch');
    const context = await initiate(fixture);
    const controller = createPaymentVerificationController({ Provider: { ...context.provider, verifyPaymentSignature: () => true, async fetchPayment(id) { return { id, order_id: context.payment.razorpayOrderId, amount: context.payment.amountMinor + 1, currency: 'INR', status: 'captured' }; } } });
    const res = await call(controller, { params: { orderId: String(fixture.order._id) }, user: { _id: fixture.customer._id }, body: { razorpay_order_id: context.payment.razorpayOrderId, razorpay_payment_id: 'pay_amount_mismatch', razorpay_signature: 'f'.repeat(64) } });
    assert.equal(res.statusCode, 409);
    assert.equal((await Payment.findById(context.payment._id)).status, 'created');
});

test('13 currency mismatch is rejected by payment verification', async () => {
    const fixture = await seedCheckout('verification-currency-mismatch');
    const context = await initiate(fixture);
    const controller = createPaymentVerificationController({ Provider: { ...context.provider, verifyPaymentSignature: () => true, async fetchPayment(id) { return { id, order_id: context.payment.razorpayOrderId, amount: context.payment.amountMinor, currency: 'USD', status: 'captured' }; } } });
    const res = await call(controller, { params: { orderId: String(fixture.order._id) }, user: { _id: fixture.customer._id }, body: { razorpay_order_id: context.payment.razorpayOrderId, razorpay_payment_id: 'pay_currency_mismatch', razorpay_signature: 'f'.repeat(64) } });
    assert.equal(res.statusCode, 409);
});

test('14 duplicate signed capture webhook is durably idempotent', async () => {
    const fixture = await seedCheckout('webhook-duplicate');
    const context = await initiate(fixture);
    const eventId = crypto.randomUUID();
    const first = await signedWebhook({ provider: context.provider, payment: context.payment, eventId });
    const second = await signedWebhook({ provider: context.provider, payment: context.payment, eventId, providerPaymentId: first.providerPaymentId });
    assert.equal(first.res.statusCode, 200);
    assert.equal(second.res.body.duplicate, true);
    assert.equal(await PaymentWebhookEvent.countDocuments({ eventId }), 1);
    assert.equal((await Order.findById(fixture.order._id)).status, 'Paid');
});

test('15 order.paid capture uses the same provider-verified capture workflow', async () => {
    const fixture = await seedCheckout('order-paid-webhook');
    const context = await initiate(fixture);
    const result = await signedWebhook({ provider: context.provider, payment: context.payment, eventType: 'order.paid' });
    assert.equal(result.res.statusCode, 200);
    assert.equal((await Payment.findById(context.payment._id)).status, 'captured');
    assert.equal((await Order.findById(fixture.order._id)).status, 'Paid');
});

test('16 payment.failed webhook is recorded without falsely capturing or paying the Order', async () => {
    const fixture = await seedCheckout('webhook-failure');
    const context = await initiate(fixture);
    const result = await signedWebhook({ provider: context.provider, payment: context.payment, eventType: 'payment.failed', status: 'failed' });
    assert.equal(result.res.statusCode, 200);
    assert.equal((await Payment.findById(context.payment._id)).status, 'created');
    assert.equal((await Order.findById(fixture.order._id)).status, 'Awaiting_Payment');
});

test('17 an out-of-order failure event cannot roll back a verified captured payment', async () => {
    const fixture = await seedCheckout('out-of-order-webhook');
    const context = await initiate(fixture);
    const captured = await signedWebhook({ provider: context.provider, payment: context.payment });
    assert.equal(captured.res.statusCode, 200);
    const failure = await signedWebhook({ provider: context.provider, payment: context.payment, eventType: 'payment.failed', status: 'failed' });
    assert.equal(failure.res.statusCode, 200);
    assert.equal((await Payment.findById(context.payment._id)).status, 'captured');
    assert.equal((await Order.findById(fixture.order._id)).status, 'Paid');
});

test('18 capture webhook amount mismatch is rejected and leaves business records unchanged', async () => {
    const fixture = await seedCheckout('webhook-amount-mismatch');
    const context = await initiate(fixture);
    const result = await signedWebhook({ provider: context.provider, payment: context.payment, amount: context.payment.amountMinor + 10 });
    assert.equal(result.res.statusCode, 500);
    assert.equal((await Payment.findById(context.payment._id)).status, 'created');
    assert.equal((await Order.findById(fixture.order._id)).status, 'Awaiting_Payment');
});

test('19 capture webhook currency mismatch is rejected and leaves business records unchanged', async () => {
    const fixture = await seedCheckout('webhook-currency-mismatch');
    const context = await initiate(fixture);
    const result = await signedWebhook({ provider: context.provider, payment: context.payment, currency: 'USD' });
    assert.equal(result.res.statusCode, 400);
    assert.equal((await Payment.findById(context.payment._id)).status, 'created');
});

test('15 invalid webhook signature is rejected before durable event creation', async () => {
    const fixture = await seedCheckout('webhook-invalid-signature');
    const context = await initiate(fixture);
    const eventId = crypto.randomUUID();
    const raw = Buffer.from(JSON.stringify({ id: eventId, event: 'payment.captured', payload: { payment: { entity: { id: 'pay_x', order_id: context.payment.razorpayOrderId, amount: context.payment.amountMinor, currency: 'INR', status: 'captured' } } } }));
    const handler = createPaymentWebhookController({ Provider: context.provider, webhookSecret: () => webhookSecret });
    const res = await call(handler, { body: raw, get(name) { return name === 'X-Razorpay-Signature' ? '0'.repeat(64) : eventId; } });
    assert.equal(res.statusCode, 400);
    assert.equal(await PaymentWebhookEvent.countDocuments({ eventId }), 0);
});

test('20 late captured webhook records evidence but never restarts a Cancelled Order', async () => {
    const fixture = await seedCheckout('late-capture');
    const context = await initiate(fixture);
    // Fault-inject the real cancellation race while the payment reservation is
    // still active; normal admin cancellation correctly refuses that state.
    await Order.collection.updateOne({ _id: fixture.order._id }, { $set: { status: 'Cancelled' } });
    const event = await signedWebhook({ provider: context.provider, payment: context.payment });
    assert.equal(event.res.statusCode, 200);
    const order = await Order.findById(fixture.order._id);
    assert.equal(order.status, 'Cancelled');
    assert.equal(order.payment.status, 'paid');
});

test('21 interrupted provider Order creation reconciles by exact receipt without duplicate creation', async () => {
    const fixture = await seedCheckout('provider-interrupted');
    await approveForPayment(fixture.order);
    const provider = mockProvider();
    let created = false;
    provider.setCreateMode(async input => {
        const order = { id: `order_${crypto.randomUUID().replaceAll('-', '')}`, receipt: input.receipt, amount: input.amount, currency: input.currency, status: 'created' };
        if (!created) { created = true; provider.orders.set(input.receipt, order); throw new Error('simulated timeout after provider acceptance'); }
        return order;
    });
    const service = createPaymentInitiationService({ Provider: provider, env: { RAZORPAY_KEY_ID: 'rzp_test_integration', RAZORPAY_MAX_AMOUNT_PAISE: '1000000' } });
    const result = await service.initiatePayment({ orderId: String(fixture.order._id), customerId: String(fixture.customer._id), idempotencyKey: idempotencyKey() });
    assert.equal(result.payment.status, 'created');
    assert.equal(provider.orders.size, 1);
});

test('22 webhook processing lease admits one worker and can be reclaimed after expiry', async () => {
    const eventId = crypto.randomUUID();
    await webhookRepository.createVerifiedWebhookEvent({
        eventId, eventType: 'payment.captured', payload: { paymentId: 'pay_synthetic' },
        signatureVerifiedAt: new Date(), receivedAt: new Date()
    });
    const [first, second] = await Promise.all([
        webhookRepository.claimWebhookEvent({ eventId }),
        webhookRepository.claimWebhookEvent({ eventId })
    ]);
    assert.equal(Number(Boolean(first)) + Number(Boolean(second)), 1);
    const winner = first || second;
    await PaymentWebhookEvent.collection.updateOne({ eventId }, { $set: { processingLeaseExpiresAt: new Date(Date.now() - 1000) } });
    const recovered = await webhookRepository.claimWebhookEvent({ eventId });
    assert.ok(recovered);
    assert.notEqual(recovered.processingToken, winner.processingToken);
});

test('23 customer corrects a synthetic unknown-unit profile in place without converting its historical values', async () => {
    const customer = await User.create({
        name: `Integration Measurement ${runId}`,
        email: `measurement-${runId}-${crypto.randomUUID()}@example.invalid`,
        phone: `7000${String(++counter).padStart(6, '0')}`,
        password: `synthetic-${crypto.randomUUID()}`,
        role: 'customer',
        isActive: true
    });
    const legacy = await Measurement.create({
        userId: customer._id,
        profileName: 'Unknown unit synthetic fixture',
        measurements: { bust: 35, waist: 28 }
    });
    assert.equal(legacy.measurements.unit, undefined);

    const updated = await callAsUser(measurementController.updateMeasurement, {
        user: { _id: customer._id },
        params: { id: String(legacy._id) },
        body: { profileName: 'Confirmed inch profile', measurements: { bust: 35, waist: 28, unit: 'inches' } }
    }, ['customer']);
    assert.equal(updated.statusCode, 200);
    assert.equal(String(updated.body.measurement._id), String(legacy._id));
    assert.equal(updated.body.measurement.measurements.bust, 35);
    assert.equal(updated.body.measurement.measurements.waist, 28);
    assert.equal(updated.body.measurement.measurements.unit, 'inches');

    const otherCustomer = await User.create({
        name: `Integration Other Measurement ${runId}`,
        email: `other-measurement-${runId}-${crypto.randomUUID()}@example.invalid`,
        phone: `7001${String(++counter).padStart(6, '0')}`,
        password: `synthetic-${crypto.randomUUID()}`,
        role: 'customer',
        isActive: true
    });
    const wrongOwner = await callAsUser(measurementController.updateMeasurement, {
        user: { _id: otherCustomer._id },
        params: { id: String(legacy._id) },
        body: { profileName: 'Unauthorized', measurements: { bust: 35, unit: 'inches' } }
    }, ['customer']);
    assert.equal(wrongOwner.statusCode, 404);
});

test('24 unknown-unit historical profiles cannot be used for new customizations or cart items', async () => {
    const { customer, product } = await makeCustomerProduct('unknown-unit-guard');
    const measurement = await Measurement.create({
        userId: customer._id,
        profileName: 'Unknown unit synthetic guard',
        measurements: { bust: 35, waist: 28 }
    });
    const customization = await Customization.create({
        userId: customer._id,
        productId: product._id,
        measurementId: measurement._id,
        customizationName: 'Historical synthetic design',
        designOptions: { fabric: { name: 'Linen', visual: 'linen' } }
    });
    const create = await callAsUser(createCustomization, {
        user: { _id: customer._id },
        body: { productId: product._id, measurementId: measurement._id, customizationName: 'New design', designOptions: {} }
    }, ['customer']);
    assert.equal(create.statusCode, 400);
    assert.match(create.body.message, /Confirm whether this historical measurement profile/);

    const cart = await callAsUser(addToCart, {
        user: { _id: customer._id },
        body: { productId: String(product._id), customizationId: String(customization._id), quantity: 1, selectedSize: 'M' }
    }, ['customer']);
    assert.equal(cart.statusCode, 400);
    assert.match(cart.body.message, /Confirm the measurement unit/);
});
