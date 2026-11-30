'use strict';

const mongoose = require('mongoose');
const matchesIndexContract = require('../config/integrationDatabaseContracts').matchesIndexContract;
const { verifyCheckoutIndex } = require('../config/checkoutIndexReadiness');
const { PAYMENT_REQUIRED_INDEXES, WEBHOOK_REQUIRED_INDEXES, verifyPaymentIndexes } = require('../config/paymentIndexReadiness');
const models = [
    require('../models/user'), require('../models/product'), require('../models/category'),
    require('../models/collection'), require('../models/designComponent'), require('../models/template'),
    require('../models/measurement'), require('../models/customization'), require('../models/order'),
    require('../models/cart'), require('../models/wishlist')
];

const targetDatabase = 'luvenza_demo';
const sameKeyPattern = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const modelCollections = [...new Set(models.map(model => model.collection.collectionName))];
const indexContracts = new Map(modelCollections.map(name => [name, []]));
for (const model of models) {
    const collectionName = model.collection.collectionName;
    for (const [key, options] of model.schema.indexes()) {
        const name = options.name || Object.entries(key).map(([field, direction]) => `${field}_${direction}`).join('_');
        const contract = {
            name,
            key,
            unique: options.unique === true,
            ...(options.partialFilterExpression ? { partialFilterExpression: options.partialFilterExpression } : {}),
            ...(options.sparse === true ? { sparse: true } : {}),
            ...(options.hidden === true ? { hidden: true } : {}),
            ...(options.expireAfterSeconds !== undefined ? { expireAfterSeconds: options.expireAfterSeconds } : {}),
            ...(options.collation ? { collation: options.collation } : {})
        };
        const duplicates = indexContracts.get(collectionName);
        if (!duplicates.some(existing => existing.name === contract.name)) duplicates.push(contract);
    }
}
const REQUIRED_COLLECTIONS = [...new Set([...modelCollections, 'payments', 'paymentwebhookevents'])];
const requiredIndexes = Object.fromEntries(indexContracts);
requiredIndexes.payments = PAYMENT_REQUIRED_INDEXES;
requiredIndexes.paymentwebhookevents = WEBHOOK_REQUIRED_INDEXES;

async function duplicatePreflight(db, existingCollections) {
    const duplicates = [];
    for (const collectionName of REQUIRED_COLLECTIONS) {
        if (!existingCollections.has(collectionName)) continue;
        for (const contract of requiredIndexes[collectionName].filter(index => index.unique)) {
            const groupId = Object.fromEntries(Object.keys(contract.key).map(field => [field, `$${field}`]));
            const pipeline = [];
            if (contract.partialFilterExpression) pipeline.push({ $match: contract.partialFilterExpression });
            pipeline.push(
                { $group: { _id: groupId, count: { $sum: 1 } } },
                { $match: { count: { $gt: 1 } } },
                { $limit: 1 }
            );
            if (await db.collection(collectionName).aggregate(pipeline).next()) {
                duplicates.push({ collection: collectionName, index: contract.name });
            }
        }
    }
    return { ready: duplicates.length === 0, duplicates };
}

async function verifyCollectionContracts(db) {
    const existing = new Set((await db.listCollections({}, { nameOnly: true, authorizedCollections: true }).toArray()).map(({ name }) => name));
    const results = {};
    for (const collectionName of REQUIRED_COLLECTIONS) {
        if (!existing.has(collectionName)) {
            results[collectionName] = { ready: false, reason: 'collection missing' };
            continue;
        }
        const indexes = await db.collection(collectionName).listIndexes().toArray();
        const missing = requiredIndexes[collectionName].filter(contract =>
            !matchesIndexContract(indexes.find(index => index.name === contract.name), contract)
        ).map(contract => contract.name);
        results[collectionName] = missing.length
            ? { ready: false, missingOrMismatchedIndexes: missing }
            : { ready: true };
    }
    const failed = Object.entries(results).filter(([, result]) => !result.ready);
    return { ready: failed.length === 0, collections: results };
}

function assertDemoUri(uri) {
    let databasePath = '';
    try {
        databasePath = decodeURIComponent(new URL(uri).pathname);
    } catch {
        throw new Error('ACADEMIC_DEMO_MONGODB_URI must be a valid MongoDB URI for luvenza_demo.');
    }
    if (databasePath !== `/${targetDatabase}`) {
        throw new Error('Provisioning is restricted to the luvenza_demo database.');
    }
}

async function assertScopedDemoUser(db) {
    const status = await db.admin().command({ connectionStatus: 1 });
    const roles = status.authInfo?.authenticatedUserRoles || [];
    if (roles.length !== 1 || roles[0].role !== 'readWrite' || roles[0].db !== targetDatabase) {
        throw new Error('The demo database user must have only readWrite on luvenza_demo.');
    }
}

