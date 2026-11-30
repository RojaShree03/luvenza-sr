const Payment = require('../models/payment');
const Order = require('../models/order');
const mongoose = require('mongoose');
const { canTransitionPaymentStatus } = require('../utils/paymentState');
const { normalizeOrderStatus, storedStatusValues } = require('../utils/orderStatus');

const MAX_ATTEMPT_ALLOCATION_RETRIES = 5;
const sameId = (left, right) => String(left?._id ?? left) === String(right?._id ?? right);
const activeKeyForOrder = orderId => String(orderId?._id ?? orderId);

const repositoryError = (message, code) => {
    const error = new Error(message);
    error.code = code;
    return error;
};

const assertSameAttemptRequest = (existing, requested) => {
    if (!sameId(existing.customerId, requested.customerId)
        || !sameId(existing.orderId, requested.orderId)
        || existing.idempotencyKey !== requested.idempotencyKey
        || existing.amountMinor !== requested.amountMinor
        || existing.currency !== requested.currency) {
        throw repositoryError(
            'Idempotency key was already used for a conflicting payment attempt',
            'PAYMENT_IDEMPOTENCY_CONFLICT'
        );
    }
    const validReservation = existing.status === 'failed'
        ? !existing.activeOrderKey
        : existing.activeOrderKey === activeKeyForOrder(requested.orderId);
    if (!validReservation) {
        throw repositoryError(
            'Existing payment attempt has no valid active Order reservation',
            'PAYMENT_RESERVATION_INTEGRITY_ERROR'
        );
    }
    return existing;
};

const isExactDuplicate = (error, fields) => error?.code === 11000
    && error.keyPattern
    && Object.keys(error.keyPattern).length === fields.length
    && fields.every(field => error.keyPattern[field] === 1);

