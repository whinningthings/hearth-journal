/* Thin ink outlines, drawn by hand (by which I mean by coordinates). */

const paths = {
  link: (
    <>
      <path d="M10.6 13.4a3.6 3.6 0 0 0 5.1.2l1.9-1.9a3.6 3.6 0 0 0-5-5.1l-1 .9" />
      <path d="M13.4 10.6a3.6 3.6 0 0 0-5.1-.2l-1.9 1.9a3.6 3.6 0 0 0 5 5.1l1-.9" />
    </>
  ),
  quote: (
    <>
      <path d="M9.4 8.6c-1.9.5-3 1.9-3 3.9v3.6h4.1v-4.2H7.9c.1-1 .7-1.8 1.6-2.2" />
      <path d="M16.8 8.6c-1.9.5-3 1.9-3 3.9v3.6H18v-4.2h-2.6c.1-1 .7-1.8 1.6-2.2" />
    </>
  ),
  bulletList: (
    <>
      <path d="M9.4 6.9h10.4M9.4 12h10.4M9.4 17.1h10.4" />
      <circle cx="4.9" cy="6.9" r=".95" fill="currentColor" stroke="none" />
      <circle cx="4.9" cy="12" r=".95" fill="currentColor" stroke="none" />
      <circle cx="4.9" cy="17.1" r=".95" fill="currentColor" stroke="none" />
    </>
  ),
  code: (
    <>
      <path d="M9.4 7.6 5.2 12l4.2 4.4M14.6 7.6 18.8 12l-4.2 4.4" />
    </>
  ),
  image: (
    <>
      <rect x="3.6" y="5.2" width="16.8" height="13.6" rx="1.6" />
      <circle cx="8.4" cy="9.6" r="1.2" />
      <path d="m4.4 16.6 4.3-4 3.1 2.9 3.1-2.4 4.7 4.1" />
    </>
  ),
  search: (
    <>
      <circle cx="10.6" cy="10.6" r="5.4" />
      <path d="m14.9 14.9 4 4.1" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5.4v13.2M5.4 12h13.2" />
    </>
  ),
  settings: (
    <>
      <path d="M4 8.2h16M4 15.8h16" />
      <circle cx="9.6" cy="8.2" r="2.2" fill="var(--panel-soft, #13231E)" />
      <circle cx="14.8" cy="15.8" r="2.2" fill="var(--panel-soft, #13231E)" />
    </>
  ),
  book: (
    <>
      <path d="M12 6.6C10.1 5.1 7.4 4.7 3.6 5v13.4c3.8-.3 6.5.1 8.4 1.7 1.9-1.6 4.6-2 8.4-1.7V5c-3.8-.3-6.5.1-8.4 1.6Z" />
      <path d="M12 6.6v13.5" />
    </>
  ),
  send: (
    <>
      <path d="M8.8 14.9l6.4-6.1M8.6 8.8h6.4v6.3" />
      <circle cx="12" cy="12" r="8.4" />
    </>
  ),
  trash: (
    <>
      <path d="M4.8 6.9h14.4M9.3 6.9V5.1h5.4v1.8M6.6 6.9l.8 12h9.2l.8-12" />
      <path d="M10.6 10.2v5.6M13.4 10.2v5.6" />
    </>
  ),
  close: (
    <>
      <path d="m7 7 10 10M17 7 7 17" />
    </>
  ),
  chevron: (
    <>
      <path d="m8.8 5.6 6.4 6.4-6.4 6.4" />
    </>
  ),
  eye: (
    <>
      <path d="M2.9 12S6.2 6.6 12 6.6 21.1 12 21.1 12 17.8 17.4 12 17.4 2.9 12 2.9 12Z" />
      <circle cx="12" cy="12" r="2.6" />
    </>
  ),
  lock: (
    <>
      <rect x="5.6" y="10.6" width="12.8" height="8.8" rx="1.5" />
      <path d="M8.7 10.6V7.9a3.3 3.3 0 0 1 6.6 0v2.7" />
      <circle cx="12" cy="14.6" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  feather: (
    <>
      <path d="M17.8 5.2c-3.6-.4-7.4 1-9.6 3.2-1.8 1.8-2.4 4.3-2.6 6.6 2.3-.2 4.8-.8 6.6-2.6 2.2-2.2 3.6-6 3.4-9.6Z" />
      <path d="M5.6 19.4c.8-3.4 2.4-6.2 4.6-8.4M8.6 15.2h4.1" />
    </>
  ),
  moon: (
    <>
      <path d="M19.4 14.6a7.8 7.8 0 0 1-10-10 7.9 7.9 0 1 0 10 10Z" />
    </>
  ),
  sprout: (
    <>
      <path d="M12 19.6v-6.8" />
      <path d="M12 12.8c0-3.2-2.4-5.4-5.8-5.4.3 3.4 2.4 5.4 5.8 5.4Z" />
      <path d="M12 11.2c.4-3 2.7-4.8 5.9-4.6-.4 3.1-2.7 4.9-5.9 4.6Z" />
    </>
  ),
};

export function Icon({ name, size = 18, className = '', title }) {
  const shape = paths[name];
  if (!shape) return null;
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title ? <title>{title}</title> : null}
      {shape}
    </svg>
  );
}

export function LetterIcon({ children, className = '' }) {
  return (
    <span className={`letter-icon ${className}`} aria-hidden="true">
      {children}
    </span>
  );
}
