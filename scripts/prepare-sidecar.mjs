#!/usr/bin/env node
/* Fetch the Node runtime that ships inside the desktop app.
   Usage:
     node scripts/prepare-sidecar.mjs
     node scripts/prepare-sidecar.mjs --platform darwin-x64 --target x86_64-apple-darwin
*/
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const NODE_VERSION = process.env.HEARTH_NODE_VERSION || '24.13.1';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index !== -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

function hostPlatform() {
  if (process.platform === 'darwin') return `darwin-${process.arch === 'arm64' ? 'arm64' : 'x64'}`;
  if (process.platform === 'win32') return 'win-x64';
  return `linux-${process.arch === 'arm64' ? 'arm64' : 'x64'}`;
}

function hostTarget() {
  if (process.platform === 'darwin') {
    return process.arch === 'arm64' ? 'aarch64-apple-darwin' : 'x86_64-apple-darwin';
  }
  if (process.platform === 'win32') return 'x86_64-pc-windows-msvc';
  return 'x86_64-unknown-linux-gnu';
}

const platform = arg('platform', hostPlatform());
const target = arg('target', hostTarget());
const isWindows = platform.startsWith('win');
const isMac = platform.startsWith('darwin');

const archiveName = `node-v${NODE_VERSION}-${platform}.${isWindows ? 'zip' : 'tar.gz'}`;
const url = `https://nodejs.org/dist/v${NODE_VERSION}/${archiveName}`;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'hearth-node-'));
const archive = path.join(temp, archiveName);

console.log(`Fetching ${url}`);
const response = await fetch(url);
if (!response.ok) {
  console.error(`Node download failed: HTTP ${response.status}`);
  process.exit(1);
}
fs.writeFileSync(archive, Buffer.from(await response.arrayBuffer()));

let extracted = spawnSync('tar', ['-xf', archive, '-C', temp], { stdio: 'inherit' });
if (extracted.status !== 0 && isWindows) {
  extracted = spawnSync('powershell', [
    '-NoProfile',
    '-Command',
    `Expand-Archive -LiteralPath '${archive.replace(/'/g, "''")}' -DestinationPath '${temp.replace(/'/g, "''")}' -Force`,
  ], { stdio: 'inherit' });
}
if (extracted.status !== 0) {
  console.error('Could not unpack the Node runtime.');
  process.exit(1);
}

const folder = fs.readdirSync(temp).find((name) => name.startsWith(`node-v${NODE_VERSION}-`));
if (!folder) {
  console.error('The Node archive had an unexpected shape.');
  process.exit(1);
}

const source = path.join(temp, folder, isWindows ? 'node.exe' : path.join('bin', 'node'));
const binaries = path.join(ROOT, 'src-tauri', 'binaries');
fs.mkdirSync(binaries, { recursive: true });
const destination = path.join(binaries, `hearth-node-${target}${isWindows ? '.exe' : ''}`);
fs.copyFileSync(source, destination);

if (!isWindows) fs.chmodSync(destination, 0o755);
if (isMac) {
  // Stripping breaks Node's signature; macOS kills the sidecar without a new one.
  spawnSync('strip', ['-x', destination], { stdio: 'ignore' });
  const signed = spawnSync('codesign', ['--force', '--sign', '-', destination], { stdio: 'inherit' });
  if (signed.status !== 0) {
    console.error('Ad-hoc signing failed for the Node sidecar.');
    process.exit(1);
  }
}

const size = (fs.statSync(destination).size / 1024 / 1024).toFixed(0);
console.log(`Sidecar ready: ${path.relative(ROOT, destination)} (${size} MB)`);
fs.rmSync(temp, { recursive: true, force: true });
