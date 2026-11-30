const assert = require('node:assert/strict');
const test = require('node:test');
const Order = require('../models/order');
const User = require('../models/user');
const tailor = require('../controllers/tailorController');
const delivery = require('../controllers/deliveryController');
const tailorRoutes = require('../routes/tailorRoutes');

const orderId = '64b000000000000000000021';
const tailorId = '64b000000000000000000022';
const partnerId = '64b000000000000000000023';
const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
});
const stub = (t, object, name, replacement) => {
    const original = object[name]; object[name] = replacement;
    t.after(() => { object[name] = original; });
};

test('tailor progress moves only its assigned production order into quality review atomically', async t => {
    stub(t, Order, 'findOneAndUpdate', async (filter, update, options) => {
        assert.deepEqual(filter, {
            _id: orderId,
            assignedTailor: tailorId,
            status: { $in: ['In_Production', 'tailoring'] }
        });
        assert.equal(update.$set.status, 'Quality_Check');
        assert.equal(update.$push.activityHistory.role, 'tailor');
        assert.equal(update.$push.activityHistory.description, 'Stitching complete');
        assert.equal(options.runValidators, true);
        return { _id: orderId, status: 'Quality_Check' };
    });
    const res = response();
    await tailor.updateTailoringProgress({
        params: { id: orderId }, user: { _id: tailorId }, body: { note: 'Stitching complete' }
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.order.status, 'Quality_Check');
});

test('tailor progress conflicts when the order is no longer in production or assigned', async t => {
    stub(t, Order, 'findOneAndUpdate', async () => null);
    const res = response();
    await tailor.updateTailoringProgress({ params: { id: orderId }, user: { _id: tailorId }, body: {} }, res);
    assert.equal(res.statusCode, 409);
});

test('delivery partner cannot advance a shipped order before accepting it', async t => {
    stub(t, Order, 'findOne', async () => ({ _id: orderId, status: 'Shipped', deliveryDetails: {} }));
    stub(t, Order, 'findOneAndUpdate', async () => { throw new Error('must not write before acceptance'); });
    const res = response();
    await delivery.updateDeliveryStatus({
        params: { id: orderId }, user: { _id: partnerId }, body: { status: 'Out_For_Delivery' }
    }, res);
    assert.equal(res.statusCode, 409);
    assert.match(res.body.message, /accept this delivery/i);
});

test('delivery partner cannot dispatch without a complete customer address', async t => {
    stub(t, Order, 'findOne', async () => ({
        _id: orderId,
        customerId: '64b000000000000000000024',
        assignedDeliveryPartner: partnerId,
        status: 'Shipped',
        deliveryDetails: { acceptedAt: new Date() }
    }));
    stub(t, User, 'findById', () => ({ select: async () => ({ address: { addressLine1: '12 Silk Lane' } }) }));
    stub(t, Order, 'findOneAndUpdate', async () => { throw new Error('must not dispatch without address'); });
    const res = response();
    await delivery.updateDeliveryStatus({
        params: { id: orderId }, user: { _id: partnerId }, body: { status: 'Out_For_Delivery' }
    }, res);
    assert.equal(res.statusCode, 409);
    assert.match(res.body.message, /complete a delivery address/i);
});

test('tailor progress route remains behind authenticated tailor authorization', () => {
    const route = tailorRoutes.stack.find(layer => layer.route?.path === '/orders/:id/progress');
    assert.ok(route);
    assert.equal(route.route.methods.patch, true);
    assert.equal(tailorRoutes.stack.some(layer => layer.name === 'authMiddleware'), true);
});
