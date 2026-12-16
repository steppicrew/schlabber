// The app's own icons. Fixed shapes only, never user text.
import type { JSX } from 'react';

export const PawIcon = (): JSX.Element => (
  <svg viewBox="0 0 24 24"><ellipse cx="12" cy="16" rx="5.2" ry="4.4" /><ellipse cx="5.5" cy="10.5" rx="2.2" ry="2.8" /><ellipse cx="9.3" cy="6.2" rx="2.2" ry="2.9" /><ellipse cx="14.7" cy="6.2" rx="2.2" ry="2.9" /><ellipse cx="18.5" cy="10.5" rx="2.2" ry="2.8" /></svg>
);

/** The history: a calendar with a drop. */
export const CalIcon = (): JSX.Element => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4.5" width="18" height="16.5" rx="3" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
    <path d="M12 12.2c-1.6 1.8-2.3 2.9-2.3 3.9a2.3 2.3 0 0 0 4.6 0c0-1-.7-2.1-2.3-3.9Z" fill="currentColor" stroke="none" /></svg>
);

/** Export: a sheet with an arrow out of it. */
export const ExportIcon = (): JSX.Element => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v11M7.5 7.5 12 3l4.5 4.5" /><path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12" /></svg>
);

export const GearIcon = (): JSX.Element => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3.2" /><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z" /></svg>
);

export const BackIcon = (): JSX.Element => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
);

export const LockIcon = (): JSX.Element => (
  <svg viewBox="0 0 24 24"><path d="M7 10V8a5 5 0 0 1 10 0v2h.5A1.5 1.5 0 0 1 19 11.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10Zm2 0h6V8a3 3 0 0 0-6 0Z" /></svg>
);

export const StarIcon = (): JSX.Element => (
  <svg viewBox="0 0 24 24" strokeLinejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z" /></svg>
);

const RAYS = Array.from({ length: 12 }, (_, i) => {
  const a = (i * Math.PI) / 6;
  return `M85 95L${85 + 90 * Math.cos(a - 0.1)} ${95 + 90 * Math.sin(a - 0.1)}L${85 + 90 * Math.cos(a + 0.1)} ${95 + 90 * Math.sin(a + 0.1)}Z`;
});

export const GiftIcon = ({ open }: { open: boolean }): JSX.Element => (
  <svg className={open ? 'gift open' : 'gift shake'} viewBox="0 0 170 170">
    <g className="rays">{RAYS.map((d) => <path key={d} d={d} fill="#FFD84D" opacity=".55" />)}</g>
    <rect x="30" y="75" width="110" height="80" rx="10" fill="#36BFEF" /><rect x="77" y="75" width="16" height="80" fill="#FF6B8B" />
    <g className="lid"><rect x="22" y="58" width="126" height="26" rx="8" fill="#5CCDF3" /><rect x="77" y="58" width="16" height="26" fill="#FF8FA3" />
      <path d="M85 58c-10-22-38-26-36-10 1 8 20 10 36 10Zm0 0c10-22 38-26 36-10-1 8-20 10-36 10Z" fill="#FF6B8B" /></g>
  </svg>
);
