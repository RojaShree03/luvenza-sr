'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { prepareIntegrationProcess } = require('../config/integrationBootstrap');

const { config } = prepareIntegrationProcess({ requireRazorpayCredentials: true });
const { app } = require('../server');
const User = require('../models/user');
const Product = require('../models/product');
const Measurement = require('../models/measurement');
const Order = require('../models/order');
const PaymentRepository = require('../repositories/paymentRepository');

let listener;
let baseUrl;

const responseData = async response => {
    const payload = await response.json();
    assert.ok(response.ok, `HTTP ${response.status}: ${payload.message || 'request failed'}`);
    return payload;
};

const request = async (path, token, { method = 'GET', body, headers = {} } = {}) => responseData(await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
        authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...headers
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
}));

const tokenFor = user => jwt.sign({ userId: String(user._id) }, process.env.JWT_SECRET, { expiresIn: '30m' });

test.before(async () => {
    await mongoose.connect(config.mongodbUri, {
        dbName: config.databaseName,
        autoCreate: false,
        autoIndex: false,
        serverSelectionTimeoutMS: 12000
    });
    assert.equal(mongoose.connection.db.databaseName, 'luvenza_integration_test');
    listener = await new Promise((resolve, reject) => {
        const server = app.listen(0, '127.0.0.1', () => resolve(server));
        server.once('error', reject);
    });
    baseUrl = `http://127.0.0.1:${listener.address().port}/api`;
});

test.after(async () => {
    if (listener) await new Promise(resolve => listener.close(resolve));
    await mongoose.disconnect();
});

test('synthetic customer can register, log in, browse, wishlist, save a design, and check out', async () => {
    const run = crypto.randomUUID();
    const email = `acceptance-${run}@example.invalid`;
    const password = 'AcceptancePass-902!';
    const registered = await responseData(await fetch(`${baseUrl}/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            name: 'Synthetic Acceptance Customer',
            email,
            phone: `9${String(Date.now()).slice(-9)}`,
            password,
            role: 'admin'
        })
    }));
    assert.equal(registered.user.role, 'customer', 'public registration always creates a customer');

    const login = await responseData(await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password })
    }));
    assert.ok(login.token);
    assert.equal(login.user.role, 'customer');
    const current = await request('/auth/me', login.token);
    assert.equal(current.user.email, email);

    const product = await Product.create({
        productName: `Acceptance published garment ${run.slice(0, 8)}`,
        catalogueVisibility: 'storefront',
        image: '/images/catalogue/oat-dress.jpg',
        category: 'dress',
        pricing: { newPrice: 125, strikePrice: 150, discountPercentage: 17 },
        shortContent: ['synthetic acceptance fixture'],
        features: ['synthetic fabric'],
        availableSizes: ['M'],
        longDescription: 'Synthetic published product for integration acceptance.'
    });
    const catalogue = await request('/products?catalogue=storefront', login.token);
    assert.ok(catalogue.products.some(item => String(item._id) === String(product._id)));
    const details = await request(`/products/${product._id}`, login.token);
    assert.equal(String(details.product._id), String(product._id));

    await request('/wishlist', login.token, { method: 'POST', body: { productId: String(product._id) } });
    const wishlist = await request('/wishlist', login.token);
    assert.ok(wishlist.wishlist.products.some(item => String(item.productId._id) === String(product._id)));
    await request(`/wishlist/${product._id}`, login.token, { method: 'DELETE' });
    const cleared = await request('/wishlist', login.token);
    assert.equal(cleared.wishlist.products.length, 0);

    const measurement = await responseData(await fetch(`${baseUrl}/measurements`, {
        method: 'POST',
        headers: { authorization: `Bearer ${login.token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ profileName: 'Acceptance profile', measurements: { bust: 90, waist: 72, hip: 96, unit: 'cm' } })
    }));
    const design = await request('/customizations', login.token, {
        method: 'POST',
        body: {
            productId: String(product._id), measurementId: measurement.measurement._id,
            customizationName: 'Acceptance design',
            designOptions: { fabric: { name: 'Linen', visual: 'linen' } }
        }
    });
    const reopened = await request('/customizations', login.token);
    assert.ok(reopened.customizations.some(item => String(item._id) === String(design.customization._id)));
    await request(`/customizations/${design.customization._id}`, login.token, {
        method: 'PUT', body: { customizationName: 'Acceptance design edited' }
    });
    const edited = await request(`/customizations/${design.customization._id}`, login.token);
    assert.equal(edited.customization.customizationName, 'Acceptance design edited');

    const cart = await request('/cart', login.token, {
        method: 'POST',
        body: { productId: String(product._id), customizationId: String(design.customization._id), quantity: 1, selectedSize: 'M' }
    });
    assert.equal(cart.cart.items[0].measurementSnapshot.unit, 'cm');
    const placed = await request('/orders', login.token, {
        method: 'POST', headers: { 'Idempotency-Key': `acceptance-checkout-${run}` }
    });
    assert.equal(placed.order.items[0].measurementSnapshot.unit, 'cm');
    assert.equal(placed.order.items[0].measurementSnapshot.bust, 90);
});

