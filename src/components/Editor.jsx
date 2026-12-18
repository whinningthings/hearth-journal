import { useCallback, useEffect, useRef, useState } from 'react';
import { escapeHtml, renderMarkdown } from '../lib/markdown.js';
import { htmlToMarkdown, htmlStringToMarkdown } from '../lib/htmlToMarkdown.js';
import { Icon, LetterIcon } from '../lib/icons.jsx';
import { api } from '../api.js';

export const imageUrl = (p) => `/api/image?p=${encodeURIComponent(p)}`;
export const renderForEditor = (md) =>
  renderMarkdown(md, { resolveImage: imageUrl, forEditor: true });
export const renderForPage = (md) => renderMarkdown(md, { resolveImage: imageUrl });

const BLOCK_SELECTOR = 'h1,h2,h3,h4,h5,h6,p,blockquote,li,pre,div';

function blockOf(selection) {
  let node = selection?.anchorNode;
  if (!node) return null;
  if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
  return node?.closest?.(BLOCK_SELECTOR) || null;
}

export default function Editor({ markdown, onChange, editorRef }) {
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState({});
  const savedRange = useRef(null);
  const dialogRef = useRef(null);

  // Push external markdown (opening an entry, switching back from source)
  // into the editor only when the two genuinely differ, so typing never jumps.
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const current = htmlToMarkdown(el);
    if (current.trim() === String(markdown || '').trim()) {
      // An entirely empty contenteditable has no block to hang formatting on.
      if (!el.children.length && !el.textContent.trim()) el.innerHTML = '<p><br /></p>';
      return;
    }
    el.innerHTML = renderForEditor(markdown);
    if (!el.children.length) el.innerHTML = '<p><br /></p>';
  }, [markdown, editorRef]);

  const emit = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    onChange(htmlToMarkdown(el));
  }, [editorRef, onChange]);

  useEffect(() => {
    const onSelectionChange = () => {
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || !sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return;
      savedRange.current = sel.getRangeAt(0).cloneRange();
      const block = blockOf(sel);
      const tag = block?.tagName?.toLowerCase();
      let inQuote = false;
      let node = block;
      while (node && node !== el) {
        if (node.tagName === 'BLOCKQUOTE') inQuote = true;
        node = node.parentElement;
      }
      let inList = null;
      node = block;
      while (node && node !== el) {
        if (node.tagName === 'UL') inList = 'ul';
        if (node.tagName === 'OL') inList = 'ol';
        node = node.parentElement;
      }
      setActive({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        h2: tag === 'h2',
        h3: tag === 'h3',
        quote: inQuote || tag === 'blockquote',
        ul: inList === 'ul',
        ol: inList === 'ol',
        code: !!block?.closest?.('pre'),
      });
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [editorRef]);

  const restoreSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const range = savedRange.current;
    if (range) {
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  };

  const exec = (command, value = null) => {
    restoreSelection();
    document.execCommand(command, false, value);
    emit();
    editorRef.current?.focus();
  };

  const toggleBlock = (tag) => {
    const sel = window.getSelection();
    const current = blockOf(sel)?.tagName?.toLowerCase();
    exec('formatBlock', current === tag ? '<p>' : `<${tag}>`);
  };

  const wrapCode = () => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const text = sel.getRangeAt(0).toString();
    if (!text) return;
    restoreSelection();
    document.execCommand('insertHTML', false, `<code>${escapeHtml(text)}</code>`);
    emit();
  };

  const openLinkDialog = () => {
    const sel = window.getSelection();
    const selected = sel && sel.rangeCount ? sel.getRangeAt(0).toString() : '';
    if (sel && sel.rangeCount) savedRange.current = sel.getRangeAt(0).cloneRange();
    setDialog({ kind: 'link', text: selected, url: '', label: selected });
    setTimeout(() => dialogRef.current?.querySelector('input')?.focus(), 30);
  };

  const applyLink = () => {
    const text = dialog.label || dialog.text || dialog.url;
    const href = (dialog.url || '').trim();
    if (!href) return setDialog(null);
    restoreSelection();
    const anchor = `<a href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (range && !range.collapsed) {
      document.execCommand('insertHTML', false, anchor);
    } else {
      document.execCommand('insertHTML', false, `${anchor} `);
    }
    emit();
    setDialog(null);
  };

  const openImageDialog = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount) savedRange.current = sel.getRangeAt(0).cloneRange();
    setDialog({ kind: 'image', path: '', alt: '', error: '' });
    setTimeout(() => dialogRef.current?.querySelector('input')?.focus(), 30);
  };

  const applyImage = async () => {
    const src = (dialog.path || '').trim();
    if (!src) return setDialog(null);

    let stored = src;
    if (!/^(https?:|data:)/i.test(src)) {
      setBusy(true);
      try {
        const imported = await api.importMedia(src);
        stored = imported.path;
      } catch (error) {
        setBusy(false);
        setDialog({ ...dialog, error: `${error.message} Hearth copies images into the journal folder, so this one has to exist first.` });
        return;
      }
      setBusy(false);
    }

    restoreSelection();
    const img = `<img src="${escapeHtml(imageUrl(stored))}" alt="${escapeHtml(dialog.alt || '')}" />`;
    document.execCommand('insertHTML', false, `<p>${img}</p>`);
    emit();
    setDialog(null);
  };

  const onPaste = (event) => {
    const clipboard = event.clipboardData;
    if (!clipboard) return;
    const html = clipboard.getData('text/html');
    const text = clipboard.getData('text/plain') || '';

    if (html && html.trim()) {
      event.preventDefault();
      let converted = htmlStringToMarkdown(html);
      if (!converted.trim()) converted = text;
      if (!converted.trim()) return;
      const selection = window.getSelection();
      const collapsed = !selection || selection.isCollapsed;
      const block = collapsed ? blockOf(selection) : null;
      const blockHasText = !!block && block.textContent.trim().length > 0;
      const blocky = /<(p|div|h[1-6]|ul|ol|blockquote|pre|table|figure|section|article)\b/i.test(html);
      if (blocky && collapsed && blockHasText) {
        document.execCommand('insertParagraph');
      }
      document.execCommand('insertHTML', false, renderForEditor(converted));
      emit();
      return;
    }

    if (text) {
      event.preventDefault();
      document.execCommand('insertText', false, text);
      emit();
    }
  };

  const onDrop = (event) => {
    // Images by path: dropping text that looks like an image path does the polite thing.
    const text = event.dataTransfer?.getData('text/plain') || '';
    if (/\.(png|jpe?g|gif|webp|avif|svg)$/i.test(text.trim())) {
      event.preventDefault();
      const range = document.caretRangeFromPoint
        ? document.caretRangeFromPoint(event.clientX, event.clientY)
        : null;
      if (range) {
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        savedRange.current = range.cloneRange();
      }
      document.execCommand(
        'insertHTML',
        false,
        `<img src="${escapeHtml(imageUrl(text.trim()))}" alt="" />`,
      );
      emit();
    }
  };

  const tools = [
    {
      key: 'bold',
      title: 'Bold — Cmd+B',
      node: <LetterIcon><b>B</b></LetterIcon>,
      run: () => exec('bold'),
      active: active.bold,
    },
    {
      key: 'italic',
      title: 'Italic — Cmd+I',
      node: <LetterIcon><i>I</i></LetterIcon>,
      run: () => exec('italic'),
      active: active.italic,
    },
    { divider: true },
    {
      key: 'h2',
      title: 'Heading',
      node: <LetterIcon><span className="letter-icon__h2">H<sup>2</sup></span></LetterIcon>,
      run: () => toggleBlock('h2'),
      active: active.h2,
    },
    {
      key: 'h3',
      title: 'Small heading',
      node: <LetterIcon><span className="letter-icon__h3">H<sup>3</sup></span></LetterIcon>,
      run: () => toggleBlock('h3'),
      active: active.h3,
    },
    { divider: true },
    {
      key: 'link',
      title: 'Link',
      node: <Icon name="link" />,
      run: openLinkDialog,
      active: false,
    },
    {
      key: 'quote',
      title: 'Blockquote',
      node: <Icon name="quote" />,
      run: () => toggleBlock('blockquote'),
      active: active.quote,
    },
    {
      key: 'ul',
      title: 'Bulleted list',
      node: <Icon name="bulletList" />,
      run: () => exec('insertUnorderedList'),
      active: active.ul,
    },
    {
      key: 'ol',
      title: 'Numbered list',
      node: <span className="ordinal-icon">1.</span>,
      run: () => exec('insertOrderedList'),
      active: active.ol,
    },
    {
      key: 'code',
      title: 'Inline code',
      node: <Icon name="code" />,
      run: wrapCode,
      active: false,
    },
    { divider: true },
    {
      key: 'image',
      title: 'Image by file path',
      node: <Icon name="image" />,
      run: openImageDialog,
      active: false,
    },
  ];

  return (
    <div className="editor-shell">
      <div className="toolbar" role="toolbar" aria-label="Formatting">
        {tools.map((tool, index) =>
          tool.divider ? (
            <span key={`div-${index}`} className="toolbar__divider" aria-hidden="true" />
          ) : (
            <button
              key={tool.key}
              type="button"
              className={`tool-button${tool.active ? ' is-active' : ''}`}
              title={tool.title}
              aria-label={tool.title}
              aria-pressed={tool.active || false}
              onMouseDown={(event) => event.preventDefault()}
              onClick={tool.run}
            >
              {tool.node}
            </button>
          ),
        )}
        <span className="toolbar__hint">Paste from anywhere. It arrives as markdown.</span>
      </div>

      <div className="editor-scroll">
        <div className="editor-wrap">
          {!String(markdown || '').trim() ? (
            <div className="editor-placeholder" aria-hidden="true">
              <span className="editor-placeholder__title">Begin anywhere.</span>
              <span>Or press <kbd>Cmd</kbd> <kbd>V</kbd> and let whatever you copied make itself at home.</span>
            </div>
          ) : null}
          <div
            ref={editorRef}
            className="editor-content prose"
            contentEditable
            suppressContentEditableWarning
            spellCheck
            role="textbox"
            aria-multiline="true"
            aria-label="Entry body"
            onInput={emit}
            onPaste={onPaste}
            onDrop={onDrop}
            onBlur={() => emit()}
          />
        </div>
      </div>

      {dialog ? (
        <div className="mini-dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setDialog(null)}>
          <div className="mini-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-label={dialog.kind === 'link' ? 'Add link' : 'Add image'}>
            <div className="mini-dialog__head">
              <span className="mini-dialog__icon">
                <Icon name={dialog.kind === 'link' ? 'link' : 'image'} size={16} />
              </span>
              <h3>{dialog.kind === 'link' ? 'A thread to elsewhere' : 'An image, from your own shelf'}</h3>
            </div>

            {dialog.kind === 'link' ? (
              <>
                <label className="field">
                  <span>Where it goes</span>
                  <input
                    value={dialog.url}
                    placeholder="https:// or /a/page"
                    onChange={(e) => setDialog({ ...dialog, url: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') applyLink();
                      if (e.key === 'Escape') setDialog(null);
                    }}
                  />
                </label>
                <label className="field">
                  <span>Words on the thread</span>
                  <input
                    value={dialog.label}
                    placeholder={dialog.text || 'read this'}
                    onChange={(e) => setDialog({ ...dialog, label: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') applyLink();
                      if (e.key === 'Escape') setDialog(null);
                    }}
                  />
                </label>
                <div className="mini-dialog__actions">
                  <button type="button" className="btn btn--ghost" onClick={() => setDialog(null)}>Never mind</button>
                  <button type="button" className="btn btn--gold" onClick={applyLink}>Tie it</button>
                </div>
              </>
            ) : (
              <>
                <label className="field">
                  <span>Path on this machine</span>
                  <input
                    value={dialog.path}
                    placeholder="/Users/you/Pictures/lantern.jpg"
                    onChange={(e) => setDialog({ ...dialog, path: e.target.value, error: '' })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') applyImage();
                      if (e.key === 'Escape') setDialog(null);
                    }}
                  />
                </label>
                <label className="field">
                  <span>Alt text, for the people who cannot see it</span>
                  <input
                    value={dialog.alt}
                    placeholder="A lantern, doing its best"
                    onChange={(e) => setDialog({ ...dialog, alt: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') applyImage();
                      if (e.key === 'Escape') setDialog(null);
                    }}
                  />
                </label>
                <p className="mini-dialog__note">
                  Hearth copies the picture into its media folder next to your journal database, then links
                  to that copy. Move the original afterwards and nothing breaks.
                </p>
                {dialog.error ? <p className="mini-dialog__error">{dialog.error}</p> : null}
                <div className="mini-dialog__actions">
                  <button type="button" className="btn btn--ghost" onClick={() => setDialog(null)} disabled={busy}>
                    Never mind
                  </button>
                  <button type="button" className="btn btn--gold" onClick={applyImage} disabled={busy}>
                    {busy ? 'Copying…' : 'Set it down'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
