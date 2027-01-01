import { twMerge } from 'tailwind-merge';

/** The classes of a button, dark for the one that matters most on its panel. `more` wins over what it repeats. */
export const button = (kind: 'dark' | 'plain', more = '') => twMerge(
  'px-4 py-2.5 border border-[#141414] text-[10px] font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-colors disabled:opacity-30',
  kind === 'dark' ? 'bg-[#141414] text-[#E4E3E0] enabled:hover:bg-[#2a2a2a]' : 'bg-white enabled:hover:bg-[#141414] enabled:hover:text-[#E4E3E0]',
  more,
);
