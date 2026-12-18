import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openStore, DATA_DIR, DB_PATH, today, splitTags } from './store.js';
import { DEFAULT_SITE_DIR, CONFIG_PATH, MEDIA_DIR } from './config.js';
import { publishEntry, postFileName } from './publish.js';
import { testConnection } from './health.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const DIST = process.env.HEARTH_DIST
  ? path.resolve(process.env.HEARTH_DIST)
  : path.join(ROOT, 'dist');
const PORT = Number(process.env.HEARTH_PORT || 5188);
const HOST = '127.0.0.1';

const store = openStore();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(payload);
}

function readBody(req, limit = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('That is too much text for one request.'), { code: 'TOO_LARGE' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('That request was not valid JSON.'), { code: 'BAD_JSON' }));
      }
    });
    req.on('error', reject);
  });
}

function defaultSiteDir() {
  return DEFAULT_SITE_DIR;
}

function siteDir() {
  return store.getSetting('siteDir', defaultSiteDir());
}

function resolveLocalImage(raw) {
  const cleaned = decodeURIComponent(String(raw || '')).replace(/^file:\/\//, '');
  const base = siteDir();
  const candidates = path.isAbsolute(cleaned)
    ? [cleaned]
    : [
        path.resolve(DATA_DIR, cleaned),
        path.resolve(base, cleaned),
        path.resolve(base, 'content', cleaned),
        path.resolve(ROOT, cleaned),
      ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    } catch {
      /* keep looking */
    }
  }
  return null;
}

