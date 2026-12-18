import fs from 'node:fs';
import path from 'node:path';
import { slugify } from '../src/lib/markdown.js';
import { PROJECT_ROOT, DATA_DIR } from './config.js';

function scalar(value) {
  return String(value ?? '').replace(/\r?\n+/g, ' ').trim();
}

/**
 * Front matter in the shape the site's own build.mjs already parses:
 * plain scalars, and tags as a comma-separated line (not a YAML flow list).
 */
export function buildFrontMatter(entry) {
  const title = scalar(entry.title);
  const summary = scalar(entry.summary);
  const tags = entry.tags.map(scalar).filter(Boolean);

  return [
    '---',
    title ? `title: ${title}` : 'title:',
    `date: ${entry.date}`,
    summary ? `summary: ${summary}` : 'summary:',
    tags.length ? `tags: ${tags.join(', ')}` : 'tags:',
    `draft: ${entry.draft ? 'true' : 'false'}`,
    '---',
    '',
  ].join('\n');
}

export function buildPostFile(entry) {
  const body = String(entry.markdown ?? '').replace(/^\s*\n/, '').replace(/\s+$/, '');
  return `${buildFrontMatter(entry)}\n${body}\n`;
}

const IMAGE_RE = /!\[([^\]]*)\]\(([^)\n]*?)(?:\s+"([^"]*)")?\)/g;

function resolveImageFile(src, siteDir) {
  const clean = String(src || '').replace(/^file:\/\//, '');
  if (/^(https?:|data:|blob:)/i.test(clean)) return null;
  const candidates = path.isAbsolute(clean)
    ? [clean]
    : [
        path.resolve(DATA_DIR, clean),
        path.resolve(siteDir, clean),
        path.resolve(siteDir, 'content', clean),
        path.resolve(PROJECT_ROOT, clean),
        path.resolve(process.cwd(), clean),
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

function copyAsset(source, assetDir, baseName) {
  fs.mkdirSync(assetDir, { recursive: true });
  let name = baseName;
  let destination = path.join(assetDir, name);
  if (fs.existsSync(destination) && fs.statSync(destination).size !== fs.statSync(source).size) {
    const ext = path.extname(baseName);
    const stem = path.basename(baseName, ext);
    let n = 2;
    while (fs.existsSync(path.join(assetDir, `${stem}-${n}${ext}`))) n++;
    name = `${stem}-${n}${ext}`;
    destination = path.join(assetDir, name);
  }
  fs.copyFileSync(source, destination);
  return name;
}

/**
 * Local image paths are useless to a website. Copy them into
 * <site>/assets/blog/<slug>/ and point the markdown at the public URL.
 */
export function rewriteImages(markdown, { siteDir, slug, warnings = [] }) {
  if (!siteDir) return String(markdown ?? '');
  const assetDir = path.join(siteDir, 'assets', 'blog', slug);

  return String(markdown ?? '').replace(IMAGE_RE, (whole, alt, rawSrc, titleText) => {
    const src = String(rawSrc || '').trim();
    const local = resolveImageFile(src, siteDir);
    if (!local) {
      if (!/^(https?:|data:|blob:)/i.test(src) && !src.startsWith('/assets/')) {
        warnings.push(`Image not found: ${src}`);
      }
      return whole;
    }
    const safe = `${slug}-${path.basename(local).replace(/[^\w.-]+/g, '-')}`;
    const name = copyAsset(local, assetDir, safe);
    const title = titleText ? ` "${titleText}"` : '';
    return `![${alt}](/assets/blog/${slug}/${name}${title})`;
  });
}

export function postFileName(entry) {
  return `${entry.date}-${slugify(entry.title)}.md`;
}

function freeVariantPath(target) {
  const dir = path.dirname(target);
  const base = path.basename(target, '.md');
  let n = 2;
  while (n < 500) {
    const candidate = path.join(dir, `${base}-${n}.md`);
    if (!fs.existsSync(candidate)) return candidate;
    n++;
  }
  throw new Error('Could not find a free filename. That is genuinely impressive.');
}

/**
 * Write a post to <siteDir>/content/posts/YYYY-MM-DD-slug.md
 * Returns { path, replaced, variant } or throws an error with .code.
 */
export function publishEntry(entry, { siteDir, overwrite = false, variant = false }) {
  if (!siteDir || !String(siteDir).trim()) {
    const err = new Error('No website folder set. Point Hearth at one in Settings first.');
    err.code = 'NO_SITE_DIR';
    throw err;
  }

  const root = path.resolve(String(siteDir).trim().replace(/^~(?=$|\/)/, process.env.HOME || ''));
  if (!fs.existsSync(root)) {
    const err = new Error(`That folder doesn't exist: ${root}`);
    err.code = 'SITE_DIR_MISSING';
    throw err;
  }

  const postsDir = path.join(root, 'content', 'posts');
  fs.mkdirSync(postsDir, { recursive: true });

  let target = path.join(postsDir, postFileName(entry));
  if (!target.startsWith(postsDir + path.sep)) {
    throw new Error('Refusing to write outside content/posts. Nice try.');
  }

  if (variant && fs.existsSync(target)) target = freeVariantPath(target);

  const exists = fs.existsSync(target);

  if (exists && !overwrite) {
    const err = new Error('That post already exists.');
    err.code = 'EXISTS';
    err.path = target;
    err.relative = path.relative(root, target);
    err.existing = fs.readFileSync(target, 'utf8').slice(0, 4000);
    err.content = buildPostFile(entry);
    throw err;
  }

  // Only touch the site's assets once we know we are actually writing the post.
  const warnings = [];
  const markdown = rewriteImages(entry.markdown, {
    siteDir: root,
    slug: slugify(entry.title),
    warnings,
  });
  const content = buildPostFile({ ...entry, markdown });

  fs.writeFileSync(target, content, 'utf8');
  return {
    path: target,
    relative: path.relative(root, target),
    replaced: exists && overwrite,
    warnings,
  };
}
