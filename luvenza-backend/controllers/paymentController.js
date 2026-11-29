const { initiatePayment } = require('../services/paymentInitiationService');

const createPaymentController = (initiate = initiatePayment) => async (req, res) => {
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

module.exports = {
    startPaymentAttempt: createPaymentController(),
    createPaymentController
};
