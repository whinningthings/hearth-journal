/* A small, deliberately boring markdown renderer.
   Supports the subset Hearth writes: headings, bold/italic/strike, inline code,
   fenced code, links, images, blockquotes, lists, rules and paragraphs.
   No raw HTML, no surprises. */

const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"]/g, (c) => ENT[c]);
}

/** "The Lantern Keeper's Dog" -> "the-lantern-keepers-dog" */
export function slugify(title) {
  const base = String(title ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'untitled';
}

function readLink(src, start) {
  // src[start] === '['
  let depth = 0;
  let i = start;
  for (; i < src.length; i++) {
    if (src[i] === '\\') { i++; continue; }
    if (src[i] === '[') depth++;
    else if (src[i] === ']') { depth--; if (depth === 0) break; }
  }
  if (i >= src.length) return null;
  const text = src.slice(start + 1, i);
  if (src[i + 1] !== '(') return null;
  let j = i + 2;
  let pdepth = 1;
  for (; j < src.length; j++) {
    if (src[j] === '\\') { j++; continue; }
    if (src[j] === '(') pdepth++;
    else if (src[j] === ')') { pdepth--; if (pdepth === 0) break; }
  }
  if (j >= src.length) return null;
  let inside = src.slice(i + 2, j).trim();
  let title = '';
  const titled = /^(.*?)\s+("([^"]*)"|'([^']*)')$/.exec(inside);
  if (titled) {
    inside = titled[1].trim();
    title = titled[3] ?? titled[4] ?? '';
  }
  const url = inside.replace(/^<(.*)>$/, '$1');
  return { text, url, title, end: j + 1 };
}

function findClose(src, delim, from) {
  let idx = from;
  while ((idx = src.indexOf(delim, idx)) !== -1) {
    if (src[idx - 1] === '\\') { idx += delim.length; continue; }
    if (/\s/.test(src[idx - 1] || '')) { idx += delim.length; continue; }
    return idx;
  }
  return -1;
}

/** Keep javascript:, vbscript: and friends out of hrefs and src attributes. */
function safeUrl(raw, { image = false } = {}) {
  const url = String(raw || '').trim();
  if (!url) return '';
  if (/^(https?:|blob:)/i.test(url)) return url;
  if (image && /^data:image\//i.test(url)) return url;
  if (!image && /^(mailto:|tel:)/i.test(url)) return url;
  // A Windows drive letter is a path, not a scheme.
  if (/^[a-z]:[\\/]/i.test(url)) return url;
  // Anything else with a scheme (javascript:, data:, file:, …) is not welcome.
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return '#';
  return url;
}

function imageSrc(url, opts) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  const safe = safeUrl(raw, { image: true });
  if (safe === '#' || /^(https?:|blob:|data:)/i.test(safe)) return safe;
  if (typeof opts.resolveImage === 'function') return opts.resolveImage(raw);
  return raw;
}