test('synthetic customer order reaches Delivered only through authenticated admin, tailor and delivery workflows', async () => {
    const run = crypto.randomUUID();
    const userFields = {
        password: 'IntegrationOnly-Password-902!',
        phone: '5550100099',
        isActive: true,
        isApproved: true
    };
    const customer = await User.create({
        ...userFields,
        name: 'Synthetic Workflow Customer',
        email: `workflow-${run}@example.invalid`,
        role: 'customer',
        address: {
            addressLine1: '12 Synthetic Lane',
            city: 'Test City',
            state: 'Test State',
            postalCode: '000000',
            country: 'India'
        }
    });
    const admin = await User.create({ ...userFields, name: 'Synthetic Workflow Admin', email: `admin-${run}@example.invalid`, role: 'admin' });
    const tailor = await User.create({ ...userFields, name: 'Synthetic Workflow Tailor', email: `tailor-${run}@example.invalid`, role: 'tailor' });
    const partner = await User.create({ ...userFields, name: 'Synthetic Workflow Partner', email: `delivery-${run}@example.invalid`, role: 'deliver_partner' });
    const product = await Product.create({
        productName: `Workflow garment ${run.slice(0, 8)}`,
        pricing: { newPrice: 125, strikePrice: 150, discountPercentage: 17 },
        shortContent: ['synthetic lifecycle test'],
        features: ['cotton', 'plum'],
        availableSizes: ['M'],
        longDescription: 'Synthetic fixture for authenticated order lifecycle verification.'
    });
    const customerToken = tokenFor(customer);
    const adminToken = tokenFor(admin);
    const tailorToken = tokenFor(tailor);
    const partnerToken = tokenFor(partner);

    await request('/cart', customerToken, {
        method: 'POST',
        body: { productId: String(product._id), selectedSize: 'M', quantity: 1 }
    });
    const placed = await request('/orders', customerToken, {
        method: 'POST',
        headers: { 'Idempotency-Key': `workflow-${run}` }
    });
    const orderId = placed.order._id;
    assert.equal(placed.order.status, 'Pending');

    await request(`/admin/orders/${orderId}/status`, adminToken, { method: 'PATCH', body: { status: 'Approved' } });
    await request(`/admin/orders/${orderId}/status`, adminToken, { method: 'PATCH', body: { status: 'Awaiting_Payment' } });

    // Provider evidence is synthetic in this lifecycle test. The separate
    // payment integration suite exercises signature and provider verification.
    const providerOrderId = `ord_test_${run.replaceAll('-', '')}`;
    const providerPaymentId = `pay_test_${run.replaceAll('-', '')}`;
    const payment = await PaymentRepository.createPaymentAttempt({
        orderId,
        customerId: String(customer._id),
        idempotencyKey: `workflow-payment-${run}`,
        amountMinor: 12500,
        currency: 'INR'
    });
    await PaymentRepository.transitionPaymentState({
        paymentId: payment._id,
        nextStatus: 'created',
        razorpayOrderId: providerOrderId
    });
    const captured = await PaymentRepository.recordVerifiedCapture({
        providerOrderId,
        paymentId: providerPaymentId,
        amount: 12500,
        currency: 'INR',
        verifiedAt: new Date()
    });
    assert.equal(captured.orderStatus, 'Paid');

    await request(`/admin/orders/${orderId}/assign-tailor`, adminToken, {
        method: 'PATCH', body: { tailorId: String(tailor._id) }
    });
    await request(`/tailor/orders/${orderId}/progress`, tailorToken, {
        method: 'PATCH', body: { note: 'Synthetic tailoring completion' }
    });
    assert.equal((await Order.findById(orderId).lean()).status, 'Quality_Check');

    await request(`/admin/orders/${orderId}/status`, adminToken, { method: 'PATCH', body: { status: 'Ready_For_Dispatch' } });
    await request(`/admin/orders/${orderId}/assign-delivery`, adminToken, {
        method: 'PATCH', body: { deliveryPartnerId: String(partner._id) }
    });
    await request(`/delivery/orders/${orderId}/accept`, partnerToken, { method: 'PATCH', body: {} });
    await request(`/delivery/orders/${orderId}/status`, partnerToken, {
        method: 'PATCH', body: { status: 'Out_For_Delivery', trackingNote: 'Synthetic dispatch' }
    });
    await request(`/delivery/orders/${orderId}/status`, partnerToken, {
        method: 'PATCH', body: { status: 'Delivered', trackingNote: 'Synthetic delivery complete' }
    });

    const finalOrder = await Order.findById(orderId).lean();
    assert.equal(finalOrder.status, 'Delivered');
    assert.ok(finalOrder.deliveryDetails.acceptedAt instanceof Date);
    assert.ok(finalOrder.deliveryDetails.pickedUpAt instanceof Date);
    assert.ok(finalOrder.deliveryDetails.deliveredAt instanceof Date);
    assert.equal(finalOrder.payment.status, 'paid');
});
