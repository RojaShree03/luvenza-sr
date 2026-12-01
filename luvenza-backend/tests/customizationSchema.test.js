'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { schemaForCategory, validateDesignOptions } = require('../config/customizationSchema');
const { collections, products, categoryRecords, collectionRecords } = require('../data/academicCatalogue');
const Product = require('../models/product');
const Customization = require('../models/customization');
const mongoose = require('mongoose');
const { matchesCommittedOrderIntent } = require('../utils/checkoutIntent');

test('advanced option counts and category rules are stable', () => {
  const dress = schemaForCategory('dress');
  const trouser = schemaForCategory('trousers');
  assert.equal(dress.options.neck.length, 14);
  assert.equal(dress.options.sleeve.length, 14);
  assert.equal(dress.options.silhouette.length, 13);
  assert.equal(trouser.options.neck, undefined);
  assert.equal(trouser.options.sleeve, undefined);
  assert.deepEqual(trouser.options.silhouette.map(item => item.visual), ['straight', 'relaxed', 'fitted', 'flared']);
});

test('unsupported combinations and unavailable fabrics fail server validation', () => {
  const product = { category: 'dress', supportedFabrics: ['linen'], colors: [] };
  assert.match(validateDesignOptions({ sleeve: { name: 'Sleeveless', visual: 'sleeveless' }, sleeveLength: { name: 'Full', visual: 'full' } }, product), /Sleeveless/);
  assert.match(validateDesignOptions({ fabric: { name: 'Silk', visual: 'silk' } }, product), /unavailable/);
  assert.match(validateDesignOptions({ neck: { name: 'Invented', visual: 'invented' } }, product), /Unsupported/);
  assert.match(validateDesignOptions({ neck: { name: 'Round neck', visual: 'round' } }, { category: 'trousers' }), /Unsupported/);
  assert.equal(validateDesignOptions({ fabric: { name: 'Linen', visual: 'linen' } }, product), null);
  assert.match(validateDesignOptions(JSON.parse('{"constructor":{"name":"unsafe"}}'), product), /Unsupported/);
  assert.equal(schemaForCategory('__proto__').category, 'dress');
  assert.match(validateDesignOptions({ color: { name: 'Incomplete' } }, { category: 'dress', colors: [{ name: 'Incomplete' }] }), /Unsupported colour/);
});

test('academic catalogue is 48 unique records in the required collection sizes', () => {
  assert.equal(products.length, 48);
  assert.equal(categoryRecords.length, 8);
  assert.equal(collectionRecords.length, 8);
  assert.deepEqual(Object.fromEntries(collections.map(item => [item.key, item.entries.length])), { western: 8, ethnic: 8, 'blouse-studio': 6, 'evening-party': 6, workwear: 4, everyday: 6, festive: 6, 'co-ord': 4 });
  assert.equal(new Set(products.map(item => item._id)).size, 48);
  for (const product of products) assert.equal(validateDesignOptions(product.defaultDesign, product), null);
});

test('server price rules reject invalid catalogue pricing', async () => {
  const invalid = new Product({ ...products[0], _id: undefined, pricing: { newPrice: -1, strikePrice: 100, discountPercentage: 20 } });
  await assert.rejects(invalid.validate(), /newPrice/);
});

test('checkout recovery binds saved design and measurement snapshots to the Order', () => {
  const item = { productId: '6700000000000000000007d0', customizationId: '6700000000000000000007d1', productName: 'Sample', quantity: 1, selectedSize: 'M', unitPrice: 2490, itemTotal: 2490, designSnapshot: { neck: { name: 'V-neck', visual: 'v' } }, measurementSnapshot: { bust: 90, unit: 'cm' } };
  const checkout = { key: 'checkout-key', committedOrderId: '6700000000000000000007d2', committedTotalAmount: 2490, committedItems: [item] };
  const order = { _id: checkout.committedOrderId, customerId: '6700000000000000000007d3', checkoutKey: checkout.key, totalAmount: 2490, items: [structuredClone(item)] };
  assert.equal(matchesCommittedOrderIntent(order, order.customerId, checkout), true);
  order.items[0].designSnapshot.neck.name = 'Round neck';
  assert.equal(matchesCommittedOrderIntent(order, order.customerId, checkout), false);
});

test('saved design options round-trip through Mongoose hydration without losing front and back detail', async () => {
  const id = () => new mongoose.Types.ObjectId();
  const designOptions = {
    schemaVersion: 2,
    fabric: { name: 'Linen', visual: 'linen' },
    neck: { name: 'Square neck', visual: 'square' },
    backNeck: { name: 'Deep V back', visual: 'deepv' },
    sleeve: { name: 'Puff sleeves', visual: 'puff' },
    sleeveLength: { name: 'Short', visual: 'short' },
    silhouette: { name: 'A-line', visual: 'aline' },
    notes: 'Synthetic design'
  };
  const saved = new Customization({ userId: id(), productId: id(), measurementId: id(), customizationName: 'Synthetic atelier design', designOptions });
  await saved.validate();
  const reopened = Customization.hydrate(saved.toObject());
  assert.deepEqual(reopened.designOptions, designOptions);
  assert.equal(reopened.status, 'pending_review');
});
