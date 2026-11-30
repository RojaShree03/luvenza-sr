const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({

    catalogueVisibility: { type: String, enum: ['storefront', 'unlisted'], default: 'unlisted' },
    image: { type: String, validate: { validator: value => !value || /^\/images\/[a-zA-Z0-9_./-]+\.(?:jpg|jpeg|png|webp)$/.test(value) && !value.includes('..'), message: 'Use a local image asset path' } },
    imageAlt: { type: String, maxlength: 300 },
    category: { type: String, enum: ['dress', 'top', 'trousers'] },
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
            required: true
        },
        strikePrice: {
            type: Number,
            required: true
        },
        discountPercentage: {
            type: Number,
            required: true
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

const Product = mongoose.model('Product', productSchema);

module.exports = Product;
