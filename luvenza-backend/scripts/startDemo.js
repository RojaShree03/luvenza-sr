'use strict';

const { spawn } = require('node:child_process');

function databaseName(uri) {
  try { return decodeURIComponent(new URL(uri).pathname.replace(/^\//, '')); }
  catch { return ''; }
}

function environmentForDemo(env = process.env) {
  const candidates = [env.MONGODB_URI, env.MONGO_URI, env.ACADEMIC_DEMO_MONGODB_URI].filter(Boolean);
  if (!candidates.length || candidates.some(uri => databaseName(uri) !== 'luvenza_demo')) {
    throw new Error('Demo startup refused: every configured MongoDB URI must target exactly luvenza_demo.');
  }
  return { ...env, DEMO_MODE: '1' };
}

function main() {
  let env;
  try { env = environmentForDemo(); }
  catch (error) { console.error(error.message); process.exitCode = 1; return; }
  const child = spawn(process.execPath, ['server.js'], { stdio: 'inherit', env });
  child.on('error', error => { console.error(`Demo backend failed to start: ${error.code || error.name}`); process.exitCode = 1; });
  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    else process.exitCode = code ?? 1;
  });
}

if (require.main === module) main();

module.exports = { databaseName, environmentForDemo };
