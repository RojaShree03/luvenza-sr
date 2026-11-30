'use strict';

const requiredIndexes = Object.freeze({
    users: [
        { name: 'email_1', key: { email: 1 }, unique: true }
    ],
    products: [],
    carts: [
        { name: 'userId_1', key: { userId: 1 }, unique: true }
    ],
    measurements: [],
    customizations: [],
    orders: [
        {
            name: 'uniq_order_customer_checkout_key',
            key: { customerId: 1, checkoutKey: 1 },
            unique: true,
            partialFilterExpression: { checkoutKey: { $type: 'string' } }
        }
    ],
    payments: [
        { name: 'uniq_payment_attempt_number', key: { orderId: 1, attemptNumber: 1 }, unique: true },
        {
            name: 'uniq_payment_idempotency_key',
            key: { customerId: 1, orderId: 1, idempotencyKey: 1 },
            unique: true
        },
        {
            name: 'uniq_razorpay_order_id',
            key: { razorpayOrderId: 1 },
            unique: true,
            partialFilterExpression: { razorpayOrderId: { $type: 'string' } }
        },
        {
            name: 'uniq_razorpay_payment_id',
            key: { razorpayPaymentId: 1 },
            unique: true,
            partialFilterExpression: { razorpayPaymentId: { $type: 'string' } }
        },
        {
            name: 'payment_customer_order_attempts',
            key: { customerId: 1, orderId: 1, attemptNumber: -1 },
            unique: false
        },
        {
            name: 'uniq_active_payment_per_order',
            key: { activeOrderKey: 1 },
            unique: true,
            partialFilterExpression: { activeOrderKey: { $type: 'string' } }
        }
    ],
    paymentwebhookevents: [
        { name: 'uniq_payment_webhook_event', key: { eventId: 1 }, unique: true },
        {
            name: 'payment_webhook_status_received',
            key: { status: 1, receivedAt: 1 },
            unique: false
        },
        {
            name: 'payment_webhook_status_lease',
            key: { status: 1, processingLeaseExpiresAt: 1 },
            unique: false
        }
    ]
});

const REQUIRED_COLLECTIONS = Object.freeze(Object.keys(requiredIndexes));
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

const matchesIndexContract = (actual, required) => Boolean(actual)
    && actual.name === required.name
    && same(actual.key, required.key)
    && Boolean(actual.unique) === Boolean(required.unique)
    && Boolean(actual.sparse) === Boolean(required.sparse)
    && Boolean(actual.hidden) === Boolean(required.hidden)
    && (actual.expireAfterSeconds ?? null) === (required.expireAfterSeconds ?? null)
    && same(actual.collation || null, required.collation || null)
    && same(actual.partialFilterExpression || null, required.partialFilterExpression || null);

const verifyCollectionContracts = async db => {
    const present = new Set((await db.listCollections({}, { nameOnly: true }).toArray())
        .map(collection => collection.name));
    const results = {};

    for (const collectionName of REQUIRED_COLLECTIONS) {
        if (!present.has(collectionName)) {
            results[collectionName] = { ready: false, reason: 'collection missing' };
            continue;
        }
        const actualIndexes = await db.collection(collectionName).listIndexes().toArray();
        const missing = requiredIndexes[collectionName].filter(required =>
            !matchesIndexContract(actualIndexes.find(index => index.name === required.name), required)
        ).map(index => index.name);
        results[collectionName] = missing.length
            ? { ready: false, missingOrMismatchedIndexes: missing }
            : { ready: true };
    }

    const failed = Object.entries(results).filter(([, result]) => !result.ready);
    return { ready: failed.length === 0, collections: results };
};

const duplicatePreflight = async db => {
    const duplicates = [];
    for (const collectionName of REQUIRED_COLLECTIONS) {
        const collectionExists = (await db.listCollections(
            { name: collectionName }, { nameOnly: true }
        ).hasNext());
        if (!collectionExists) continue;

        for (const contract of requiredIndexes[collectionName].filter(index => index.unique)) {
            const groupId = Object.fromEntries(Object.keys(contract.key).map(field => [field, `$${field}`]));
            const pipeline = [];
            if (contract.partialFilterExpression) pipeline.push({ $match: contract.partialFilterExpression });
            pipeline.push(
                { $group: { _id: groupId, count: { $sum: 1 } } },
                { $match: { count: { $gt: 1 } } },
                { $limit: 1 }
            );
            const duplicate = await db.collection(collectionName).aggregate(pipeline).next();
            if (duplicate) duplicates.push({ collection: collectionName, index: contract.name });
        }
    }
    return { ready: duplicates.length === 0, duplicates };
};

module.exports = {
    requiredIndexes,
    REQUIRED_COLLECTIONS,
    matchesIndexContract,
    verifyCollectionContracts,
    duplicatePreflight
};
