import React, { useState } from 'react';
import { Box, Cpu, EllipsisVertical, Info, LayoutGrid, LogOut, Pause, Play, RotateCcw, Settings, Terminal, Users } from 'lucide-react';
import { describeModel, resolveAiModel } from '../../ai/models';
import { commanderOf } from '../../game/engine';
import { CONTROLLER_NAMES, onlyHuman, SIDES } from '../../game/match';
import { Side } from '../../game/types';
import { ProviderIcon } from '../ProviderIcon';
import { cn, sideText } from '../theme';
import { RunningBattle } from './useBattle';

export type ViewMode = '3d' | '2d';

interface Props {
  control: RunningBattle;
  subtitle: string;
  /** Whose supply to show. */
  side: Side;
  view: ViewMode;
  onView: (view: ViewMode) => void;
  panels: { left: boolean; right: boolean };
  onPanel: (which: 'left' | 'right') => void;
  /** Left out where nobody else may take command. */
  onPlayers?: () => void;
  onLeave: () => void;
  leaveTitle: string;
}

const VIEWS = [['3d', Box, '3D battlefield'], ['2d', LayoutGrid, 'Classic 2D map']] as const;

/** Who is moving, and what kind of general that is. */
const Mover = ({ control: { battle, commanders, mover, thinking }, compact }: { control: RunningBattle; compact?: boolean }) => {
  const { state } = battle;
  const { controller, ai } = commanders[mover];
  const { provider, model } = resolveAiModel(ai);
  const size = compact ? 10 : 12;
  return (
    <div className={compact ? 'leading-tight shrink-0' : 'text-right'}>
      {!compact && <p className="text-[10px] uppercase opacity-50 font-mono italic whitespace-nowrap">{state.terms.armies[mover].name} to move</p>}
      <p className={cn('font-bold font-serif italic whitespace-nowrap', compact ? 'text-sm max-w-[11rem] truncate' : 'text-xl', sideText(mover, state.nations))}>
        {commanderOf(state, mover)}
      </p>
      <p className={cn('text-[9px] uppercase font-mono opacity-70 flex items-center gap-1 whitespace-nowrap', !compact && 'justify-end tracking-wider', thinking && 'animate-pulse')}>
        {controller === 'llm' ? <ProviderIcon provider={provider} model={model} size={size} /> : controller === 'bot' ? <Cpu size={size} /> : <Users size={size} />}
        {controller === 'llm' ? describeModel(ai) : controller === 'bot' ? CONTROLLER_NAMES.bot : onlyHuman(commanders) ? 'Your command' : `Player ${mover}`}
        {thinking && ' · moving'}
      </p>
    </div>
  );
};

const Fact = ({ label, compact, className, children }: { label: string; compact?: boolean; className?: string; children: React.ReactNode }) => (
  <div className={compact ? 'leading-tight shrink-0 text-center' : 'text-right'}>
    <p className={compact ? 'text-[8px] uppercase font-mono opacity-50' : 'text-[10px] uppercase opacity-50 font-mono italic'}>{label}</p>
    <p className={cn('font-bold font-mono whitespace-nowrap', compact ? 'text-sm' : 'text-xl', className)}>{children}</p>
  </div>
);

const Facts = ({ control: { battle: { state } }, side, compact }: { control: RunningBattle; side: Side; compact?: boolean }) => (
  <>
    {state.terms.economy === 'supply' && <Fact label="Supply" compact={compact} className={sideText(side, state.nations)}>{state.supply[side]}</Fact>}
    <Fact label="Turn" compact={compact}>
      {state.turn}{state.terms.turnLimit !== null && <span className={cn('opacity-50', compact ? 'text-[10px]' : 'text-sm')}> of {state.terms.turnLimit}</span>}
    </Fact>
  </>
);

/** Stops and restarts the machines, and tries a failed turn again. */
const MachineButtons = ({ control: { battle, commanders, paused, setPaused, thinking, stalled, retry }, compact }: { control: RunningBattle; compact?: boolean }) => {
  if (battle.state.winner || SIDES.every(s => commanders[s].controller === 'human')) return null;
  const Icon = paused ? Play : Pause;
  const what = paused ? 'Let the machines go on' : 'Pause the machines after the turn they are playing';
  return (
    <>
      {stalled && (
        <button
          onClick={retry}
          title="The AI general could not finish its turn (the log says why). Go on from where it stopped."
          className={cn('border border-red-700 text-red-700 font-bold uppercase flex items-center gap-1 shrink-0 hover:bg-red-700 hover:text-white transition-colors', compact ? 'h-9 px-2 text-[9px]' : 'p-2 text-[10px]')}
        >
          <RotateCcw size={14} /> Retry
        </button>
      )}
      <button
        onClick={() => setPaused(!paused)}
        title={what}
        aria-label={what}
        className={cn(
          'border border-[#141414] flex items-center justify-center gap-2 shrink-0 text-[10px] uppercase font-bold tracking-tighter transition-colors',
          compact ? 'h-9 w-9' : 'p-2', paused ? 'bg-[#141414] text-[#E4E3E0]' : 'hover:bg-[#141414] hover:text-[#E4E3E0]',
        )}
      >
        <Icon size={compact ? 16 : 14} /> {!compact && (paused ? (thinking ? 'Pausing…' : 'Resume') : 'Pause')}
      </button>
    </>
  );
};

