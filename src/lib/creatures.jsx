/* Small creatures, drawn as thin wobbling outlines. They do nothing.
   That is their whole job. */

function Frame({ children, size = 128, label }) {
  return (
    <svg
      className="critter"
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.15"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {children}
    </svg>
  );
}

export function Moth({ size, label = 'a moth, politely waiting' }) {
  return (
    <Frame size={size} label={label}>
      <path d="M63 52c-5-13-17-21-28-19-9 2-13 11-9 19 4 9 16 15 27 14" />
      <path d="M63 52c5-13 17-21 28-19 9 2 13 11 9 19-4 9-16 15-27 14" />
      <path d="M63 52c-4 8-6 17-5 26 1 8 3 14 5 17 2-3 4-9 5-17 1-9-1-18-5-26Z" />
      <path d="M60 45c-2-7-5-11-9-14M67 45c2-7 5-11 9-14" />
      <path d="M57 40c-2-4-5-6-8-7M71 40c2-4 5-6 8-7" />
      <circle cx="48" cy="60" r="1.4" />
      <circle cx="80" cy="60" r="1.4" />
      <path d="M47 67c-3 2-5 5-5 8M81 67c3 2 5 5 5 8" />
    </Frame>
  );
}

export function Snail({ size, label = 'a snail, taking its time' }) {
  return (
    <Frame size={size} label={label}>
      <path d="M28 92h62c11 0 17-7 17-15 0-4-2-7-5-9" />
      <path d="M28 92c-9 0-15-6-15-13M13 79c0-6 5-11 12-11" />
      <path d="M23 84c-1-3-1-6 0-9" />
      <path d="M64 90c-13 0-23-9-23-20s10-21 23-21 22 8 22 18-9 16-18 16-14-5-14-12 5-10 11-10 9 4 9 8-3 6-7 6" />
      <path d="M22 68c-1-6-4-10-8-13M28 68c0-6 2-10 5-14" />
      <circle cx="20" cy="55" r="1.3" />
      <circle cx="27" cy="54" r="1.3" />
      <path d="M42 96c2 3 5 5 9 5M96 96c2 2 3 4 3 6" />
    </Frame>
  );
}

export function Mushrooms({ size, label = 'a small careful colony of mushrooms' }) {
  return (
    <Frame size={size} label={label}>
      <path d="M24 58c0-15 15-26 33-26s33 11 33 26c0 4-3 6-7 6H31c-4 0-7-2-7-6Z" />
      <path d="M45 64v18c0 6 5 9 12 9s12-3 12-9V64" />
      <path d="M38 64h38" />
      <ellipse cx="47" cy="45" rx="4" ry="3" />
      <ellipse cx="66" cy="40" rx="3.2" ry="2.4" />
      <path d="M30 96c0-6 4-10 9-10s9 4 9 10" />
      <path d="M87 96c0-5 3-8 7-8s7 3 7 8" />
      <path d="M14 98c6 2 14 3 22 3M84 100c7 1 15 1 23-1" />
      <path d="M74 96h-4M34 88v3M94 84v3" />
    </Frame>
  );
}

export function Bird({ size, label = 'a raven with opinions' }) {
  return (
    <Frame size={size} label={label}>
      <path d="M86 41c-7-1-13 3-14 9 0 3 1 6 3 8-6 4-9 11-9 19 0 7 3 13 8 17" />
      <path d="M75 59c-3 6-4 12-4 19 0 7 2 12 5 16" />
      <path d="M100 49l-13 2 10 7" />
      <path d="M68 92l-17 11 4-13-9-3 18-10" />
      <path d="M84 42c1 3 2 5 2 7" />
      <path d="M69 93v9M79 93v9M67 102h6M77 102h6" />
      <path d="M77 65c8 2 12 7 12 13 0 5-3 9-8 10" />
      <path d="M88 54c3 1 5 3 6 5" />
      <circle cx="80" cy="50" r="1.35" fill="currentColor" stroke="none" />
    </Frame>
  );
}

export function Sprig({ size, label = 'a sprig of something' }) {
  return (
    <Frame size={size} label={label}>
      <path d="M62 96c-4-18-3-38 4-56" />
      <path d="M62 68c-9 0-15-6-16-15 9 0 15 5 16 15Z" />
      <path d="M66 56c9 0 15-6 16-15-9 0-15 5-16 15Z" />
      <path d="M60 80c-9 0-15-6-16-15 9 0 15 5 16 15Z" />
      <path d="M67 44c9 0 15-6 16-15-9 0-15 5-16 15Z" />
      <path d="M52 100c8 2 16 2 24 0" />
    </Frame>
  );
}

const map = { moth: Moth, snail: Snail, mushrooms: Mushrooms, bird: Bird, sprig: Sprig };

export function Critter({ kind = 'moth', size, label }) {
  const Component = map[kind] || Moth;
  return <Component size={size} label={label} />;
}
