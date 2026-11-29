const validateRuntimeConfig = (env = process.env) => {
    const mongodbUri = env.MONGODB_URI || env.MONGO_URI;
    const missing = [];
    if (typeof mongodbUri !== 'string' || !mongodbUri.trim()) missing.push('MONGODB_URI');
    if (typeof env.JWT_SECRET !== 'string' || !env.JWT_SECRET.trim()) missing.push('JWT_SECRET');
    if (typeof env.RAZORPAY_KEY_ID !== 'string' || !env.RAZORPAY_KEY_ID.trim()) {
        missing.push('RAZORPAY_KEY_ID');
    }
    if (typeof env.RAZORPAY_KEY_SECRET !== 'string' || !env.RAZORPAY_KEY_SECRET.trim()) {
        missing.push('RAZORPAY_KEY_SECRET');
    }

    const maxAmountPaise = Number(env.RAZORPAY_MAX_AMOUNT_PAISE);
    if (!Number.isSafeInteger(maxAmountPaise) || maxAmountPaise < 100) {
        missing.push('RAZORPAY_MAX_AMOUNT_PAISE (integer >= 100)');
    }
    if (missing.length) {
        throw new Error(`Missing or invalid required configuration: ${missing.join(', ')}`);
    }

    return {
        mongodbUri: mongodbUri.trim(),
        razorpayKeyId: env.RAZORPAY_KEY_ID.trim(),
        razorpayKeySecret: env.RAZORPAY_KEY_SECRET.trim(),
        razorpayMaxAmountPaise: maxAmountPaise,
        jwtSecret: env.JWT_SECRET
    };
};

module.exports = { validateRuntimeConfig };
