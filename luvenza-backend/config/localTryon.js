const os = require('node:os');
const path = require('node:path');
const root = path.resolve(process.env.LUVENZA_AI_HOME || path.join(process.env.LOCALAPPDATA ||
    path.join(os.homedir(), '.local', 'share'), 'Luvenza', 'tryon-v1.5'));
module.exports = {
    root, python: path.join(root, 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'),
    weights: path.join(root, 'weights'), cache: path.join(root, 'cache'),
    ready: path.join(root, 'ready-v1.json'), worker: path.join(__dirname, '../ai/infer.py')
};
