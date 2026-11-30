const mongoose = require('mongoose');
const {
    assertIntegrationDatabase,
    configureMongooseForIntegration,
    validateIntegrationConfig
} = require('./integrationConfig');
const integrationMode = process.env.LUVENZA_INTEGRATION_MODE === '1';
if (integrationMode) configureMongooseForIntegration(mongoose);
const Order = require('../models/order');
const { verifyCheckoutIndex } = require('./checkoutIndexReadiness');
const { verifyPaymentIndexReadiness } = require('../repositories/paymentIndexReadinessRepository');
const { recoverCheckoutClaimsAtStartup } = require('../controllers/orderController');

const connectDB = async (mongodbUri)=>{
    try{
        const integrationConfig = integrationMode ? validateIntegrationConfig(process.env, {
            requireRazorpayCredentials: true
        }) : null;
        const selectedUri = integrationMode
            ? integrationConfig.mongodbUri
            : mongodbUri || process.env.MONGODB_URI || process.env.MONGO_URI;
        if (integrationMode && mongodbUri && mongodbUri !== integrationConfig.mongodbUri) {
            throw new Error('Integration database URI does not match the explicit integration configuration.');
        }
        if (typeof selectedUri !== 'string' || !selectedUri.trim()) {
            throw new Error('MONGODB_URI is required');
        }
        const connection = await mongoose.connect(selectedUri, integrationMode ? {
            dbName: integrationConfig.databaseName,
            autoCreate: false,
            autoIndex: false
        } : undefined);
        if (integrationMode) assertIntegrationDatabase(connection.connection);
        await verifyCheckoutIndex(Order.collection);
        await verifyPaymentIndexReadiness();
        await recoverCheckoutClaimsAtStartup();
        console.log(`MONGODB_CONNECTED: ${connection.connection.host}`);

    } catch(error){
        if (['CHECKOUT_INDEX_NOT_READY', 'PAYMENT_INDEX_NOT_READY'].includes(error.code)) {
            console.error(`DATABASE_READINESS_FAILED: ${error.message}`);
        } else {
            console.log('MONGODB_CONNECTION_FAILED');
        }
        process.exit(1);
    }
}
module.exports= connectDB;