const createPaymentRepository = (PaymentModel = Payment, clock = () => new Date(), OrderModel = Order) => {
    const findExistingForRequest = request => PaymentModel.findOne({
        customerId: request.customerId,
        orderId: request.orderId,
        idempotencyKey: request.idempotencyKey
    });

    const findActiveForOrder = orderId => PaymentModel.findOne({
        activeOrderKey: activeKeyForOrder(orderId)
    }).sort({ attemptNumber: -1 });

    const createPaymentAttemptWithResult = async ({
        orderId,
        customerId,
        idempotencyKey,
        amountMinor,
        currency = 'INR'
    }) => {
        const stableKey = typeof idempotencyKey === 'string' ? idempotencyKey.trim() : '';
        if (stableKey.length < 8 || stableKey.length > 128) {
            throw new TypeError('Idempotency key must contain 8 to 128 characters');
        }
        if (!mongoose.isValidObjectId(orderId) || !mongoose.isValidObjectId(customerId)) {
            throw new TypeError('Valid order and customer IDs are required');
        }
        if (!Number.isSafeInteger(amountMinor) || amountMinor < 1) {
            throw new TypeError('amountMinor must be a positive safe integer');
        }
        if (currency !== 'INR') {
            throw new TypeError('Only INR payment attempts are supported');
        }

        const request = {
            orderId,
            customerId,
            idempotencyKey: stableKey,
            amountMinor,
            currency
        };

        const existing = await findExistingForRequest(request);
        if (existing) return { payment: assertSameAttemptRequest(existing, request), created: false };

        const active = await findActiveForOrder(orderId);
        if (active) {
            throw repositoryError(
                'An unresolved payment session already exists for this Order',
                'ACTIVE_PAYMENT_SESSION'
            );
        }

        for (let retry = 0; retry < MAX_ATTEMPT_ALLOCATION_RETRIES; retry++) {
            const latest = await PaymentModel.findOne({ orderId })
                .sort({ attemptNumber: -1 })
                .select('attemptNumber')
                .lean();
            const attemptNumber = (latest?.attemptNumber || 0) + 1;
            if (!Number.isSafeInteger(attemptNumber) || attemptNumber < 1) {
                throw repositoryError('Payment attempt number allocation failed', 'ATTEMPT_ALLOCATION_FAILED');
            }

            const attempt = new PaymentModel({
                ...request,
                attemptNumber,
                activeOrderKey: activeKeyForOrder(orderId),
                status: 'creating'
            });
            try {
                await attempt.save();
                return { payment: attempt, created: true };
            } catch (error) {
                if (error?.code !== 11000) throw error;

                const racedIdempotentAttempt = await findExistingForRequest(request);
                if (racedIdempotentAttempt) {
                    return {
                        payment: assertSameAttemptRequest(racedIdempotentAttempt, request),
                        created: false
                    };
                }

                const racedActiveAttempt = await findActiveForOrder(orderId);
                if (racedActiveAttempt) {
                    throw repositoryError(
                        'An unresolved payment session already exists for this Order',
                        'ACTIVE_PAYMENT_SESSION'
                    );
                }

                if (isExactDuplicate(error, ['orderId', 'attemptNumber'])) continue;
                throw error;
            }
        }

        throw repositoryError(
            'Could not safely allocate a payment attempt; retry the same request',
            'ATTEMPT_ALLOCATION_CONFLICT'
        );
    };

    const transitionPaymentState = async ({
        paymentId,
        nextStatus,
        razorpayOrderId,
        razorpayPaymentId
    }) => {
        const current = await PaymentModel.findOne({ _id: paymentId })
            .select('status __v')
            .lean();
        if (!current) return null;
        if (!canTransitionPaymentStatus(current.status, nextStatus)) {
            throw new Error(`Invalid payment status transition: ${current.status} -> ${nextStatus}`);
        }

        const fields = { status: nextStatus };
        const update = { $set: fields };
        if (nextStatus === 'captured') fields.capturedAt = clock();
        if (nextStatus === 'failed') {
            fields.failedAt = clock();
            update.$unset = { activeOrderKey: 1 };
        }
        if (razorpayOrderId !== undefined) fields.razorpayOrderId = razorpayOrderId;
        if (razorpayPaymentId !== undefined) fields.razorpayPaymentId = razorpayPaymentId;

        return PaymentModel.findOneAndUpdate({
            _id: paymentId,
            status: current.status,
            __v: current.__v
        }, update, { new: true, runValidators: true });
    };

    const findPaymentAttemptByProviderOrder = razorpayOrderId =>
        PaymentModel.findOne({ razorpayOrderId });

    const findPaymentAttemptByReceipt = receipt => {
        const match = typeof receipt === 'string' && receipt.match(/^lv([a-f\d]{24})$/i);
        return match ? PaymentModel.findOne({ _id: match[1] }) : null;
    };

    const associateProviderOrder = async ({ paymentId, razorpayOrderId }) => {
        const current = await PaymentModel.findOne({ _id: paymentId });
        if (!current) return null;
        if (current.razorpayOrderId) {
            return current.razorpayOrderId === razorpayOrderId ? current : null;
        }
        if (current.status !== 'creating') return null;
        return transitionPaymentState({ paymentId, nextStatus: 'created', razorpayOrderId });
    };

    const writeOrderCapture = async payment => {
        const fields = {
            'payment.status': 'paid',
            'payment.razorpayOrderId': payment.razorpayOrderId,
            'payment.razorpayPaymentId': payment.razorpayPaymentId,
            'payment.verifiedAt': payment.capturedAt || clock(),
            'payment.currency': payment.currency
        };
        const order = await OrderModel.findById(payment.orderId)
            .select('status payment.razorpayOrderId payment.razorpayPaymentId')
            .lean();
        if (!order) return null;

        const status = normalizeOrderStatus(order.status);
        const sameProviderPayment = [
            { 'payment.razorpayPaymentId': payment.razorpayPaymentId },
            { 'payment.razorpayPaymentId': { $exists: false } }
        ];
        if (status === 'Cancelled') {
            const cancelledValues = storedStatusValues('Cancelled');
            await OrderModel.findOneAndUpdate({
                _id: payment.orderId,
                status: { $in: cancelledValues },
                $and: [
                    { $or: [
                        { 'payment.razorpayOrderId': payment.razorpayOrderId },
                        { 'payment.razorpayOrderId': { $exists: false } }
                    ] },
                    { $or: sameProviderPayment }
                ]
            }, { $set: fields }, { new: true, runValidators: true });
            const latest = await OrderModel.findById(payment.orderId).select('status payment.razorpayOrderId payment.razorpayPaymentId').lean();
            if (normalizeOrderStatus(latest?.status) !== 'Cancelled'
                || latest?.payment?.razorpayOrderId !== payment.razorpayOrderId
                || latest?.payment?.razorpayPaymentId !== payment.razorpayPaymentId) return null;
            return { orderStatus: 'Cancelled' };
        }

        if (status === 'Paid') {
            if (order.payment?.razorpayOrderId !== payment.razorpayOrderId
                || order.payment?.razorpayPaymentId !== payment.razorpayPaymentId) return null;
            return { orderStatus: 'Paid' };
        }
        if (status !== 'Awaiting_Payment') return null;

        const updated = await OrderModel.findOneAndUpdate({
            _id: payment.orderId,
            status: { $in: storedStatusValues('Awaiting_Payment') },
            $and: [
                { $or: [
                    { 'payment.razorpayOrderId': payment.razorpayOrderId },
                    { 'payment.razorpayOrderId': { $exists: false } }
                ] },
                { $or: sameProviderPayment }
            ]
        }, { $set: { ...fields, status: 'Paid' } }, { new: true, runValidators: true });
        if (updated) return { orderStatus: 'Paid' };

        const latest = await OrderModel.findById(payment.orderId)
            .select('status payment.razorpayOrderId payment.razorpayPaymentId')
            .lean();
        const latestStatus = normalizeOrderStatus(latest?.status);
        if (latestStatus === 'Paid' || latestStatus === 'Cancelled') {
            if (latest?.payment?.razorpayOrderId === payment.razorpayOrderId
                && latest?.payment?.razorpayPaymentId === payment.razorpayPaymentId) {
                return { orderStatus: latestStatus };
            }
        }
        return null;
    };

    const recordVerifiedCapture = async ({
        providerOrderId,
        paymentId,
        amount,
        currency,
        verifiedAt = clock()
    }) => {
        let payment = await findPaymentAttemptByProviderOrder(providerOrderId);
        if (!payment || payment.amountMinor !== amount || payment.currency !== currency) return null;
        if (payment.razorpayPaymentId && payment.razorpayPaymentId !== paymentId) return null;
        if (payment.status === 'failed') return null;

        if (payment.status !== 'captured') {
            payment = await transitionPaymentState({
                paymentId: payment._id,
                nextStatus: 'captured',
                razorpayPaymentId: paymentId
            });
            if (!payment) {
                payment = await findPaymentAttemptByProviderOrder(providerOrderId);
                if (payment?.status !== 'captured' || payment.razorpayPaymentId !== paymentId) return null;
            }
        }

        const orderResult = await writeOrderCapture({
            ...(payment.toObject ? payment.toObject() : payment),
            razorpayPaymentId: paymentId,
            verifiedAt
        });
        if (!orderResult) return null;
        return { payment, orderStatus: orderResult.orderStatus };
    };

    // A payment.failed webhook describes one provider payment attempt, not
    // necessarily a terminal Razorpay Order. Keep the local session open so
    // the customer can retry against the same provider Order.
    const recordProviderFailure = async ({ providerOrderId, amount, currency }) => {
        const payment = await findPaymentAttemptByProviderOrder(providerOrderId);
        if (!payment || payment.amountMinor !== amount || payment.currency !== currency) return null;
        if (payment.status === 'captured') return payment;
        return payment;
    };

    const cancelIfNoActivePayment = async orderId => {
        if (!mongoose.isValidObjectId(orderId)) return null;
        const active = await findActiveForOrder(orderId);
        if (active) return null;
        const cancellableStatuses = [
            ...storedStatusValues('Pending'),
            ...storedStatusValues('Awaiting_Approval'),
            ...storedStatusValues('Approved'),
            ...storedStatusValues('Awaiting_Payment'),
            ...storedStatusValues('Paid'),
            ...storedStatusValues('In_Production'),
            ...storedStatusValues('Quality_Check'),
            ...storedStatusValues('Ready_For_Dispatch'),
            ...storedStatusValues('Shipped'),
            ...storedStatusValues('Out_For_Delivery')
        ];
        return OrderModel.findOneAndUpdate({
            _id: orderId,
            status: { $in: cancellableStatuses }
        }, { $set: { status: 'Cancelled' } }, { new: true, runValidators: true });
    };

    return {
        async createPaymentAttempt(input) {
            return (await createPaymentAttemptWithResult(input)).payment;
        },
        createPaymentAttemptWithResult,
        transitionPaymentState,
        findPaymentAttemptByProviderOrder,
        findPaymentAttemptByReceipt,
        associateProviderOrder,
        recordVerifiedCapture,
        recordProviderFailure,
        cancelIfNoActivePayment,
        findActivePaymentAttempt: ({ orderId }) => findActiveForOrder(orderId),
        findPaymentAttemptById: ({ paymentId }) => PaymentModel.findOne({ _id: paymentId }),
        findRecentPaymentAttempts: async ({ limit = 50 } = {}) => {
            const pageSize = Number.isInteger(limit) ? Math.max(1, Math.min(limit, 200)) : 50;
            return PaymentModel.find({})
                .select('orderId customerId status amountMinor currency attemptNumber createdAt updatedAt')
                .sort({ createdAt: -1 })
                .limit(pageSize)
                .lean();
        }
    };
};

module.exports = {
    ...createPaymentRepository(),
    __testOnly: { createPaymentRepository },
    MAX_ATTEMPT_ALLOCATION_RETRIES
};
