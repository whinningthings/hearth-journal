# Privacy

Hearth is built so the private version has nothing to phone home about. This is
a description of the architecture, not a promise about your behaviour.

## What Hearth never does

- No accounts, sign-ups, or identity of any kind.
- No telemetry, analytics, crash reporting, or usage counters.
- No update checks, remote config, or feature flags. New versions are manual
  downloads; the app never asks whether one exists.
- No cloud sync of its own. If the journal folder happens to be inside Proton
  Drive (or Dropbox, or iCloud), that is your file sync doing the syncing.
- No outbound requests when reading, writing, saving, publishing, or opening
  the app.

## Where data lives

| Data | Location |
| --- | --- |
| Entries, categories, settings | one SQLite file: `<dataDir>/hearth.db` |
| Images added through the editor | `<dataDir>/media/` |
| Published posts | `<website>/content/posts/` |
| Published images | `<website>/assets/blog/` |
| App log | `<app config>/hearth.log` (desktop app) |
| Installer runtime | the app ships its own Node runtime; no system install required |

Nothing is written anywhere else. The data folder is whatever
`hearth.config.json` says (or `~/.hearth` if it says nothing).

## Network surface

- The local server binds to `127.0.0.1` only, never `0.0.0.0`.
- Requests with a non-local `Origin` header are rejected, so a page on the open
  internet cannot quietly talk to your journal.
- Served pages carry a Content Security Policy that allows only same-origin
  scripts and connections.
- Images are served through the local server; remote image URLs in your
  markdown are the one exception, because your browser will fetch those when
  previewing — the way any web page would. Hearth itself does not.
- Clicking a link opens your browser. That is the only deliberate exit.

## Dependencies

The desktop app bundles a Node runtime so users do not have to install one. The
runtime is React (bundled), Node's built-in HTTP and SQLite modules, and the
files on disk. Fonts are self-hosted in `public/fonts`. There is no
analytics package, no cloud SDK, and no third-party script tag. Development
adds Vite and oxlint; neither ships in the built app.

## Deleting things

Deleting an entry removes it from the database. It does not reach into your
website repository, and it does not delete images in `<dataDir>/media` that
other entries might still use. Published files are yours to remove with git,
which is the honest place for that decision.

## Third parties

If you put the data folder in Proton Drive, Proton stores and syncs it under
their terms. Hearth has no relationship with them beyond reading and writing
files in the folder you chose.
