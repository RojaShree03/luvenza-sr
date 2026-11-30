'use strict';
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const test = require('node:test');
const { runWorker } = require('../services/localInferenceWorker');

function worker(exitCode, onOptions = () => {}) {
    return (_python, args, options) => {
        onOptions(args, options);
        const child = new EventEmitter();
        child.kill = () => queueMicrotask(() => child.emit('close', null));
        if (exitCode !== null) setImmediate(() => child.emit('close', exitCode));
        return child;
    };
}
test('worker runs offline without shell interpolation or database/provider credentials', async () => {
    await runWorker(['person', 'garment', 'result', 'weights', 'tops', 'cpu'], undefined,
        Date.now() + 1000, worker(0, (args, options) => {
            assert.equal(args[0], '-I');
            assert.equal(options.shell, false);
            assert.equal(options.env.HF_HUB_OFFLINE, '1');
            for (const key of ['MONGODB_URI', 'JWT_SECRET', 'RAZORPAY_KEY_SECRET', 'HF_TOKEN']) {
                assert.equal(options.env[key], undefined);
            }
        }));
});
for (const [exitCode, code] of [[2, 'TRYON_INVALID_IMAGES'], [3, 'TRYON_MEMORY'], [4, 'TRYON_BUSY']]) {
    test('worker translates ' + code, async () => {
        await assert.rejects(runWorker([], undefined, Date.now() + 1000, worker(exitCode)), { code });
    });
}
test('worker kills a job at its deadline and rejects after the worker closes', async () => {
    await assert.rejects(runWorker([], undefined, Date.now() + 15, worker(null)), { code: 'TRYON_TIMEOUT' });
});
test('an already cancelled request cannot launch a worker', async () => {
    await assert.rejects(runWorker([], AbortSignal.abort(), Date.now() + 1000, () => {
        assert.fail('cancelled request spawned a worker');
    }), { code: 'TRYON_FAILED' });
});
