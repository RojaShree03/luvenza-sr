const test = require('node:test');
const assert = require('node:assert/strict');
const Product = require('../models/product');
const controller = require('../controllers/productController');
const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });
test('storefront query opts in to published catalogue products without legacy fixture guessing', async t => {
    let filter;
    t.mock.method(Product, 'find', async value => { filter = value; return [{ productName: 'The studio dress' }]; });
    const res = response();
    await controller.getAllProducts({ query: { catalogue: 'storefront' } }, res);
    assert.deepEqual(filter, { catalogueVisibility: 'storefront' });
    assert.equal(res.body.products[0].productName, 'The studio dress');
});
test('existing unscoped product interface remains available to existing consumers', async t => {
    let filter;
    t.mock.method(Product, 'find', async value => { filter = value; return []; });
    await controller.getAllProducts({}, response());
    assert.deepEqual(filter, {});
});
test('product media accepts safe local photos and rejects external or traversal URLs', async () => {
    const data = { productName: 'Studio top', pricing: { newPrice: 1000, strikePrice: 1000, discountPercentage: 0 }, shortContent: ['Demo'], features: ['Round neck'], availableSizes: ['M'], longDescription: 'A demonstration garment', catalogueVisibility: 'storefront', image: '/images/catalogue/top.jpg', category: 'top', colors: [{ name: 'Ivory', hex: '#f8f5f2' }] };
    await new Product(data).validate();
    for (const image of ['https://outside.invalid/a.jpg', '/images/../secret.jpg', 'javascript:alert(1)']) await assert.rejects(new Product({ ...data, image }).validate(), /local image asset/);
    assert.equal(new Product({ ...data, catalogueVisibility: undefined }).catalogueVisibility, 'unlisted');
});
