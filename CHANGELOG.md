# Changelog

## 1.1.0 — 2026-12-18

Downloadable and still local.

- macOS `.dmg` (Apple Silicon and Intel) and Windows `.exe` installers, built
  from clean CI runners with `tauri-action`.
- The desktop app bundles its own Node runtime and the built UI; no Node
  install, no terminal.
- Installers are unsigned; the README documents the one-time macOS and Windows
  bypass honestly.
- Journal defaults to `~/Documents/Hearth` for new installs, with the folder
  changeable in Settings. Existing configs keep their Proton Drive paths.
- No auto-update, no telemetry, no new network calls.

## 1.0.0 — 2026-12-18

The lamp is lit.

- Rich-text editor with markdown underneath: toolbar formatting, `Cmd+B`/`Cmd+I`,
  rich paste conversion, and a raw source view that stays in sync.
- Private by default. A **Private / Website** switch gates publishing; the
  server refuses to publish private entries.
- Entries with title, date, one-sentence summary, comma-separated tags,
  categories, drafts, word count, and reading time.
- Categories as sidebar tabs, with counts and settings management.
- Publishing into a git-based site: `content/posts/YYYY-MM-DD-slug.md`, the
  five-key front matter shape, overwrite warnings, and a "keep both" variant.
- Local images copied into the journal's media folder, then into
  `assets/blog/` on publish, with the markdown rewritten to public paths.
- Autosave, `Cmd+S`, `Cmd+Shift+M` for source, and `Cmd+Shift+N` for a new
  entry.
- macOS app shell (`scripts/build-app.sh`) that starts the server, shows a
  native window, and stops the server on quit.
- Loopback-only API, local-origin checks, a Content Security Policy, and the
  scheme filtering that keeps `javascript:` out of links.
- No accounts, no telemetry, no outbound requests at runtime.

The journal lives in SQLite. Published posts live in your site's repository.
Those are the only two places the words go unless you put the folder somewhere
that syncs it.
