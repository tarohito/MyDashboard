import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const apiProc = spawn(process.execPath, ['--watch', 'server/authServer.mjs'], {
  stdio: 'inherit',
  env: process.env,
});

const viteProc = spawn(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['vite', ...args],
  {
    stdio: 'inherit',
    env: process.env,
  },
);

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  apiProc.kill(signal);
  viteProc.kill(signal);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

apiProc.on('exit', (code) => {
  if (!shuttingDown && code !== 0) {
    viteProc.kill('SIGTERM');
    process.exit(code ?? 1);
  }
});

viteProc.on('exit', (code) => {
  if (!shuttingDown) {
    apiProc.kill('SIGTERM');
    process.exit(code ?? 0);
  }
});
