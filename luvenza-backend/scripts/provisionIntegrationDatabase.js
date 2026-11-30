'use strict';

const mongoose = require('mongoose');
const { INTEGRATION_DATABASE_NAME, assertIntegrationDatabase, configureMongooseForIntegration, validateIntegrationConfig } = require('../config/integrationConfig');
const { REQUIRED_COLLECTIONS, requiredIndexes, matchesIndexContract, duplicatePreflight, verifyCollectionContracts } = require('../config/integrationDatabaseContracts');

const sameKeyPattern = (left, right) => JSON.stringify(left) === JSON.stringify(right);

const provision = async db => {
    const existingCollections = new Set((await db.listCollections({}, { nameOnly: true }).toArray())
        .map(collection => collection.name));

    const preflight = await duplicatePreflight(db);
    if (!preflight.ready) {
        const error = new Error('Unique-index duplicate preflight failed; no indexes were changed.');
        error.code = 'INTEGRATION_INDEX_DUPLICATES';
        error.duplicates = preflight.duplicates;
        throw error;
    }

    // Inspect every existing collection before the first provisioning write.
    const existingIndexes = new Map();
    for (const collectionName of REQUIRED_COLLECTIONS) {
        if (!existingCollections.has(collectionName)) continue;
        const indexes = await db.collection(collectionName).listIndexes().toArray();
        existingIndexes.set(collectionName, indexes);
        for (const contract of requiredIndexes[collectionName]) {
            const byName = indexes.find(index => index.name === contract.name);
            if (byName && !matchesIndexContract(byName, contract)) {
                const error = new Error(`Existing required index is mismatched: ${contract.name}`);
                error.code = 'INTEGRATION_INDEX_MISMATCH';
                throw error;
            }
            const samePattern = indexes.find(index => index.name !== contract.name
                && sameKeyPattern(index.key, contract.key));
            if (!byName && samePattern) {
                const error = new Error(`Required key pattern exists under another index name: ${contract.name}`);
                error.code = 'INTEGRATION_INDEX_NAME_CONFLICT';
                throw error;
            }
        }
    }

    for (const name of REQUIRED_COLLECTIONS) {
        if (existingCollections.has(name)) continue;
        await db.createCollection(name);
        existingCollections.add(name);
        existingIndexes.set(name, []);
    }

    for (const collectionName of REQUIRED_COLLECTIONS) {
        const collection = db.collection(collectionName);
        const actualIndexes = existingIndexes.get(collectionName) || [];
        for (const contract of requiredIndexes[collectionName]) {
            const byName = actualIndexes.find(index => index.name === contract.name);
            if (byName) {
                continue;
            }
            await collection.createIndex(contract.key, {
                name: contract.name,
                unique: contract.unique,
                ...(contract.partialFilterExpression
                    ? { partialFilterExpression: contract.partialFilterExpression }
                    : {})
            });
        }
    }

    const readiness = await verifyCollectionContracts(db);
    if (!readiness.ready) {
        const error = new Error('Integration database index verification failed after provisioning.');
        error.code = 'INTEGRATION_INDEX_READINESS_FAILED';
        throw error;
    }
    return readiness;
};

const main = async () => {
    if (!process.argv.includes('--apply')) {
        console.log(JSON.stringify({
            mode: 'dry-run',
            targetDatabase: INTEGRATION_DATABASE_NAME,
            collections: REQUIRED_COLLECTIONS,
            note: 'No network connection or database operation was performed. Pass --apply only after explicit provisioning approval.'
        }));
        return;
    }

    const { config } = require('../config/integrationBootstrap').prepareIntegrationProcess();
    const provisioningConfig = validateIntegrationConfig(process.env, {
        uriVariable: 'INTEGRATION_PROVISION_MONGODB_URI'
    });
    configureMongooseForIntegration(mongoose);
    let status = 'failed';
    try {
        await mongoose.connect(provisioningConfig.mongodbUri, {
            dbName: provisioningConfig.databaseName,
            autoCreate: false,
            autoIndex: false,
            serverSelectionTimeoutMS: 12000
        });
        assertIntegrationDatabase(mongoose.connection);
        if (config.databaseName !== provisioningConfig.databaseName) {
            throw new Error('Runtime and provisioning database targets differ.');
        }
        const result = await provision(mongoose.connection.db);
        status = 'provisioned-and-verified';
        console.log(JSON.stringify({ status, database: provisioningConfig.databaseName, readiness: result }));
    } catch (error) {
        console.error(JSON.stringify({
            status,
            code: error?.code || null,
            errorClass: error?.name || 'Error',
            duplicates: error?.duplicates || undefined
        }));
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect().catch(() => {});
    }
};

if (require.main === module) main().catch(error => {
    console.error(JSON.stringify({ status: 'failed', code: error?.code || null, errorClass: error?.name || 'Error' }));
    process.exitCode = 1;
});

module.exports = { provision };
