import { Nation } from '../game/types';

/** A spread eagle in black, with one head (Prussia) or two (Russia). */
const Eagle = ({ heads }: { heads: 1 | 2 }) => (
  <g fill="#1c1c20">
    <path d="M15 8.4 12.6 6.6 7.2 4.4 6.4 9l3.2 1.6-1.2 2.6 4-.8 1 3.6h3.2l1-3.6 4 .8-1.2-2.6L23.6 9l-.8-4.6-5.4 2.2z" />
    {(heads === 1 ? [15] : [13.2, 16.8]).map(x => <circle key={x} cx={x} cy="5.6" r="1.5" />)}
  </g>
);

/** The small flag beside an army's name (decoration only), as its banners in camp: the Union, the tricolour, and the two eagles. */
export function NationFlag({ nation, width = 30, className = '' }: { nation: Nation; width?: number; className?: string }) {
  return (
    <svg viewBox="0 0 30 20" width={width} height={(width * 2) / 3} aria-hidden className={'shrink-0 border border-[#141414]/40 ' + className}>
      {nation === 'british' && (
        <>
          <rect width="30" height="20" fill="#22408a" />
          <path d="M0 0 30 20M30 0 0 20" stroke="#f2f0ea" strokeWidth="3.6" />
          <path d="M15 0v20M0 10h30" stroke="#f2f0ea" strokeWidth="6" />
          <path d="M15 0v20M0 10h30" stroke="#c8102e" strokeWidth="3.2" />
        </>
      )}
      {nation === 'french' && (
        <>
          <rect width="10" height="20" fill="#1f3a8f" />
          <rect x="10" width="10" height="20" fill="#f4f1e8" />
          <rect x="20" width="10" height="20" fill="#c8102e" />
        </>
      )}
      {nation === 'prussian' && (
        <>
          <rect width="30" height="20" fill="#f2f0ea" />
          <path d="M0 1.4h30M0 18.6h30" stroke="#1c1c20" strokeWidth="2.8" />
          <Eagle heads={1} />
        </>
      )}
      {nation === 'russian' && (
        <>
          <rect width="30" height="20" fill="#e0b03a" />
          <Eagle heads={2} />
          <ellipse cx="15" cy="10" rx="1.4" ry="1.8" fill="#b22f26" />
        </>
      )}
    </svg>
  );
}
