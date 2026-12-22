/** Text and background colours of the two sides. Neither side is 0 or null. */
export const sideText = (side: number | string | null | undefined) =>
  side === 1 ? 'text-blue-700' : side === 2 ? 'text-red-700' : 'opacity-40';

export const sideFill = (side: number | string | null | undefined) =>
  side === 1 ? 'bg-blue-700' : side === 2 ? 'bg-red-700' : 'bg-[#141414]/25';

export const percent = (share: number) => `${Math.round(share * 100)}%`;

/** The two sides on the campaign map, in SVG. */
export const SIDE_COLOUR = { 1: '#1d4ed8', 2: '#b91c1c' } as const;
/** Armies of one side do not help each other, so they have to look different: the first and the second army of each side. */
export const ARMY_COLOURS = { 1: ['#2563eb', '#1e2f6b'], 2: ['#dc2626', '#7f1d1d'] } as const;
