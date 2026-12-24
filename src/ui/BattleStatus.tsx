import React from 'react';
import { Flag, Users } from 'lucide-react';
import { canWinByHolding, ownerAt, shareLost } from '../game/battle';
import { SIDES } from '../game/match';
import { GameState, Side } from '../game/types';
import { cn, percent, sideFill, sideText } from './theme';

/** The strip under the header: who owns what, how close either side is to winning, and what each has lost. */
export const BattleStatus = ({ state, side, compact = false }: { state: GameState; side: Side; compact?: boolean }) => {
  const { terms, nations, capturePointOwner: holder } = state;
  const ready = state.reserves[side].filter(r => r.arrives <= state.turn).length;
  return (
    // On a phone it is one line that can be pushed sideways, to leave the room to the map.
    <div
      aria-label="State of the battle"
      className={cn('border-b border-[#141414] flex items-center gap-x-6 gap-y-1 text-[11px]', compact ? 'px-2 py-1 gap-x-4 overflow-x-auto whitespace-nowrap shrink-0' : 'px-4 py-2 flex-wrap')}
    >
      {terms.objectives.map(o => {
        const owner = ownerAt(state, o);
        return (
          <span key={o.name} className="flex items-center gap-1.5" title={`At ${o.x}:${o.y}`}>
            <Flag size={12} className={sideText(owner, nations)} />
            <span className="font-bold">{o.name}</span>
            <span className={sideText(owner, nations)}>{owner ? terms.armies[owner as Side].name : 'nobody'}</span>
          </span>
        );
      })}
      {holder !== null && canWinByHolding(state, holder) && (
        <span className={`font-bold ${sideText(holder, nations)}`}>Held for {state.capturePointTurns} of {terms.holdTurns} turns</span>
      )}

      {terms.attacker === null && terms.turnLimit !== null && (
        <span title="Each objective owned at the end of a side's turn is worth 1 point. When time runs out, the side with more points wins.">
          Points for ground: <span className={`font-bold ${sideText(1, nations)}`}>{state.groundHeld[1]}</span> to <span className={`font-bold ${sideText(2, nations)}`}>{state.groundHeld[2]}</span>
        </span>
      )}

      <span className={cn('ml-auto flex items-center gap-x-6 gap-y-1', compact ? 'gap-x-4' : 'flex-wrap')}>
        {ready > 0 && (
          <span className="flex items-center gap-1.5 font-bold"><Users size={12} /> {ready} reserve{ready > 1 && 's'} ready</span>
        )}
        {SIDES.map(s => {
          const lost = shareLost(state, s), { name, breakPoint } = terms.armies[s];
          return (
            <span key={s} className="flex items-center gap-1.5" title={breakPoint === null ? undefined : `Breaks at ${percent(breakPoint)} lost`}>
              <span className={`font-bold ${sideText(s, nations)}`}>{name}</span>
              {breakPoint !== null && (
                <span className="w-16 h-1.5 bg-[#141414]/15 block">
                  <span className={`block h-full ${sideFill(s, nations)}`} style={{ width: percent(Math.min(1, lost / breakPoint)) }} />
                </span>
              )}
              <span className="font-mono">{percent(lost)}{breakPoint !== null && ` of ${percent(breakPoint)}`} lost</span>
            </span>
          );
        })}
      </span>
    </div>
  );
};
