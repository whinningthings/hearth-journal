import { useEffect, useRef, useState } from 'react';
import { Icon } from '../lib/icons.jsx';
import { Wobble } from '../lib/Wobble.jsx';
import { Critter } from '../lib/creatures.jsx';

export function Modal({ title, kicker, children, onClose, tone = 'default', width = 520 }) {
  const panelRef = useRef(null);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    const timer = setTimeout(() => {
      const panel = panelRef.current;
      const field = panel?.querySelector('input, textarea');
      if (field) field.focus();
      else {
        panel?.setAttribute('tabindex', '-1');
        panel?.focus();
      }
    }, 40);
    return () => {
      document.removeEventListener('keydown', onKey);
      clearTimeout(timer);
    };
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        className={`modal modal--${tone}`}
        style={{ maxWidth: width }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={panelRef}
      >
        <header className="modal__head">
          <div>
            {kicker ? <p className="eyebrow">{kicker}</p> : null}
            <h2>{title}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </header>
        <Wobble tone="quiet" />
        <div className="modal__body">{children}</div>
      </div>
    </div>
  );
}

export function SettingsDialog({
  settings,
  dbPath,
  dataDir,
  defaultSiteDir,
  categories = [],
  onAddCategory,
  onRemoveCategory,
  onSave,
  onClose,
}) {
  const [newCategory, setNewCategory] = useState('');

  const submitCategory = (event) => {
    event.preventDefault();
    const name = newCategory.trim();
    if (!name) return;
    onAddCategory?.(name);
    setNewCategory('');
  };

  return (
    <Modal title="Where the posts go" kicker="Settings" onClose={onClose} width={560}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(event.target.elements.siteDir.value);
        }}
      >
        <label className="field">
          <span>Website folder</span>
          <input
            name="siteDir"
            defaultValue={settings?.siteDir || ''}
            placeholder={defaultSiteDir || '/Users/you/Sites/your-site'}
            spellCheck={false}
          />
        </label>
        <p className="field-note">
          Posts are written to <code>content/posts/</code> inside this folder. Paste a full path;
          Hearth has no file picker and refuses to pretend otherwise.
        </p>

        <div className="modal__section">
          <Wobble tone="quiet" />
          <p className="eyebrow">Categories</p>
          <p className="field-note field-note--tight">
            Tabs in the sidebar. Entries in a removed category move to Journal; nobody's writing is deleted.
          </p>
          <ul className="category-list">
            {categories.map((category) => (
              <li key={category.name} className="category-list__row">
                <span className="category-list__name">{category.name}</span>
                <span className="category-list__count">
                  {category.count} {category.count === 1 ? 'entry' : 'entries'}
                </span>
                {category.name === 'Journal' ? (
                  <span className="category-list__fixed">home</span>
                ) : (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove ${category.name}`}
                    title="Remove — entries move to Journal"
                    onClick={() => onRemoveCategory?.(category.name)}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <form className="category-add" onSubmit={submitCategory}>
            <input
              value={newCategory}
              placeholder="A new category, e.g. Dreams"
              aria-label="New category name"
              maxLength={40}
              onChange={(event) => setNewCategory(event.target.value)}
            />
            <button type="submit" className="btn btn--ghost btn--small" disabled={!newCategory.trim()}>
              Add
            </button>
          </form>
        </div>

        <div className="modal__section">
          <Wobble tone="quiet" />
          <dl className="facts">
            <div>
              <dt>Journal database</dt>
              <dd>{dbPath || '—'}</dd>
            </div>
            <div>
              <dt>Data folder</dt>
              <dd>{dataDir || '—'}</dd>
            </div>
            <div>
              <dt>Reading speed</dt>
              <dd>220 words a minute, optimistically</dd>
            </div>
            <div>
              <dt>Network</dt>
              <dd>None. There is no analytics, no sync, no phoning home.</dd>
            </div>
          </dl>
        </div>

        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Close</button>
          <button type="submit" className="btn btn--gold">Keep this folder</button>
        </div>
      </form>
    </Modal>
  );
}

export function OverwriteDialog({ conflict, onReplace, onKeepBoth, onCancel }) {
  return (
    <Modal title="That file is already there" kicker="Publishing" onClose={onCancel} tone="warn" width={580}>
      <div className="conflict">
        <Critter kind="bird" size={78} label="a raven holding a grudge" />
        <div>
          <p className="conflict__path">{conflict?.path}</p>
          <p className="empty-copy">
            A post with this date and title already exists. Publishing again would replace it,
            which is fine if you meant that.
          </p>
        </div>
      </div>

      {conflict?.existing ? (
        <details className="conflict__peek">
          <summary>Look at what is currently in the file</summary>
          <pre>{conflict.existing.slice(0, 900)}</pre>
        </details>
      ) : null}

      <div className="modal__actions modal__actions--wrap">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>Leave it alone</button>
        <button type="button" className="btn btn--quiet-gold" onClick={onKeepBoth}>Keep both</button>
        <button type="button" className="btn btn--gold" onClick={onReplace}>Replace it</button>
      </div>
      <p className="field-note">
        “Keep both” writes a <code>-2</code> file next to the original instead. Nobody has to lose anything.
      </p>
    </Modal>
  );
}

export function DeleteDialog({ entry, onConfirm, onCancel }) {
  return (
    <Modal title="Delete this entry?" kicker="A small ending" onClose={onCancel} tone="warn" width={500}>
      <p className="empty-copy">
        “{entry?.title?.trim() || 'Untitled, for now'}” will leave the journal. If it was already
        published, the markdown file on your website stays exactly where it is — Hearth only forgets
        its own copy.
      </p>
      <div className="modal__actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>Keep it</button>
        <button type="button" className="btn btn--danger" onClick={onConfirm}>Delete it</button>
      </div>
    </Modal>
  );
}

export function Toast({ toast, onDismiss }) {
  if (!toast) return null;
  return (
    <div className={`toast toast--${toast.tone || 'ok'}`} role="status">
      <span className="toast__mark" aria-hidden="true">
        {toast.tone === 'error' ? '!' : '✦'}
      </span>
      <div className="toast__body">
        <p className="toast__message">{toast.message}</p>
        {toast.detail ? <p className="toast__detail">{toast.detail}</p> : null}
      </div>
      <button type="button" className="icon-button" onClick={onDismiss} aria-label="Dismiss">
        <Icon name="close" size={15} />
      </button>
    </div>
  );
}