async function route(req, res, url) {
  const { pathname, searchParams } = url;
  const method = req.method || 'GET';

  if (pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      db: DB_PATH,
      dataDir: DATA_DIR,
      siteDir: siteDir(),
      today: today(),
      checks: testConnection(store),
    });
  }

  if (pathname === '/api/entries' && method === 'GET') {
    return sendJson(res, 200, { entries: store.list() });
  }

  if (pathname === '/api/entries' && method === 'POST') {
    const body = await readBody(req);
    const entry = store.create({
      title: body.title ?? '',
      date: body.date || today(),
      summary: body.summary ?? '',
      tags: splitTags(body.tags),
      draft: body.draft === undefined ? true : Boolean(body.draft),
      category: body.category,
      visibility: body.visibility,
      markdown: body.markdown ?? '',
    });
    return sendJson(res, 201, { entry });
  }

  if (pathname === '/api/categories' && method === 'GET') {
    return sendJson(res, 200, { categories: store.categories() });
  }

  if (pathname === '/api/categories' && method === 'POST') {
    const body = await readBody(req);
    const name = String(body.name ?? '').trim();
    if (!name) {
      return sendJson(res, 400, { error: 'A category needs a name. Even a bad one.' });
    }
    store.addCategory(name);
    return sendJson(res, 201, { categories: store.categories() });
  }

  const categoryMatch = /^\/api\/categories\/(.+)$/.exec(pathname);
  if (categoryMatch && method === 'DELETE') {
    const name = decodeURIComponent(categoryMatch[1]);
    if (name === 'Journal') {
      return sendJson(res, 400, { error: 'Journal stays. It was here first.' });
    }
    const removed = store.removeCategory(name);
    if (!removed) return sendJson(res, 404, { error: 'No such category. It may have left already.' });
    return sendJson(res, 200, { categories: store.categories() });
  }

  const entryMatch = /^\/api\/entries\/(\d+)$/.exec(pathname);
  if (entryMatch) {
    const id = Number(entryMatch[1]);
    if (method === 'GET') {
      const entry = store.get(id);
      if (!entry) return sendJson(res, 404, { error: "That entry isn't here. Maybe it never was." });
      return sendJson(res, 200, { entry });
    }
    if (method === 'PUT' || method === 'PATCH') {
      const body = await readBody(req);
      const entry = store.update(id, body);
      if (!entry) return sendJson(res, 404, { error: "That entry isn't here. Maybe it never was." });
      return sendJson(res, 200, { entry });
    }
    if (method === 'DELETE') {
      const ok = store.remove(id);
      if (!ok) return sendJson(res, 404, { error: 'Nothing to delete. It was already gone.' });
      return sendJson(res, 200, { ok: true });
    }
  }

  const publishMatch = /^\/api\/entries\/(\d+)\/publish$/.exec(pathname);
  if (publishMatch && method === 'POST') {
    const entry = store.get(Number(publishMatch[1]));
    if (!entry) return sendJson(res, 404, { error: "That entry isn't here, so there's nothing to publish." });
    if (entry.visibility !== 'site') {
      return sendJson(res, 409, {
        error: 'private_entry',
        message: 'This entry is private. Switch it to Website first; until then it only lives in your journal.',
      });
    }
    const body = await readBody(req);
    const dir = body.siteDir ? String(body.siteDir) : siteDir();
    try {
      const result = publishEntry(entry, {
        siteDir: dir,
        overwrite: Boolean(body.overwrite),
        variant: Boolean(body.variant),
      });
      const updated = store.markPublished(entry.id, result.relative);
      return sendJson(res, 200, {
        ...result,
        entry: updated,
        onDisk: fs.readFileSync(result.path, 'utf8'),
      });
    } catch (error) {
      if (error.code === 'EXISTS') {
        return sendJson(res, 409, {
          error: 'exists',
          message: `${error.relative} already exists. Overwrite it?`,
          path: error.relative,
          fileName: postFileName(entry),
          existing: error.existing,
        });
      }
      return sendJson(res, 400, {
        error: error.code || 'publish_failed',
        message: error.message || 'The publish did not go through. The file is still safe on your disk.',
      });
    }
  }

  if (pathname === '/api/publish/preview' && method === 'GET') {
    const id = Number(searchParams.get('id') || 0);
    const entry = store.get(id);
    if (!entry) return sendJson(res, 404, { error: "That entry isn't here." });
    return sendJson(res, 200, { fileName: postFileName(entry), siteDir: siteDir() });
  }

  if (pathname === '/api/settings') {
    if (method === 'GET') {
      return sendJson(res, 200, {
        settings: { siteDir: siteDir() },
        dbPath: DB_PATH,
        dataDir: DATA_DIR,
        defaultSiteDir: defaultSiteDir(),
      });
    }
    if (method === 'PUT') {
      const body = await readBody(req);
      if (body.siteDir !== undefined) {
        const value = String(body.siteDir).trim();
        if (value) {
          const resolved = path.resolve(value.replace(/^~(?=$|\/)/, os.homedir()));
          if (!fs.existsSync(resolved)) {
            return sendJson(res, 400, {
              error: 'missing_folder',
              message: `No folder at ${resolved}. Hearth checked twice.`,
            });
          }
          store.setSetting('siteDir', resolved);
        } else {
          store.setSetting('siteDir', defaultSiteDir());
        }
      }
      return sendJson(res, 200, { settings: { siteDir: siteDir() } });
    }
  }

  if (pathname === '/api/media' && method === 'POST') {
    const body = await readBody(req, 1024 * 1024);
    const source = String(body.path ?? '').trim().replace(/^~(?=$|\/)/, os.homedir());
    if (!source) return sendJson(res, 400, { error: 'No image path was given.' });

    const absolute = path.isAbsolute(source)
      ? source
      : [path.resolve(process.cwd(), source), path.resolve(siteDir(), source)].find((candidate) => fs.existsSync(candidate));
    if (!absolute || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) {
      return sendJson(res, 404, { error: "That image isn't where you said it was." });
    }
    const ext = path.extname(absolute).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg', '.bmp'].includes(ext)) {
      return sendJson(res, 415, { error: 'That is not an image Hearth knows how to keep.' });
    }
    if (fs.statSync(absolute).size > 40 * 1024 * 1024) {
      return sendJson(res, 413, { error: 'That image is enormous. Hearth has limits, and they are 40 MB.' });
    }

    try {
      const bytes = fs.readFileSync(absolute);
      const digest = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
      const stem = path.basename(absolute, ext).toLowerCase().replace(/[^\w.-]+/g, '-').slice(0, 60) || 'image';
      const name = `${stem}-${digest}${ext}`;
      fs.mkdirSync(MEDIA_DIR, { recursive: true });
      const destination = path.join(MEDIA_DIR, name);
      if (!fs.existsSync(destination)) fs.writeFileSync(destination, bytes);
      const relative = `media/${name}`;
      return sendJson(res, 201, {
        path: relative,
        url: `/api/image?p=${encodeURIComponent(relative)}`,
        bytes: bytes.length,
        stored: destination,
      });
    } catch (error) {
      return sendJson(res, 500, {
        error: 'media_failed',
        message: `That image could not be copied into the journal. ${error.message}`,
      });
    }
  }

  if (pathname === '/api/image' && method === 'GET') {
    const found = resolveLocalImage(searchParams.get('p') || '');
    if (!found) return sendJson(res, 404, { error: "That image isn't where you said it was." });
    const ext = path.extname(found).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg', '.bmp'].includes(ext)) {
      return sendJson(res, 415, { error: 'That is not an image Hearth knows how to show.' });
    }
    try {
      const stat = fs.statSync(found);
      if (stat.size > 40 * 1024 * 1024) return sendJson(res, 413, { error: 'That image is enormous.' });
      const type = MIME[path.extname(found).toLowerCase()] || 'application/octet-stream';
      res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
      return fs.createReadStream(found).pipe(res);
    } catch {
      return sendJson(res, 500, { error: 'Could not read that file. It may be shy.' });
    }
  }

  return sendJson(res, 404, { error: 'No such corner of the house.' });
}

