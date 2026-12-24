import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronRight, ChevronUp, Compass, Copy, Cpu, Terminal } from 'lucide-react';
import { objectiveAt } from '../../game/battle';
import { commanderOf, getTerrainMpCost, nationOf } from '../../game/engine';
import { GameState, Tile } from '../../game/types';
import { Markdown } from '../Markdown';
import { ARMY_UI, cn } from '../theme';
import { WithdrawButton } from '../WithdrawButton';
import { heading } from './IntelPanel';

const TERRAIN: Partial<Record<Tile['terrain'], string>> = {
  grass: 'Open field', mountain: 'Hills', buildings: 'Village', command_center: 'Command Center', supply_node: 'Supply Node',
};
const button = 'w-full py-3 border border-[#141414] uppercase text-[10px] font-bold tracking-widest hover:bg-[#141414] hover:text-[#E4E3E0] transition-all flex items-center justify-center gap-2';

const MapCode = ({ code }: { code: string }) => {
  const [copied, setCopied] = useState<boolean | null>(null);
  const copy = () => {
    const done = (worked: boolean) => { setCopied(worked); setTimeout(() => setCopied(null), 2000); };
    if (navigator.clipboard) navigator.clipboard.writeText(code).then(() => done(true), () => done(false));
    else done(false);
  };
  return (
    <div className="px-4 py-2 border border-[#141414] bg-white/50 flex items-center justify-between">
      <div>
        <p className="text-[10px] uppercase opacity-50 font-mono italic" role="status">{copied === null ? 'Map code' : copied ? 'Copied' : 'Could not copy'}</p>
        <p className="font-mono font-bold tracking-[0.2em]">{code}</p>
      </div>
      <button onClick={copy} className="p-2 hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors" title="Copy the map code" aria-label="Copy the map code"><Copy size={14} /></button>
    </div>
  );
};

/** Everything the AI generals have written in this battle. */
const Archive = ({ state }: { state: GameState }) => {
  const [open, setOpen] = useState(false);
  return (
    <section>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className={`w-full flex items-center justify-between ${heading} mb-4 hover:opacity-100 transition-opacity`}>
        <span>Dispatches</span>
        {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="space-y-3 max-h-64 overflow-y-auto pr-2">
              {state.monologueHistory.length === 0 && <p className="text-xs opacity-50">None of the generals has written yet. Only AI generals do.</p>}
              {[...state.monologueHistory].reverse().map((m, i) => (
                <div key={i} className={cn('p-3 border-l-2 text-[10px] leading-relaxed', ARMY_UI[nationOf(state, m.player)].archive)}>
                  <div className="flex justify-between items-center mb-1 opacity-60 font-bold uppercase text-[8px]">
                    <span>Turn {m.turn} · {commanderOf(state, m.player)}</span>
                    <span>{new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <Markdown text={m.text} className="space-y-1 font-serif italic text-[#141414]/80" />
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

const Thinking = ({ text }: { text: string }) => (
  <div className="absolute inset-0 bg-[#141414]/80 flex items-center justify-center z-10">
    <div className="flex gap-1">
      {[0, 0.2, 0.4].map(delay => (
        <motion.div key={delay} animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1, delay }} className="w-1 h-1 bg-white rounded-full" />
      ))}
    </div>
    <span className="ml-2 text-[8px] font-mono text-white uppercase tracking-widest">{text}</span>
  </div>
);

/** The right panel: the ground, the generals' dispatches, the command line and the end of the turn. */
export const HudPanel = ({ state, hovered, humanToMove, thinking, compact, commandError, onRotate, onCommand, onEndTurn, onWithdraw }: {
  state: GameState;
  hovered: Tile | null;
  humanToMove: boolean;
  /** What a machine is doing at the moment, or null. */
  thinking: string | null;
  compact: boolean;
  /** Why the last typed command was refused. */
  commandError: string | null;
  onRotate: () => void;
  onCommand: (text: string) => void;
  onEndTurn: () => void;
  onWithdraw: () => void;
}) => {
  const [input, setInput] = useState('');
  return (
    <>
      <section>
        <h2 className={`${heading} mb-4`}>Battlefield</h2>
        <div className="space-y-4">
          <button onClick={onRotate} className={button}><Compass size={14} /> Rotate View</button>
          {state.mapCode && <MapCode code={state.mapCode} />}
          {!compact && (
            <div className="p-4 border border-[#141414] bg-white/50">
              <p className="text-[10px] uppercase opacity-50 font-mono italic">Terrain</p>
              {hovered ? (
                <div className="mt-2">
                  <p className="text-lg font-bold uppercase">
                    {hovered.terrain === 'capture_point' ? objectiveAt(state.terms, hovered)?.name : TERRAIN[hovered.terrain] ?? hovered.terrain}
                  </p>
                  <p className="text-[10px] font-mono opacity-70">Tile {hovered.x}:{hovered.y} · costs {getTerrainMpCost(hovered.terrain)} MP</p>
                </div>
              ) : <p className="text-xs opacity-50 mt-2">Point at a tile</p>}
            </div>
          )}
        </div>
      </section>

      <Archive state={state} />

      <section className="mt-auto space-y-4">
        <div className="p-4 border border-[#141414] bg-[#141414] text-[#E4E3E0] flex flex-col gap-2">
          <div className="flex items-center gap-2 opacity-50">
            <Terminal size={12} />
            <p className="text-[10px] uppercase font-mono italic">Command Line</p>
          </div>
          <div className="h-32 overflow-y-auto flex flex-col-reverse gap-1 mb-2 border-b border-white/5 pb-2">
            {state.cliHistory.map((msg, i) => <p key={i} className="text-[10px] font-mono opacity-80 leading-tight border-l border-white/10 pl-2">{msg}</p>)}
          </div>
          <div className="relative">
            {thinking && <Thinking text={thinking} />}
            <textarea
              autoFocus={!compact}
              rows={3}
              value={input}
              disabled={thinking !== null}
              aria-label="Command"
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => {
                if (e.key !== 'Enter' || e.shiftKey) return;
                e.preventDefault();
                onCommand(input);
                setInput('');
              }}
              placeholder="mv p1-l1 10:15..."
              className="w-full bg-transparent border-b border-[#E4E3E0]/30 py-1 text-xs font-mono focus:outline-none focus:border-[#E4E3E0] placeholder:opacity-30 resize-none"
            />
            {commandError && <p className="text-[9px] text-red-400 mt-1 font-mono leading-tight" role="alert">{commandError}</p>}
          </div>
          <p className="text-[8px] opacity-50 font-mono mt-1 italic">Type 'help' for commands</p>
        </div>
        <button
          onClick={onEndTurn}
          disabled={!humanToMove}
          className="w-full py-6 disabled:opacity-40 bg-[#141414] text-[#E4E3E0] uppercase font-bold tracking-[0.2em] enabled:hover:bg-[#2a2a2a] transition-all flex items-center justify-center gap-3 group"
        >
          {humanToMove || state.winner
            ? <>End Turn <ChevronRight size={20} className="group-enabled:group-hover:translate-x-1 transition-transform" /></>
            : <><Cpu size={18} /> Enemy's turn</>}
        </button>
        {/* The key takes back an unanswered question when the turn passes. */}
        <React.Fragment key={`${state.turn}-${state.currentPlayer}`}>
          <WithdrawButton disabled={!humanToMove} onWithdraw={onWithdraw} />
        </React.Fragment>
      </section>
    </>
  );
};
