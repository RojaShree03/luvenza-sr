'use strict';

const crypto = require('node:crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { prepareIntegrationProcess } = require('../config/integrationBootstrap');
const { assertIntegrationDatabase } = require('../config/integrationConfig');
const { verifyCollectionContracts } = require('../config/integrationDatabaseContracts');

const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
});
const main = async () => {
    const { config } = prepareIntegrationProcess();
    const baseEmail = process.env.INTEGRATION_FIXTURE_EMAIL?.trim();
    const customerPassword = process.env.INTEGRATION_FIXTURE_PASSWORD;
    if (!baseEmail || !/^[^\s@]{1,64}@[^\s@]{1,189}$/.test(baseEmail)
        || typeof customerPassword !== 'string' || customerPassword.length < 8) {
        throw Object.assign(new Error('Set a synthetic customer email and password in .env.integration.'), {
            code: 'INTEGRATION_FIXTURE_CREDENTIALS_REQUIRED'
        });
    }
    if (typeof process.env.JWT_SECRET !== 'string' || process.env.JWT_SECRET.length < 16) {
        throw Object.assign(new Error('Integration JWT_SECRET must contain at least 16 characters.'), {
            code: 'INTEGRATION_JWT_SECRET_INVALID'
        });
    }

    // Import models and controllers only after integration mode disables auto-init.
    require('../config/integrationConfig').configureMongooseForIntegration(mongoose);
    const User = require('../models/user');
    const Product = require('../models/product');
    const Measurement = require('../models/measurement');
    const Customization = require('../models/customization');
    const Cart = require('../models/cart');
    const Order = require('../models/order');
    const { addToCart } = require('../controllers/cartController');
    const { createCustomization } = require('../controllers/customizationController');
    const { placeOrder } = require('../controllers/orderController');
    const adminOrders = require('../controllers/adminOrderController');
    const authorizeRoles = require('../middleware/roleMiddleware');
    const authMiddleware = require('../middleware/authMiddleware');

    const invokeAsUser = async (handler, req, roles) => {
        const authenticatedReq = {
            ...req,
            headers: {
                ...(req.headers || {}),
                authorization: `Bearer ${jwt.sign({ userId: String(req.user._id) }, process.env.JWT_SECRET)}`
            },
            cookies: {}
        };
        const res = response();
        let authenticated = false;
        await authMiddleware(authenticatedReq, res, () => { authenticated = true; });
        if (!authenticated) throw Object.assign(new Error('Synthetic fixture user failed authentication.'), {
            code: 'INTEGRATION_FIXTURE_AUTHENTICATION_FAILED'
        });
        let authorized = false;
        authorizeRoles(...roles)(authenticatedReq, res, () => { authorized = true; });
        if (!authorized) throw Object.assign(new Error('Synthetic fixture user failed role authorization.'), {
            code: 'INTEGRATION_FIXTURE_AUTHORIZATION_FAILED'
        });
        await handler(authenticatedReq, res);
        if (res.statusCode < 200 || res.statusCode >= 300) {
            throw Object.assign(new Error(`Fixture workflow step failed with HTTP ${res.statusCode}`), {
                code: 'INTEGRATION_FIXTURE_STEP_FAILED'
            });
        }
        return res.body;
    };

    await mongoose.connect(config.mongodbUri, {
        dbName: config.databaseName,
        autoCreate: false,
        autoIndex: false,
        serverSelectionTimeoutMS: 12000
    });
    assertIntegrationDatabase(mongoose.connection);

    try {
        const contracts = await verifyCollectionContracts(mongoose.connection.db);
        if (!contracts.ready) throw Object.assign(new Error('Integration collections or indexes are not ready.'), {
            code: 'INTEGRATION_INDEX_READINESS_FAILED'
        });

        const runId = `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;
        const [local, domain] = baseEmail.split('@');
        const customerEmail = `${local}.it-${runId}@${domain}`;
        const passwordHash = await bcrypt.hash(customerPassword, 12);
        const customer = await User.create({
            name: `Integration Customer ${runId}`,
            email: customerEmail,
            phone: `9${crypto.randomInt(100000000, 999999999)}`,
            password: passwordHash,
            role: 'customer',
            isActive: true
        });
        const admin = await User.create({
            name: `Integration Admin ${runId}`,
            email: `admin.${runId}@example.invalid`,
            phone: `8${crypto.randomInt(100000000, 999999999)}`,
            password: await bcrypt.hash(crypto.randomUUID(), 12),
            role: 'admin',
            isActive: true,
            isApproved: true
        });
        const product = await Product.create({
            productName: `Integration garment ${runId}`,
            pricing: { newPrice: 125, strikePrice: 150, discountPercentage: 16 },
            shortContent: ['synthetic integration fixture'],
            features: ['synthetic fabric'],
            availableSizes: ['M'],
            longDescription: 'Synthetic integration-only garment fixture.'
        });
        const measurement = await Measurement.create({
            userId: customer._id,
            profileName: `Synthetic ${runId}`,
            measurements: { height: 160, bust: 88, waist: 70, hip: 94, unit: 'cm' }
        });
        const customizationResult = await invokeAsUser(createCustomization, {
            user: { _id: customer._id },
            body: {
                productId: product._id,
                measurementId: measurement._id,
                customizationName: `Synthetic style ${runId}`,
                designOptions: { fabric: 'synthetic' }
            }
        }, ['customer']);
        const customization = customizationResult.customization;
        await invokeAsUser(addToCart, {
            user: { _id: customer._id },
            body: { productId: String(product._id), customizationId: String(customization._id), quantity: 1, selectedSize: 'M' }
        }, ['customer']);
        const orderResult = await invokeAsUser(placeOrder, {
            user: { _id: customer._id },
            headers: { 'idempotency-key': `fixture-${crypto.randomUUID()}` }
        }, ['customer']);
        const invokeAdminStatus = req => invokeAsUser(adminOrders.updateOrderStatus, req, ['admin']);
        let statusResult = await invokeAdminStatus({
            params: { id: String(orderResult.order._id) },
            user: { _id: admin._id },
            body: { status: 'Approved' }
        });
        statusResult = await invokeAdminStatus({
            params: { id: String(statusResult.order._id) },
            user: { _id: admin._id },
            body: { status: 'Awaiting_Payment' }
        });
        const storedOrder = await Order.findById(statusResult.order._id).lean();
        if (storedOrder?.status !== 'Awaiting_Payment'
            || String(storedOrder?.items?.[0]?.customizationId) !== String(customization._id)) {
            throw Object.assign(new Error('Synthetic checkout fixture did not preserve customization and approval state.'), {
                code: 'INTEGRATION_FIXTURE_INTEGRITY_FAILED'
            });
        }

        console.log(JSON.stringify({
            status: 'fixture-ready',
            database: config.databaseName,
            runId,
            customerEmail,
            customerId: String(customer._id),
            productId: String(product._id),
            customizationId: String(customization._id),
            orderId: String(storedOrder._id),
            orderStatus: storedOrder.status
        }));
    } finally {
        await mongoose.disconnect().catch(() => {});
    }
};

if (require.main === module) main().catch(error => {
    console.error(JSON.stringify({ status: 'fixture-failed', code: error?.code || null, errorClass: error?.name || 'Error' }));
    process.exitCode = 1;
});

module.exports = { main };
