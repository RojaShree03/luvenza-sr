'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Cart = require('../models/cart');
const Customization = require('../models/customization');
const { addToCart } = require('../controllers/cartController');
const { matchesCommittedOrderIntent } = require('../utils/checkoutIntent');
const { isCheckoutIndexReady } = require('../config/checkoutIndexReadiness');
const { PAYMENT_REQUIRED_INDEXES, WEBHOOK_REQUIRED_INDEXES, verifyPaymentIndexes } = require('../config/paymentIndexReadiness');
const {
    INTEGRATION_DATABASE_NAME,
    validateIntegrationConfig,
    assertIntegrationDatabase,
    configureMongooseForIntegration
} = require('../config/integrationConfig');

const envFor = overrides => ({
    LUVENZA_INTEGRATION_MODE: '1',
    INTEGRATION_MONGODB_URI: `mongodb://127.0.0.1/${INTEGRATION_DATABASE_NAME}`,
    RAZORPAY_KEY_ID: 'rzp_test_synthetic',
    RAZORPAY_KEY_SECRET: 'synthetic-secret',
    RAZORPAY_MAX_AMOUNT_PAISE: '1000000',
    ...overrides
});

test('integration config pins the dedicated database and explicit URI', () => {
    const config = validateIntegrationConfig(envFor({ MONGODB_URI: 'mongodb://localhost/luvenza' }));
    assert.equal(config.databaseName, INTEGRATION_DATABASE_NAME);
    assert.match(config.mongodbUri, /luvenza_integration_test$/);
});

test('integration config rejects development and malformed URI targets', () => {
    for (const uri of ['mongodb://localhost/luvenza', 'mongodb://localhost/other', 'not-a-uri']) {
        assert.throws(() => validateIntegrationConfig(envFor({ INTEGRATION_MONGODB_URI: uri })));
    }
});

test('integration mode never falls back to development MongoDB variables', () => {
    assert.throws(() => validateIntegrationConfig({
        LUVENZA_INTEGRATION_MODE: '1',
        MONGODB_URI: `mongodb://localhost/${INTEGRATION_DATABASE_NAME}`
    }), /INTEGRATION_MONGODB_URI is required/);
});

test('integration mode rejects live Razorpay keys and mismatched credential pairs', () => {
    assert.throws(() => validateIntegrationConfig(envFor({ RAZORPAY_KEY_ID: 'rzp_live_sensitive' })), /Test Mode/);
    assert.throws(() => validateIntegrationConfig(envFor({ RAZORPAY_KEY_SECRET: '' })), /configured together/);
});

test('integration server host cannot be widened beyond loopback', () => {
    assert.equal(validateIntegrationConfig(envFor({ HOST: '127.0.0.1' })).host, '127.0.0.1');
    assert.throws(() => validateIntegrationConfig(envFor({ HOST: '0.0.0.0' })), /loopback only/);
});

test('connected database identity must exactly match isolated target', () => {
    assert.equal(assertIntegrationDatabase({ db: { databaseName: INTEGRATION_DATABASE_NAME } }), true);
    assert.throws(() => assertIntegrationDatabase({ db: { databaseName: 'luvenza' } }), /does not match/);
});

test('integration Mongoose auto-create and auto-index safeguards are explicit', () => {
    configureMongooseForIntegration(mongoose);
    assert.equal(mongoose.get('autoCreate'), false);
    assert.equal(mongoose.get('autoIndex'), false);
});

test('a customer cannot attach another owner’s customization to their Cart', async t => {
    const originalFindOne = Customization.findOne;
    const originalCartFindOne = Cart.findOne;
    let cartRead = false;
    Customization.findOne = async () => null;
    Cart.findOne = async () => { cartRead = true; return null; };
    t.after(() => {
        Customization.findOne = originalFindOne;
        Cart.findOne = originalCartFindOne;
    });
    const res = {
        statusCode: 200,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
    await addToCart({
        user: { _id: '64b000000000000000000811' },
        body: {
            productId: '64b000000000000000000812',
            customizationId: '64b000000000000000000813',
            quantity: 1,
            selectedSize: 'M'
        }
    }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(cartRead, false);
});

test('checkout recovery intent compares optional customization identity', () => {
    const customerId = '64b000000000000000000821';
    const orderId = '64b000000000000000000822';
    const productId = '64b000000000000000000823';
    const customizationId = '64b000000000000000000824';
    const committed = {
        _id: orderId, customerId, checkoutKey: 'checkout-key', totalAmount: 125,
        items: [{ productId, customizationId, productName: 'Dress', quantity: 1, selectedSize: 'M', unitPrice: 125, itemTotal: 125 }]
    };
    const checkout = {
        key: 'checkout-key', committedOrderId: orderId, committedTotalAmount: 125,
        committedItems: [{ productId, customizationId, productName: 'Dress', quantity: 1, selectedSize: 'M', unitPrice: 125, itemTotal: 125 }]
    };
    assert.equal(matchesCommittedOrderIntent(committed, customerId, checkout), true);
    assert.equal(matchesCommittedOrderIntent({ ...committed, items: [{ ...committed.items[0], customizationId: '64b000000000000000000899' }] }, customerId, checkout), false);
});

test('readiness rejects a wrong checkout index name and unsafe extra index options', async () => {
    const valid = {
        name: 'uniq_order_customer_checkout_key',
        key: { customerId: 1, checkoutKey: 1 },
        unique: true,
        partialFilterExpression: { checkoutKey: { $type: 'string' } }
    };
    assert.equal(isCheckoutIndexReady([valid]), true);
    assert.equal(isCheckoutIndexReady([{ ...valid, name: 'checkout_alias' }]), false);
    assert.equal(isCheckoutIndexReady([{ ...valid, hidden: true }]), false);
    assert.equal(isCheckoutIndexReady([{ ...valid, expireAfterSeconds: 60 }]), false);

    const collection = indexes => ({ listIndexes: () => ({ toArray: async () => indexes }) });
    const payments = PAYMENT_REQUIRED_INDEXES.map(index => ({ ...index }));
    const webhooks = WEBHOOK_REQUIRED_INDEXES.map(index => ({ ...index }));
    payments[0] = { ...payments[0], hidden: true };
    await assert.rejects(verifyPaymentIndexes(collection(payments), collection(webhooks)), error =>
        error.code === 'PAYMENT_INDEX_NOT_READY'
    );
});
