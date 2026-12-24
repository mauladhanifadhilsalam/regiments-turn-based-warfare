import React from 'react';
import { ChevronRight, Cpu, Terminal, Users } from 'lucide-react';
import { Regiment } from '../../game/types';
import { cn, sideText } from '../theme';
import { ordersFor } from './orders';
import { RunningBattle } from './useBattle';

/** For a phone, within reach of the thumb: the panels, the orders of the selected regiment, and the end of the turn. */
export const CommandBar = ({ control: { battle: { state }, humanToMove, order }, selected, canCommand, panels, onPanel }: {
  control: RunningBattle;
  selected: Regiment | undefined;
  canCommand: boolean;
  panels: { left: boolean; right: boolean };
  onPanel: (which: 'left' | 'right') => void;
}) => {
  const stance = !selected ? '' : selected.isEntrenched ? ' · dug in' : selected.isBoxFormation ? ' · square' : selected.isPalisaded ? ' · palisaded' : '';
  return (
    <nav
      aria-label="Commands"
      className="border-t border-[#141414] bg-[#E4E3E0] flex flex-wrap sm:flex-nowrap items-center gap-1.5 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] z-[80]"
    >
      <div className={cn('min-w-0 items-center gap-1.5 order-first basis-full sm:order-none sm:basis-auto sm:flex-1', selected ? 'flex' : 'hidden sm:flex')}>
        {selected ? (
          <>
            <div className="min-w-0 flex-1 leading-tight px-1">
              <p className={cn('text-[11px] font-bold uppercase truncate', sideText(selected.owner, state.nations))}>{selected.name}</p>
              <p className="text-[9px] font-mono opacity-60 truncate">{selected.id} · {selected.men} men · {selected.mp}/{selected.maxMp} MP{stance}</p>
            </div>
            {canCommand && (
              <div className="flex items-center gap-1 shrink-0">
                {ordersFor(selected).map(({ command, icon: Icon, label, cost, on }) => (
                  <button
                    key={command}
                    onClick={() => order(`${command} ${selected.id}`)}
                    disabled={selected.mp < 1}
                    title={`${label} (${cost})`}
                    aria-label={`${label} (${cost})`}
                    className={cn('h-10 w-10 border border-[#141414] flex items-center justify-center disabled:opacity-30', on ? 'bg-[#141414] text-[#E4E3E0]' : 'bg-white')}
                  >
                    <Icon size={16} />
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <p className="text-[10px] font-mono uppercase opacity-50 px-1 truncate">{humanToMove ? 'Tap a regiment to give it orders' : state.winner ? 'The battle is over' : 'The enemy is moving'}</p>
        )}
      </div>
      {([['left', Users, 'Intel'], ['right', Terminal, 'HUD']] as const).map(([which, Icon, label]) => (
        <button
          key={which}
          onClick={() => onPanel(which)}
          aria-expanded={panels[which]}
          className={cn('h-10 px-3 border border-[#141414] flex items-center gap-1.5 text-[10px] uppercase font-bold', panels[which] ? 'bg-[#141414] text-[#E4E3E0]' : 'bg-white')}
        >
          <Icon size={14} /> {label}
        </button>
      ))}
      <button
        onClick={() => order('end')}
        disabled={!humanToMove}
        className="h-10 px-4 ml-auto sm:ml-0 bg-[#141414] text-[#E4E3E0] text-[10px] uppercase font-bold tracking-widest flex items-center gap-1.5 disabled:opacity-40"
      >
        {humanToMove || state.winner ? <>End turn <ChevronRight size={14} /></> : <><Cpu size={14} /> Enemy's turn</>}
      </button>
    </nav>
  );
};