export function renderInline(source, opts = {}) {
  const src = String(source ?? '').replace(/\u00a0/g, ' ').replace(/\n$/, '');
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i];

    if (c === '\\' && i + 1 < src.length && /[\\`*_{}[\]()#+\-.!~>|]/.test(src[i + 1])) {
      out += escapeHtml(src[i + 1]);
      i += 2;
      continue;
    }

    if (c === '`') {
      let run = 1;
      while (src[i + run] === '`') run++;
      const fence = '`'.repeat(run);
      const close = src.indexOf(fence, i + run);
      if (close !== -1) {
        let code = src.slice(i + run, close);
        if (code.length > 2 && code.startsWith(' ') && code.endsWith(' ') && code.trim()) {
          code = code.slice(1, -1);
        }
        out += `<code>${escapeHtml(code)}</code>`;
        i = close + run;
        continue;
      }
    }

    if (c === '!' && src[i + 1] === '[') {
      const link = readLink(src, i + 1);
      if (link) {
        out += `<img src="${escapeHtml(imageSrc(link.url, opts))}" alt="${escapeHtml(link.text)}" loading="lazy" />`;
        i = link.end;
        continue;
      }
    }

    if (c === '[') {
      const link = readLink(src, i);
      if (link) {
        const href = safeUrl(link.url);
        const title = link.title ? ` title="${escapeHtml(link.title)}"` : '';
        out += `<a href="${escapeHtml(href)}"${title} target="_blank" rel="noreferrer noopener">${renderInline(link.text, opts)}</a>`;
        i = link.end;
        continue;
      }
    }

    if (c === '*' || c === '_') {
      const double = src[i + 1] === c;
      const run = double ? 2 : 1;
      const next = src[i + run];
      const prevWord = i > 0 && /[\w]/.test(src[i - 1]);
      const usable = next && !/\s/.test(next) && !(c === '_' && prevWord);
      if (usable) {
        const close = findClose(src, c.repeat(run), i + run);
        if (close !== -1) {
          const inner = src.slice(i + run, close);
          const tag = run === 2 ? 'strong' : 'em';
          out += `<${tag}>${renderInline(inner, opts)}</${tag}>`;
          i = close + run;
          continue;
        }
      }
    }

    if (c === '~' && src.startsWith('~~', i)) {
      const close = src.indexOf('~~', i + 2);
      if (close !== -1) {
        out += `<del>${renderInline(src.slice(i + 2, close), opts)}</del>`;
        i = close + 2;
        continue;
      }
    }

    if (c === '\n') {
      out += '<br />';
      i++;
      continue;
    }

    let j = i;
    while (j < src.length && !'\\`![*_~<\n'.includes(src[j])) j++;
    if (j === i) {
      out += escapeHtml(c);
      i++;
    } else {
      out += escapeHtml(src.slice(i, j));
      i = j;
    }
  }
  return out;
}

const LIST_RE = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;

function listMatch(line) {
  const m = LIST_RE.exec(line);
  if (!m) return null;
  return {
    indent: m[1].replace(/\t/g, '    ').length,
    ordered: /\d/.test(m[2]),
    start: /\d/.test(m[2]) ? parseInt(m[2], 10) : 1,
    text: m[3],
  };
}

function indentOf(line) {
  const m = /^(\s*)/.exec(line);
  return m[1].replace(/\t/g, '    ').length;
}

function isRule(line) {
  return /^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line);
}

