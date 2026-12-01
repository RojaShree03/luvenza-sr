const mongoose = require('mongoose');
const { validateDesignOptions } = require('../config/customizationSchema');

const productSchema = new mongoose.Schema({

    catalogueVisibility: { type: String, enum: ['storefront', 'unlisted'], default: 'unlisted' },
    image: { type: String, validate: { validator: value => !value || /^\/images\/[a-zA-Z0-9_./-]+\.(?:jpg|jpeg|png|webp)$/.test(value) && !value.includes('..'), message: 'Use a local image asset path' } },
    imageAlt: { type: String, maxlength: 300 },
    category: { type: String, enum: ['dress', 'top', 'trousers', 'co-ord'] },
    collectionKey: { type: String, enum: ['western', 'ethnic', 'blouse-studio', 'evening-party', 'workwear', 'everyday', 'festive', 'co-ord'] },
    supportedFabrics: [{ type: String, enum: ['linen', 'cotton', 'satin', 'silk', 'velvet', 'crepe', 'chiffon', 'brocade'] }],
    searchTags: [{ type: String, trim: true, maxlength: 60 }],
    sizeChart: { type: mongoose.Schema.Types.Mixed },
    defaultDesign: { type: mongoose.Schema.Types.Mixed },
    colors: [{ _id: false, name: { type: String, maxlength: 50 }, hex: { type: String, match: /^#[0-9a-fA-F]{6}$/ } }],
    tryOnImage: { type: String, validate: { validator: value => !value || /^\/images\/[a-zA-Z0-9_./-]+\.(?:jpg|jpeg|png|webp)$/.test(value) && !value.includes('..'), message: 'Use a local garment photo path' } },
    tryOnCategory: { type: String, enum: ['tops', 'bottoms', 'one-pieces'] },

    productName: {
        type: String,
        required: true,
        trim: true
    },

    rating: {
        type: Number,
        default: 0,
        min: 0,
        max: 5
    },

    reviewCount: {
        type: Number,
        default: 0,
        min: 0
    },

    pricing: {
        newPrice: {
            type: Number,
            required: true,
            min: 0.01
        },
        strikePrice: {
            type: Number,
            required: true,
            min: 0.01
        },
        discountPercentage: {
            type: Number,
            required: true,
            min: 0,
            max: 100
        }
    },

    shortContent: {
        type: [String],
        required: true
    },

    features: {
        type: [String],
        required: true
    },

    availableSizes: {
        type: [String],
        required: true
    },

    initialQuantity: {
        type: Number,
        default: 1,
        min: 1
    },

    longDescription: {
        type: String,
        required: true
    }

}, { timestamps: true });

productSchema.pre('validate', function () {
    if (this.defaultDesign) {
        const issue = validateDesignOptions(this.defaultDesign, this);
        if (issue) this.invalidate('defaultDesign', issue);
    }
});

const Product = mongoose.model('Product', productSchema);

module.exports = Product;
