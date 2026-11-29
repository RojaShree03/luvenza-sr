const Payment = require('../models/payment');
const mongoose = require('mongoose');
const { canTransitionPaymentStatus } = require('../utils/paymentState');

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

const createPaymentRepository = (PaymentModel = Payment, clock = () => new Date()) => {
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

    return {
        async createPaymentAttempt(input) {
            return (await createPaymentAttemptWithResult(input)).payment;
        },
        createPaymentAttemptWithResult,
        transitionPaymentState,
        findActivePaymentAttempt: ({ orderId }) => findActiveForOrder(orderId),
        findPaymentAttemptById: ({ paymentId }) => PaymentModel.findOne({ _id: paymentId })
    };
};

module.exports = {
    ...createPaymentRepository(),
    __testOnly: { createPaymentRepository },
    MAX_ATTEMPT_ALLOCATION_RETRIES
};
