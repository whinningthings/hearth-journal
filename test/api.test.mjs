import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolate the database before anything imports the store.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hearth-data-'));
const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hearth-site-'));
process.env.HEARTH_DATA_DIR = dataDir;

const { startServer } = await import('../server/index.js');
const { DATA_DIR } = await import('../server/config.js');
const { api, origin } = await (async () => {
  const server = await startServer({ port: 0 });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, body) => {
    const response = await fetch(`${origin}${url}`, {
      method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json();
    return { status: response.status, data };
  };
  return {
    server,
    origin,
    api: {
      get: (url) => call('GET', url),
      post: (url, body) => call('POST', url, body),
      put: (url, body) => call('PUT', url, body),
      del: (url) => call('DELETE', url),
      stop: () => new Promise((resolve) => server.close(resolve)),
    },
  };
})();

test.after(() => api.stop());

test('settings point at a folder and insist it exists', async () => {
  const missing = await api.put('/api/settings', { siteDir: path.join(os.tmpdir(), 'hearth-nowhere') });
  assert.equal(missing.status, 400);
  assert.equal(missing.data.error, 'missing_folder');

  const ok = await api.put('/api/settings', { siteDir });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.settings.siteDir, siteDir);

  const health = await api.get('/api/health');
  assert.equal(health.data.checks.ok, true);
});

test('images are copied into the journal folder and can be published', async () => {
  const imageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hearth-media-src-'));
  const source = path.join(imageDir, 'Lantern Shot.png');
  fs.writeFileSync(source, 'pretend png bytes');

  const missing = await api.post('/api/media', { path: path.join(imageDir, 'nope.png') });
  assert.equal(missing.status, 404);

  const wrong = await api.post('/api/media', { path: source.replace('.png', '.txt') });
  assert.notEqual(wrong.status, 201);

  const imported = await api.post('/api/media', { path: source });
  assert.equal(imported.status, 201);
  assert.match(imported.data.path, /^media\/lantern-shot-[a-f0-9]{12}\.png$/);
  assert.ok(fs.existsSync(path.join(DATA_DIR, imported.data.path)));

  // Importing the same bytes twice reuses the same stored file.
  const duplicate = await api.post('/api/media', { path: source });
  assert.equal(duplicate.data.path, imported.data.path);

  const served = await fetch(`${origin}/api/image?p=${encodeURIComponent(imported.data.path)}`);
  assert.equal(served.status, 200);
  assert.equal(await served.text(), 'pretend png bytes');

  const created = await api.post('/api/entries', {
    title: 'A post with a picture',
    date: '2026-04-01',
    visibility: 'site',
    markdown: `A picture.\n\n![Lantern](${imported.data.path})`,
  });
  const published = await api.post(`/api/entries/${created.data.entry.id}/publish`);
  assert.equal(published.status, 200);
  assert.match(published.data.onDisk, /\/assets\/blog\/a-post-with-a-picture\//);
  assert.ok(fs.existsSync(path.join(siteDir, published.data.onDisk.match(/\/assets\/blog\/[^\s)]+/)[0])));
  await api.del(`/api/entries/${created.data.entry.id}`);
});

test('entries start private and must be made website posts', async () => {
  const created = await api.post('/api/entries', {
    title: 'A private thought',
    date: '2026-02-20',
    markdown: 'For the journal only.',
  });
  const id = created.data.entry.id;
  assert.equal(created.data.entry.visibility, 'private');
  assert.equal(created.data.entry.published_at, null);

  const blocked = await api.post(`/api/entries/${id}/publish`);
  assert.equal(blocked.status, 409);
  assert.equal(blocked.data.error, 'private_entry');

  const promoted = await api.put(`/api/entries/${id}`, { visibility: 'site' });
  assert.equal(promoted.data.entry.visibility, 'site');

  const published = await api.post(`/api/entries/${id}/publish`);
  assert.equal(published.status, 200);
  assert.ok(published.data.entry.published_at);
  assert.match(published.data.entry.published_path, /\.md$/);

  // The markdown itself is untouched by publishing.
  const after = await api.get(`/api/entries/${id}`);
  assert.equal(after.data.entry.markdown, 'For the journal only.');

  await api.del(`/api/entries/${id}`);
});

