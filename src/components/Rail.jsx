import { useEffect, useRef, useState } from 'react';
import { Icon } from '../lib/icons.jsx';
import { Wobble } from '../lib/Wobble.jsx';
import { Critter } from '../lib/creatures.jsx';

function shortDate(value) {
  if (!value) return '—';
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day)
    .toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    .toUpperCase();
}

function longYear(value) {
  return value ? String(value).slice(0, 4) : '';
}

export default function Rail({
  entries,
  categories,
  activeCategory,
  onSelectCategory,
  onAddCategory,
  activeId,
  onSelect,
  onCreate,
  query,
  setQuery,
  loading,
}) {
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState('');
  const tabStrip = useRef(null);

  useEffect(() => {
    const strip = tabStrip.current;
    const active = strip?.querySelector('.tab.is-active');
    if (!strip || !active) return;
    const target = active.offsetLeft - strip.clientWidth + active.offsetWidth + 24;
    if (active.offsetLeft < strip.scrollLeft || target > 0) {
      strip.scrollTo({ left: Math.max(0, active.offsetLeft - 16), behavior: 'smooth' });
    }
  }, [activeCategory, categories]);

  const inCategory = (entry) =>
    activeCategory === 'all' || (entry.category || 'Journal') === activeCategory;

  const counts = new Map();
  for (const entry of entries) {
    const name = entry.category || 'Journal';
    counts.set(name, (counts.get(name) || 0) + 1);
  }

  const commitCategory = () => {
    const name = draftName.trim();
    setAdding(false);
    setDraftName('');
    if (name) onAddCategory(name);
  };

  const filtered = query.trim()
    ? entries.filter((entry) => {
        const haystack = [entry.title, entry.summary, entry.tags.join(' '), entry.excerpt || '']
          .join(' ')
          .toLowerCase();
        return haystack.includes(query.trim().toLowerCase());
      }).filter(inCategory)
    : entries.filter(inCategory);

  const byYear = new Map();
  for (const entry of filtered) {
    const year = longYear(entry.date);
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year).push(entry);
  }

  return (
    <aside className="rail">
      <div className="rail__top">
        <div className="rail__heading">
          <span className="eyebrow">Entries</span>
          <span className="rail__count">{entries.length}</span>
        </div>
        <div className="tabs" role="tablist" aria-label="Categories">
          <div className="tabs__scroll" ref={tabStrip}>
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === 'all'}
              className={`tab${activeCategory === 'all' ? ' is-active' : ''}`}
              onClick={() => onSelectCategory('all')}
            >
              All
              <span className="tab__count">{entries.length}</span>
            </button>
            {(categories || []).map((category) => (
              <button
                key={category.name}
                type="button"
                role="tab"
                aria-selected={activeCategory === category.name}
                className={`tab${activeCategory === category.name ? ' is-active' : ''}`}
                onClick={() => onSelectCategory(category.name)}
                title={`${counts.get(category.name) || 0} entries`}
              >
                {category.name}
                <span className="tab__count">{counts.get(category.name) || 0}</span>
              </button>
            ))}
          </div>
          {adding ? (
            <input
              className="tab__input"
              autoFocus
              value={draftName}
              placeholder="Category name"
              aria-label="New category name"
              onChange={(event) => setDraftName(event.target.value)}
              onBlur={commitCategory}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commitCategory();
                if (event.key === 'Escape') {
                  setAdding(false);
                  setDraftName('');
                }
              }}
            />
          ) : (
            <button
              type="button"
              className="tab tab--add"
              aria-label="Add a category"
              title="Add a category"
              onClick={() => setAdding(true)}
            >
              <Icon name="plus" size={13} />
            </button>
          )}
        </div>
        <label className="search">
          <Icon name="search" size={16} />
          <input
            type="search"
            value={query}
            placeholder="Search the shelves"
            aria-label="Search entries"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <button type="button" className="new-entry" onClick={onCreate}>
          <Icon name="plus" size={16} />
          <span>New entry</span>
          <span className="new-entry__hint">⌘⇧N</span>
        </button>
        <Wobble tone="quiet" />
      </div>

      <div className="rail__list" role="list">
        {loading ? (
          <div className="rail__empty rail__empty--quiet">
            <p className="empty-copy">Rifling through the pages…</p>
          </div>
        ) : null}

        {!loading && !entries.length ? (
          <div className="rail__empty">
            <Critter kind="snail" size={92} label="a snail carrying an empty shell" />
            <p className="empty-title">No entries yet.</p>
            <p className="empty-copy">
              The shelf is built, the fire is lit, and nothing has happened. Suspicious, but fixable.
            </p>
            <button type="button" className="btn btn--gold btn--small" onClick={onCreate}>
              Write the first one
            </button>
          </div>
        ) : null}

        {!loading && entries.length > 0 && !filtered.length ? (
          <div className="rail__empty">
            <Critter kind="moth" size={84} label="a moth, also confused" />
            {query.trim() ? (
              <>
                <p className="empty-title">Nothing matches “{query.trim()}”.</p>
                <p className="empty-copy">
                  Either it isn’t written yet or you called it something cleverer than you remember.
                </p>
                <button type="button" className="btn btn--ghost btn--small" onClick={() => setQuery('')}>
                  Clear the search
                </button>
              </>
            ) : (
              <>
                <p className="empty-title">“{activeCategory}” is empty.</p>
                <p className="empty-copy">
                  A fresh tab, waiting for its first sentence. No pressure; the tab is new here too.
                </p>
                <button type="button" className="btn btn--gold btn--small" onClick={onCreate}>
                  Write something in it
                </button>
              </>
            )}
          </div>
        ) : null}

        {[...byYear.entries()].map(([year, group]) => (
          <div className="rail__group" key={year || 'undated'}>
            <div className="rail__year">
              <span>{year || 'Undated'}</span>
              <span className="rail__year-rule" aria-hidden="true" />
            </div>
            {group.map((entry) => {
              const isActive = entry.id === activeId;
              const title = entry.title?.trim();
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="listitem"
                  className={`entry-card${isActive ? ' is-active' : ''}`}
                  onClick={() => onSelect(entry.id)}
                  aria-current={isActive ? 'true' : undefined}
                >
                  <span className="entry-card__date">
                    {entry.visibility !== 'site' ? (
                      <Icon name="lock" size={9} className="entry-card__lock" title="Private entry" />
                    ) : null}
                    {shortDate(entry.date)}
                    {entry.draft && entry.visibility === 'site' ? (
                      <span className="entry-card__draft">draft</span>
                    ) : null}
                  </span>
                  <span className={`entry-card__title${title ? '' : ' is-untitled'}`}>
                    {title || 'Untitled, for now'}
                  </span>
                  {entry.excerpt ? <span className="entry-card__excerpt">{entry.excerpt}</span> : null}
                  {entry.tags?.length ? (
                    <span className="entry-card__tags">
                      {entry.tags.slice(0, 3).map((tag) => (
                        <span key={tag} className="tag-dot">
                          {tag}
                        </span>
                      ))}
                    </span>
                  ) : null}
                  <span className="entry-card__count">{entry.word_count} words</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="rail__foot">
        <span className="eyebrow">Local only</span>
        <p>
          Everything here lives in one SQLite file you own. Publishing is a separate, deliberate
          button; journaling never touches your website.
        </p>
      </div>
    </aside>
  );
}
