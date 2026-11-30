'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ai = require('../config/localTryon');
const revision = '7c0f10af3f91ad4048fe9729c470a13ef905d25a';
function nvidiaAvailable() {
    const candidates = ['nvidia-smi'];
    if (process.platform === 'win32' && process.env.SystemRoot) {
        candidates.push(path.join(process.env.SystemRoot, 'System32', 'nvidia-smi.exe'));
    }
    if (process.platform === 'win32' && process.env.ProgramFiles) {
        candidates.push(path.join(process.env.ProgramFiles, 'NVIDIA Corporation', 'NVSMI', 'nvidia-smi.exe'));
    }
    return candidates.some(command => {
        const result = spawnSync(command, ['--query-gpu=name', '--format=csv,noheader'],
            { encoding: 'utf8', windowsHide: true, timeout: 5000 });
        return result.status === 0 && Boolean(result.stdout.trim());
    });
}
let device = process.argv.includes('--cpu') ? 'cpu' :
    (process.argv.includes('--cuda') || nvidiaAvailable()) ? 'cuda' : 'cpu';
console.log('Installing local inference for ' + device + '.');
const env = { ...process.env, HF_HOME: ai.cache, HF_HUB_DISABLE_TELEMETRY: '1',
    UV_PYTHON_INSTALL_DIR: path.join(ai.root, 'interpreters') };
function run(command, args, childEnv = env) {
    const result = spawnSync(command, args, { env: childEnv, stdio: 'inherit', shell: false, windowsHide: true });
    if (result.error || result.status !== 0) throw Error('Setup failed while running ' + path.basename(command));
}
try {
    fs.mkdirSync(ai.root, { recursive: true });
    if (fs.existsSync(ai.ready) && fs.existsSync(ai.python)) {
        const current = JSON.parse(fs.readFileSync(ai.ready, 'utf8'));
        const required = ['model.safetensors', 'dwpose/yolox_l.onnx', 'dwpose/dw-ll_ucoco_384.onnx'];
        if (current.device === device && current.revision === revision &&
            required.every(file => fs.existsSync(path.join(ai.weights, file))) && !process.argv.includes('--repair')) {
            console.log('The selected runtime and model are already installed. Use --repair to reinstall.');
            process.exit(0);
        }
    }
    fs.rmSync(ai.ready, { force: true });
    const bootstrap = path.join(ai.root, 'bootstrap');
    const launcher = process.platform === 'win32' ? 'py' : 'python3';
    const prefix = process.platform === 'win32' ? ['-3'] : [];
    run(launcher, [...prefix, '-m', 'pip', 'install', '--disable-pip-version-check', '--target', bootstrap, 'uv==0.9.7']);
    const uv = (...args) => run(launcher, [...prefix, '-m', 'uv', ...args], { ...env, PYTHONPATH: bootstrap });
    if (!fs.existsSync(ai.python)) uv('venv', '--python', '3.11', '--managed-python', path.join(ai.root, 'venv'));
    const probe = spawnSync(ai.python, ['-c', 'import torch;print("cuda" if torch.version.cuda else "cpu")'], { encoding: 'utf8' });
    const switchDevice = probe.status === 0 && probe.stdout.trim() !== device;
    const reinstall = switchDevice ? ['--reinstall-package', 'torch', '--reinstall-package', 'torchvision'] : [];
    const installTorch = selected => uv('pip', 'install', ...reinstall, '--python', ai.python,
        '--index-url', 'https://download.pytorch.org/whl/' + (selected === 'cuda' ? 'cu126' : 'cpu'),
        'torch==2.8.0', 'torchvision==0.23.0');
    try {
        installTorch(device);
    } catch (error) {
        if (device !== 'cuda') throw error;
        console.log('CUDA package installation failed. Installing the CPU runtime.');
        device = 'cpu';
        installTorch(device);
    }
    uv('pip', 'install', '--python', ai.python, 'git+https://github.com/fashn-AI/fashn-vton-1.5.git@' + revision);
    if (device === 'cuda') {
        const cudaProbe = spawnSync(ai.python, ['-c', 'import torch;print(torch.cuda.is_available())'],
            { encoding: 'utf8', windowsHide: true });
        if (cudaProbe.status !== 0 || cudaProbe.stdout.trim() !== 'True') {
            console.log('CUDA is unavailable to PyTorch. Installing the CPU runtime.');
            device = 'cpu';
            installTorch(device);
        }
    }
    if (device === 'cpu') {
        uv('pip', 'uninstall', '--python', ai.python, 'onnxruntime-gpu');
        uv('pip', 'install', '--reinstall-package', 'onnxruntime', '--python', ai.python, 'onnxruntime');
    }
    run(ai.python, ['-c', [
        'from pathlib import Path', 'import sys, torch', 'from huggingface_hub import hf_hub_download',
        'from fashn_vton import TryOnPipeline', 'from fashn_human_parser import FashnHumanParser',
        'root = Path(sys.argv[1])',
        'if sys.argv[2] == "cuda" and not torch.cuda.is_available(): raise RuntimeError("CUDA unavailable")',
        'hf_hub_download("fashn-ai/fashn-vton-1.5", "model.safetensors", local_dir=root)',
        'for name in ["yolox_l.onnx", "dw-ll_ucoco_384.onnx"]:',
        '    hf_hub_download("fashn-ai/DWPose", name, local_dir=root / "dwpose")',
        'FashnHumanParser(device="cpu")'
    ].join('\n'), ai.weights, device]);
    fs.writeFileSync(ai.ready, JSON.stringify({ device, revision }));
    console.log('Local try-on runtime and weights installed.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