test('entries survive a round trip through the API', async () => {
  const created = await api.post('/api/entries', {
    title: 'First light',
    date: '2026-01-02',
    summary: 'A test, but a warm one.',
    tags: ['test', 'hearth'],
    draft: true,
    markdown: 'Hello **world**.',
  });
  assert.equal(created.status, 201);
  const id = created.data.entry.id;
  assert.deepEqual(created.data.entry.tags, ['test', 'hearth']);

  const list = await api.get('/api/entries');
  assert.equal(list.data.entries.length, 1);
  assert.equal(list.data.entries[0].word_count, 2);

  const updated = await api.put(`/api/entries/${id}`, { markdown: 'Hello **world**, again.', draft: false });
  assert.equal(updated.data.entry.draft, false);
  assert.equal(updated.data.entry.tags.length, 2);

  const fetched = await api.get(`/api/entries/${id}`);
  assert.match(fetched.data.entry.markdown, /again/);

  assert.equal((await api.del(`/api/entries/${id}`)).status, 200);
  assert.equal((await api.get(`/api/entries/${id}`)).status, 404);
  assert.equal((await api.del(`/api/entries/${id}`)).status, 404);
});

test('categories can be added, used, and removed without losing entries', async () => {
  const initial = await api.get('/api/categories');
  assert.deepEqual(initial.data.categories.map((c) => c.name), ['Journal']);

  const added = await api.post('/api/categories', { name: 'Dreams' });
  assert.equal(added.status, 201);
  assert.ok(added.data.categories.some((c) => c.name === 'Dreams'));

  const created = await api.post('/api/entries', {
    title: 'A dream about the sea',
    date: '2026-01-09',
    category: 'Dreams',
    markdown: 'Salt, mostly.',
  });
  assert.equal(created.data.entry.category, 'Dreams');

  // An entry in an unknown category quietly creates that category.
  const stray = await api.post('/api/entries', {
    title: 'Stray thought',
    date: '2026-01-10',
    category: 'Margins',
  });
  assert.equal(stray.data.entry.category, 'Margins');

  const withCounts = await api.get('/api/categories');
  const dreams = withCounts.data.categories.find((c) => c.name === 'Dreams');
  assert.equal(dreams.count, 1);

  const removed = await api.del('/api/categories/Dreams');
  assert.equal(removed.status, 200);
  assert.ok(!removed.data.categories.some((c) => c.name === 'Dreams'));
  const moved = await api.get(`/api/entries/${created.data.entry.id}`);
  assert.equal(moved.data.entry.category, 'Journal');

  const keepJournal = await api.del('/api/categories/Journal');
  assert.equal(keepJournal.status, 400);

  await api.del(`/api/entries/${created.data.entry.id}`);
  await api.del(`/api/entries/${stray.data.entry.id}`);
  await api.del(`/api/categories/${encodeURIComponent('Margins')}`);
});

test('publishing warns, then overwrites or keeps both', async () => {
  const created = await api.post('/api/entries', {
    title: 'Lanterns & Other Small Fires',
    date: '2026-03-04',
    summary: 'Testing the file writer.',
    tags: ['lanterns'],
    draft: true,
    visibility: 'site',
    markdown: 'The first version.',
  });
  const id = created.data.entry.id;

  const first = await api.post(`/api/entries/${id}/publish`);
  assert.equal(first.status, 200);
  assert.match(first.data.relative, /2026-03-04-lanterns-other-small-fires\.md$/);
  const filePath = path.join(siteDir, 'content', 'posts', '2026-03-04-lanterns-other-small-fires.md');
  assert.match(fs.readFileSync(filePath, 'utf8'), /The first version\./);

  await api.put(`/api/entries/${id}`, { markdown: 'The second version.' });

  const conflict = await api.post(`/api/entries/${id}/publish`);
  assert.equal(conflict.status, 409);
  assert.ok(conflict.data.existing.includes('The first version.'));

  const replaced = await api.post(`/api/entries/${id}/publish`, { overwrite: true });
  assert.equal(replaced.status, 200);
  assert.equal(replaced.data.replaced, true);
  assert.match(fs.readFileSync(filePath, 'utf8'), /The second version\./);

  const variant = await api.post(`/api/entries/${id}/publish`, { variant: true });
  assert.equal(variant.status, 200);
  assert.match(variant.data.relative, /-2\.md$/);
  assert.ok(fs.existsSync(path.join(siteDir, variant.data.relative)));
});

test('unknown corners of the house are honest about it', async () => {
  const response = await api.get('/api/nothing');
  assert.equal(response.status, 404);
  assert.match(response.data.error, /No such corner/);
});