function startsBlock(line) {
  return (
    !line.trim() ||
    /^\s{0,3}(```|~~~)/.test(line) ||
    /^\s{0,3}#{1,6}\s+/.test(line) ||
    /^\s{0,3}>/.test(line) ||
    isRule(line) ||
    !!listMatch(line)
  );
}

function parseList(lines, start, opts) {
  const first = listMatch(lines[start]);
  const baseIndent = first.indent;
  const ordered = first.ordered;
  const tag = ordered ? 'ol' : 'ul';
  const startAttr = ordered && first.start !== 1 ? ` start="${first.start}"` : '';
  let out = `<${tag}${startAttr}>`;
  let i = start;
  let guard = 0;

  while (i < lines.length && guard++ < 5000) {
    const m = listMatch(lines[i]);
    if (!m || m.indent !== baseIndent || m.ordered !== ordered) break;

    let text = m.text;
    i++;
    let children = '';

    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) {
        let k = i;
        while (k < lines.length && !lines[k].trim()) k++;
        if (k < lines.length && (listMatch(lines[k])?.indent ?? -1) > baseIndent) {
          i = k;
          continue;
        }
        break;
      }
      const nested = listMatch(line);
      if (nested && nested.indent > baseIndent) {
        const res = parseList(lines, i, opts);
        children += res.html;
        i = res.next;
        continue;
      }
      if (nested && nested.indent <= baseIndent) break;
      if (indentOf(line) > baseIndent) {
        text += '\n' + line.trim();
        i++;
        continue;
      }
      break;
    }

    out += `<li>${renderInline(text, opts)}${children}</li>`;
  }

  out += `</${tag}>`;
  return { html: out, next: i };
}

function parseFence(lines, start) {
  const m = /^\s{0,3}(```+|~~~+)\s*([\w+-]*)\s*$/.exec(lines[start]);
  const fence = m ? m[1] : '```';
  const lang = m ? m[2] : '';
  let i = start + 1;
  const body = [];
  while (i < lines.length && !new RegExp(`^\\s{0,3}${fence[0]}{${fence.length},}\\s*$`).test(lines[i])) {
    body.push(lines[i]);
    i++;
  }
  if (i < lines.length) i++;
  const cls = lang ? ` class="language-${escapeHtml(lang)}"` : '';
  return {
    html: `<pre><code${cls}>${escapeHtml(body.join('\n'))}</code></pre>`,
    next: i,
  };
}

export function renderMarkdown(markdown, opts = {}) {
  const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
  let html = '';
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) { i++; continue; }

    if (/^\s{0,3}(```|~~~)/.test(line)) {
      const block = parseFence(lines, i);
      html += block.html;
      i = block.next;
      continue;
    }

    if (isRule(line)) {
      html += '<hr />';
      i++;
      continue;
    }

    const heading = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      const level = Math.min(heading[1].length, 6);
      html += `<h${level}>${renderInline(heading[2], opts)}</h${level}>`;
      i++;
      continue;
    }

    if (/^\s{0,3}>/.test(line)) {
      const quoted = [];
      while (i < lines.length && /^\s{0,3}>/.test(lines[i])) {
        quoted.push(lines[i].replace(/^\s{0,3}>\s?/, ''));
        i++;
      }
      html += `<blockquote>${renderMarkdown(quoted.join('\n'), opts)}</blockquote>`;
      continue;
    }

    if (listMatch(line)) {
      const block = parseList(lines, i, opts);
      html += block.html;
      i = block.next;
      continue;
    }

    const para = [];
    while (i < lines.length && !startsBlock(lines[i])) {
      para.push(lines[i]);
      i++;
    }
    if (!para.length) { i++; continue; }

    const joined = para.join('\n');
    const onlyImage = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/.exec(joined.trim());
    if (onlyImage && !opts.forEditor) {
      const alt = onlyImage[1] || '';
      const caption = onlyImage[3] || alt;
      html += `<figure><img src="${escapeHtml(imageSrc(onlyImage[2], opts))}" alt="${escapeHtml(alt)}" loading="lazy" />${
        caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ''
      }</figure>`;
    } else {
      html += `<p>${renderInline(joined, opts)}</p>`;
    }
  }

  return html;
}

const TOKEN_RE = /```[\s\S]*?```|!\[[^\]]*\]\([^)]*\)|\[([^\]]*)\]\([^)]*\)|^\s{0,3}#{1,6}\s+|^\s{0,3}>\s?|^\s*([-*+]|\d+[.)])\s+|[*_~]/gm;

/** Rough plain text for word counts and excerpts. */
export function plainText(markdown) {
  return String(markdown ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/^```.*$/gm, ''))
    .replace(/`([^`]*)`/g, '$1')
    .replace(TOKEN_RE, (match, linkText) => (linkText !== undefined ? linkText : ''))
    .replace(/\n{2,}/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

export function countWords(markdown) {
  const text = plainText(markdown);
  if (!text) return 0;
  return text.split(/\s+/).filter(Boolean).length;
}

export function readingTime(markdown, wpm = 220) {
  const words = countWords(markdown);
  if (!words) return { words: 0, minutes: 0 };
  return { words, minutes: Math.max(1, Math.round(words / wpm)) };
}

export function excerpt(markdown, length = 140) {
  const text = plainText(markdown).replace(/\n+/g, ' ');
  if (text.length <= length) return text;
  return text.slice(0, length).replace(/\s+\S*$/, '') + '…';
}
