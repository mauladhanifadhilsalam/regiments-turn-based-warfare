import React from 'react';
import { Cpu, Sword, Terminal, Users } from 'lucide-react';
import { Controller } from '../game/match';
import { Scenario, SCENARIOS } from '../scenarios';

const MODES: { title: string; text: string; icon: typeof Users; controllers: [Controller, Controller] }[] = [
  { title: 'Two Players', text: 'Take turns at the same screen', icon: Users, controllers: ['human', 'human'] },
  { title: 'Player vs Computer', text: 'No API key needed', icon: Cpu, controllers: ['human', 'bot'] },
  { title: 'Player vs AI', text: 'Face an LLM general', icon: Sword, controllers: ['human', 'llm'] },
  { title: 'AI vs AI', text: 'Watch LLM generals battle', icon: Terminal, controllers: ['llm', 'llm'] },
];

/** Picks a battle, then who fights it. */
export const MainMenu = ({ scenario, onPick, onPlay }: {
  scenario: Scenario;
  onPick: (scenario: Scenario) => void;
  onPlay: (one: Controller, two: Controller) => void;
}) => (
  <div className="fixed inset-0 bg-[#E4E3E0] text-[#141414] z-50 p-4 md:p-8 overflow-y-auto flex">
    <div className="max-w-3xl w-full m-auto border border-[#141414] p-6 md:p-12 bg-white shadow-2xl flex flex-col gap-8">
      <h1 className="text-5xl md:text-6xl font-serif italic tracking-tighter leading-none text-center">REGIMENTS</h1>

      <section>
        <h2 className="text-[11px] uppercase tracking-widest opacity-60 font-serif italic mb-3">1. Choose a battle</h2>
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
        <h2 className="text-[11px] uppercase tracking-widest opacity-60 font-serif italic mb-3">2. Choose who fights it</h2>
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