async function provision(db) {
    const existingCollections = new Set((await db.listCollections({}, { nameOnly: true, authorizedCollections: true }).toArray())
        .map(({ name }) => name));
    const duplicates = await duplicatePreflight(db, existingCollections);
    if (!duplicates.ready) {
        const error = new Error('Duplicate preflight failed; no index or collection changes were made.');
        error.code = 'DEMO_INDEX_DUPLICATES';
        error.duplicates = duplicates.duplicates;
        throw error;
    }

    const currentIndexes = new Map();
    for (const collectionName of REQUIRED_COLLECTIONS) {
        if (!existingCollections.has(collectionName)) continue;
        const indexes = await db.collection(collectionName).listIndexes().toArray();
        currentIndexes.set(collectionName, indexes);
        for (const contract of requiredIndexes[collectionName]) {
            const named = indexes.find(index => index.name === contract.name);
            if (named && !matchesIndexContract(named, contract)) {
                throw Object.assign(new Error(`Required index mismatch: ${contract.name}`), { code: 'DEMO_INDEX_MISMATCH' });
            }
            const sameKeys = indexes.find(index => index.name !== contract.name
                && sameKeyPattern(index.key, contract.key));
            if (!named && sameKeys) {
                throw Object.assign(new Error(`Required index key pattern exists under another name: ${contract.name}`), { code: 'DEMO_INDEX_NAME_CONFLICT' });
            }
        }
    }

    for (const collectionName of REQUIRED_COLLECTIONS) {
        if (existingCollections.has(collectionName)) continue;
        await db.createCollection(collectionName);
        existingCollections.add(collectionName);
        currentIndexes.set(collectionName, []);
    }

    for (const collectionName of REQUIRED_COLLECTIONS) {
        const collection = db.collection(collectionName);
        const indexes = currentIndexes.get(collectionName) || [];
        for (const contract of requiredIndexes[collectionName]) {
            if (indexes.some(index => index.name === contract.name)) continue;
            await collection.createIndex(contract.key, {
                name: contract.name,
                unique: contract.unique,
                ...(contract.partialFilterExpression
                    ? { partialFilterExpression: contract.partialFilterExpression }
                    : {})
            });
        }
    }

    const contracts = await verifyCollectionContracts(db);
    await verifyCheckoutIndex(db.collection('orders'));
    await verifyPaymentIndexes(db.collection('payments'), db.collection('paymentwebhookevents'));
    if (!contracts.ready) {
        throw Object.assign(new Error('Post-provisioning index readiness failed.'), { code: 'DEMO_INDEX_READINESS_FAILED' });
    }
    return { database: targetDatabase, collections: REQUIRED_COLLECTIONS, readiness: contracts };
}

async function main() {
    const apply = process.argv.includes('--apply');
    const verifyOnly = process.argv.includes('--verify');
    if (!apply && !verifyOnly) {
        console.log(JSON.stringify({
            mode: 'dry-run',
            targetDatabase,
            collections: REQUIRED_COLLECTIONS,
            indexes: Object.fromEntries(Object.entries(requiredIndexes).map(([name, indexes]) => [name, indexes.map(index => index.name)])),
            note: 'No network connection or database write occurred. Apply requires explicit owner approval and ACADEMIC_DEMO_DB_WRITE_APPROVED=1; --verify is read-only.'
        }));
        return;
    }
    if (apply && process.env.ACADEMIC_DEMO_DB_WRITE_APPROVED !== '1') {
        throw new Error('Database provisioning requires explicit approval: set ACADEMIC_DEMO_DB_WRITE_APPROVED=1 after approval.');
    }
    const uri = process.env.ACADEMIC_DEMO_MONGODB_URI;
    if (!uri) throw new Error('ACADEMIC_DEMO_MONGODB_URI is required.');
    assertDemoUri(uri);
    try {
        await mongoose.connect(uri, {
            dbName: targetDatabase,
            autoCreate: false,
            autoIndex: false,
            serverSelectionTimeoutMS: 12000
        });
        if (mongoose.connection.name !== targetDatabase) {
            throw new Error('Connected database does not match the isolated luvenza_demo target.');
        }
        await assertScopedDemoUser(mongoose.connection.db);
        if (verifyOnly) {
            const db = mongoose.connection.db;
            const collections = await verifyCollectionContracts(db);
            const duplicates = await duplicatePreflight(db,
                new Set((await db.listCollections({}, { nameOnly: true, authorizedCollections: true }).toArray()).map(({ name }) => name)));
            const checkout = await verifyCheckoutIndex(db.collection('orders')).then(() => true, () => false);
            const paymentsAndWebhook = await verifyPaymentIndexes(
                db.collection('payments'), db.collection('paymentwebhookevents')
            ).then(() => true, () => false);
            console.log(JSON.stringify({ database: targetDatabase, collections, duplicates, checkout, paymentsAndWebhook }));
            if (!collections.ready || !duplicates.ready || !checkout || !paymentsAndWebhook) process.exitCode = 1;
        } else {
            console.log(JSON.stringify(await provision(mongoose.connection.db)));
        }
    } finally {
        await mongoose.disconnect().catch(() => {});
    }
}

if (require.main === module) main().catch(error => {
    console.error(JSON.stringify({
        status: 'failed',
        code: error?.code || null,
        errorClass: error?.name || 'Error',
        duplicates: error?.duplicates || undefined
    }));
    process.exitCode = 1;
});

module.exports = { assertDemoUri, assertScopedDemoUser, provision, main };
