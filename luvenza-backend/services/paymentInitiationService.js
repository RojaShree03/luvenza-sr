const { createHash } = require('node:crypto');
const mongoose = require('mongoose');
const Order = require('../models/order');
const paymentRepository = require('../repositories/paymentRepository');
const razorpayService = require('./razorpayService');
const { normalizeOrderStatus } = require('../utils/orderStatus');

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._~-]{16,128}$/;
const INR_MINIMUM_PAISE = 100;
const MAX_PROVIDER_CREATE_RETRIES = 1;

const paymentError = (statusCode, code, message) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    error.code = code;
    error.isPaymentInitiationError = true;
    return error;
};

const toRupeesInPaise = amount => {
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return null;
    const match = amount.toString().toLowerCase()
        .match(/^(\d+)(?:\.(\d*))?(?:e([+-]?\d+))?$/);
    if (!match) return null;

    const digits = BigInt(`${match[1]}${match[2] || ''}`);
    const scale = (match[2] || '').length - Number(match[3] || 0);
    let paise;
    if (scale <= 2) {
        paise = digits * (10n ** BigInt(2 - scale));
    } else {
        const divisor = 10n ** BigInt(scale - 2);
        if (digits % divisor !== 0n) return null;
        paise = digits / divisor;
    }
    if (paise <= 0n || paise > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    return Number(paise);
};

const scopedIdempotencyKey = (customerId, orderId, clientKey) => createHash('sha256')
    .update(`${customerId}:${orderId}:${clientKey}`)
    .digest('hex');

const providerErrorText = error => [
    error?.error?.description,
    error?.error?.reason,
    error?.message
].filter(value => typeof value === 'string').join(' ').toLowerCase();

const isDuplicateReceiptError = error => /receipt.{0,80}(already|duplicate|unique)|same receipt/i
    .test(providerErrorText(error));

const providerStatus = error => Number(error?.statusCode ?? error?.response?.status ?? 0);

const validateProviderOrder = (providerOrder, payment, receipt, allowAttempted) => {
    if (!providerOrder || typeof providerOrder !== 'object'
        || typeof providerOrder.id !== 'string'
        || !/^order_[A-Za-z0-9]+$/.test(providerOrder.id)
        || providerOrder.receipt !== receipt
        || providerOrder.amount !== payment.amountMinor
        || providerOrder.currency !== 'INR'
        || !['created', ...(allowAttempted ? ['attempted'] : [])].includes(providerOrder.status)) {
        return false;
    }
    return true;
};

const createPaymentInitiationService = ({
    OrderModel = Order,
    PaymentRepository = paymentRepository,
    Provider = razorpayService,
    env = process.env
} = {}) => {
    const markNeedsReview = async payment => {
        if (!payment || !['creating', 'created', 'authorized'].includes(payment.status)) return;
        try {
            await PaymentRepository.transitionPaymentState({
                paymentId: payment._id,
                nextStatus: 'needs_review'
            });
        } catch (_error) {
            // Preserve the original integrity failure; the unresolved reservation remains held.
        }
    };

    const loadOwnedEligibleOrder = async (orderId, customerId) => {
        if (!mongoose.isValidObjectId(orderId)) {
            throw paymentError(400, 'INVALID_ORDER_ID', 'Invalid Order ID');
        }
        const order = await OrderModel.findOne({ _id: orderId, customerId });
        if (!order) throw paymentError(404, 'ORDER_NOT_FOUND', 'Order not found');
        if (normalizeOrderStatus(order.status) !== 'Awaiting_Payment') {
            throw paymentError(409, 'ORDER_NOT_PAYABLE', 'Order is not eligible for payment');
        }
        return order;
    };

    const amountFromOrder = order => {
        const amountMinor = toRupeesInPaise(order.totalAmount);
        const configuredLimit = Number(env.RAZORPAY_MAX_AMOUNT_PAISE);
        if (!Number.isSafeInteger(amountMinor)
            || amountMinor < INR_MINIMUM_PAISE
            || !Number.isSafeInteger(configuredLimit)
            || configuredLimit < INR_MINIMUM_PAISE
            || amountMinor > configuredLimit) {
            throw paymentError(409, 'INVALID_ORDER_AMOUNT', 'Order amount is not eligible for payment');
        }
        return amountMinor;
    };

    const receiptFor = payment => `lv${String(payment._id)}`;

    const findProviderOrder = async (payment, receipt) => {
        const orders = await Provider.findOrdersByReceipt(receipt);
        if (!Array.isArray(orders)) {
            throw paymentError(503, 'PROVIDER_UNAVAILABLE', 'Payment provider could not be reached');
        }
        const matching = orders.filter(order => order?.receipt === receipt);
        if (matching.length > 1) {
            await markNeedsReview(payment);
            throw paymentError(409, 'PROVIDER_RECONCILIATION_CONFLICT', 'Payment session requires reconciliation');
        }
        return matching[0] || null;
    };

    const associateProviderOrder = async (payment, order) => {
        if (payment.status === 'created') {
            if (payment.razorpayOrderId !== order.id) {
                await markNeedsReview(payment);
                throw paymentError(409, 'PROVIDER_ORDER_CONFLICT', 'Payment session requires reconciliation');
            }
            return payment;
        }
        if (payment.status !== 'creating') {
            throw paymentError(409, 'PAYMENT_SESSION_NOT_CREATABLE', 'Payment session requires reconciliation');
        }

        let updated;
        try {
            updated = await PaymentRepository.transitionPaymentState({
                paymentId: payment._id,
                nextStatus: 'created',
                razorpayOrderId: order.id
            });
        } catch (error) {
            await markNeedsReview(payment);
            throw paymentError(409, 'PROVIDER_ORDER_CONFLICT', 'Payment session requires reconciliation');
        }
        if (updated) return updated;

        const raced = await PaymentRepository.findPaymentAttemptById({ paymentId: payment._id });
        if (raced?.status === 'created' && raced.razorpayOrderId === order.id) return raced;
        await markNeedsReview(raced || payment);
        throw paymentError(409, 'PAYMENT_SESSION_CONFLICT', 'Payment session requires reconciliation');
    };

    const reconcile = async (payment, { allowAttempted = true } = {}) => {
        const receipt = receiptFor(payment);
        let providerOrder;
        try {
            providerOrder = await findProviderOrder(payment, receipt);
        } catch (error) {
            if (error.isPaymentInitiationError) throw error;
            throw paymentError(503, 'PROVIDER_UNAVAILABLE', 'Payment provider could not be reached');
        }
        if (!providerOrder) return null;
        if (!validateProviderOrder(providerOrder, payment, receipt, allowAttempted)) {
            await markNeedsReview(payment);
            throw paymentError(409, 'PROVIDER_RESPONSE_MISMATCH', 'Payment session requires reconciliation');
        }
        if (providerOrder.status === 'paid') {
            await markNeedsReview(payment);
            throw paymentError(409, 'PAYMENT_RECONCILIATION_REQUIRED', 'Payment status requires server verification');
        }
        return associateProviderOrder(payment, providerOrder);
    };

    const createOrRecoverProviderOrder = async payment => {
        const receipt = receiptFor(payment);
        const existing = await reconcile(payment);
        if (existing) return existing;

        for (let retry = 0; retry <= MAX_PROVIDER_CREATE_RETRIES; retry++) {
            try {
                const providerOrder = await Provider.createOrder({
                    amount: payment.amountMinor,
                    currency: 'INR',
                    receipt
                });
                if (!validateProviderOrder(providerOrder, payment, receipt, false)) {
                    await markNeedsReview(payment);
                    throw paymentError(409, 'PROVIDER_RESPONSE_MISMATCH', 'Payment session requires reconciliation');
                }
                return associateProviderOrder(payment, providerOrder);
            } catch (error) {
                if (error.isPaymentInitiationError) throw error;

                const status = providerStatus(error);
                const duplicateReceipt = isDuplicateReceiptError(error);
                const definitiveRejection = status >= 400 && status < 500
                    && status !== 409 && status !== 429 && !duplicateReceipt;
                if (definitiveRejection) {
                    try {
                        await PaymentRepository.transitionPaymentState({
                            paymentId: payment._id,
                            nextStatus: 'failed'
                        });
                    } catch (_transitionError) {
                        // Keep the reservation if the provider outcome cannot be safely recorded.
                    }
                    throw paymentError(502, 'PROVIDER_REJECTED', 'Payment provider rejected the request');
                }

                let recovered;
                try {
                    recovered = await reconcile(payment);
                } catch (reconcileError) {
                    if (reconcileError.code === 'PROVIDER_RESPONSE_MISMATCH'
                        || reconcileError.code === 'PROVIDER_RECONCILIATION_CONFLICT'
                        || reconcileError.code === 'PAYMENT_RECONCILIATION_REQUIRED') {
                        throw reconcileError;
                    }
                    throw paymentError(503, 'PROVIDER_UNAVAILABLE', 'Payment outcome is being reconciled; retry with the same Idempotency-Key');
                }
                if (recovered) return recovered;
                if (duplicateReceipt || retry === MAX_PROVIDER_CREATE_RETRIES) {
                    throw paymentError(503, 'PROVIDER_OUTCOME_UNKNOWN', 'Payment outcome is being reconciled; retry with the same Idempotency-Key');
                }
                // Receipt uniqueness makes a repeat of this exact provider request
                // safe: it either creates the still-missing Order or is rejected as
                // a duplicate, after which receipt reconciliation finds the original.
            }
        }
        throw paymentError(503, 'PROVIDER_OUTCOME_UNKNOWN', 'Payment outcome is being reconciled; retry with the same Idempotency-Key');
    };

    const initiatePayment = async ({ orderId, customerId, idempotencyKey }) => {
        if (typeof idempotencyKey !== 'string'
            || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)
            || idempotencyKey.trim() !== idempotencyKey) {
            throw paymentError(400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency-Key is invalid');
        }
        const order = await loadOwnedEligibleOrder(orderId, customerId);
        const amountMinor = amountFromOrder(order);
        const localKey = scopedIdempotencyKey(customerId, order._id, idempotencyKey);

        let reservation;
        try {
            reservation = await PaymentRepository.createPaymentAttemptWithResult({
                orderId: order._id,
                customerId,
                idempotencyKey: localKey,
                amountMinor,
                currency: 'INR'
            });
        } catch (error) {
            if (['ACTIVE_PAYMENT_SESSION', 'PAYMENT_IDEMPOTENCY_CONFLICT',
                'ATTEMPT_ALLOCATION_CONFLICT', 'ATTEMPT_ALLOCATION_FAILED',
                'PAYMENT_RESERVATION_INTEGRITY_ERROR'].includes(error.code)) {
                throw paymentError(409, error.code, error.message);
            }
            throw error;
        }

        let payment = reservation.payment;
        if (payment.status === 'failed') {
            throw paymentError(409, 'PAYMENT_ATTEMPT_FAILED', 'This payment attempt failed; start a new attempt');
        }
        if (payment.status === 'captured' || payment.status === 'authorized') {
            throw paymentError(409, 'PAYMENT_RECONCILIATION_REQUIRED', 'Payment status requires server verification');
        }
        if (payment.status === 'needs_review') {
            throw paymentError(409, 'PAYMENT_RECONCILIATION_REQUIRED', 'Payment session requires reconciliation');
        }
        if (!['creating', 'created'].includes(payment.status)) {
            throw paymentError(409, 'PAYMENT_SESSION_NOT_AVAILABLE', 'Payment session is not available');
        }

        payment = await createOrRecoverProviderOrder(payment);

        // Admin cancellation may race provider creation. Persist the provider ID
        // for later verified capture reconciliation, but never return a usable
        // checkout session once the Order is no longer payable.
        await loadOwnedEligibleOrder(order._id, customerId);
        return {
            payment,
            created: reservation.created,
            checkout: {
                paymentId: String(payment._id),
                razorpayOrderId: payment.razorpayOrderId,
                amount: payment.amountMinor,
                currency: payment.currency,
                keyId: env.RAZORPAY_KEY_ID?.trim()
            }
        };
    };

    return { initiatePayment };
};

const defaultService = createPaymentInitiationService();

module.exports = {
    IDEMPOTENCY_KEY_PATTERN,
    INR_MINIMUM_PAISE,
    toRupeesInPaise,
    scopedIdempotencyKey,
    createPaymentInitiationService,
    initiatePayment: input => defaultService.initiatePayment(input)
};
