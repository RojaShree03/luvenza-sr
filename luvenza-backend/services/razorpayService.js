const Razorpay = require('razorpay');
const crypto = require('node:crypto');

const DEFAULT_PROVIDER_TIMEOUT_MS = 12_000;

const createRazorpayService = ({
    client,
    env = process.env,
    timeoutMs = DEFAULT_PROVIDER_TIMEOUT_MS
} = {}) => {
    let instance = client;

    const getClient = () => {
        if (!instance) {
            if (!env.RAZORPAY_KEY_ID?.trim() || !env.RAZORPAY_KEY_SECRET?.trim()) {
                throw new Error('Razorpay credentials are not configured');
            }
            instance = new Razorpay({
                key_id: env.RAZORPAY_KEY_ID.trim(),
                key_secret: env.RAZORPAY_KEY_SECRET.trim()
            });
        }
        // SDK 2.9.x exposes its Axios client at api.rq. Keep the timeout
        // bounded; a timeout is always treated as an ambiguous outcome.
        if (instance.api?.rq?.defaults) instance.api.rq.defaults.timeout = timeoutMs;
        return instance;
    };

    return {
        createOrder: ({ amount, currency, receipt }) => getClient().orders.create({
            amount,
            currency,
            receipt,
            partial_payment: false
        }),
        findOrdersByReceipt: async receipt => {
            const result = await getClient().orders.all({ receipt, count: 100 });
            if (!result || !Array.isArray(result.items)) {
                throw new Error('Razorpay order reconciliation returned an invalid result');
            }
            return result.items;
        },
        fetchOrder: orderId => getClient().orders.fetch(orderId),
        fetchPayment: paymentId => getClient().payments.fetch(paymentId),
        verifyPaymentSignature: ({ orderId, paymentId, signature }) => {
            const secret = env.RAZORPAY_KEY_SECRET?.trim();
            if (!secret) {
                const error = new Error('Razorpay credentials are not configured');
                error.code = 'RAZORPAY_NOT_CONFIGURED';
                throw error;
            }
            if (typeof orderId !== 'string' || typeof paymentId !== 'string'
                || typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false;
            const expected = crypto.createHmac('sha256', secret)
                .update(`${orderId}|${paymentId}`).digest();
            const supplied = Buffer.from(signature, 'hex');
            return supplied.length === expected.length
                && crypto.timingSafeEqual(expected, supplied);
        }
    };
};

const defaultService = createRazorpayService();

module.exports = {
    DEFAULT_PROVIDER_TIMEOUT_MS,
    createRazorpayService,
    createOrder: input => defaultService.createOrder(input),
    findOrdersByReceipt: receipt => defaultService.findOrdersByReceipt(receipt),
    fetchOrder: orderId => defaultService.fetchOrder(orderId),
    fetchPayment: paymentId => defaultService.fetchPayment(paymentId),
    verifyPaymentSignature: input => defaultService.verifyPaymentSignature(input)
};
