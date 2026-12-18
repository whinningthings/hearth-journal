import { spawn } from 'node:child_process';

const children = [];

function run(command, args, name) {
  const child = spawn(command, args, {
    stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, FORCE_COLOR: '1' },
  });
  child.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.log(`\n  ${name} stopped (${code}). Taking the other one with it.`);
      shutdown(code);
    }
  });
  children.push(child);
  return child;
}

let closing = false;
function shutdown(code = 0) {
  if (closing) return;
  closing = true;
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 120);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

run(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], 'server');
run('npx', ['vite'], 'vite');

console.log('\n  Hearth: API on 127.0.0.1:5188, UI on http://127.0.0.1:5173');
console.log('  Everything stays on this machine.\n');
