import { useMemo } from 'react';
import { readingTime } from '../lib/markdown.js';
import { Ornament } from '../lib/Wobble.jsx';
import { renderForPage } from './Editor.jsx';
import { Wobble } from '../lib/Wobble.jsx';
import { Critter } from '../lib/creatures.jsx';

function prettyDate(value) {
  if (!value) return 'undated';
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export default function Preview({ entry, markdown, mode }) {
  const html = useMemo(() => renderForPage(markdown), [markdown]);
  const stats = useMemo(() => readingTime(markdown), [markdown]);

  if (!entry) {
    return (
      <section className="preview preview--empty" aria-label="Preview">
        <div className="preview__empty-inner">
          <Critter kind="sprig" size={104} label="a sprig, growing out of nothing in particular" />
          <p className="empty-title">The right page is blank too.</p>
          <p className="empty-copy">
            Open an entry, or start one. The preview only promises to keep up with you.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="preview" aria-label="Preview">
      <div className="preview__scroll">
        <article className="post">
          <header className="post__header">
            <p className="kicker">
              <span className="kicker__rule" />
              {prettyDate(entry.date)} · {stats.minutes || 0} min read
            </p>
            <h1 className="post__title">{entry.title?.trim() || 'Untitled, for now'}</h1>
            {entry.summary?.trim() ? <p className="post__summary">{entry.summary}</p> : null}
            <Wobble tone="gold" />
            {entry.tags?.length ? (
              <ul className="post__tags">
                {entry.tags.map((tag) => (
                  <li key={tag}>{tag}</li>
                ))}
              </ul>
            ) : null}
          </header>

          {html.trim() ? (
            <div className="prose prose--post" dangerouslySetInnerHTML={{ __html: html }} />
          ) : (
            <div className="preview__waiting">
              <p className="empty-title">Nothing to preview yet.</p>
              <p className="empty-copy">
                Type on the left. This side is patient and has nowhere else to be.
              </p>
              <p className="empty-fine">
                The date above is {prettyDate(entry.date)}. It will still be that afterwards.
              </p>
            </div>
          )}

          <footer className="post__footer">
            <Wobble tone="torn" />
            <Ornament>✦</Ornament>
            <p className="post__footer-line">
              {mode === 'source' ? 'raw markdown on the left' : 'written in Hearth'} · {stats.words} words
            </p>
          </footer>
        </article>
      </div>
    </section>
  );
}
