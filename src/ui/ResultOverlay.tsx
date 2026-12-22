import React from 'react';
import { motion } from 'motion/react';
import { BattleResult } from '../game/battle';
import { SIDES } from '../game/match';
import { Side } from '../game/types';
import { percent } from './theme';

export const ResultOverlay = ({ result, side, onAgain, onMenu, menuLabel, onWatch }: {
  result: BattleResult;
  /** The side of the one person who has won or lost here, or null if there are two people or none. */
  side: Side | null;
  /** Left out where a battle counts and cannot be fought again. */
  onAgain?: () => void;
  onMenu: () => void;
  menuLabel: string;
  /** Shows the battle move by move. Only for a battle that was auto-resolved. */
  onWatch?: () => void;
}) => {
  const heading = result.winner === 'draw' ? 'Draw' : side === null || side === result.winner ? 'Victory' : 'Defeat';
  const button = 'px-8 py-4 border border-[#E4E3E0] hover:bg-[#E4E3E0] hover:text-[#141414] transition-all uppercase font-bold tracking-widest';
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="absolute inset-0 bg-[#141414]/90 z-50 overflow-y-auto flex text-[#E4E3E0]"
    >
      <div className="m-auto p-6 text-center max-w-xl w-full">
        <h2 className="text-6xl font-bold uppercase italic font-serif">{heading}</h2>
        {result.winner !== 'draw' && <p className="text-xl mt-2 uppercase tracking-widest">{result.armies[result.winner].name} won</p>}
        <p className="mt-4 text-base">{result.reason}</p>
        <p className="mb-8 text-xs opacity-60">{onWatch && 'Fought out by two computer generals.'}</p>
        <table className="w-full text-sm mb-8">
          <thead>
            <tr className="text-xs opacity-60 border-b border-[#E4E3E0]/30">
              <th className="text-left font-normal py-2">After {result.turns} turn{result.turns > 1 && 's'}</th>
              <th className="text-right font-normal">Men</th>
              <th className="text-right font-normal">Lost</th>
              <th className="text-right font-normal">Regiments destroyed</th>
            </tr>
          </thead>
          <tbody>
            {SIDES.map(s => {
              const { name, men, left } = result.armies[s];
              const own = result.regiments.filter(r => r.owner === s);
              return (
                <tr key={s} className="border-b border-[#E4E3E0]/15">
                  <th className={`text-left py-2 ${s === 1 ? 'text-blue-300' : 'text-red-300'}`}>{name}</th>
                  <td className="text-right font-mono">{men.toLocaleString('en')}</td>
                  <td className="text-right font-mono">{(men - left).toLocaleString('en')} ({percent((men - left) / men)})</td>
                  <td className="text-right font-mono">{own.filter(r => r.fate === 'destroyed').length} of {own.length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="flex flex-wrap justify-center gap-4">
          {onWatch && <button onClick={onWatch} className={button}>Watch It</button>}
          {onAgain && <button onClick={onAgain} className={button}>Fight Again</button>}
          <button onClick={onMenu} className={button}>{menuLabel}</button>
        </div>
      </div>
    </motion.div>
  );
};
