'use strict';

// Index contracts are declarative. Startup only inspects MongoDB metadata;
// production index creation belongs to the approved deployment process.
const PAYMENT_REQUIRED_INDEXES = Object.freeze([
    { name: 'uniq_payment_attempt_number', key: { orderId: 1, attemptNumber: 1 }, unique: true },
    { name: 'uniq_payment_idempotency_key', key: { customerId: 1, orderId: 1, idempotencyKey: 1 }, unique: true },
    {
        name: 'uniq_razorpay_order_id', key: { razorpayOrderId: 1 }, unique: true,
        partialFilterExpression: { razorpayOrderId: { $type: 'string' } }
    },
    {
        name: 'uniq_razorpay_payment_id', key: { razorpayPaymentId: 1 }, unique: true,
        partialFilterExpression: { razorpayPaymentId: { $type: 'string' } }
    },
    { name: 'payment_customer_order_attempts', key: { customerId: 1, orderId: 1, attemptNumber: -1 }, unique: false },
    {
        name: 'uniq_active_payment_per_order', key: { activeOrderKey: 1 }, unique: true,
        partialFilterExpression: { activeOrderKey: { $type: 'string' } }
    }
]);

const WEBHOOK_REQUIRED_INDEXES = Object.freeze([
    { name: 'uniq_payment_webhook_event', key: { eventId: 1 }, unique: true },
    { name: 'payment_webhook_status_received', key: { status: 1, receivedAt: 1 }, unique: false },
    { name: 'payment_webhook_status_lease', key: { status: 1, processingLeaseExpiresAt: 1 }, unique: false }
]);

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

const isMissingCollectionError = error => error?.code === 26
    || error?.codeName === 'NamespaceNotFound';

const verifyCollectionIndexes = async (collection, requirements) => {
    if (!collection || typeof collection.listIndexes !== 'function') {
        const error = new Error('Payment index readiness requires both MongoDB collections');
        error.code = 'PAYMENT_INDEX_NOT_READY';
        throw error;
    }
    let actual;
    try {
        actual = await collection.listIndexes().toArray();
    } catch (error) {
        if (!isMissingCollectionError(error)) throw error;
        const collectionName = collection.collectionName || collection.name || 'required collection';
        const readinessError = new Error(
            `Payment readiness failed: required collection "${collectionName}" does not exist.`
        );
        readinessError.code = 'PAYMENT_INDEX_NOT_READY';
        throw readinessError;
    }
    for (const required of requirements) {
        const found = actual.find(index => index.name === required.name);
        if (!found || !same(found.key, required.key)
            || Boolean(found.unique) !== Boolean(required.unique)
            || Boolean(found.sparse) !== Boolean(required.sparse)
            || Boolean(found.hidden) !== Boolean(required.hidden)
            || (found.expireAfterSeconds ?? null) !== (required.expireAfterSeconds ?? null)
            || !same(found.collation || null, required.collation || null)
            || !same(found.partialFilterExpression || null, required.partialFilterExpression || null)) {
            const label = Object.keys(required.key).map(key => `${key}_${required.key[key]}`).join('_');
            const error = new Error(
                `Required payment index is missing or mismatched: ${required.name} (${label})`
            );
            error.code = 'PAYMENT_INDEX_NOT_READY';
            throw error;
        }
    }
};

const verifyPaymentIndexes = async (paymentCollection, webhookCollection) => {
    await verifyCollectionIndexes(paymentCollection, PAYMENT_REQUIRED_INDEXES);
    await verifyCollectionIndexes(webhookCollection, WEBHOOK_REQUIRED_INDEXES);
    return true;
};

module.exports = {
    REQUIRED_INDEXES: PAYMENT_REQUIRED_INDEXES,
    PAYMENT_REQUIRED_INDEXES,
    WEBHOOK_REQUIRED_INDEXES,
    verifyPaymentIndexes
};
