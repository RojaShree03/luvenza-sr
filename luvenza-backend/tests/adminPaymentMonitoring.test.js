const assert = require('node:assert/strict');
const test = require('node:test');
const payments = require('../repositories/paymentRepository');
const controller = require('../controllers/adminPaymentController');
const routes = require('../routes/adminRoutes');

const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });

test('admin payment monitor returns bounded read-only payment summary data', async t => {
    const original = payments.findRecentPaymentAttempts;
    payments.findRecentPaymentAttempts = async options => {
        assert.deepEqual(options, { limit: 25 });
        return [{ _id: 'payment-1', status: 'captured', amountMinor: 12500, currency: 'INR' }];
    };
    t.after(() => { payments.findRecentPaymentAttempts = original; });
    const res = response();
    await controller.getRecentPayments({ query: { limit: '25' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.count, 1);
    assert.equal(res.body.payments[0].status, 'captured');
});

test('admin payment monitor rejects invalid limits without querying the repository', async t => {
    const original = payments.findRecentPaymentAttempts;
    payments.findRecentPaymentAttempts = async () => { throw new Error('unexpected repository call'); };
    t.after(() => { payments.findRecentPaymentAttempts = original; });
    const res = response();
    await controller.getRecentPayments({ query: { limit: '201' } }, res);
    assert.equal(res.statusCode, 400);
});

test('payment monitoring is mounted in the admin-only router', () => {
    const route = routes.stack.find(layer => layer.route?.path === '/payments');
    assert.ok(route);
    assert.equal(route.route.methods.get, true);
    const middlewareIndex = routes.stack.findIndex(layer => layer.name === 'authMiddleware');
    const routeIndex = routes.stack.indexOf(route);
    assert.ok(middlewareIndex >= 0 && middlewareIndex < routeIndex);
});
