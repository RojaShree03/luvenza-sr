'use strict';

const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env.integration'), quiet: true });

process.env.LUVENZA_INTEGRATION_MODE = '1';
const mongoose = require('mongoose');
const integrationConfig = require('./config/integrationConfig');
integrationConfig.configureMongooseForIntegration(mongoose);
integrationConfig.validateIntegrationConfig(process.env, { requireRazorpayCredentials: true });

const { startServer } = require('./server');

if (require.main === module) startServer();

module.exports = { startServer };
