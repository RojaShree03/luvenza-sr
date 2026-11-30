const mongoose = require('mongoose');

// Retained for the legacy collection identity and ownership index used by the
// isolated demo provisioning contract. Historical documents are not migrated.
const tryOnSchema = new mongoose.Schema(
    {
        customerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },

        customizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Customization',
            required: true
        },

    },
    {
        timestamps: true,
        autoCreate: false,
        autoIndex: false
    }
);

tryOnSchema.index(
    { customerId: 1, customizationId: 1 },
    { unique: true }
);

const TryOn = mongoose.model('TryOn', tryOnSchema);

module.exports = TryOn;
