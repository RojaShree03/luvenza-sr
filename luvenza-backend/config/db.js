const mongoose = require('mongoose');
const Order = require('../models/order');
const { verifyCheckoutIndex } = require('./checkoutIndexReadiness');
const { verifyPaymentIndexReadiness } = require('../repositories/paymentIndexReadinessRepository');
const { recoverCheckoutClaimsAtStartup } = require('../controllers/orderController');

const connectDB = async (mongodbUri = process.env.MONGODB_URI || process.env.MONGO_URI)=>{
    try{
        if (typeof mongodbUri !== 'string' || !mongodbUri.trim()) {
            throw new Error('MONGODB_URI is required');
        }
        const connection = await mongoose.connect(mongodbUri);
        await verifyCheckoutIndex(Order.collection);
        await verifyPaymentIndexReadiness();
        await recoverCheckoutClaimsAtStartup();
        console.log(`MONGODB_CONNECTED: ${connection.connection.host}`);

    } catch(error){
        console.log('MONGODB_CONNECTION_FAILED');
        process.exit(1);
    }
}
module.exports= connectDB;
