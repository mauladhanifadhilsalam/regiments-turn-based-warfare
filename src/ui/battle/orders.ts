import { Fence, RotateCcw, RotateCw, Shield, Square } from 'lucide-react';
import { Regiment } from '../../game/types';

export interface OrderButton {
  /** The command without the regiment's id. */
  command: string;
  icon: typeof Shield;
  label: string;
  cost: string;
  /** Whether the regiment is in this state already, so that the order ends it. */
  on: boolean;
}

/** What a regiment can be told to do apart from marching and attacking. */
export const ordersFor = (r: Regiment): OrderButton[] => [
  { command: 'rtl', icon: RotateCcw, label: 'Turn left', cost: '1 MP', on: false },
  { command: 'rtr', icon: RotateCw, label: 'Turn right', cost: '1 MP', on: false },
  { command: 'ent', icon: Shield, label: r.isEntrenched ? 'Leave earthworks' : 'Entrench', cost: r.isEntrenched ? '1 MP' : 'all MP', on: r.isEntrenched },
  ...(r.type === 'line_infantry' ? [{ command: 'box', icon: Square, label: r.isBoxFormation ? 'Leave square' : 'Form square', cost: '1 MP', on: r.isBoxFormation }] : []),
  ...(r.type === 'cannon' ? [{ command: 'pal', icon: Fence, label: r.isPalisaded ? 'Remove palisades' : 'Erect palisades', cost: 'all MP', on: r.isPalisaded }] : []),
];
