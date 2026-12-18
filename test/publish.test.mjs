import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildPostFile,
  buildFrontMatter,
  postFileName,
  publishEntry,
  rewriteImages,
} from '../server/publish.js';

const entry = {
  title: 'The Lantern Keeper’s Dog',
  date: '2026-02-14',
  summary: 'A short walk with a long shadow.',
  tags: ['forest', 'small dogs'],
  draft: true,
  markdown: '# It began\n\nWith a **dog**.\n',
};

function tempSite() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hearth-site-'));
  fs.mkdirSync(path.join(dir, 'content', 'posts'), { recursive: true });
  return dir;
}

test('front matter has exactly the five keys, in a fixed order', () => {
  const file = buildPostFile(entry);
  const [open, ...rest] = file.split('\n');
  assert.equal(open, '---');
  const keys = rest.slice(0, 5).map((line) => line.split(':')[0]);
  assert.deepEqual(keys, ['title', 'date', 'summary', 'tags', 'draft']);
  assert.equal(rest[5], '---');
  assert.equal(rest[6], '');
  assert.equal(rest[7], '# It began');
});

test('body starts after exactly one blank line and ends with a newline', () => {
  const file = buildPostFile({ ...entry, markdown: '\n\n# It began\n\nWith a dog.' });
  assert.ok(file.includes('---\n\n# It began'));
  assert.ok(file.endsWith('With a dog.\n'));
});

test('front matter stays friendly to a simple comma-based parser', () => {
  const file = buildFrontMatter({ ...entry, title: 'The "best" title: ever', summary: '' });
  assert.match(file, /^title: The "best" title: ever$/m);
  assert.match(file, /^summary:$/m);
  assert.match(file, /^tags: forest, small dogs$/m);
  assert.match(file, /^draft: true$/m);
  assert.equal(file.includes('["'), false);
});

test('local images are copied into the site and rewritten to a public path', () => {
  const site = tempSite();
  const imageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hearth-img-'));
  const image = path.join(imageDir, 'porch night.png');
  fs.writeFileSync(image, 'not really a png, but a file');

  const warnings = [];
  const markdown = rewriteImages(`![The porch](${image} "six o'clock")`, {
    siteDir: site,
    slug: 'the-lantern-keepers-dog',
    warnings,
  });

  assert.match(markdown, /!\[The porch\]\(\/assets\/blog\/the-lantern-keepers-dog\/the-lantern-keepers-dog-porch-night\.png "six o'clock"\)/);
  assert.equal(warnings.length, 0);
  assert.ok(
    fs.existsSync(
      path.join(site, 'assets', 'blog', 'the-lantern-keepers-dog', 'the-lantern-keepers-dog-porch-night.png'),
    ),
  );

  const missing = rewriteImages('![gone](/nowhere/at/all.png)', { siteDir: site, slug: 'x', warnings: [] });
  assert.equal(missing, '![gone](/nowhere/at/all.png)');

  const remote = rewriteImages('![remote](https://example.com/a.png)', { siteDir: site, slug: 'x' });
  assert.equal(remote, '![remote](https://example.com/a.png)');
});

test('filenames are date plus slug', () => {
  assert.equal(postFileName(entry), '2026-02-14-the-lantern-keepers-dog.md');
});

test('publishes into content/posts and warns before overwriting', () => {
  const site = tempSite();
  const first = publishEntry(entry, { siteDir: site });
  assert.equal(first.relative, path.join('content', 'posts', '2026-02-14-the-lantern-keepers-dog.md'));
  assert.ok(fs.existsSync(first.path));

  assert.throws(
    () => publishEntry({ ...entry, markdown: 'replacement' }, { siteDir: site }),
    (error) => error.code === 'EXISTS' && error.relative === first.relative,
  );

  const replaced = publishEntry({ ...entry, markdown: 'replacement' }, { siteDir: site, overwrite: true });
  assert.equal(replaced.replaced, true);
  assert.match(fs.readFileSync(replaced.path, 'utf8'), /replacement/);

  const variant = publishEntry({ ...entry, markdown: 'a second thought' }, { siteDir: site, variant: true });
  assert.match(variant.relative, /-2\.md$/);
  assert.match(fs.readFileSync(variant.path, 'utf8'), /a second thought/);
});

test('a refused overwrite leaves the assets folder alone', () => {
  const site = tempSite();
  const imageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hearth-img-'));
  const image = path.join(imageDir, 'later.png');
  fs.writeFileSync(image, 'some bytes');

  publishEntry(entry, { siteDir: site });
  const withImage = { ...entry, markdown: `Text.\n\n![x](${image})` };
  assert.throws(
    () => publishEntry(withImage, { siteDir: site }),
    (error) => error.code === 'EXISTS',
  );
  assert.equal(fs.existsSync(path.join(site, 'assets', 'blog', 'the-lantern-keepers-dog')), false);
});

test('refuses to publish into a folder that does not exist', () => {
  assert.throws(
    () => publishEntry(entry, { siteDir: path.join(os.tmpdir(), 'hearth-not-here-at-all') }),
    (error) => error.code === 'SITE_DIR_MISSING',
  );
});
