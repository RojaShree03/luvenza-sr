'use strict';

const crypto = require('node:crypto');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const express = require('express');
const { prepareIntegrationProcess } = require('../config/integrationBootstrap');
const { assertIntegrationDatabase } = require('../config/integrationConfig');
const { verifyCollectionContracts } = require('../config/integrationDatabaseContracts');
const { verifyCheckoutIndex } = require('../config/checkoutIndexReadiness');
const { verifyPaymentIndexReadiness } = require('../repositories/paymentIndexReadinessRepository');
const { createPaymentInitiationService } = require('../services/paymentInitiationService');
const { createPaymentVerificationController } = require('../controllers/paymentController');
const authMiddleware = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const htmlEscape = value => String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const scriptJson = value => JSON.stringify(value).replaceAll('<', '\\u003c');

const main = async () => {
    const { config } = prepareIntegrationProcess({ requireRazorpayCredentials: true });
    const orderId = process.argv[2];
    if (!mongoose.isValidObjectId(orderId)) {
        throw Object.assign(new Error('Pass the fresh synthetic integration Order ID.'), {
            code: 'INTEGRATION_ORDER_ID_REQUIRED'
        });
    }
    if (typeof process.env.JWT_SECRET !== 'string' || process.env.JWT_SECRET.length < 16) {
        throw Object.assign(new Error('Integration JWT secret is invalid.'), {
            code: 'INTEGRATION_JWT_SECRET_INVALID'
        });
    }

    require('../config/integrationConfig').configureMongooseForIntegration(mongoose);
    const Order = require('../models/order');
    const paymentRepository = require('../repositories/paymentRepository');
    const { verifyPaymentIndexes } = require('../config/paymentIndexReadiness');

    await mongoose.connect(config.mongodbUri, {
        dbName: config.databaseName,
        autoCreate: false,
        autoIndex: false,
        serverSelectionTimeoutMS: 12000
    });
    assertIntegrationDatabase(mongoose.connection);
    let server;
    try {
        const contracts = await verifyCollectionContracts(mongoose.connection.db);
        if (!contracts.ready
            || !(await verifyCheckoutIndex(Order.collection))
            || !(await verifyPaymentIndexReadiness())) {
            throw Object.assign(new Error('Integration database readiness checks failed.'), {
                code: 'INTEGRATION_INDEX_READINESS_FAILED'
            });
        }

        const order = await Order.findOne({ _id: orderId, status: 'Awaiting_Payment' });
        if (!order) throw Object.assign(new Error('Synthetic Order is absent or not eligible for payment.'), {
            code: 'INTEGRATION_ORDER_NOT_PAYABLE'
        });
        const customer = String(order.customerId);
        const idempotencyKey = `manual-${String(order._id)}`;
        const initiation = createPaymentInitiationService({ env: process.env });
        const result = await initiation.initiatePayment({
            orderId: String(order._id),
            customerId: customer,
            idempotencyKey
        });
        const storedPayment = await paymentRepository.findPaymentAttemptById({
            paymentId: result.payment._id
        });
        if (!storedPayment
            || storedPayment.status !== 'created'
            || storedPayment.razorpayOrderId !== result.checkout.razorpayOrderId) {
            throw Object.assign(new Error('Test Mode Order was not safely associated with its local Payment.'), {
                code: 'INTEGRATION_PROVIDER_ORDER_ASSOCIATION_FAILED'
            });
        }

        const app = express();
        app.disable('x-powered-by');
        app.use(express.json({ limit: '8kb', type: 'application/json' }));
        const verification = createPaymentVerificationController();
        app.get('/', (_req, res) => {
            const data = {
                key: result.checkout.keyId,
                localOrderId: String(order._id),
                orderId: result.checkout.razorpayOrderId,
                amount: result.checkout.amount,
                currency: result.checkout.currency,
                jwt: jwt.sign({ userId: customer }, process.env.JWT_SECRET, { expiresIn: '30m' })
            };
            const safeData = scriptJson(data);
            res.type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LUVENZA Test Checkout</title>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<style>body{font:16px system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1rem;color:#222}button{padding:.8rem 1.2rem;background:#171717;color:white;border:0;border-radius:4px}#result{white-space:pre-wrap;margin-top:1rem}</style></head>
<body><h1>LUVENZA Test Mode checkout</h1><p>Amount: ₹${htmlEscape((data.amount / 100).toFixed(2))} ${htmlEscape(data.currency)}</p><p>Use a Razorpay Test Mode payment method only.</p><button id="pay">Open secure checkout</button><div id="result" role="status"></div>
<script>
const data=${safeData};
const result=document.getElementById('result');
document.getElementById('pay').addEventListener('click',()=>{
  const checkout=new Razorpay({key:data.key,order_id:data.orderId,amount:data.amount,currency:data.currency,name:'LUVENZA Integration Test',description:'Synthetic integration checkout',handler:async response=>{
    result.textContent='Verifying payment with LUVENZA backend…';
    try{
      const verified=await fetch('/verify/'+encodeURIComponent(data.localOrderId),{method:'POST',headers:{'content-type':'application/json','authorization':'Bearer '+data.jwt},body:JSON.stringify(response)});
      const body=await verified.json();
      if(verified.ok&&body.success){result.textContent='Payment captured and verified. Order status: '+body.payment.orderStatus;await fetch('/__integration/finalize',{method:'POST',headers:{'authorization':'Bearer '+data.jwt}});}else{result.textContent=body.message||'Backend verification failed. Keep this page open and contact the project owner.';}
    }catch(_){result.textContent='Backend verification could not be reached. Keep this page open and contact the project owner.';}
  }});
  checkout.open();
});
</script></body></html>`);
        });
        app.post('/verify/:orderId', authMiddleware, authorizeRoles('customer'), verification);
        server = await new Promise((resolve, reject) => {
            const listener = app.listen(0, '127.0.0.1');
            listener.once('listening', () => resolve(listener));
            listener.once('error', reject);
        });

        const address = server.address();
        console.log(JSON.stringify({
            status: 'manual-test-checkout-ready',
            database: config.databaseName,
            url: `http://127.0.0.1:${address.port}/`,
            amount: result.checkout.amount,
            currency: result.checkout.currency,
            note: 'Loopback only. Complete Test Mode payment; backend verification runs from the Checkout callback.'
        }));

        await new Promise(resolve => {
            server.once('close', resolve);
            process.once('SIGINT', () => server.close());
            process.once('SIGTERM', () => server.close());
            // Close after an authenticated backend verification succeeds.
            app.post('/__integration/finalize', authMiddleware, authorizeRoles('customer'), async (_req, res) => {
                const latestOrder = await Order.findById(order._id).select('status').lean();
                if (latestOrder?.status === 'Paid') {
                    res.status(204).end();
                    server.close();
                } else {
                    res.status(409).end();
                }
            });
        });
        const finalPayment = await paymentRepository.findPaymentAttemptById({
            paymentId: storedPayment._id
        });
        const finalOrder = await Order.findById(order._id).select('status').lean();
        if (finalPayment?.status === 'captured' && finalOrder?.status === 'Paid') {
            console.log(JSON.stringify({
                status: 'test-mode-payment-verified',
                database: config.databaseName,
                amountMinor: finalPayment.amountMinor,
                currency: finalPayment.currency,
                localPaymentStatus: finalPayment.status,
                localOrderStatus: finalOrder.status
            }));
        } else {
            console.log(JSON.stringify({
                status: 'checkout-server-closed-before-verified-capture',
                localPaymentStatus: finalPayment?.status || null,
                localOrderStatus: finalOrder?.status || null
            }));
            process.exitCode = 1;
        }
    } finally {
        if (server?.listening) await new Promise(resolve => server.close(resolve));
        await mongoose.disconnect().catch(() => {});
    }
};

if (require.main === module) main().catch(error => {
    console.error(JSON.stringify({ status: 'manual-checkout-failed', code: error?.code || null, errorClass: error?.name || 'Error' }));
    process.exitCode = 1;
});

module.exports = { main };
