'use strict';

// Loaded only by the explicit integration-test command. It deliberately reads
// .env.integration, never the normal .env file, before Mongoose models load.
require('../config/integrationBootstrap').prepareIntegrationProcess();
