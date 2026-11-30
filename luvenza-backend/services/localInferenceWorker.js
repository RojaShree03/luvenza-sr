'use strict';
const { spawn } = require('node:child_process');
const ai = require('../config/localTryon');

const descriptions = {
    invalid: [400, 'TRYON_INVALID_IMAGES', 'Use a valid JPEG, PNG or WebP person photo and flat-lay garment photo.'],
    busy: [429, 'TRYON_BUSY', 'Another preview is running. Please retry when it finishes.'],
    memory: [503, 'TRYON_MEMORY', 'The local model ran out of memory.'],
    unavailable: [503, 'TRYON_PROVIDER_NOT_CONFIGURED', 'Local virtual try-on setup is incomplete.'],
    timeout: [504, 'TRYON_TIMEOUT', 'The local preview exceeded the time limit.'],
    failed: [503, 'TRYON_FAILED', 'The local model could not generate this preview.']
};
function failure(type) {
    const [statusCode, code, message] = descriptions[type];
    return Object.assign(new Error(message), { statusCode, code });
}
function runWorker(args, signal, deadline, spawnChild = spawn) {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) return reject(failure('failed'));
        const env = { HF_HOME: ai.cache, HF_HUB_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1',
            PYTHONNOUSERSITE: '1', TOKENIZERS_PARALLELISM: 'false' };
        for (const name of ['PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'HOME', 'USERPROFILE',
            'LOCALAPPDATA', 'APPDATA', 'LD_LIBRARY_PATH', 'CUDA_PATH', 'CUDA_VISIBLE_DEVICES']) {
            if (process.env[name]) env[name] = process.env[name];
        }
        const child = spawnChild(ai.python, ['-I', ai.worker, ...args], {
            cwd: ai.root, env, shell: false, windowsHide: true, stdio: 'ignore'
        });
        let timedOut = false;
        const stop = () => child.kill('SIGKILL');
        const timer = setTimeout(() => { timedOut = true; stop(); }, Math.max(1, deadline - Date.now()));
        signal?.addEventListener('abort', stop, { once: true });
        child.once('error', () => { clearTimeout(timer); signal?.removeEventListener('abort', stop); reject(failure('unavailable')); });
        child.once('close', code => {
            clearTimeout(timer);
            signal?.removeEventListener('abort', stop);
            if (timedOut) return reject(failure('timeout'));
            if (code === 0 && !signal?.aborted) return resolve();
            reject(failure(({ 2: 'invalid', 3: 'memory', 4: 'busy', 5: 'unavailable' })[code] || 'failed'));
        });
    });
}

module.exports = { runWorker, failure };
