'use strict';

const paymentRepository = require('../repositories/paymentRepository');

exports.getRecentPayments = async (req, res) => {
    const requestedLimit = req.query?.limit === undefined ? 50 : Number(req.query.limit);
    if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 200) {
        return res.status(400).json({ message: 'limit must be a whole number from 1 to 200' });
    }
    try {
        const payments = await paymentRepository.findRecentPaymentAttempts({ limit: requestedLimit });
        return res.status(200).json({ count: payments.length, payments });
    } catch (_error) {
        return res.status(500).json({ message: 'Failed to fetch payment activity' });
    }
};
