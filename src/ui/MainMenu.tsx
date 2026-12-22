import React, { useState } from 'react';
import { Cpu, Sword, Terminal, Users } from 'lucide-react';
import { HUNDRED_DAYS } from '../campaign/hundredDays';
import type { Session } from '../campaign/play';
import { turnName } from '../campaign/rules';
import { BROWSER, readSave } from '../campaign/saves';
import { Controller } from '../game/match';
import { Side } from '../game/types';
import { Scenario, SCENARIOS } from '../scenarios';
import { Confirm, SavesDialog } from './campaign/dialogs';
import { mainButton, plainButton } from './Dialog';
import { sideText } from './theme';

const MODES: { title: string; text: string; icon: typeof Users; controllers: [Controller, Controller] }[] = [
  { title: 'Two Players', text: 'Take turns at the same screen', icon: Users, controllers: ['human', 'human'] },
  { title: 'Player vs Computer', text: 'No API key needed', icon: Cpu, controllers: ['human', 'bot'] },
  { title: 'Player vs AI', text: 'Face an LLM general', icon: Sword, controllers: ['human', 'llm'] },
  { title: 'AI vs AI', text: 'Watch LLM generals battle', icon: Terminal, controllers: ['llm', 'llm'] },
];

/** Starts an operation against the computer, or goes on with one. */
const OperationMenu = ({ onStart, onResume }: { onStart: (side: Side) => void; onResume: (session: Session) => void }) => {
  const [last] = useState(() => readSave(BROWSER, 'auto'));
  const [showSaves, setShowSaves] = useState(false);
  /** The side to start with, once the player agrees to give up the operation in progress. */
  const [asking, setAsking] = useState<Side | null>(null);
  const open = last && !last.session.campaign.result ? last.session : null;
  const start = (side: Side) => (open ? setAsking(side) : onStart(side));
  return (
    <section aria-label="Operation" className="border-2 border-[#141414] p-5 md:p-6 bg-[#E4E3E0]">
      <div className="flex justify-between items-baseline gap-3">
        <h2 className="text-2xl font-bold font-serif italic">{HUNDRED_DAYS.title}</h2>
        <span className="text-xs whitespace-nowrap">Operation, {HUNDRED_DAYS.turns.length} turns</span>
      </div>
      <p className="text-sm mt-1">Move whole corps across Belgium in June 1815, and fight the battles they run into. You play against the computer.</p>
      {open && (
        <button onClick={() => onResume(open)} className={`${mainButton} w-full mt-4 p-4 text-left`}>
          Continue
          <span className="block text-xs normal-case tracking-normal font-normal">{open.campaign.operation.sides[open.side].name}, {turnName(open.campaign)}{open.battle && ', in the middle of a battle'}</span>
        </button>
      )}
      <div className="grid sm:grid-cols-2 gap-3 mt-3">
        {([2, 1] as const).map(side => (
          <button key={side} onClick={() => start(side)} className="p-4 border border-[#141414] bg-white text-left hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors group">
            <span className="block font-bold">Command <span className={`${sideText(side)} group-hover:text-inherit`}>{HUNDRED_DAYS.sides[side].name.replace(/^The /, 'the ')}</span></span>
            <span className="block text-xs mt-1">{side === HUNDRED_DAYS.firstSide ? 'Attack. Reach Brussels, or beat two armies one at a time.' : 'Defend. Bring two scattered armies together in time.'}</span>
          </button>
        ))}
      </div>
      <button onClick={() => setShowSaves(true)} className={`${plainButton} mt-3 px-3 py-2 text-[10px]`}>Saved operations</button>
      {showSaves && <SavesDialog onLoad={onResume} onClose={() => setShowSaves(false)} />}
      {asking && (
        <Confirm title="Start a new operation?" text="The operation in progress will be lost, unless you have saved it in a place of its own." yes="Start"
          onYes={() => onStart(asking)} onNo={() => setAsking(null)} />
      )}
    </section>
  );
};

/** Starts an operation, or picks a single battle and who fights it. */
export const MainMenu = ({ scenario, onPick, onPlay, onStart, onResume }: {
  scenario: Scenario;
  onPick: (scenario: Scenario) => void;
  onPlay: (one: Controller, two: Controller) => void;
  onStart: (side: Side) => void;
  onResume: (session: Session) => void;
}) => (
  <div className="fixed inset-0 bg-[#E4E3E0] text-[#141414] z-50 p-4 md:p-8 overflow-y-auto flex">
    <div className="max-w-3xl w-full m-auto border border-[#141414] p-6 md:p-12 bg-white shadow-2xl flex flex-col gap-8">
      <h1 className="text-5xl md:text-6xl font-serif italic tracking-tighter leading-none text-center">REGIMENTS</h1>

      <OperationMenu onStart={onStart} onResume={onResume} />

      <section>
        <h2 className="text-2xl font-bold font-serif italic mb-3">Or fight a single battle</h2>
        <h3 className="text-[11px] uppercase tracking-widest opacity-60 font-serif italic mb-3">1. Choose a battle</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3" role="radiogroup" aria-label="Battle">
          {SCENARIOS.map(s => {
            const chosen = s.terms.id === scenario.terms.id;
            return (
              <button
                key={s.terms.id}
                role="radio"
                aria-checked={chosen}
                onClick={() => onPick(s)}
                className={`p-4 border border-[#141414] text-left transition-colors ${chosen ? 'bg-[#141414] text-[#E4E3E0]' : 'hover:bg-[#141414]/10'}`}
              >
                <span className="flex justify-between items-baseline gap-3">
                  <span className="text-lg font-bold font-serif italic">{s.terms.title}</span>
                  <span className="text-[10px] font-mono uppercase opacity-60 whitespace-nowrap">
                    {s.terms.turnLimit ? `${s.terms.turnLimit} turns` : 'No time limit'}
                  </span>
                </span>
                <span className="block text-xs opacity-70 mt-1">{s.summary}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h3 className="text-[11px] uppercase tracking-widest opacity-60 font-serif italic mb-3">2. Choose who fights it</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {MODES.map(({ title, text, icon: Icon, controllers }) => (
            <button
              key={title}
              onClick={() => onPlay(...controllers)}
              className="p-6 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] transition-all flex flex-col items-center gap-3 group"
            >
              <Icon size={36} className="group-hover:scale-110 transition-transform" />
              <span className="text-center">
                <span className="block text-lg font-bold uppercase">{title}</span>
                <span className="block text-[10px] uppercase opacity-60 font-mono mt-1">{text}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <p className="border-t border-[#141414]/10 pt-6 text-center text-[10px] uppercase font-mono opacity-50">AI generals need your own API key. The computer does not.</p>
    </div>
  </div>
);
