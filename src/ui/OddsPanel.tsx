import React, { useEffect, useState } from 'react';
import type { OddsRequest } from '../game/odds.worker';
import { addOdds, Odds } from '../game/resolve';
import { SIDES } from '../game/match';
import { GameState } from '../game/types';
import { percent, sideFill, sideText } from './theme';

/** How the battle would go from here between two computer generals. The estimate gets better while it is shown. */
export const OddsPanel = ({ state }: { state: GameState }) => {
  // The battle may go on behind the dialog. The odds are those of the moment it was opened.
  const [from] = useState(state);
  const [odds, setOdds] = useState<Odds | null>(null);

  useEffect(() => {
    setOdds(null);
    const count = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    const workers = Array.from({ length: count }, (_, index) => {
      const worker = new Worker(new URL('../game/odds.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<Odds>) => setOdds(prev => (prev ? addOdds(prev, data) : data));
      worker.postMessage({ state: from, index, count } satisfies OddsRequest);
      return worker;
    });
    return () => workers.forEach(w => w.terminate());
  }, [from]);

  const share = (won: number) => (odds ? won / odds.battles : 0);
  return (
    <section className="border border-[#141414]/30 p-4 text-xs space-y-2" aria-label="Odds">
      <div className="flex justify-between items-baseline gap-3">
        <h3 className="font-bold">If two computer generals fought it out from here</h3>
        <span className="font-mono text-[10px] opacity-60 whitespace-nowrap">{odds ? `${odds.battles} battles` : 'Counting...'}</span>
      </div>
      <div className="flex h-2 bg-[#141414]/15">
        {odds && <div className={sideFill(1, state.nations)} style={{ width: percent(share(odds.wins[1])) }} />}
        {odds && <div className={`${sideFill(2, state.nations)} ml-auto`} style={{ width: percent(share(odds.wins[2])) }} />}
      </div>
      <div className="flex justify-between gap-3">
        {SIDES.map(side => (
          <p key={side} className={side === 2 ? 'text-right' : ''}>
            <span className={`font-bold ${sideText(side, state.nations)}`}>{state.terms.armies[side].name}</span>
            {odds ? `: ${percent(share(odds.wins[side]))} won, ${percent(odds.lost[side])} of the men lost` : ': ...'}
          </p>
        ))}
      </div>
      <p className="opacity-60">A person or an AI general may do better or worse.</p>
    </section>
  );
};
