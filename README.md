# Hearth

> A writing room that fits on your disk, minds its own business, and keeps a
> small creature in the corner.

Hearth is a local-first journal and blog editor. You write in rich text;
markdown sits underneath. Entries are **private by default** and live in one
SQLite file you can copy, back up, or drop into Proton Drive. When something is
ready, a deliberate button writes a real markdown file into your website's
repo. No account, no sync service, no analytics, no "we've updated our terms"
email.

![Hearth, open on an entry](shots/main.png)

**What you get**

- A rich-text editor that is honestly markdown underneath — toolbar, paste
  conversion, and a source toggle that stays in sync.
- **Private / Website** as an explicit switch, not a vibe. Private entries are
  never written to the site; publishing is a separate, deliberate act.
- Categories, tabs, tags, search, drafts, word counts, reading time, autosave.
- Publishing into a git-based site: YAML front matter, slugged filenames,
  local images copied to `assets/blog/`, overwrite warnings.
- A castle study backdrop, wobbly rules, hand-drawn creatures, and fonts you
  host yourself.
- One SQLite file, loopback-only server, no outbound requests. See
  [PRIVACY.md](PRIVACY.md).

**What it is not:** a hosted service, a mobile app, or a company. It is a folder
you run.

Public release: [**1.1.0**](https://github.com/whinningthings/hearth-journal/releases/latest) — [changelog](CHANGELOG.md).

## Download

The [latest release](https://github.com/whinningthings/hearth-journal/releases/latest)
has installers:

- **macOS** — `.dmg` for Apple Silicon and Intel
- **Windows** — x64 `.exe`

No Node install, no terminal, no `npm`. The installer carries everything.

They are **unsigned** because certificates cost money and this does not. That
means one extra step the first time:

- **macOS:** right-click Hearth → **Open** → **Open**, or allow it under
  System Settings → Privacy & Security.
- **Windows:** on the SmartScreen notice, click **More info** → **Run anyway**.

After that it behaves like a normal app. The journal starts in
`~/Documents/Hearth`; point it somewhere else (Proton Drive, for instance) in
**Settings**. Updates are manual: Hearth does not check for them, and does not
phone home to ask.

## Run from source

Node 24 or newer (it uses the built-in `node:sqlite`, so there is no native
module to compile and no database server to install).

```bash
npm install
npm run dev          # API on 127.0.0.1:5188, UI on http://127.0.0.1:5173
```

Or build once and serve it from the same process:

```bash
npm run build
npm start            # http://127.0.0.1:5188
```

Both processes bind to loopback only. Nothing listens on your network.

### The older Mac-only shell

`scripts/build-app.sh` compiles a small native window (Swift + WKWebView) and
assembles `~/Applications/Hearth.app`. This is a convenience for your own
machine, not a distributable binary: it records the absolute path to this
folder, and it is not signed or notarised.

```bash
scripts/build-app.sh          # or: scripts/build-app.sh /Applications/Hearth.app
open ~/Applications/Hearth.app
```

The app starts the local server, waits for it, and shows the journal in its own
window. Quitting stops the server; if the app is force-quit, the server notices
its parent is gone and exits too. Links and **View → Open in Browser** open in
your real browser. The log lives at `~/Library/Logs/Hearth.log`.

It needs Node 24+ and the Xcode command line tools (`swiftc`). Rebuild it if
you move the project.

### What's in the installer

A Tauri window (Rust + the system WebView) wrapped around the same local
server, with a Node runtime and the built UI bundled inside. That is where the
~70 MB download goes. The server binds to a random loopback port, so nothing is
exposed to your network, and the app still makes no outbound requests.

The trade-off is honest: the installer carries a runtime so users do not have
to. A future Rust port could shed it; until then, this is the simple version.

To build it yourself (Node 24 + Rust + Xcode command line tools on macOS):

```bash
npm run app:prepare     # fetch and sign the Node sidecar
npm run app:build       # build the UI and the installer
```
## Where things live

| What | Where |
| --- | --- |
| Journal database | `hearth.config.json` → `dataDir` (e.g. a folder in Proton Drive) |
| Journal images | `<dataDir>/media/` — copied here when you add them |
| Published posts | `<website folder>/content/posts/YYYY-MM-DD-slugified-title.md` |
| Website folder | `hearth.config.json` → `siteDir` (a local clone of your site) |
| Config file | `hearth.config.json`, git-ignored; copy `hearth.config.example.json` to start |
| Fonts | bundled, self-hosted, in `public/fonts` |

Point Hearth at your actual site in **Settings** (the little sliders icon, top
right). Paste a full path; there is no file picker, and the dialog says so.

`hearth.config.json` decides where the database and the site live before the
app has a settings table to read. `HEARTH_DATA_DIR` still overrides the data
folder for one-off runs.

### A note about SQLite in a cloud folder

The journal is one SQLite file in your Proton Drive folder, so Proton keeps a
copy and a version history. Open Hearth on one machine at a time and let the
drive finish syncing before shutting the lid; SQLite is a single-writer
database and two apps editing the same file is how journals get hurt.

## Writing

The editor is rich text with markdown underneath. The toolbar covers bold,
italic, headings (H2/H3), links, blockquotes, bulleted and numbered lists,
inline code, and images by file path. `Cmd+B` and `Cmd+I` work on a selection.

Pasting rich text from another app runs it through an HTML → markdown pass, so
bold text stays bold, lists stay lists, links keep their addresses — rather than
arriving as a wall of styling-free sentences.

**Source** (top right, or `Cmd+Shift+M`) shows the raw markdown. Edits there
flow back into the rich editor when you switch back, and the preview is always
rendered from the markdown itself. There is no second copy of your text to
disagree with the first one.

Each entry has a title, date, optional one-sentence summary, comma-separated
tags, a category, and a draft toggle. Word count and estimated reading time
(220 wpm, a kind fiction) sit in the footer along with the save state.

### Private by default

Every entry starts **Private**. That is a real state, not a mood: private
entries are never written to the website, and the **Publish to website** button
stays disabled while one is selected. They live in the journal database in your
Proton Drive folder and nowhere else.

When something is ready to leave the house, flip the **Private / Website**
switch above the editor. Publish becomes available, the draft toggle appears
(so you can stage a post the site will hide), and publishing writes the
markdown plus any local images into your site folder.

Published entries remember where they went. Switching one back to Private does
not reach into your website and delete anything — the footer says the old copy
is still there, and the file is yours to remove when you commit.

![A private entry](shots/private.png)

Nothing is ever published on its own. There is no sync, no auto-post, no draft
that quietly escapes.

### Categories and tabs

The sidebar has tabs: **All**, then one per category, with live counts. Press
the **+** at the end of the tab strip to add a category, or manage them in
Settings. New entries inherit whichever tab you are looking at, and each entry's
category can be changed from the dropdown next to its tags.

Deleting a category moves its entries to **Journal**; it never deletes writing.
The **Journal** category itself cannot be removed, because it was here first.

![Categories in the sidebar](shots/categories.png)

Autosave waits about 650ms after you stop typing. `Cmd+S` saves immediately.

## Publishing

**Publish to website** writes:

```markdown
---
title: The Lamplighter's Apprentice
date: 2026-12-17
summary: On inheriting a job that mostly involves walking slowly and paying attention.
tags: forest, lamplight, small rituals
draft: false
---

The first thing they tell you is that the lamp does not need you.
```

Exactly five keys, in that order, a blank line, then the body. This is the
shape the site's own `build.mjs` already parses: plain values, and tags as a
comma-separated line.

Local images are copied into the site at `assets/blog/<slug>/` and the markdown
is rewritten to the public `/assets/blog/…` path, because `/Users/you/…` means
nothing to a web server. If an image cannot be found, the publish still goes
through and says so.

Files are named from the entry date and a slug of the title. If the file exists,
Hearth shows you what is currently in it and offers three choices: leave it
alone, replace it, or keep both (writes a `-2` file next to it).

Since the site's build skips `draft: true`, publishing a draft puts the file in
the repo without putting it on the blog — useful if you want to stage posts.
When the files are where you want them, commit and push as usual; Hearth does
not touch git.

The published path appears in the footer; click it to copy.

## Keyboard

| Keys | Does |
| --- | --- |
| `Cmd+B` / `Cmd+I` | Bold / italic on the selection |
| `Cmd+S` | Save now |
| `Cmd+Shift+M` | Toggle rich text / raw markdown |
| `Cmd+Shift+N` | New entry |
| `Esc` | Close whatever is open |

## Look

Dark forest palette: `#0C1613` background, `#13231E` panels, `#EDE8D8` text,
`#A2AFA4` secondary, `#FFC46B` and `#E8A94A` accents, `#8E7BC8` highlights.
Lora for headings, Quicksand for everything that talks. Separators are wobbly
SVG lines, icons are thin ink outlines drawn in `src/lib/icons.jsx`, and the
empty states have small creatures in them.

No gradients, no glass, no icon library.

### The backdrop

`public/study.jpg` is the castle study that sits behind everything (generated for
this app). It runs at about half strength under the panels; the editor and
preview panes are darkened so prose stays readable, while the empty state leaves
the scene almost entirely visible.

To swap it, replace that file with any 16:9 image under the same name. To go
back to the plain forest background, delete it and change `.app::before` in
`src/styles.css` to `display: none`.

## Markdown support

The renderer (`src/lib/markdown.js`) handles the subset the editor writes:
ATX headings, paragraphs, bold/italic/strikethrough, inline code, fenced code,
links, images, blockquotes, nested ordered/unordered lists, horizontal rules,
and tables on the way back out. Raw HTML is escaped, deliberately.

## Tests

```bash
npm test
```

Covers the markdown renderer, slug and word-count behaviour, front matter
shape, image copying and path rewriting, the publish/overwrite/variant paths,
category add/use/delete behaviour, and a full API round trip against a
throwaway database.

## Privacy

See [PRIVACY.md](PRIVACY.md). The short version: no accounts, no telemetry, no
outbound requests, loopback-only server, local files all the way down.

## Honest small print

- Hearth is local-only by design. There is no hosted version and no installer.
- The Mac app is built locally and not notarised. macOS may look at it the way
  a cat looks at a closed door; `scripts/build-app.sh` is right there.
- SQLite is single-writer. One machine at a time if the journal folder syncs.
- Publishing writes files. It does not run git, deploy anything, or know what a
  commit is. That last part is on you, and honestly it should be.
- Images added through the toolbar are copied into the journal. Paths typed by
  hand as raw markdown are linked as-is.
- There is no plugin system, no mobile client, and no roadmap with a countdown
  timer. Features arrive when they are done.

## Notes

- Server code is plain `node:http`; there is no framework and no build step.
- The front end is React + Vite, built to `dist/` and served locally.
- The API only answers requests whose `Origin` is loopback (or blank), and it
  serves images only from paths you typed into an entry.
- Files on disk are canonical on publish; the database is canonical while you
  write. Deleting an entry does not delete a post you already published.
- `node:sqlite` still prints an experimental-feature warning on some Node
  versions; the npm scripts silence just that warning, not errors.
- Images added through the toolbar are copied into `<dataDir>/media` and the
  markdown points at that copy, so moving or deleting the original picture does
  not break the entry. Images you type by hand as a path are linked as-is.

![Empty state, with raven](shots/welcome.png)
