'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { validateRuntimeConfig } = require('../config/runtimeConfig');
const { assertDemoUri, assertScopedDemoUser } = require('../scripts/provisionAcademicDemoDatabase');
const { environmentForDemo } = require('../scripts/startDemo');

const validDemoEnv = overrides => ({
    MONGODB_URI: 'mongodb+srv://demo-user:secret@example.mongodb.net/luvenza_demo?retryWrites=true',
    JWT_SECRET: 'synthetic-demo-jwt-secret',
    RAZORPAY_KEY_ID: 'rzp_test_demo_key',
    RAZORPAY_KEY_SECRET: 'synthetic-test-secret',
    RAZORPAY_MAX_AMOUNT_PAISE: '1000000',
    DEMO_MODE: '1',
    ...overrides
});

test('academic demo config accepts only the isolated demo database and a Razorpay Test Mode key', () => {
    const config = validateRuntimeConfig(validDemoEnv());
    assert.equal(config.demoMode, true);
    assert.equal(config.razorpayKeyId, 'rzp_test_demo_key');
});

test('dev:demo forces demo protections even when inherited environment disables them', () => {
    const env = environmentForDemo({
        MONGODB_URI: 'mongodb+srv://demo-user:secret@example.mongodb.net/luvenza_demo?retryWrites=true',
        DEMO_MODE: '0'
    });
    assert.equal(env.DEMO_MODE, '1');
    assert.throws(() => environmentForDemo({ MONGODB_URI: 'mongodb://localhost/luvenza' }), /must target exactly luvenza_demo/);
});

test('academic demo config rejects the development and integration databases without exposing their URIs', () => {
    for (const databaseName of ['luvenza', 'luvenza_integration_test', '/luvenza_demo']) {
        const uri = `mongodb+srv://user:private@example.mongodb.net/${databaseName}`;
        assert.throws(
            () => validateRuntimeConfig(validDemoEnv({ MONGODB_URI: uri })),
            error => error.message.includes('must target luvenza_demo') && !error.message.includes('private')
        );
    }
});

test('demo seed rejects a double-slash database path before connecting', () => {
    const result = spawnSync(process.execPath, ['scripts/seedDemo.js'], {
        cwd: path.resolve(__dirname, '..'), encoding: 'utf8',
        env: {
            ...process.env,
            MONGODB_URI: 'mongodb+srv://demo-user:secret@example.mongodb.net//luvenza_demo',
            DEMO_SEED_PASSWORD: 'synthetic-demo-password',
            ALLOW_DEMO_SEED: '1',
            ACADEMIC_DEMO_DB_WRITE_APPROVED: '1',
            NODE_ENV: 'test'
        }
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /allowed only for the isolated luvenza_demo database/);
    assert.doesNotMatch(result.stderr, /secret/);
});

test('academic demo config rejects Razorpay Live Mode keys without exposing credentials', () => {
    assert.throws(
        () => validateRuntimeConfig(validDemoEnv({ RAZORPAY_KEY_ID: 'rzp_live_private' })),
        error => error.message.includes('Test Mode required') && !error.message.includes('private')
    );
});

test('local configurations keep demo restrictions disabled unless DEMO_MODE is explicitly enabled', () => {
    const config = validateRuntimeConfig(validDemoEnv({ DEMO_MODE: '0', MONGODB_URI: 'mongodb://localhost/luvenza' }));
    assert.equal(config.demoMode, false);
});

test('demo server disables Mongoose automatic collection and index creation', () => {
    const backendDirectory = path.resolve(__dirname, '..');
    const result = spawnSync(process.execPath, ['-e', `
        require('./server');
        const mongoose = require('mongoose');
        process.exit(mongoose.get('autoCreate') === false && mongoose.get('autoIndex') === false ? 0 : 1);
    `], {
        cwd: backendDirectory,
        encoding: 'utf8',
        env: { ...process.env, NODE_ENV: 'test', DEMO_MODE: '1' }
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
});

test('academic demo provisioning accepts only luvenza_demo MongoDB URIs', () => {
    assert.doesNotThrow(() => assertDemoUri('mongodb+srv://demo-user:secret@example.mongodb.net/luvenza_demo?retryWrites=true'));
    for (const databaseName of ['luvenza', 'luvenza_integration_test', 'admin', '/luvenza_demo', 'luvenza/luvenza_demo']) {
        assert.throws(
            () => assertDemoUri(`mongodb+srv://demo-user:secret@example.mongodb.net/${databaseName}`),
            error => error.message.includes('restricted to the luvenza_demo') && !error.message.includes('secret')
        );
    }
});

test('demo provisioning requires a single database-scoped readWrite role', async () => {
    const dbWithRoles = roles => ({ admin: () => ({ command: async () => ({ authInfo: { authenticatedUserRoles: roles } }) }) });
    await assert.doesNotReject(assertScopedDemoUser(dbWithRoles([{ role: 'readWrite', db: 'luvenza_demo' }])));
    for (const roles of [
        [{ role: 'readWriteAnyDatabase', db: 'admin' }],
        [{ role: 'readWrite', db: 'luvenza' }],
        [{ role: 'readWrite', db: 'luvenza_demo' }, { role: 'read', db: 'luvenza' }]
    ]) await assert.rejects(assertScopedDemoUser(dbWithRoles(roles)), /only readWrite on luvenza_demo/);
});

test('demo provisioning dry run excludes the retired try-on collection', () => {
    const result = spawnSync(process.execPath, ['scripts/provisionAcademicDemoDatabase.js'], {
        cwd: path.resolve(__dirname, '..'), encoding: 'utf8', env: { ...process.env, ACADEMIC_DEMO_MONGODB_URI: '' }
    });
    assert.equal(result.status, 0, result.stderr);
    const plan = JSON.parse(result.stdout.trim());
    assert.equal(plan.mode, 'dry-run');
    assert.equal(plan.targetDatabase, 'luvenza_demo');
    assert.ok(plan.collections.includes('payments'));
    assert.ok(plan.collections.includes('paymentwebhookevents'));
    assert.ok(!plan.collections.includes('tryons'));
});
