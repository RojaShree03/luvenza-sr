'use strict';

const crypto = require('node:crypto');
const payments = require('../repositories/paymentRepository');
const webhookEvents = require('../repositories/paymentWebhookEventRepository');
const { processClaimedWebhookEvent } = require('../utils/paymentWebhookProcessing');
const razorpay = require('../services/razorpayService');

const CAPTURE_EVENTS = Object.freeze(['payment.captured', 'order.paid']);
const SUPPORTED_EVENTS = Object.freeze([...CAPTURE_EVENTS, 'payment.failed']);

const verifyWebhookSignature = (rawBody, signature, secret = process.env.RAZORPAY_WEBHOOK_SECRET) => {
    if (!secret) {
        const error = new Error('Razorpay webhook is not configured');
        error.code = 'RAZORPAY_WEBHOOK_NOT_CONFIGURED';
        throw error;
    }
    if (!Buffer.isBuffer(rawBody) || typeof signature !== 'string'
        || !/^[a-f0-9]{64}$/i.test(signature)) return false;
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest();
    const received = Buffer.from(signature, 'hex');
    return received.length === expected.length && crypto.timingSafeEqual(expected, received);
};

const createPaymentWebhookController = ({
    PaymentRepository = payments,
    WebhookRepository = webhookEvents,
    Provider = razorpay,
    processEvent = processClaimedWebhookEvent,
    clock = () => new Date(),
    webhookSecret = () => process.env.RAZORPAY_WEBHOOK_SECRET
} = {}) => async (req, res) => {
    try {
        const rawBody = req.body;
        if (!verifyWebhookSignature(rawBody, req.get('X-Razorpay-Signature'), webhookSecret())) {
            return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
        }

        let event;
        try {
            event = JSON.parse(rawBody.toString('utf8'));
        } catch {
            return res.status(400).json({ success: false, message: 'Invalid webhook payload' });
        }
        if (!SUPPORTED_EVENTS.includes(event?.event)) {
            return res.status(200).json({ success: true, received: true, processed: false });
        }

        const providerPayment = event.payload?.payment?.entity;
        if (typeof providerPayment?.id !== 'string'
            || typeof providerPayment.order_id !== 'string'
            || !Number.isSafeInteger(providerPayment.amount)
            || providerPayment.amount < 1
            || providerPayment.currency !== 'INR') {
            return res.status(400).json({ success: false, message: 'Webhook payment data is incomplete' });
        }
        const eventId = req.get('X-Razorpay-Event-Id') || event.id;
        if (typeof eventId !== 'string' || !eventId.trim()) {
            return res.status(400).json({ success: false, message: 'Webhook event ID is required' });
        }

        const payload = Object.fromEntries(Object.entries({
            paymentId: providerPayment.id,
            providerOrderId: providerPayment.order_id,
            amount: providerPayment.amount,
            currency: providerPayment.currency,
            status: providerPayment.status,
            errorCode: providerPayment.error_code,
            errorDescription: providerPayment.error_description
        }).filter(([, value]) => value !== undefined));
        await WebhookRepository.createVerifiedWebhookEvent({
            eventId: eventId.trim(),
            eventType: event.event,
            payload,
            signatureVerifiedAt: clock(),
            receivedAt: clock()
        });
        const claim = await WebhookRepository.claimWebhookEvent({ eventId: eventId.trim() });
        if (!claim) {
            return res.status(200).json({ success: true, received: true, duplicate: true });
        }

        const result = await processEvent({
            claim,
            applyBusinessEffects: async verifiedPayload => {
                let attempt = await PaymentRepository.findPaymentAttemptByProviderOrder(
                    verifiedPayload.providerOrderId
                );

                if (!attempt) {
                    const providerOrder = await Provider.fetchOrder(verifiedPayload.providerOrderId);
                    if (!providerOrder
                        || providerOrder.id !== verifiedPayload.providerOrderId
                        || providerOrder.amount !== verifiedPayload.amount
                        || providerOrder.currency !== verifiedPayload.currency) {
                        throw new Error('Provider order does not match the verified webhook');
                    }
                    attempt = await PaymentRepository.findPaymentAttemptByReceipt(providerOrder.receipt);
                    if (!attempt || attempt.amountMinor !== providerOrder.amount
                        || attempt.currency !== providerOrder.currency) {
                        throw new Error('Local payment attempt is not available for the webhook');
                    }
                    attempt = await PaymentRepository.associateProviderOrder({
                        paymentId: attempt._id,
                        razorpayOrderId: providerOrder.id
                    });
                    if (!attempt) throw new Error('Payment attempt could not be associated safely');
                }

                if (attempt.amountMinor !== verifiedPayload.amount
                    || attempt.currency !== verifiedPayload.currency) {
                    throw new Error('Webhook amount or currency does not match the payment attempt');
                }

                if (event.event === 'payment.failed') {
                    const failed = await PaymentRepository.recordProviderFailure({
                        providerOrderId: verifiedPayload.providerOrderId,
                        amount: verifiedPayload.amount,
                        currency: verifiedPayload.currency
                    });
                    if (!failed) throw new Error('Failed payment could not be matched to an active attempt');
                    return;
                }

                const currentPayment = await Provider.fetchPayment(verifiedPayload.paymentId);
                if (!currentPayment
                    || currentPayment.id !== verifiedPayload.paymentId
                    || currentPayment.order_id !== verifiedPayload.providerOrderId
                    || currentPayment.amount !== verifiedPayload.amount
                    || currentPayment.currency !== verifiedPayload.currency
                    || currentPayment.status !== 'captured') {
                    throw new Error('Provider does not confirm a captured payment');
                }
                const captured = await PaymentRepository.recordVerifiedCapture({
                    providerOrderId: verifiedPayload.providerOrderId,
                    paymentId: verifiedPayload.paymentId,
                    amount: verifiedPayload.amount,
                    currency: verifiedPayload.currency,
                    verifiedAt: clock()
                });
                if (!captured) throw new Error('Captured payment requires reconciliation');
            }
        });

        if (result.status === 'failed' || result.status === 'lease_lost') {
            return res.status(500).json({ success: false, message: 'Webhook processing will be retried' });
        }
        return res.status(200).json({ success: true, received: true, processed: true });
    } catch (error) {
        if (error.code === 'RAZORPAY_WEBHOOK_NOT_CONFIGURED') {
            return res.status(503).json({ success: false, message: 'Payment webhook is not configured' });
        }
        console.error('Razorpay webhook processing failed:', error.message);
        return res.status(500).json({ success: false, message: 'Unable to process payment webhook' });
    }
};

module.exports = {
    receiveRazorpayWebhook: createPaymentWebhookController(),
    createPaymentWebhookController,
    verifyWebhookSignature,
    CAPTURE_EVENTS,
    SUPPORTED_EVENTS
};
