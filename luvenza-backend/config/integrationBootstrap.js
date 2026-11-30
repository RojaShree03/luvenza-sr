'use strict';

const path = require('node:path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const {
    configureMongooseForIntegration,
    validateIntegrationConfig
} = require('./integrationConfig');

const prepareIntegrationProcess = ({ requireRazorpayCredentials = false } = {}) => {
    dotenv.config({ path: path.join(__dirname, '..', '.env.integration'), quiet: true });
    process.env.LUVENZA_INTEGRATION_MODE = '1';
    configureMongooseForIntegration(mongoose);
    const config = validateIntegrationConfig(process.env, { requireRazorpayCredentials });
    return { mongoose, config };
};

module.exports = { prepareIntegrationProcess };
