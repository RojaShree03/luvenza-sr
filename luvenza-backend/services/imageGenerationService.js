'use strict';
const fs = require('node:fs');
const files = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { runWorker, failure } = require('./localInferenceWorker');
const ai = require('../config/localTryon');

const categories = new Set(['tops', 'bottoms', 'one-pieces']);
let busy = false;
async function generateOutfitPreview({ personPath, garmentPath, category, signal }) {
    if (!categories.has(category) || !personPath || !garmentPath) throw failure('invalid');
    if (!generateOutfitPreview.isConfigured) throw failure('unavailable');
    if (busy) throw failure('busy');
    busy = true;
    let directory;
    try {
        directory = await files.mkdtemp(path.join(os.tmpdir(), 'luvenza-vton-'));
        const output = path.join(directory, 'result.jpg');
        const { device } = JSON.parse(await files.readFile(ai.ready, 'utf8'));
        if (!['cpu', 'cuda'].includes(device)) throw failure('unavailable');
        const inputs = [path.resolve(personPath), path.resolve(garmentPath), output, ai.weights, category];
        const deadline = Date.now() + (device === 'cpu' ? 30 : 15) * 60_000;
        try {
            await runWorker([...inputs, device], signal, deadline);
        } catch (error) {
            if (device !== 'cuda' || error.code !== 'TRYON_MEMORY' || signal?.aborted || Date.now() >= deadline) throw error;
            // The failed CUDA process has closed and released its allocations.
            await runWorker([...inputs, 'cpu'], signal, Date.now() + 30 * 60_000);
        }
        const stat = await files.stat(output);
        if (stat.size < 4 || stat.size > 1024 * 1024) throw failure('failed');
        const image = await files.readFile(output);
        if (image[0] !== 255 || image[1] !== 216 || image.at(-2) !== 255 || image.at(-1) !== 217) throw failure('failed');
        return 'data:image/jpeg;base64,' + image.toString('base64');
    } finally {
        try { if (directory) await files.rm(directory, { recursive: true, force: true }); }
        finally { busy = false; }
    }
}
Object.defineProperty(generateOutfitPreview, 'isConfigured', { configurable: true, get: () =>
    [ai.ready, ai.python, path.join(ai.weights, 'model.safetensors'),
        path.join(ai.weights, 'dwpose/yolox_l.onnx'), path.join(ai.weights, 'dwpose/dw-ll_ucoco_384.onnx')]
        .every(file => fs.existsSync(file)) });
module.exports = generateOutfitPreview;
