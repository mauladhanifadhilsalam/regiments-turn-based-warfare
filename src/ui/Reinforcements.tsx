import React from 'react';
import { UNIT_COSTS } from '../game/engine';
import { GameState, Side, UnitType } from '../game/types';

const row = 'p-2 border border-[#141414] text-[10px] uppercase font-bold flex justify-between items-center enabled:hover:bg-[#141414] enabled:hover:text-[#E4E3E0] disabled:opacity-30 transition-all';

/** Fresh regiments: raised for supply, or the army's own reserves as they arrive. */
export const Reinforcements = ({ state, side, disabled, onOrder }: {
  state: GameState;
  side: Side;
  disabled: boolean;
  onOrder: (command: string) => void;
}) => {
  const waiting = state.reserves[side];
  return state.terms.economy === 'supply' ? (
    <section>
      <h2 className="text-[11px] uppercase tracking-widest opacity-50 font-serif italic mb-4">Reinforcements</h2>
      <div className="grid grid-cols-1 gap-2">
        {(Object.keys(UNIT_COSTS) as UnitType[]).map(type => (
          <button key={type} onClick={() => onOrder(`spawn ${type}`)} disabled={disabled || state.supply[side] < UNIT_COSTS[type]} className={row}>
            <span>{type.replace('_', ' ')}</span>
            <span className="font-mono">{UNIT_COSTS[type]} S</span>
          </button>
        ))}
      </div>
    </section>
  ) : (
    <section>
      <h2 className="text-[11px] uppercase tracking-widest opacity-50 font-serif italic mb-4">Reserves</h2>
      {waiting.length === 0 && <p className="text-[10px] font-mono opacity-40">No reserves left. What you see is what you have.</p>}
      <div className="grid grid-cols-1 gap-2">
        {waiting.map(({ regiment, arrives }) => (
          <button
            key={regiment.id}
            onClick={() => onOrder(`spawn ${regiment.id}`)}
            disabled={disabled || arrives > state.turn}
            className={row}
          >
            <span>{regiment.type.replace('_', ' ')}</span>
            <span className="font-mono">{arrives > state.turn ? `Turn ${arrives}` : 'Bring on'}</span>
          </button>
        ))}
      </div>
    </section>
  );
};
