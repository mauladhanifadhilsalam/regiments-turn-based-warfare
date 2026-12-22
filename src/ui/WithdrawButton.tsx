import React, { useState } from 'react';
import { PURSUIT_LOSS } from '../game/battle';
import { percent } from './theme';

/** Gives up the battle, after asking once more. */
export const WithdrawButton = ({ disabled, onWithdraw }: { disabled: boolean; onWithdraw: () => void }) => {
  const [asking, setAsking] = useState(false);
  const button = 'flex-1 py-2 border border-[#141414] uppercase text-[10px] font-bold tracking-widest enabled:hover:bg-[#141414] enabled:hover:text-[#E4E3E0] disabled:opacity-30 transition-all';
  if (!asking) {
    return <button onClick={() => setAsking(true)} disabled={disabled} className={`w-full ${button}`}>Withdraw</button>;
  }
  return (
    <div className="p-3 border border-[#141414] space-y-2">
      <p className="text-xs leading-snug">You will lose the battle, and {percent(PURSUIT_LOSS)} of the men you have left.</p>
      <div className="flex gap-2">
        <button onClick={onWithdraw} disabled={disabled} className={button}>Withdraw</button>
        <button onClick={() => setAsking(false)} className={button}>Fight on</button>
      </div>
    </div>
  );
};
