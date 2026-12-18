/* Turn a contenteditable DOM subtree back into markdown.
   Used for two things: saving what the rich editor contains, and
   translating rich text pasted from other apps. */

const BLOCK = new Set([
  'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DIV', 'DL', 'FIELDSET', 'FIGCAPTION',
  'FIGURE', 'FOOTER', 'FORM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HEADER', 'HR',
  'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION', 'TABLE', 'TR', 'UL',
]);

const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'META', 'LINK', 'HEAD']);

function textOf(node) {
  return (node.textContent || '').replace(/\u00a0/g, ' ');
}

function decodeImageSrc(src) {
  try {
    const url = new URL(src, 'http://local');
    if (url.pathname === '/api/image') {
      return url.searchParams.get('p') || src;
    }
  } catch {
    /* relative path, keep as-is */
  }
  return src;
}

function codeSpan(text) {
  const longest = Math.max(0, ...(text.match(/`+/g) || []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  const pad = text.startsWith(' ') || text.endsWith(' ') ? ' ' : '';
  return `${fence}${pad}${text}${pad}${fence}`;
}

function inline(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    return textOf(node).replace(/[ \t]*\n[ \t]*/g, '\n');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node;
  const tag = el.tagName;
  if (SKIP.has(tag)) return '';
  if (tag === 'BR') return '  \n';

  const inner = () => Array.from(el.childNodes).map(inline).join('');

  switch (tag) {
    case 'STRONG':
    case 'B': {
      const body = inner().trim();
      return body ? `**${body}**` : '';
    }
    case 'EM':
    case 'I': {
      const body = inner().trim();
      return body ? `*${body}*` : '';
    }
    case 'DEL':
    case 'S':
    case 'STRIKE': {
      const body = inner().trim();
      return body ? `~~${body}~~` : '';
    }
    case 'CODE': {
      if (el.parentElement && el.parentElement.tagName === 'PRE') return textOf(el);
      const body = textOf(el);
      return body ? codeSpan(body) : '';
    }
    case 'A': {
      const body = inner().trim();
      const href = el.getAttribute('href') || '';
      if (!body) return '';
      if (!href) return body;
      return `[${body}](${href})`;
    }
    case 'IMG': {
      const alt = el.getAttribute('alt') || '';
      const src = decodeImageSrc(el.getAttribute('src') || '');
      return src ? `![${alt}](${src})` : '';
    }
    default:
      return inner();
  }
}

function quoteBlock(md) {
  return md
    .split('\n')
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n');
}

function listToMarkdown(el, depth) {
  const ordered = el.tagName === 'OL';
  const start = parseInt(el.getAttribute('start') || '1', 10) || 1;
  const pad = '  '.repeat(depth);
  const items = [];

  Array.from(el.children).forEach((child, index) => {
    if (child.tagName !== 'LI') return;
    const marker = ordered ? `${start + index}. ` : '- ';
    const nested = [];
    const inlineParts = [];

    Array.from(child.childNodes).forEach((node) => {
      if (node.nodeType === Node.ELEMENT_NODE && (node.tagName === 'UL' || node.tagName === 'OL')) {
        nested.push(listToMarkdown(node, depth + 1));
      } else if (node.nodeType === Node.ELEMENT_NODE && BLOCK.has(node.tagName) && node.tagName !== 'P') {
        inlineParts.push(blockToMarkdown(node));
      } else {
        inlineParts.push(inline(node));
      }
    });

    let body = inlineParts.join('').trim();
    body = body.replace(/\n{2,}/g, '\n');
    const lines = body.split('\n');
    const head = `${pad}${marker}${lines[0] || ''}`;
    const rest = lines.slice(1).map((line) => (line ? `${pad}  ${line}` : ''));
    items.push([head, ...rest].join('\n'));
    if (nested.length) items.push(nested.join('\n'));
  });

  return items.join('\n');
}

function blockToMarkdown(el) {
  const tag = el.tagName;
  if (SKIP.has(tag)) return '';

  if (/^H[1-6]$/.test(tag)) {
    const body = inline(el).trim();
    if (!body) return '';
    return `${'#'.repeat(Number(tag[1]))} ${body}`;
  }

  switch (tag) {
    case 'HR':
      return '---';
    case 'PRE': {
      const codeEl = el.querySelector('code');
      const language = ((codeEl?.className || el.className || '').match(/language-([\w+-]+)/) || [])[1] || '';
      const body = (codeEl ? codeEl.textContent : el.textContent) || '';
      const fence = body.includes('```') ? '~~~' : '```';
      return `${fence}${language}\n${body.replace(/\n$/, '')}\n${fence}`;
    }
    case 'BLOCKQUOTE': {
      const body = childrenToMarkdown(el);
      return body ? quoteBlock(body) : '';
    }
    case 'UL':
    case 'OL':
      return listToMarkdown(el, 0);
    case 'FIGURE': {
      const img = el.querySelector('img');
      const cap = el.querySelector('figcaption');
      if (!img) return '';
      const alt = img.getAttribute('alt') || '';
      const src = decodeImageSrc(img.getAttribute('src') || '');
      const title = cap ? ` "${inline(cap).trim()}"` : '';
      return `![${alt}](${src}${title})`;
    }
    case 'LI':
      return inline(el).trim();
    case 'TABLE': {
      const rows = Array.from(el.querySelectorAll('tr'));
      if (!rows.length) return '';
      const cells = (row) =>
        Array.from(row.children).map((cell) => inline(cell).trim().replace(/\|/g, '\\|'));
      const head = cells(rows[0]);
      const lines = [
        `| ${head.join(' | ')} |`,
        `| ${head.map(() => '---').join(' | ')} |`,
        ...rows.slice(1).map((row) => `| ${cells(row).join(' | ')} |`),
      ];
      return lines.join('\n');
    }
    default:
      return childrenToMarkdown(el);
  }
}

function isBlock(node) {
  return node.nodeType === Node.ELEMENT_NODE && BLOCK.has(node.tagName);
}

function childrenToMarkdown(el) {
  const blocks = [];
  let run = [];

  const flush = () => {
    if (!run.length) return;
    const text = run.join('').replace(/[ \t]+\n/g, '\n').trim();
    if (text) blocks.push(text);
    run = [];
  };

  Array.from(el.childNodes).forEach((node) => {
    if (isBlock(node)) {
      flush();
      const md = blockToMarkdown(node);
      if (md.trim()) blocks.push(md);
    } else {
      run.push(inline(node));
    }
  });
  flush();

  return blocks.join('\n\n');
}

/** Serialize an element (or fragment) to markdown. */
export function htmlToMarkdown(root) {
  if (!root) return '';
  let md;
  if (root.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
    const wrapper = document.createElement('div');
    wrapper.appendChild(root.cloneNode(true));
    md = childrenToMarkdown(wrapper);
  } else if (isBlock(root)) {
    md = blockToMarkdown(root);
  } else {
    md = childrenToMarkdown(root);
  }

  return md
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** For paste and drop: convert foreign HTML into markdown. */
export function htmlStringToMarkdown(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,noscript,template,meta,link').forEach((n) => n.remove());
  const container = doc.body;
  // Strip the wrappers some editors add around whole documents.
  return htmlToMarkdown(container);
}