function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = '/index.html';

  if (!fs.existsSync(DIST)) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(`<!doctype html><meta charset="utf-8"><body style="background:#0C1613;color:#EDE8D8;font-family:Georgia,serif;padding:3rem;line-height:1.7">
      <h1>Hearth is not built yet.</h1>
      <p style="color:#A2AFA4">Run <code style="color:#FFC46B">npm run build</code>, or use <code style="color:#FFC46B">npm run dev</code> which skips this whole problem.</p>`);
  }

  const target = path.join(DIST, path.normalize(pathname).replace(/^([/\\])+/, ''));
  const resolved = path.resolve(target);
  if (!resolved.startsWith(DIST + path.sep) && resolved !== DIST) {
    res.writeHead(403);
    return res.end('No.');
  }

  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    const index = path.join(DIST, 'index.html');
    if (fs.existsSync(index)) {
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy':
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      });
      return fs.createReadStream(index).pipe(res);
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('Not found.');
  }

  const type = MIME[path.extname(resolved).toLowerCase()] || 'application/octet-stream';
  if (type.startsWith('text/html')) {
    res.setHeader(
      'content-security-policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    );
  }
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
  return fs.createReadStream(resolved).pipe(res);
}

// If the desktop shell dies, do not leave a server behind holding the database.
const parentPid = Number(process.env.HEARTH_PARENT_PID || 0);
if (parentPid > 0) {
  setInterval(() => {
    try {
      process.kill(parentPid, 0);
    } catch {
      process.exit(0);
    }
  }, 3000).unref();
}

export function startServer({ port = PORT, host = HOST } = {}) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${HOST}:${port}`);
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');

    // Local only: a page on the open internet should not be able to poke this API.
    const origin = req.headers.origin;
    if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) {
      res.writeHead(403, { 'content-type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: 'This API answers to this machine only.' }));
    }

    if (url.pathname.startsWith('/api/')) {
      try {
        await route(req, res, url);
      } catch (error) {
        if (!res.headersSent) {
          sendJson(res, error.code === 'TOO_LARGE' ? 413 : 500, {
            error: error.code || 'server_error',
            message: error.message || 'Something broke on the server, which is embarrassing.',
          });
        }
      }
      return;
    }

    serveStatic(req, res, url);
  });

  return new Promise((resolve) => {
    server.listen(port, host, () => resolve(server));
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  startServer().then(() => {
    console.log(`\n  Hearth is awake → http://${HOST}:${PORT}`);
    console.log(`  Database: ${DB_PATH}`);
    console.log(`  Config:   ${CONFIG_PATH}`);
    console.log(`  Posts go to: ${path.join(siteDir(), 'content', 'posts')}`);
    console.log('  Nothing leaves this machine.\n');
  });
}
