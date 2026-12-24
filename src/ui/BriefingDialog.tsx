import React from 'react';
import { motion } from 'motion/react';
import { menBrought } from '../game/battle';
import { breakWarning, waysToWin } from '../game/describe';
import { CONTROLLER_NAMES, MatchSettings, SIDES } from '../game/match';
import { GameState } from '../game/types';
import { OddsPanel } from './OddsPanel';
import { sideText } from './theme';

const focusQuietly = (button: HTMLButtonElement | null) => button?.focus({ preventScroll: true });

/** Why the battle is fought and how each side wins it. The AI generals are told the same. */
export const BriefingDialog = ({ state, match, closeLabel, onClose, onResolve }: {
  state: GameState;
  match: MatchSettings;
  closeLabel: string;
  onClose: () => void;
  /** Lets two computer generals fight the battle to its end. Left out once it is over. */
  onResolve?: () => void;
}) => {
  const { terms } = state;
  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4" role="dialog" aria-modal="true" aria-label="Briefing">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-[#E4E3E0] border-2 border-[#141414] p-6 md:p-8 max-w-3xl w-full max-h-full overflow-y-auto shadow-2xl flex flex-col gap-5"
      >
        <div className="border-b border-[#141414] pb-4">
          <h2 className="text-3xl font-bold font-serif italic tracking-tight">{terms.title}</h2>
          <p className="mt-2 text-sm leading-relaxed">{terms.situation}</p>
          {terms.turnLimit !== null && (
            <p className="mt-2 text-xs font-mono opacity-70">The battle lasts {terms.turnLimit} turns. {terms.armies[terms.firstPlayer].name} move first.</p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SIDES.map(side => {
            const { name, task } = terms.armies[side];
            const regiments = state.roster.filter(r => r.owner === side).length;
            return (
              <section key={side} className="p-4 border border-[#141414]/30 bg-white/60 text-xs leading-relaxed space-y-3">
                <div className="flex justify-between items-baseline gap-2">
                  <h3 className={`text-lg font-bold uppercase ${sideText(side, state.nations)}`}>{name}</h3>
                  <span className="font-mono text-[10px] uppercase opacity-60">{CONTROLLER_NAMES[match[side].controller]}</span>
                </div>
                <p>{task}</p>
                <div>
                  <p className="font-bold">Any one of these wins:</p>
                  <ul className="list-disc pl-4 space-y-1">
                    {waysToWin(state, side).map(way => <li key={way}>{way}</li>)}
                  </ul>
                </div>
                <p className="opacity-70">{breakWarning(state, side)}</p>
                <p className="font-mono text-[10px] opacity-60">
                  {regiments} regiments, {menBrought(state, side).toLocaleString('en')} men
                  {state.reserves[side].length > 0 && `, with ${state.reserves[side].length} regiment${state.reserves[side].length > 1 ? 's' : ''} still to arrive`}
                </p>
              </section>
            );
          })}
        </div>

        {onResolve && <OddsPanel state={state} />}

        <div className="flex flex-wrap gap-3">
          <button
            // `autoFocus` would scroll a small screen past everything there is to read.
            ref={focusQuietly}
            onClick={onClose}
            className="flex-1 bg-[#141414] text-[#E4E3E0] p-4 uppercase font-bold tracking-widest hover:bg-[#2a2a2a] transition-colors"
          >
            {closeLabel}
          </button>
          {onResolve && (
            <button
              onClick={onResolve}
              title="Two computer generals fight it to the end, by the same rules, and you see the result"
              className="border border-[#141414] px-6 py-4 uppercase font-bold tracking-widest hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors"
            >
              Auto-Resolve
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};
