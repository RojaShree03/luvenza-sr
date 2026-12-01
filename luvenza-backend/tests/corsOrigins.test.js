'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

const previousFrontendUrl = process.env.FRONTEND_URL;
process.env.FRONTEND_URL = 'https://luvenza.vercel.app/';
const { app, parseAllowedFrontendOrigins } = require('../server');
if (previousFrontendUrl === undefined) delete process.env.FRONTEND_URL;
else process.env.FRONTEND_URL = previousFrontendUrl;

test('configured frontend URLs normalize to exact origins without allowing arbitrary sites', () => {
    assert.deepEqual([...parseAllowedFrontendOrigins('https://luvenza.vercel.app/, http://localhost:5173/')],
        ['https://luvenza.vercel.app', 'http://localhost:5173']);
    for (const invalid of ['*', 'null', 'https://luvenza.vercel.app/other', 'file:///tmp']) {
        assert.throws(() => parseAllowedFrontendOrigins(invalid), /FRONTEND_URL/);
    }
});

test('registration preflight allows the hosted frontend and rejects unrelated origins', async t => {
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    const endpoint = `http://127.0.0.1:${server.address().port}/api/auth/register`;
    const preflight = origin => fetch(endpoint, {
        method: 'OPTIONS',
        headers: {
            Origin: origin,
            'Access-Control-Request-Method': 'POST',
            'Access-Control-Request-Headers': 'content-type,authorization,idempotency-key'
        }
    });

    const allowed = await preflight('https://luvenza.vercel.app');
    assert.equal(allowed.status, 204);
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://luvenza.vercel.app');
    assert.equal(allowed.headers.get('access-control-allow-credentials'), 'true');
    assert.match(allowed.headers.get('access-control-allow-methods'), /POST/);
    assert.equal(allowed.headers.get('access-control-allow-headers'),
        'content-type,authorization,idempotency-key');

    const rejected = await preflight('https://unrelated.example');
    assert.equal(rejected.headers.get('access-control-allow-origin'), null);
});

test('development preflight allows only the known local Vite origins', async t => {
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    const endpoint = `http://127.0.0.1:${server.address().port}/api/auth/login`;
    for (const origin of ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:5175', 'http://127.0.0.1:5175']) {
        const response = await fetch(endpoint, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,authorization' } });
        assert.equal(response.status, 204, origin);
        assert.equal(response.headers.get('access-control-allow-origin'), origin);
    }
});
