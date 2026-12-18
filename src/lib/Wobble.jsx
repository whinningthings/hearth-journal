/* A separator that was drawn by hand and has the small mistakes to prove it. */

export function Wobble({ tone = 'quiet', className = '' }) {
  const paths = {
    quiet: 'M0 4.2c42-1.1 74 1.6 116 .7 40-.9 78-2.2 118-1.1 44 1.2 86 .1 128-.4 46-.5 90 1.7 136 .9 40-.7 78-1.9 118-.7',
    gold: 'M0 4.6c46-1.6 82 1.4 126 .4 42-1 80-2.1 124-.9 43 1.2 88 .2 130-.3 43-.6 88 1.4 130 .8 39-.6 72-1.6 106-.8',
    torn: 'M0 5c34-1.8 58 1.9 92 .8 36-1.2 64-2.4 98-1 32 1.3 62 .4 96-.4 35-.8 62 1.7 96 1.1',
  };
  return (
    <svg
      className={`wobble wobble--${tone} ${className}`}
      viewBox="0 0 720 9"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={paths[tone] || paths.quiet} fill="none" stroke="currentColor" strokeWidth="1.1" vectorEffect="non-scaling-stroke" />    </svg>
  );
}

export function Ornament({ children = '✦' }) {
  return (
    <span className="ornament" aria-hidden="true">
      <span className="ornament__line" />
      <span className="ornament__mark">{children}</span>
      <span className="ornament__line" />
    </span>
  );
}

export function WobbleVertical({ className = '' }) {
  return (
    <svg
      className={`wobble-vertical ${className}`}
      viewBox="0 0 8 720"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M4.2 0c1.3 54-1.7 96-.4 150 1.2 52 1.1 96-.7 148-.9 51 1.6 95 .6 146-1 52-1.4 94 .2 145 .8 50-1.2 94-.3 131"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
