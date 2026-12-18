import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { countWords, excerpt } from '../src/lib/markdown.js';
import { DATA_DIR, DB_PATH } from './config.js';
export { DATA_DIR, DB_PATH };

/** If the journal used to live in ~/.hearth and the new home is empty, bring it along. */
function bringLegacyDatabase(target) {
  const legacy = path.join(process.env.HOME || '', '.hearth', 'hearth.db');
  if (path.resolve(target) === path.resolve(legacy)) return;
  if (fs.existsSync(target) || !fs.existsSync(legacy)) return;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  for (const suffix of ['', '-wal', '-shm']) {
    if (fs.existsSync(`${legacy}${suffix}`)) {
      fs.copyFileSync(`${legacy}${suffix}`, `${target}${suffix}`);
    }
  }
}

function isoNow() {
  return new Date().toISOString();
}

export function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function splitTags(value) {
  if (Array.isArray(value)) {
    return value.map((tag) => String(tag).trim()).filter(Boolean);
  }
  return String(value ?? '')
    .split(',')
    .map((tag) => tag.trim().replace(/^#/, ''))
    .filter(Boolean);
}

function rowToEntry(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    title: row.title,
    date: row.entry_date,
    summary: row.summary,
    tags: splitTags(row.tags),
    draft: Boolean(row.draft),
    category: row.category || 'Journal',
    visibility: row.visibility === 'site' ? 'site' : 'private',
    published_at: row.published_at || null,
    published_path: row.published_path || null,
    markdown: row.markdown,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function rowToSummary(row) {
  return {
    id: Number(row.id),
    title: row.title,
    date: row.entry_date,
    summary: row.summary,
    tags: splitTags(row.tags),
    draft: Boolean(row.draft),
    category: row.category || 'Journal',
    visibility: row.visibility === 'site' ? 'site' : 'private',
    published_at: row.published_at || null,
    published_path: row.published_path || null,
    word_count: Number(row.word_count || 0),
    updated_at: row.updated_at,
  };
}

export function openStore(dbPath = DB_PATH) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  if (dbPath === DB_PATH) bringLegacyDatabase(dbPath);
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = DELETE;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL DEFAULT '',
      entry_date TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '',
      draft INTEGER NOT NULL DEFAULT 1,
      category TEXT NOT NULL DEFAULT 'Journal',
      visibility TEXT NOT NULL DEFAULT 'private',
      published_at TEXT,
      published_path TEXT,
      markdown TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      name TEXT PRIMARY KEY,
      position INTEGER NOT NULL DEFAULT 0
    );
  `);

  // Older databases predate some columns. Add them without touching the words.
  const columns = db.prepare('PRAGMA table_info(entries)').all().map((column) => column.name);
  if (!columns.includes('category')) {
    db.exec("ALTER TABLE entries ADD COLUMN category TEXT NOT NULL DEFAULT 'Journal'");
  }
  if (!columns.includes('visibility')) {
    db.exec("ALTER TABLE entries ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private'");
  }
  if (!columns.includes('published_at')) {
    db.exec('ALTER TABLE entries ADD COLUMN published_at TEXT');
  }
  if (!columns.includes('published_path')) {
    db.exec('ALTER TABLE entries ADD COLUMN published_path TEXT');
  }

  if (db.prepare('SELECT count(*) AS n FROM categories').get().n === 0) {
    db.prepare("INSERT INTO categories (name, position) VALUES ('Journal', 0)").run();
  }

  const statements = {
    list: db.prepare(`
      SELECT id, title, entry_date, summary, tags, draft, category, visibility,
        published_at, published_path, updated_at, markdown
      FROM entries ORDER BY entry_date DESC, id DESC
    `),
    get: db.prepare('SELECT * FROM entries WHERE id = ?'),
    insert: db.prepare(`
      INSERT INTO entries (title, entry_date, summary, tags, draft, category, visibility,
        markdown, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `),
    update: db.prepare(`
      UPDATE entries SET title = ?, entry_date = ?, summary = ?, tags = ?, draft = ?,
        category = ?, visibility = ?, markdown = ?, updated_at = ? WHERE id = ?
    `),
    categories: db.prepare('SELECT name FROM categories ORDER BY position, name'),
    addCategory: db.prepare('INSERT OR IGNORE INTO categories (name, position) VALUES (?, ?)'),
    hasCategory: db.prepare('SELECT 1 AS ok FROM categories WHERE name = ?'),
    removeCategory: db.prepare('DELETE FROM categories WHERE name = ?'),
    resetCategory: db.prepare("UPDATE entries SET category = 'Journal' WHERE category = ?"),
    markPublished: db.prepare('UPDATE entries SET published_at = ?, published_path = ? WHERE id = ?'),
    remove: db.prepare('DELETE FROM entries WHERE id = ?'),
    getSetting: db.prepare('SELECT value FROM settings WHERE key = ?'),
    putSetting: db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'),
    allSettings: db.prepare('SELECT key, value FROM settings'),
  };

  const store = {
    raw: db,

    list() {
      return statements.list.all().map((row) => ({
        ...rowToSummary(row),
        word_count: countWords(row.markdown),
        excerpt: excerpt(row.markdown),
      }));
    },

    get(id) {
      return rowToEntry(statements.get.get(Number(id)));
    },

    create(input = {}) {
      const now = isoNow();
      const title = String(input.title ?? '').slice(0, 300);
      const date = String(input.date ?? today()).slice(0, 10);
      const summary = String(input.summary ?? '').slice(0, 500);
      const tags = splitTags(input.tags).join(', ');
      const draft = input.draft === undefined ? 1 : input.draft ? 1 : 0;
      const category = store.ensureCategory(input.category);
      const visibility = input.visibility === 'site' ? 'site' : 'private';
      const markdown = String(input.markdown ?? '');
      const result = statements.insert.run(
        title, date, summary, tags, draft, category, visibility, markdown, now, now,
      );
      return store.get(result.lastInsertRowid);
    },

    update(id, input = {}) {
      const existing = store.get(id);
      if (!existing) return null;
      const next = {
        title: input.title === undefined ? existing.title : String(input.title).slice(0, 300),
        date: input.date === undefined ? existing.date : String(input.date).slice(0, 10),
        summary: input.summary === undefined ? existing.summary : String(input.summary).slice(0, 500),
        tags: input.tags === undefined ? existing.tags : splitTags(input.tags),
        draft: input.draft === undefined ? existing.draft : Boolean(input.draft),
        category: input.category === undefined ? existing.category : store.ensureCategory(input.category),
        visibility:
          input.visibility === undefined
            ? existing.visibility
            : input.visibility === 'site'
              ? 'site'
              : 'private',
        markdown: input.markdown === undefined ? existing.markdown : String(input.markdown),
      };
      statements.update.run(
        next.title,
        next.date,
        next.summary,
        next.tags.join(', '),
        next.draft ? 1 : 0,
        next.category,
        next.visibility,
        next.markdown,
        isoNow(),
        Number(id),
      );
      return store.get(id);
    },

    markPublished(id, relativePath) {
      statements.markPublished.run(isoNow(), String(relativePath), Number(id));
      return store.get(id);
    },

    remove(id) {
      const result = statements.remove.run(Number(id));
      return result.changes > 0;
    },

    categories() {
      const counts = new Map(
        db.prepare('SELECT category, count(*) AS n FROM entries GROUP BY category').all().map((row) => [row.category, Number(row.n)]),
      );
      return statements.categories.all().map((row) => ({
        name: row.name,
        count: counts.get(row.name) || 0,
      }));
    },

    ensureCategory(value) {
      const name = String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
      if (!name) return 'Journal';
      if (!statements.hasCategory.get(name)) {
        statements.addCategory.run(name, 1000);
      }
      return name;
    },

    addCategory(value) {
      const name = store.ensureCategory(value);
      return name;
    },

    removeCategory(value) {
      const name = String(value ?? '').trim();
      if (!name || name === 'Journal') return false;
      statements.resetCategory.run(name);
      statements.removeCategory.run(name);
      return true;
    },

    settings() {
      const out = {};
      for (const row of statements.allSettings.all()) out[row.key] = row.value;
      return out;
    },

    getSetting(key, fallback = '') {
      const row = statements.getSetting.get(key);
      return row ? row.value : fallback;
    },

    setSetting(key, value) {
      statements.putSetting.run(String(key), String(value ?? ''));
    },

    close() {
      db.close();
    },
  };

  return store;
}
