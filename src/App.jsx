import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Rail from './components/Rail.jsx';
import Editor from './components/Editor.jsx';
import Preview from './components/Preview.jsx';
import { SettingsDialog, OverwriteDialog, DeleteDialog, Toast } from './components/Dialogs.jsx';
import { Icon } from './lib/icons.jsx';
import { Wobble, WobbleVertical, Ornament } from './lib/Wobble.jsx';
import { Critter } from './lib/creatures.jsx';
import { readingTime, excerpt } from './lib/markdown.js';
import { api } from './api.js';

function todayLocal() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function parseTags(value) {
  return value
    .split(',')
    .map((tag) => tag.trim().replace(/^#/, ''))
    .filter(Boolean);
}

function summaryOf(entry, markdown) {
  return {
    id: entry.id,
    title: entry.title,
    date: entry.date,
    summary: entry.summary,
    tags: entry.tags,
    draft: entry.draft,
    category: entry.category || 'Journal',
    visibility: entry.visibility === 'site' ? 'site' : 'private',
    published_at: entry.published_at || null,
    published_path: entry.published_path || null,
    word_count: readingTime(markdown ?? entry.markdown ?? '').words,
    excerpt: excerpt(markdown ?? entry.markdown ?? ''),
    updated_at: entry.updated_at,
  };
}

function savedStamp(date) {
  if (!date) return 'nothing to save';
  return `saved at ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

export default function App() {
  const [entries, setEntries] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [activeId, setActiveId] = useState(null);
  const [entry, setEntry] = useState(null);
  const [markdown, setMarkdown] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [mode, setMode] = useState('write');
  const [saveState, setSaveState] = useState('idle');
  const [lastSaved, setLastSaved] = useState(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingEntry, setLoadingEntry] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [toast, setToast] = useState(null);
  const [settings, setSettings] = useState(null);
  const [published, setPublished] = useState(null);

  const editorRef = useRef(null);
  const sourceRef = useRef(null);
  const titleRef = useRef(null);
  const saveTimer = useRef(null);
  const queue = useRef(Promise.resolve());
  const savedRef = useRef(null);
  const payloadRef = useRef(null);
  const modeRef = useRef(mode);
  const toastTimer = useRef(null);

  modeRef.current = mode;

  const stats = useMemo(() => readingTime(markdown), [markdown]);

  payloadRef.current = useMemo(() => {
    if (!entry) return null;
    return {
      id: entry.id,
      payload: {
        title: entry.title,
        date: entry.date,
        summary: entry.summary,
        tags: entry.tags,
        draft: entry.draft,
        category: entry.category || 'Journal',
        visibility: entry.visibility === 'site' ? 'site' : 'private',
        markdown,
      },
    };
  }, [entry, markdown]);

  const notify = useCallback((next) => {
    setToast(next);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), next.tone === 'error' ? 9000 : 5200);
  }, []);

  const doSave = useCallback(async () => {
    const current = payloadRef.current;
    if (!current) return;
    if (savedRef.current && JSON.stringify(savedRef.current) === JSON.stringify(current.payload)) {
      return;
    }
    setSaveState('saving');
    try {
      const { entry: stored } = await api.update(current.id, current.payload);
      savedRef.current = current.payload;
      setSaveState('saved');
      const now = new Date();
      setLastSaved(now);
      setEntries((list) =>
        list.map((item) =>
          item.id === stored.id
            ? {
                ...item,
                ...summaryOf(stored, current.payload.markdown),
                updated_at: stored.updated_at,
              }
            : item,
        ),
      );
    } catch (error) {
      setSaveState('error');
      notify({
        tone: 'error',
        message: 'That did not save.',
        detail: `${error.message} Your words are still on screen, which is the one mercy here.`,
      });
    }
  }, [notify]);

  const saveNow = useCallback(() => {
    clearTimeout(saveTimer.current);
    queue.current = queue.current.then(doSave).catch(() => {});
    return queue.current;
  }, [doSave]);

  // Debounced autosave whenever the payload drifts from what is on disk.
  useEffect(() => {
    if (!payloadRef.current) return;
    const current = payloadRef.current;
    if (savedRef.current && JSON.stringify(savedRef.current) === JSON.stringify(current.payload)) {
      return;
    }
    setSaveState('dirty');
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      queue.current = queue.current.then(doSave).catch(() => {});
    }, 650);
    return () => clearTimeout(saveTimer.current);
  }, [entry, markdown, doSave]);

  const loadEntry = useCallback(
    async (id) => {
      setLoadingEntry(true);
      try {
        const { entry: found } = await api.get(id);
        setActiveId(found.id);
        setEntry(found);
        setMarkdown(found.markdown);
        setTagsText(found.tags.join(', '));
        setMode('write');
        setSaveState('saved');
        setPublished(null);
        setLastSaved(new Date(found.updated_at));
        savedRef.current = {
          title: found.title,
          date: found.date,
          summary: found.summary,
          tags: found.tags,
          draft: found.draft,
          category: found.category || 'Journal',
          visibility: found.visibility === 'site' ? 'site' : 'private',
          markdown: found.markdown,
        };
      } catch (error) {
        notify({ tone: 'error', message: 'Could not open that entry.', detail: error.message });
      } finally {
        setLoadingEntry(false);
      }
    },
    [notify],
  );

  // First breath: settings, then the shelves, then the newest entry.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [settingsPayload, listPayload, categoryPayload] = await Promise.all([
          api.settings(),
          api.list(),
          api.categories(),
        ]);
        if (!alive) return;
        setSettings(settingsPayload);
        setEntries(listPayload.entries);
        setCategories(categoryPayload.categories);
        setLoading(false);
        if (listPayload.entries.length) {
          await loadEntry(listPayload.entries[0].id);
        }
      } catch (error) {
        if (!alive) return;
        setLoading(false);
        notify({
          tone: 'error',
          message: 'Hearth could not reach its own database.',
          detail: error.message,
        });
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadEntry, notify]);

  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [entry?.id, entry?.title]);

  useEffect(() => {
    const label = entry?.title?.trim() || 'Hearth';
    document.title = entry ? `${label} · Hearth` : 'Hearth — a journal, locally';
  }, [entry]);

  const selectEntry = useCallback(
    async (id) => {
      if (id === activeId) return;
      await saveNow();
      await loadEntry(id);
    },
    [activeId, loadEntry, saveNow],
  );

  const selectCategory = useCallback(
    async (name) => {
      setActiveCategory(name);
      const visible = entries.filter(
        (item) => name === 'all' || (item.category || 'Journal') === name,
      );
      const currentFits = entry && (name === 'all' || (entry.category || 'Journal') === name);
      if (currentFits || !visible.length) return;
      await selectEntry(visible[0].id);
    },
    [entries, entry, selectEntry],
  );

  const createEntry = useCallback(async () => {
    await saveNow();
    try {
      const { entry: created } = await api.create({
        title: '',
        date: todayLocal(),
        summary: '',
        tags: [],
        draft: true,
        category: activeCategory === 'all' ? 'Journal' : activeCategory,
        visibility: 'private',
        markdown: '',
      });
      setEntries((list) => [summaryOf(created), ...list]);
      setActiveId(created.id);
      setEntry(created);
      setMarkdown('');
      setTagsText('');
      setMode('write');
      setPublished(null);
      setSaveState('saved');
      setLastSaved(new Date());
      savedRef.current = {
        title: '',
        date: created.date,
        summary: '',
        tags: [],
        draft: true,
        category: created.category,
        visibility: 'private',
        markdown: '',
      };
      setTimeout(() => titleRef.current?.focus(), 40);
    } catch (error) {
      notify({
        tone: 'error',
        message: 'Could not start a new entry.',
        detail: `${error.message} The database is having a moment.`,
      });
    }
  }, [activeCategory, notify, saveNow]);

  const addCategory = useCallback(
    async (rawName) => {
      const name = String(rawName ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
      if (!name) return;
      try {
        const result = await api.addCategory(name);
        setCategories(result.categories);
        setActiveCategory(name);
        notify({
          tone: 'ok',
          message: `Added “${name}”.`,
          detail: 'New entries started from that tab land there by default.',
        });
      } catch (error) {
        notify({ tone: 'error', message: 'Could not add that category.', detail: error.message });
      }
    },
    [notify],
  );

  const removeCategory = useCallback(
    async (name) => {
      try {
        const result = await api.removeCategory(name);
        setCategories(result.categories);
        setEntries((list) =>
          list.map((item) =>
            item.category === name ? { ...item, category: 'Journal' } : item,
          ),
        );
        if (activeCategory === name) setActiveCategory('all');
        notify({
          tone: 'ok',
          message: `“${name}” is gone.`,
          detail: 'Its entries moved to Journal. Nothing was deleted.',
        });
      } catch (error) {
        notify({ tone: 'error', message: 'Could not remove that category.', detail: error.message });
      }
    },
    [activeCategory, notify],
  );

  const deleteEntry = useCallback(async () => {
    if (!entry) return;
    try {
      await api.remove(entry.id);
      const remaining = entries.filter((item) => item.id !== entry.id);
      setEntries(remaining);
      setDialog(null);
      notify({ tone: 'ok', message: 'Deleted.', detail: 'The website copy, if any, is untouched.' });
      if (remaining.length) {
        await loadEntry(remaining[0].id);
      } else {
        setEntry(null);
        setActiveId(null);
        setMarkdown('');
      }
    } catch (error) {
      notify({ tone: 'error', message: 'Could not delete it.', detail: error.message });
    }
  }, [entries, entry, loadEntry, notify]);

  const publish = useCallback(
    async (options = {}) => {
      if (!entry) return;
      await saveNow();
      try {
        const result = await api.publish(entry.id, options);
        setDialog(null);
        setPublished({ path: result.relative, replaced: result.replaced });
        if (result.entry) {
          setEntry((previous) =>
            previous
              ? {
                  ...previous,
                  published_at: result.entry.published_at,
                  published_path: result.entry.published_path,
                }
              : previous,
          );
          setEntries((list) =>
            list.map((item) =>
              item.id === entry.id
                ? {
                    ...item,
                    published_at: result.entry.published_at,
                    published_path: result.entry.published_path,
                  }
                : item,
            ),
          );
        }
        const notes = [];
        if (entry.draft) notes.push('draft: true, so the site will hide it for now');
        if (result.warnings?.length) notes.push(result.warnings[0]);
        notify({
          tone: 'ok',
          message: result.replaced ? 'Replaced, as requested.' : 'Published.',
          detail: `${result.relative}${notes.length ? ` — ${notes.join('; ')}` : ''}. Commit and push when you are ready.`,
        });
      } catch (error) {
        if (error.status === 409) {
          setDialog({ type: 'overwrite', conflict: error.data });
          return;
        }
        if (['NO_SITE_DIR', 'SITE_DIR_MISSING'].includes(error.data?.error)) {
          const info = await api.settings().catch(() => null);
          if (info) setSettings(info);
          setDialog({ type: 'settings' });
          notify({
            tone: 'error',
            message: 'Nowhere to publish to.',
            detail: `${error.message} Set the website folder and try again.`,
          });
          return;
        }
        notify({
          tone: 'error',
          message: 'The publish did not go through.',
          detail: `${error.message} Nothing on your website was touched.`,
        });
      }
    },
    [entry, notify, saveNow],
  );

  const patchEntry = useCallback((patch) => {
    setEntry((previous) => (previous ? { ...previous, ...patch } : previous));
  }, []);

  const saveSettings = useCallback(
    async (siteDir) => {
      try {
        const result = await api.saveSettings({ siteDir });
        setSettings((previous) =>
          previous?.settings
            ? { ...previous, settings: { ...previous.settings, ...result.settings } }
            : previous,
        );
        setDialog(null);
        notify({ tone: 'ok', message: 'Filed away.', detail: `Posts will go to ${result.settings.siteDir}/content/posts` });
      } catch (error) {
        notify({ tone: 'error', message: 'That folder was not accepted.', detail: error.message });
      }
    },
    [notify],
  );

  const toggleSource = useCallback(async () => {
    if (!entry) return;
    if (mode === 'write') {
      setMode('source');
      setTimeout(() => {
        const area = sourceRef.current;
        if (!area) return;
        area.focus();
        area.setSelectionRange(area.value.length, area.value.length);
      }, 20);
    } else {
      setMode('write');
      setTimeout(() => {
        const el = editorRef.current;
        if (el) {
          el.focus();
          placeCaretAtEnd(el);
        }
      }, 20);
    }
  }, [entry, mode]);

  const onSourceChange = (value) => {
    setMarkdown(value);
    setSaveState('dirty');
  };

  // Global keys: save, source toggle, new entry.
  useEffect(() => {
    const onKey = (event) => {
      const meta = event.metaKey || event.ctrlKey;
      if (!meta) return;
      if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        saveNow();
      }
      if (event.shiftKey && event.key.toLowerCase() === 'm') {
        event.preventDefault();
        toggleSource();
      }
      if (event.shiftKey && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        createEntry();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [createEntry, saveNow, toggleSource]);

  // A best-effort save if the tab is closed mid-sentence.
  useEffect(() => {
    const onBeforeUnload = () => {
      const current = payloadRef.current;
      if (!current) return;
      if (savedRef.current && JSON.stringify(savedRef.current) === JSON.stringify(current.payload)) return;
      fetch(`/api/entries/${current.id}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(current.payload),
        keepalive: true,
      }).catch(() => {});
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const saveLabel = {
    saved: savedStamp(lastSaved),
    saving: 'saving…',
    dirty: 'unsaved changes',
    error: 'not saved — see the note',
    idle: 'idle',
  }[saveState];

  return (
    <div className="app">
      <div className="app__stars" aria-hidden="true" />

      <header className="topbar">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">
            <Icon name="book" size={22} />
          </span>
          <span className="brand__text">
            <span className="brand__name">Hearth</span>
            <span className="brand__tag">journal · blog · local</span>
          </span>
        </div>

        <div className="topbar__right">
          {entry ? (
            <div className="mode-switch" role="tablist" aria-label="Editing mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'write'}
                className={mode === 'write' ? 'is-active' : ''}
                onClick={() => mode !== 'write' && toggleSource()}
              >
                Write
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'source'}
                className={mode === 'source' ? 'is-active' : ''}
                title="Raw markdown — ⌘⇧M"
                onClick={() => mode !== 'source' && toggleSource()}
              >
                Source
              </button>
            </div>
          ) : null}

          <button
            type="button"
            className="icon-button icon-button--bordered"
            aria-label="Settings"
            title="Settings"
            onClick={async () => {
              const info = await api.settings().catch(() => null);
              if (info) setSettings(info);
              setDialog({ type: 'settings' });
            }}
          >
            <Icon name="settings" />
          </button>

          <button
            type="button"
            className="btn btn--gold btn--publish"
            disabled={!entry || loadingEntry || entry.visibility !== 'site'}
            onClick={() => publish()}
            title={
              entry && entry.visibility !== 'site'
                ? 'This entry is private. Switch it to Website first.'
                : 'Write this entry to content/posts'
            }
          >
            <Icon name="send" size={16} />
            Publish to website
          </button>
        </div>
      </header>

      <div className="layout">
        <Rail
          entries={entries}
          categories={categories}
          activeCategory={activeCategory}
          onSelectCategory={selectCategory}
          onAddCategory={addCategory}
          activeId={activeId}
          onSelect={selectEntry}
          onCreate={createEntry}
          query={query}
          setQuery={setQuery}
          loading={loading}
        />

        <main className="workbench">
          {!entry ? (
            <div className="welcome">
              <div className="welcome__inner">
                <Critter kind="bird" size={148} label="a raven, keeping an eye on the empty page" />
                <p className="eyebrow">Nothing open</p>
                <h1 className="welcome__title">The page is warm.<br />It is also empty.</h1>
                <p className="welcome__copy">
                  Every entry starts private, in a single SQLite file you own. Publishing is a
                  separate, deliberate step. No account, no telemetry, no quiet little beacon.
                </p>
                <div className="welcome__actions">
                  <button type="button" className="btn btn--gold" onClick={createEntry}>
                    Start an entry
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={async () => {
                      const info = await api.settings().catch(() => null);
                      if (info) setSettings(info);
                      setDialog({ type: 'settings' });
                    }}
                  >
                    Point it at my website
                  </button>
                </div>
                <Ornament>✦</Ornament>
                <p className="welcome__fine">
                  <kbd>⌘</kbd><kbd>⇧</kbd><kbd>N</kbd> new entry · <kbd>⌘</kbd><kbd>S</kbd> save now ·{' '}
                  <kbd>⌘</kbd><kbd>⇧</kbd><kbd>M</kbd> raw markdown
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="meta">
                <div className="meta__title-row">
                  <textarea
                    ref={titleRef}
                    className="title-input"
                    value={entry.title}
                    rows={1}
                    placeholder="Untitled, for now"
                    aria-label="Entry title"
                    onChange={(event) => patchEntry({ title: event.target.value.replace(/\n/g, ' ') })}
                    onInput={(event) => {
                      const el = event.target;
                      el.style.height = 'auto';
                      el.style.height = `${el.scrollHeight}px`;
                    }}
                  />
                  <div className="meta__aside">
                    <label className="date-field">
                      <span className="eyebrow">Date</span>
                      <input
                        type="date"
                        value={entry.date}
                        aria-label="Entry date"
                        onChange={(event) => patchEntry({ date: event.target.value || todayLocal() })}
                      />
                    </label>
                    <div className="dest-switch" role="group" aria-label="Where this entry lives">
                      <button
                        type="button"
                        className={`dest-switch__option${entry.visibility === 'private' ? ' is-active' : ''}`}
                        aria-pressed={entry.visibility === 'private'}
                        title="Private: it stays in your journal and is never written to the site"
                        onClick={() => {
                          if (entry.visibility === 'site' && entry.published_path) {
                            notify({
                              tone: 'ok',
                              message: 'Private in the journal now.',
                              detail: 'The copy already on your website is still there; delete it from the repo if you want it gone.',
                            });
                          }
                          patchEntry({ visibility: 'private' });
                        }}
                      >
                        <Icon name="lock" size={13} />
                        Private
                      </button>
                      <button
                        type="button"
                        className={`dest-switch__option${entry.visibility === 'site' ? ' is-active' : ''}`}
                        aria-pressed={entry.visibility === 'site'}
                        title="Website: you can publish this entry whenever you like"
                        onClick={() => patchEntry({ visibility: 'site' })}
                      >
                        <Icon name="send" size={13} />
                        Website
                      </button>
                    </div>
                    {entry.visibility === 'site' ? (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={entry.draft}
                        className={`draft-switch${entry.draft ? ' is-on' : ''}`}
                        onClick={() => patchEntry({ draft: !entry.draft })}
                        title="Draft controls whether the site shows the post, once it is published"
                      >
                        <span className="draft-switch__track" aria-hidden="true">
                          <span className="draft-switch__thumb" />
                        </span>
                        <span className="draft-switch__label">{entry.draft ? 'Draft' : 'Ready'}</span>
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="meta__row">
                  <label className="inline-field inline-field--summary">
                    <span className="eyebrow">Summary</span>
                    <input
                      value={entry.summary}
                      placeholder="One sentence. The kind you would say out loud."
                      aria-label="Entry summary"
                      onChange={(event) => patchEntry({ summary: event.target.value.replace(/\n/g, ' ') })}
                    />
                  </label>
                  <label className="inline-field inline-field--tags">
                    <span className="eyebrow">Tags</span>
                    <input
                      value={tagsText}
                      placeholder="forest, privacy, small dogs"
                      aria-label="Entry tags, comma separated"
                      spellCheck={false}
                      onChange={(event) => {
                        setTagsText(event.target.value);
                        patchEntry({ tags: parseTags(event.target.value) });
                      }}
                      onBlur={() => setTagsText(parseTags(tagsText).join(', '))}
                    />
                  </label>
                  <label className="inline-field inline-field--category">
                    <span className="eyebrow">Category</span>
                    <select
                      className="inline-select"
                      value={entry.category || 'Journal'}
                      aria-label="Entry category"
                      onChange={(event) => patchEntry({ category: event.target.value })}
                    >
                      {!categories.some((category) => category.name === (entry.category || 'Journal')) ? (
                        <option value={entry.category || 'Journal'}>{entry.category || 'Journal'}</option>
                      ) : null}
                      {categories.map((category) => (
                        <option key={category.name} value={category.name}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="meta__tools">
                    <button
                      type="button"
                      className="icon-button"
                      aria-label="Delete this entry"
                      title="Delete this entry"
                      onClick={() => setDialog({ type: 'delete' })}
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                </div>
                {entry.tags.length ? (
                  <div className="tag-preview" aria-hidden="true">
                    {entry.tags.map((tag) => (
                      <span key={tag} className="tag-preview__item">
                        #{tag}
                      </span>
                    ))}
                  </div>
                ) : null}
                <Wobble className="meta__rule" />
              </div>

              <div className={`split split--${mode}`}>
                <div className="split__pane split__pane--editor">
                  {mode === 'write' ? (
                    <Editor markdown={markdown} onChange={setMarkdown} editorRef={editorRef} />
                  ) : (
                    <div className="source-shell">
                      <div className="source-head">
                        <span className="eyebrow">Raw markdown</span>
                        <span className="source-head__note">
                          What you see is what gets written to the file. The rich side catches up
                          when you switch back.
                        </span>
                      </div>
                      <textarea
                        ref={sourceRef}
                        className="source-area"
                        value={markdown}
                        spellCheck={false}
                        aria-label="Raw markdown source"
                        onChange={(event) => onSourceChange(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Tab') {
                            event.preventDefault();
                            const area = event.target;
                            const start = area.selectionStart;
                            const end = area.selectionEnd;
                            const next = `${markdown.slice(0, start)}  ${markdown.slice(end)}`;
                            setMarkdown(next);
                            requestAnimationFrame(() => {
                              area.selectionStart = area.selectionEnd = start + 2;
                            });
                          }
                        }}
                      />
                    </div>
                  )}
                </div>

                <WobbleVertical className="split__divider" />

                <div className="split__pane split__pane--preview">
                  <Preview entry={entry} markdown={markdown} mode={mode} />
                </div>
              </div>

              <footer className="statusbar">
                <div className="statusbar__left">
                  <span>{stats.words} words</span>
                  <span className="statusbar__dot" aria-hidden="true" />
                  <span>{stats.minutes} min read</span>
                  <span className="statusbar__dot" aria-hidden="true" />
                  <span className={`save-state save-state--${saveState}`}>
                    <span className="save-state__pip" aria-hidden="true" />
                    {saveLabel}
                  </span>
                </div>
                <div className="statusbar__right">
                  {entry.visibility !== 'site' ? (
                    entry.published_path ? (
                      <button
                        type="button"
                        className="published-note published-note--quiet"
                        title="Private here now, but the website still has this copy"
                        onClick={() => {
                          navigator.clipboard?.writeText(entry.published_path).then(
                            () => notify({ tone: 'ok', message: 'Path copied.', detail: entry.published_path }),
                            () => {},
                          );
                        }}
                      >
                        <Icon name="lock" size={11} /> still on the site: {entry.published_path}
                      </button>
                    ) : (
                      <span className="statusbar__hint statusbar__hint--private">
                        <Icon name="lock" size={12} />
                        Private. Only in your journal.
                      </span>
                    )
                  ) : entry.published_path || published ? (
                    <button
                      type="button"
                      className="published-note"
                      title="Copy path"
                      onClick={() => {
                        const path = entry.published_path || published.path;
                        navigator.clipboard?.writeText(path).then(
                          () => notify({ tone: 'ok', message: 'Path copied.', detail: path }),
                          () => {},
                        );
                      }}
                    >
                      ✦ {entry.published_path || published.path}
                    </button>
                  ) : (
                    <span className="statusbar__hint">
                      {entry.draft
                        ? 'Website post, still a draft. The site will hide it.'
                        : 'Ready for the website whenever you are.'}
                    </span>
                  )}
                </div>
              </footer>
            </>
          )}
        </main>
      </div>

      {loadingEntry ? <div className="loading-veil" aria-hidden="true" /> : null}

      {dialog?.type === 'settings' ? (
        <SettingsDialog
          settings={settings?.settings || settings}
          dbPath={settings?.dbPath}
          dataDir={settings?.dataDir}
          defaultSiteDir={settings?.defaultSiteDir}
          categories={categories}
          onAddCategory={addCategory}
          onRemoveCategory={removeCategory}
          onSave={saveSettings}
          onClose={() => setDialog(null)}
        />
      ) : null}

      {dialog?.type === 'overwrite' ? (
        <OverwriteDialog
          conflict={dialog.conflict}
          onCancel={() => setDialog(null)}
          onReplace={() => publish({ overwrite: true })}
          onKeepBoth={() => publish({ variant: true })}
        />
      ) : null}

      {dialog?.type === 'delete' ? (
        <DeleteDialog entry={entry} onConfirm={deleteEntry} onCancel={() => setDialog(null)} />
      ) : null}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

function placeCaretAtEnd(element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}
