'use strict';

const INTEGRATION_DATABASE_NAME = 'luvenza_integration_test';

const integrationError = (message, code = 'INTEGRATION_CONFIG_INVALID') => {
    const error = new Error(message);
    error.code = code;
    return error;
};

const databaseNameFromUri = uri => {
    if (typeof uri !== 'string' || !uri.trim()) {
        throw integrationError('INTEGRATION_MONGODB_URI is required.');
    }

    let parsed;
    try {
        parsed = new URL(uri);
    } catch {
        throw integrationError('INTEGRATION_MONGODB_URI is invalid.');
    }

    if (!['mongodb:', 'mongodb+srv:'].includes(parsed.protocol)) {
        throw integrationError('INTEGRATION_MONGODB_URI must use MongoDB SRV or standard URI syntax.');
    }

    let name;
    try {
        name = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
    } catch {
        throw integrationError('INTEGRATION_MONGODB_URI has an invalid database path.');
    }

    if (name !== INTEGRATION_DATABASE_NAME) {
        throw integrationError(
            `Integration database must be exactly ${INTEGRATION_DATABASE_NAME}.`,
            'INTEGRATION_DATABASE_TARGET_REJECTED'
        );
    }
    return name;
};

const validateIntegrationConfig = (
    env = process.env,
    { uriVariable = 'INTEGRATION_MONGODB_URI', requireRazorpayCredentials = false } = {}
) => {
    if (env.LUVENZA_INTEGRATION_MODE !== '1') {
        throw integrationError('Set LUVENZA_INTEGRATION_MODE=1 to select the isolated integration environment.');
    }

    const mongodbUri = env[uriVariable];
    const databaseName = databaseNameFromUri(mongodbUri);
    const keyId = typeof env.RAZORPAY_KEY_ID === 'string' ? env.RAZORPAY_KEY_ID.trim() : '';
    const keySecret = typeof env.RAZORPAY_KEY_SECRET === 'string'
        ? env.RAZORPAY_KEY_SECRET.trim()
        : '';

    if (keyId && !keyId.startsWith('rzp_test_')) {
        throw integrationError('Integration mode accepts Razorpay Test Mode key IDs only.', 'RAZORPAY_LIVE_MODE_REJECTED');
    }
    if (Boolean(keyId) !== Boolean(keySecret)) {
        throw integrationError('Razorpay Test Mode key ID and secret must be configured together.');
    }
    if (requireRazorpayCredentials && !keyId) {
        throw integrationError('Razorpay Test Mode credentials are required for this operation.');
    }

    const webhookSecret = typeof env.RAZORPAY_WEBHOOK_SECRET === 'string'
        ? env.RAZORPAY_WEBHOOK_SECRET.trim()
        : '';
    const maxAmountPaise = env.RAZORPAY_MAX_AMOUNT_PAISE === undefined
        ? undefined
        : Number(env.RAZORPAY_MAX_AMOUNT_PAISE);
    if (maxAmountPaise !== undefined
        && (!Number.isSafeInteger(maxAmountPaise) || maxAmountPaise < 100)) {
        throw integrationError('RAZORPAY_MAX_AMOUNT_PAISE must be a safe integer of at least 100.');
    }
    const host = typeof env.HOST === 'string' && env.HOST.trim()
        ? env.HOST.trim()
        : '127.0.0.1';
    if (!['127.0.0.1', '::1', 'localhost'].includes(host)) {
        throw integrationError('Integration server host must be loopback only.', 'INTEGRATION_HOST_REJECTED');
    }

    return Object.freeze({
        databaseName,
        mongodbUri,
        host,
        razorpayMode: keyId ? 'test' : 'mock-only',
        razorpayKeyId: keyId || undefined,
        razorpayKeySecret: keySecret || undefined,
        razorpayWebhookSecret: webhookSecret || undefined,
        razorpayMaxAmountPaise: maxAmountPaise
    });
};

const assertIntegrationDatabase = connection => {
    const actualName = connection?.db?.databaseName || connection?.name;
    if (actualName !== INTEGRATION_DATABASE_NAME) {
        throw integrationError(
            'Connected MongoDB database does not match the approved integration target.',
            'INTEGRATION_DATABASE_IDENTITY_MISMATCH'
        );
    }
    return true;
};

const configureMongooseForIntegration = mongoose => {
    if (!mongoose || typeof mongoose.set !== 'function') {
        throw new TypeError('A Mongoose instance is required.');
    }
    mongoose.set('autoCreate', false);
    mongoose.set('autoIndex', false);
};

module.exports = {
    INTEGRATION_DATABASE_NAME,
    databaseNameFromUri,
    validateIntegrationConfig,
    assertIntegrationDatabase,
    configureMongooseForIntegration
};
