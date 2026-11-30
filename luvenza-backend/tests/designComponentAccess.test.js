const assert = require('node:assert/strict');
const test = require('node:test');
const routes = require('../routes/designComponentRoutes');

test('available design components are readable by customers while creation remains admin-only', () => {
    const rootRoutes = routes.stack.filter(layer => layer.route?.path === '/');
    const getRoute = rootRoutes.find(layer => layer.route.methods.get);
    const postRoute = rootRoutes.find(layer => layer.route.methods.post);
    assert.ok(getRoute);
    assert.ok(postRoute);
    const getHandlers = getRoute.route.stack;
    assert.ok(getHandlers.length >= 3, 'GET route includes authentication, role authorization and controller');

    const customerResponse = { status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
    let customerPassed = false;
    getHandlers[1].handle({ user: { role: 'customer' } }, customerResponse, () => { customerPassed = true; });
    assert.equal(customerPassed, true);

    const tailorResponse = { status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
    getHandlers[1].handle({ user: { role: 'tailor' } }, tailorResponse, () => assert.fail('tailors must not pass the customer component route'));
    assert.equal(tailorResponse.statusCode, 403);

    const postHandlers = postRoute.route.stack;
    let createAuthorized = false;
    postHandlers[1].handle({ user: { role: 'admin' } }, {}, () => { createAuthorized = true; });
    assert.equal(createAuthorized, true);
});
