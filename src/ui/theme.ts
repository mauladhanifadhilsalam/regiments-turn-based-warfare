/** Text and background colours of the two sides. Neither side is 0 or null. */
export const sideText = (side: number | string | null | undefined) =>
  side === 1 ? 'text-blue-700' : side === 2 ? 'text-red-700' : 'opacity-40';

export const sideFill = (side: number | string | null | undefined) =>
  side === 1 ? 'bg-blue-700' : side === 2 ? 'bg-red-700' : 'bg-[#141414]/25';

export const percent = (share: number) => `${Math.round(share * 100)}%`;
