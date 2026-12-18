import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

export const CONFIG_PATH = process.env.HEARTH_CONFIG_PATH
  ? path.resolve(process.env.HEARTH_CONFIG_PATH)
  : path.join(ROOT, 'hearth.config.json');

function expandPath(value) {
  return String(value ?? '').replace(/^~(?=$|\/)/, os.homedir());
}

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    return {};
  }
}

export const CONFIG = readConfig();

/** The journal database. Proton Drive by default, if the config says so. */
export const DATA_DIR = process.env.HEARTH_DATA_DIR
  ? path.resolve(expandPath(process.env.HEARTH_DATA_DIR))
  : CONFIG.dataDir
    ? path.resolve(expandPath(CONFIG.dataDir))
    : path.join(os.homedir(), '.hearth');

export const DB_PATH = path.join(DATA_DIR, 'hearth.db');

/** Images added to entries are copied here, next to the database, on Proton Drive. */
export const MEDIA_DIR = path.join(DATA_DIR, 'media');

/** Where "Publish to website" writes by default: the local clone of the site. */
export const DEFAULT_SITE_DIR = CONFIG.siteDir
  ? path.resolve(expandPath(CONFIG.siteDir))
  : process.env.HEARTH_PACKAGED
    ? ''
    : ROOT;

export const PROJECT_ROOT = ROOT;