export const Header = ({ control, subtitle, side, view, onView, panels, onPanel, onPlayers, onLeave, leaveTitle }: Props) => {
  const button = 'p-2 border border-[#141414] transition-colors flex items-center gap-2 text-[10px] uppercase font-bold tracking-tighter disabled:opacity-30';
  const idle = 'enabled:hover:bg-[#141414] enabled:hover:text-[#E4E3E0]';
  return (
    <header className="border-b border-[#141414] px-4 py-3 flex justify-between items-center gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tighter uppercase italic font-serif">Regiments</h1>
        <p className="text-[10px] uppercase tracking-widest opacity-50 font-mono truncate">{subtitle}</p>
      </div>
      <div className="flex gap-4 xl:gap-6 items-center">
        <div className="flex border border-[#141414]" role="group" aria-label="Battlefield view">
          {VIEWS.map(([mode, Icon, title]) => (
            <button
              key={mode}
              onClick={() => onView(mode)}
              aria-pressed={view === mode}
              title={title}
              className={cn('px-2.5 py-2 flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-tighter transition-colors', view === mode ? 'bg-[#141414] text-[#E4E3E0]' : 'hover:bg-[#141414]/10')}
            >
              <Icon size={14} /> {mode.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button onClick={() => onPanel('left')} aria-pressed={panels.left} title="Show or hide the regiment, losses and reinforcements" className={cn(button, panels.left ? 'bg-[#141414] text-[#E4E3E0]' : idle)}>
            <Users size={14} /> Intel
          </button>
          <button onClick={() => onPanel('right')} aria-pressed={panels.right} title="Show or hide the command line and dispatches" className={cn(button, panels.right ? 'bg-[#141414] text-[#E4E3E0]' : idle)}>
            <Terminal size={14} /> HUD
          </button>
          <button onClick={onPlayers} disabled={!onPlayers} title="Who commands each side" className={cn(button, idle)}><Settings size={14} /> Players</button>
          <button onClick={() => control.setBriefing('during')} title="How each side wins this battle" className={cn(button, idle)}><Info size={14} /> Briefing</button>
          <MachineButtons control={control} />
        </div>
        <Facts control={control} side={side} />
        <Mover control={control} />
        <button onClick={onLeave} title={leaveTitle} aria-label={leaveTitle} className={cn(button, idle)}><LogOut size={18} /></button>
      </div>
    </header>
  );
};

/** The same for a phone: one slim row, with the less used controls in a menu. */
export const CompactHeader = ({ control, side, view, onView, onPlayers, onLeave, leaveTitle }: Props) => {
  const [open, setOpen] = useState(false);
  const item = 'w-full py-2.5 px-3 border border-[#141414] bg-white text-left text-[10px] uppercase font-bold flex items-center gap-2 disabled:opacity-40';
  const then = (run: () => void) => () => { setOpen(false); run(); };
  return (
    <header className="border-b border-[#141414] px-2 py-1 flex items-center gap-2 relative z-[85] bg-[#E4E3E0]">
      <div className="flex-1 min-w-0 flex items-center gap-3 overflow-x-auto">
        <Mover control={control} compact />
        <Facts control={control} side={side} compact />
      </div>
      <MachineButtons control={control} compact />
      <button
        onClick={() => setOpen(!open)}
        aria-label="Menu"
        aria-expanded={open}
        className={cn('h-9 w-9 border border-[#141414] flex items-center justify-center shrink-0', open && 'bg-[#141414] text-[#E4E3E0]')}
      >
        <EllipsisVertical size={16} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[86]" onClick={() => setOpen(false)} aria-hidden />
          <div className="absolute right-2 top-full mt-1 z-[87] w-60 bg-[#E4E3E0] border border-[#141414] shadow-2xl p-2 space-y-2">
            <div className="grid grid-cols-2 border border-[#141414]" role="group" aria-label="Battlefield view">
              {VIEWS.map(([mode, Icon]) => (
                <button key={mode} onClick={then(() => onView(mode))} aria-pressed={view === mode} className={cn('py-2.5 flex items-center justify-center gap-1.5 text-[10px] uppercase font-bold', view === mode ? 'bg-[#141414] text-[#E4E3E0]' : 'bg-white')}>
                  <Icon size={14} /> {mode === '3d' ? '3D field' : '2D map'}
                </button>
              ))}
            </div>
            <button onClick={then(() => control.setBriefing('during'))} className={item}><Info size={14} /> Briefing</button>
            <button onClick={onPlayers && then(onPlayers)} disabled={!onPlayers} className={item}><Settings size={14} /> Players</button>
            <button onClick={then(onLeave)} className={item} title={leaveTitle}><LogOut size={14} /> Leave the battle</button>
          </div>
        </>
      )}
    </header>
  );
};
