'use strict';

const mongoose = require('mongoose');
const { assertIntegrationDatabase, configureMongooseForIntegration } = require('../config/integrationConfig');
const { verifyCollectionContracts, duplicatePreflight } = require('../config/integrationDatabaseContracts');
const { verifyCheckoutIndex } = require('../config/checkoutIndexReadiness');
const { verifyPaymentIndexes } = require('../config/paymentIndexReadiness');

const main = async () => {
    const { config } = require('../config/integrationBootstrap').prepareIntegrationProcess();
    configureMongooseForIntegration(mongoose);
    try {
        await mongoose.connect(config.mongodbUri, {
            dbName: config.databaseName,
            autoCreate: false,
            autoIndex: false,
            serverSelectionTimeoutMS: 12000
        });
        assertIntegrationDatabase(mongoose.connection);
        const db = mongoose.connection.db;
        const contracts = await verifyCollectionContracts(db);
        const duplicates = await duplicatePreflight(db);
        const checkout = await verifyCheckoutIndex(db.collection('orders')).then(() => true, () => false);
        const paymentsAndWebhook = await verifyPaymentIndexes(
            db.collection('payments'), db.collection('paymentwebhookevents')
        ).then(() => true, () => false);
        const result = { database: config.databaseName, contracts, duplicates, checkout, paymentsAndWebhook };
        console.log(JSON.stringify(result));
        if (!contracts.ready || !duplicates.ready || !checkout || !paymentsAndWebhook) process.exitCode = 1;
    } finally {
        await mongoose.disconnect().catch(() => {});
    }
};

if (require.main === module) main().catch(error => {
    console.error(JSON.stringify({ status: 'verification-failed', code: error?.code || null, errorClass: error?.name || 'Error' }));
    process.exitCode = 1;
});

module.exports = { main };
