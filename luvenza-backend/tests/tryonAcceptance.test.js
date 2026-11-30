const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const Customization = require('../models/customization');
const TryOn = require('../models/tryOn');

const owner = '64b000000000000000000001';
const design = '64b000000000000000000003';
function controllerWith(engine) {
    const enginePath = require.resolve('../services/imageGenerationService');
    const controllerPath = require.resolve('../controllers/tryonController');
    const priorEngine = require.cache[enginePath];
    const priorController = require.cache[controllerPath];
    engine.isConfigured = true;
    require.cache[enginePath] = { id: enginePath, filename: enginePath, loaded: true, exports: engine };
    delete require.cache[controllerPath];
    try { return require(controllerPath); }
    finally {
        if (priorEngine) require.cache[enginePath] = priorEngine; else delete require.cache[enginePath];
        if (priorController) require.cache[controllerPath] = priorController; else delete require.cache[controllerPath];
    }
}
function request() {
    return { user: { _id: owner }, body: { customizationId: design, category: 'tops' },
        files: { previewImage: [{ path: 'person-photo' }], garmentImage: [{ path: 'garment-photo' }] } };
}
function response() {
    return { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}
function prepare(t, previous = null) {
    const deleted = [];
    t.mock.method(fs, 'unlink', async file => deleted.push(file));
    t.mock.method(Customization, 'findOne', async () => ({ _id: design, userId: owner }));
    t.mock.method(TryOn, 'findOne', () => ({ select: () => ({ lean: async () => previous }) }));
    return deleted;
}
test('generated preview is saved only after inference, with an atomic generation cap and both uploads removed', async t => {
    const deleted = prepare(t);
    const events = [];
    const image = 'data:image/jpeg;base64,generated';
    const controller = controllerWith(async inputs => {
        assert.equal(inputs.personPath, 'person-photo');
        assert.equal(inputs.garmentPath, 'garment-photo');
        events.push('inference');
        return image;
    });
    t.mock.method(TryOn, 'updateOne', async (filter, update) => {
        events.push('insert');
        assert.deepEqual(filter, { customerId: owner, customizationId: design });
        assert.equal(update.$setOnInsert._id, design);
    });
    t.mock.method(TryOn, 'findOneAndUpdate', (filter, update) => {
        events.push('save');
        assert.deepEqual(filter.$expr, { $lt: ['$generationCount', '$maxGenerations'] });
        assert.equal(update.$inc.generationCount, 1);
        assert.equal(update.$push.generatedPreviews.previewImage, image);
        return { select: async () => ({ generationCount: 1, maxGenerations: 3 }) };
    });
    const res = response();
    await controller.generateTryOn(request(), res);
    assert.equal(res.statusCode, 201);
    assert.deepEqual(events, ['inference', 'insert', 'save']);
    assert.equal(res.body.data.remainingGenerations, 2);
    assert.deepEqual(deleted.sort(), ['garment-photo', 'person-photo']);
});
test('exhausted design does not run inference or write preview history', async t => {
    const deleted = prepare(t, { generationCount: 3, maxGenerations: 3 });
    const controller = controllerWith(async () => assert.fail('No inference after the design limit'));
    t.mock.method(TryOn, 'updateOne', async () => assert.fail('No writes after the design limit'));
    const res = response();
    await controller.generateTryOn(request(), res);
    assert.equal(res.statusCode, 409);
    assert.equal(deleted.length, 2);
});
test('failed inference consumes no generation and removes both uploaded photos', async t => {
    const deleted = prepare(t);
    const controller = controllerWith(async () => { throw Object.assign(new Error('Timed out'), { code: 'TRYON_TIMEOUT', statusCode: 504 }); });
    t.mock.method(TryOn, 'updateOne', async () => assert.fail('No writes before successful inference'));
    const res = response();
    await controller.generateTryOn(request(), res);
    assert.equal(res.statusCode, 504);
    assert.equal(res.body.code, 'TRYON_TIMEOUT');
    assert.equal(deleted.length, 2);
});
test('a concurrent generation cap rejects the save without exposing an unsaved preview', async t => {
    const deleted = prepare(t);
    const controller = controllerWith(async () => 'generated-image');
    t.mock.method(TryOn, 'updateOne', async () => {});
    t.mock.method(TryOn, 'findOneAndUpdate', () => ({ select: async () => null }));
    const res = response();
    await controller.generateTryOn(request(), res);
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.data, undefined);
    assert.equal(deleted.length, 2);
});
