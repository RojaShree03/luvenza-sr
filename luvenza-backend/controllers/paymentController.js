'use strict';

const mongoose = require('mongoose');
const { initiatePayment: initiatePaymentService } = require('../services/paymentInitiationService');
const payments = require('../repositories/paymentRepository');
const razorpay = require('../services/razorpayService');

const createPaymentController = (initiate = initiatePaymentService) => async (req, res) => {
    const body = req.body;
    if (body !== undefined
        && (body === null || typeof body !== 'object' || Array.isArray(body)
            || Object.keys(body).length > 0)) {
        return res.status(400).json({
            success: false,
            message: 'Payment initiation does not accept request body fields'
        });
    }

    const idempotencyKey = req.get?.('Idempotency-Key')
        ?? req.headers?.['idempotency-key'];
    try {
        const result = await initiate({
            orderId: req.params.orderId,
            customerId: req.user._id,
            idempotencyKey
        });
        return res.status(result.created ? 201 : 200).json({
            success: true,
            payment: result.checkout
        });
    } catch (error) {
        const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500;
        const message = statusCode >= 500
            ? 'Payment could not be initiated; retry with the same Idempotency-Key'
            : error.message;
        return res.status(statusCode).json({ success: false, message });
    }
};

const createPaymentVerificationController = ({
    PaymentRepository = payments,
    Provider = razorpay
} = {}) => async (req, res) => {
    try {
        const { orderId } = req.params;
        const {
            razorpay_order_id: razorpayOrderId,
            razorpay_payment_id: razorpayPaymentId,
            razorpay_signature: razorpaySignature
        } = req.body || {};

        if (!mongoose.isValidObjectId(orderId)) {
            return res.status(400).json({ success: false, message: 'Invalid order ID' });
        }
        if (![razorpayOrderId, razorpayPaymentId, razorpaySignature].every(value =>
            typeof value === 'string' && value.length > 0 && value.length <= 200)) {
            return res.status(400).json({ success: false, message: 'Razorpay payment details are required' });
        }

        const payment = await PaymentRepository.findPaymentAttemptByProviderOrder(razorpayOrderId);
        if (!payment
            || String(payment.orderId) !== String(orderId)
            || String(payment.customerId) !== String(req.user._id)) {
            return res.status(404).json({ success: false, message: 'Payment attempt not found' });
        }

        const signatureValid = Provider.verifyPaymentSignature({
            orderId: razorpayOrderId,
            paymentId: razorpayPaymentId,
            signature: razorpaySignature
        });
        if (!signatureValid) {
            return res.status(400).json({ success: false, message: 'Invalid payment signature' });
        }

        const providerPayment = await Provider.fetchPayment(razorpayPaymentId);
        if (!providerPayment
            || providerPayment.id !== razorpayPaymentId
            || providerPayment.order_id !== razorpayOrderId
            || providerPayment.amount !== payment.amountMinor
            || providerPayment.currency !== payment.currency) {
            return res.status(409).json({ success: false, message: 'Payment details do not match this order' });
        }
        if (providerPayment.status !== 'captured') {
            return res.status(409).json({ success: false, message: 'Payment has not been captured' });
        }

        const result = await PaymentRepository.recordVerifiedCapture({
            providerOrderId: razorpayOrderId,
            paymentId: razorpayPaymentId,
            amount: providerPayment.amount,
            currency: providerPayment.currency,
            verifiedAt: new Date()
        });
        if (!result) {
            return res.status(409).json({ success: false, message: 'Payment state changed; reconciliation is required' });
        }

        return res.status(200).json({
            success: true,
            message: result.orderStatus === 'Cancelled'
                ? 'Payment was captured for a cancelled order and requires reconciliation'
                : 'Payment verified successfully',
            payment: {
                status: 'captured',
                paymentId: razorpayPaymentId,
                orderId,
                orderStatus: result.orderStatus
            }
        });
    } catch (error) {
        const statusCode = error.code === 'RAZORPAY_NOT_CONFIGURED' ? 503 : 500;
        return res.status(statusCode).json({
            success: false,
            message: statusCode === 503 ? 'Payment service is not configured' : 'Unable to verify payment'
        });
    }
};

const initiatePayment = createPaymentController();
const verifyPayment = createPaymentVerificationController();

module.exports = {
    initiatePayment,
    verifyPayment,
    startPaymentAttempt: initiatePayment,
    createPaymentController,
    createPaymentVerificationController
};
