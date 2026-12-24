import clsx, { ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { DEFAULT_NATIONS } from '../game/engine';
import { Nation } from '../game/types';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** Colours follow the army: British red, French blue. Literal class names, so that Tailwind keeps them. */
export const ARMY_UI: Record<Nation, {
  text: string; textSoft: string; textOnDark: string; fill: string; chip: string; unit: string;
  ring40: string; ring60: string; ring80: string; archive: string; pick: string;
}> = {
  british: {
    text: 'text-red-700', textSoft: 'text-red-600', textOnDark: 'text-red-300', fill: 'bg-red-700', chip: 'bg-red-100',
    unit: 'bg-red-600 border-red-900 text-white', ring40: 'border-red-500/40', ring60: 'border-red-500/60',
    ring80: 'border-red-500/80', archive: 'border-red-500 bg-red-50/50', pick: 'border-red-700 bg-red-50 text-red-900',
  },
  french: {
    text: 'text-blue-700', textSoft: 'text-blue-600', textOnDark: 'text-blue-300', fill: 'bg-blue-700', chip: 'bg-blue-100',
    unit: 'bg-blue-600 border-blue-900 text-white', ring40: 'border-blue-500/40', ring60: 'border-blue-500/60',
    ring80: 'border-blue-500/80', archive: 'border-blue-500 bg-blue-50/50', pick: 'border-blue-700 bg-blue-50 text-blue-900',
  },
};

type SideLike = number | string | null | undefined;
type Nations = { [player: number]: Nation };

/** Text and background colours of a side. Neither side is 0 or null. Only a skirmish has other nations than usual. */
export const sideText = (side: SideLike, nations: Nations = DEFAULT_NATIONS) =>
  side === 1 || side === 2 ? ARMY_UI[nations[side]].text : 'opacity-40';

export const sideFill = (side: SideLike, nations: Nations = DEFAULT_NATIONS) =>
  side === 1 || side === 2 ? ARMY_UI[nations[side]].fill : 'bg-[#141414]/25';

export const percent = (share: number) => `${Math.round(share * 100)}%`;

/** The two sides on the campaign map, in SVG: the Coalition and the French. */
export const SIDE_COLOUR = { 1: '#b91c1c', 2: '#1d4ed8' } as const;
/** Armies of one side do not help each other, so they have to look different: the first and the second army of each side. */
export const ARMY_COLOURS = { 1: ['#dc2626', '#7f1d1d'], 2: ['#2563eb', '#1e2f6b'] } as const;
