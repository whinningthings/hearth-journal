import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown, slugify, plainText, readingTime, countWords } from '../src/lib/markdown.js';

test('slugify makes filenames that survive a filesystem', () => {
  assert.equal(slugify("The Lantern Keeper's Dog"), 'the-lantern-keepers-dog');
  assert.equal(slugify('  Café — at 3 a.m.  '), 'cafe-at-3-a-m');
  assert.equal(slugify('***'), 'untitled');
  assert.equal(slugify(''), 'untitled');
});

test('renders headings, emphasis, code and links', () => {
  const html = renderMarkdown('## A small heading\n\nSome **bold**, some *italic*, some `code`.\n\n[a link](https://example.com)');
  assert.match(html, /<h2>A small heading<\/h2>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<em>italic<\/em>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /<a href="https:\/\/example.com" target="_blank" rel="noreferrer noopener">a link<\/a>/);
});

test('renders lists, nested lists and blockquotes', () => {
  const html = renderMarkdown('- one\n- two\n  - two and a half\n- three\n\n> quoted **words**\n> and more');
  assert.match(html, /<ul><li>one<\/li>/);
  assert.match(html, /<li>two<ul><li>two and a half<\/li><\/ul><\/li>/);
  assert.match(html, /<blockquote><p>quoted <strong>words<\/strong><br \/>and more<\/p><\/blockquote>/);
});

test('renders ordered lists that start somewhere other than one', () => {
  const html = renderMarkdown('3. third\n4. fourth');
  assert.match(html, /<ol start="3"><li>third<\/li><li>fourth<\/li><\/ol>/);
});

test('renders images on their own line as figures', () => {
  const html = renderMarkdown('![A lantern](/pictures/lantern.jpg "the lantern")', {
    resolveImage: (p) => `/api/image?p=${encodeURIComponent(p)}`,
  });
  assert.match(html, /<figure><img src="\/api\/image\?p=%2Fpictures%2Flantern\.jpg" alt="A lantern"/);
  assert.match(html, /<figcaption>the lantern<\/figcaption>/);
});

test('escapes anything that thinks it is HTML', () => {
  const html = renderMarkdown('<script>alert(1)</script>\n\nA < B & C');
  assert.ok(!html.includes('<script>'));
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /A &lt; B &amp; C/);
});

test('fenced code keeps its contents literal', () => {
  const html = renderMarkdown('```js\nconst a = 1 < 2;\n```');
  assert.match(html, /<pre><code class="language-js">const a = 1 &lt; 2;<\/code><\/pre>/);
});

test('links and images cannot smuggle in a script scheme', () => {
  const link = renderMarkdown('[click](javascript:alert(1))');
  assert.ok(!link.includes('javascript:'));
  assert.match(link, /href="#"/);

  const image = renderMarkdown('![x](javascript:alert(1))');
  assert.ok(!image.includes('javascript:'));

  const dataLink = renderMarkdown('[x](data:text/html,<script>alert(1)</script>)');
  assert.ok(!dataLink.includes('data:text/html'));

  const relative = renderMarkdown('[x](/blog/post)');
  assert.match(relative, /href="\/blog\/post"/);
  const mail = renderMarkdown('[x](mailto:someone@example.com)');
  assert.match(mail, /href="mailto:someone@example.com"/);
});

test('rules and paragraphs', () => {
  const html = renderMarkdown('Above\n\n---\n\nBelow');
  assert.match(html, /<p>Above<\/p><hr \/><p>Below<\/p>/);
});

test('word counts ignore markdown punctuation', () => {
  const markdown = '# Title\n\nA **short** [note](/somewhere) with `code` and more.';
  assert.equal(countWords(markdown), 8);
  assert.equal(readingTime(markdown).minutes, 1);
  assert.equal(readingTime('').minutes, 0);
  assert.equal(plainText('![alt](/pic.png)').trim(), '');
});
