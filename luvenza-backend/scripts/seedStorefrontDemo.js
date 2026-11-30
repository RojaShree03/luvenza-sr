'use strict';
// Add only new, isolated demo products. Existing integration and development records are never updated.
const { prepareIntegrationProcess } = require('../config/integrationBootstrap');
const { assertIntegrationDatabase } = require('../config/integrationConfig');
const { mongoose, config } = prepareIntegrationProcess();
const Product = require('../models/product');
const items = [
    ['ruby-satin', 'The Ruby Satin Dress', 'dress', 'Ruby', '#b72d37', 3490, 'A fluid evening silhouette with an open-back detail and a satin finish.', ['Evening edit', 'Statement back', 'Soft drape']],
    ['oat-dress', 'The Oat Atelier Dress', 'dress', 'Oat', '#c6b898', 4290, 'A sculptural neutral dress with wrap details, imagined for slow evenings and special occasions.', ['Occasion edit', 'Wrap detail', 'Neutral palette']],
    ['sand-trousers', 'The Sand Everyday Trouser', 'trousers', 'Sand', '#d6cdb9', 2490, 'An easy ankle-length trouser with a relaxed leg and drawstring waist.', ['Everyday edit', 'Relaxed leg', 'Drawstring waist']],
    ['ivory-blouse', 'The Ivory Ribbon Blouse', 'top', 'Ivory', '#f4eee2', 2190, 'A delicate ivory blouse with a soft ribbon neckline, ready to personalize with the studio.', ['Ribbon neckline', 'Lightweight look', 'Studio detail']],
    ['cotton-tee', 'The Ecru Essential Tee', 'top', 'Ecru', '#e4dac5', 990, 'A softly textured essential with a classic round neckline and an effortless everyday feel.', ['Everyday essential', 'Round neckline', 'Soft texture']],
    ['ribbon-blouse', 'The Cloud Puff-Sleeve Top', 'top', 'Cloud', '#f0eeea', 2290, 'A romantic square neckline and softly gathered sleeves in a light neutral palette.', ['Square neckline', 'Gathered sleeves', 'Romantic edit']],
    ['terracotta-tee', 'The Marigold Relaxed Tee', 'top', 'Marigold', '#e87816', 1190, 'A relaxed short-sleeve tee in a warm marigold tone. A full garment photo is available for local virtual try-on.', ['Relaxed fit', 'Short sleeves', 'Try-on photo available']]
];
async function main() {
    await mongoose.connect(config.mongodbUri, { dbName: config.databaseName, autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 12000 });
    assertIntegrationDatabase(mongoose.connection);
    let inserted = 0, retained = 0;
    try {
        for (const [index, item] of items.entries()) {
            const [slug, productName, category, color, hex, price, longDescription, features] = item;
            const _id = new mongoose.Types.ObjectId('67202600000000000000000' + index);
            const data = { _id, productName, catalogueVisibility: 'storefront', image: `/images/catalogue/${slug}.jpg`, imageAlt: `${productName} — editorial garment photograph`, category, colors: [{ name: color, hex }], pricing: { newPrice: price, strikePrice: price, discountPercentage: 0 }, shortContent: features.slice(0, 2), features, availableSizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'], longDescription, initialQuantity: 1 };
            if (slug === 'terracotta-tee') Object.assign(data, { tryOnImage: data.image, tryOnCategory: 'tops' });
            const validated = new Product(data); await validated.validate();
            const existing = await Product.findById(_id).lean();
            if (existing) {
                if (existing.productName !== productName || existing.catalogueVisibility !== 'storefront') throw new Error('Demo product ID collision; no record changed');
                retained++; continue;
            }
            await Product.create(data); inserted++;
        }
        console.log(JSON.stringify({ database: config.databaseName, inserted, retained, existingRecordsUpdated: 0 }));
    } finally { await mongoose.disconnect(); }
}
if (require.main === module) main().catch(error => { console.error(JSON.stringify({ status: 'storefront-demo-failed', errorClass: error.name })); process.exitCode = 1; });
module.exports = { items };
