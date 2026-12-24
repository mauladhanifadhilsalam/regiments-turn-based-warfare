import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Fence, Info, MapPin, Move, Shield, Square, Sword, Users } from 'lucide-react';
import { ENTRENCH_DEFENSE, getTerrainDefenseFor, nationOf, PALISADE_DEFENSE } from '../../game/engine';
import { GameState, Regiment, Side } from '../../game/types';
import { CasualtyPanel } from '../BattleReport';
import { Reinforcements } from '../Reinforcements';
import { ARMY_UI, cn } from '../theme';
import { ordersFor } from './orders';

const TERRAIN = { mountain: 'Hill', buildings: 'Village' } as Record<string, string>;
export const heading = 'text-[11px] uppercase tracking-widest opacity-50 font-serif italic';

const Tag = ({ icon: Icon, dark = true, children }: { icon: typeof Shield; dark?: boolean; children: React.ReactNode }) => (
  <span className={cn('px-2 py-1 text-[9px] uppercase font-bold tracking-tighter flex items-center gap-1', dark ? 'bg-[#141414] text-[#E4E3E0]' : 'border border-[#141414]')}>
    <Icon size={10} /> {children}
  </span>
);

const signed = (share: number) => `${share > 0 ? '+' : ''}${Math.round(share * 100)}%`;

/** The selected regiment: how it stands, and buttons for its orders. */
const RegimentCard = ({ unit, state, canCommand, onOrder }: { unit: Regiment; state: GameState; canCommand: boolean; onOrder: (command: string) => void }) => {
  const { terrain } = state.map[unit.y][unit.x];
  const ground = getTerrainDefenseFor(unit.type, terrain);
  return (
    <>
      <div className="p-4 border border-[#141414] bg-white/50 relative overflow-hidden">
        <div
          className="absolute top-0 right-0 w-12 h-16 opacity-20 pointer-events-none"
          style={{ backgroundColor: unit.standardColor, clipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 50% 85%, 0% 100%)' }}
        />
        <div className="flex justify-between items-start mb-2 relative z-10">
          <div className="space-y-0.5">
            <h3 className="text-xl font-bold uppercase tracking-tight leading-none">{unit.name}</h3>
            <p className="text-[10px] uppercase opacity-50 font-mono italic">{unit.type.replace('_', ' ')} · {unit.id}</p>
          </div>
          <span className={cn('px-2 py-0.5 text-[10px] font-bold uppercase border border-[#141414]', ARMY_UI[nationOf(state, unit.owner)].chip)}>P{unit.owner}</span>
        </div>
        <div className="grid grid-cols-2 gap-4 mt-4 relative z-10">
          <div className="space-y-1">
            <p className="text-[10px] uppercase opacity-50 font-mono flex items-center gap-1"><Users size={10} /> Strength</p>
            <p className="text-lg font-bold font-mono whitespace-nowrap tracking-tighter">{unit.men} / {unit.maxMen}</p>
            <div className="w-full h-1 bg-gray-200"><div className="h-full bg-[#141414]" style={{ width: `${(unit.men / unit.maxMen) * 100}%` }} /></div>
          </div>
          <div className="space-y-1">
            <p className="text-[10px] uppercase opacity-50 font-mono flex items-center gap-1"><Move size={10} /> Movement</p>
            <p className="text-lg font-bold font-mono">{unit.mp} / {unit.maxMp}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {([['Attack', unit.attack, Sword], ['Defense', unit.defense, Shield]] as const).map(([label, value, Icon]) => (
          <div key={label} className="p-3 border border-[#141414] flex flex-col items-center gap-1">
            <Icon size={16} className="opacity-50" />
            <p className="text-[10px] uppercase font-mono">{label}</p>
            <p className="font-bold">{Math.round(value * 100)}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 empty:hidden">
        {unit.isEntrenched && <Tag icon={Shield}>Entrenched {signed(ENTRENCH_DEFENSE)}</Tag>}
        {unit.isPalisaded && <Tag icon={Fence}>Palisaded {signed(PALISADE_DEFENSE)}</Tag>}
        {unit.isBoxFormation && <Tag icon={Square}>In square</Tag>}
        {ground !== 0 && <Tag icon={MapPin} dark={false}>{TERRAIN[terrain] ?? terrain.replace('_', ' ')} {signed(ground)}</Tag>}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {ordersFor(unit).map(({ command, icon: Icon, label, cost, on }) => {
          const turn = command.startsWith('rt');
          return (
            <button
              key={command}
              onClick={() => onOrder(`${command} ${unit.id}`)}
              disabled={unit.mp < 1 || !canCommand}
              title={`${label} (${cost})`}
              aria-label={`${label} (${cost})`}
              className={cn(
                'py-3 border border-[#141414] uppercase text-[10px] font-bold tracking-widest disabled:opacity-30 transition-all flex items-center justify-center gap-2',
                !turn && 'col-span-2',
                on ? 'bg-[#141414] text-[#E4E3E0]' : 'enabled:hover:bg-[#141414] enabled:hover:text-[#E4E3E0]',
              )}
            >
              <Icon size={14} /> {!turn && `${label} (${cost})`}
            </button>
          );
        })}
      </div>
    </>
  );
};

/** The left panel: the selected regiment, losses, reinforcements and what has happened. */
export const IntelPanel = ({ state, side, selected, canCommand, humanToMove, onOrder, onExportLogs }: {
  state: GameState;
  /** Whose supply and reserves to show. */
  side: Side;
  selected: Regiment | undefined;
  canCommand: boolean;
  humanToMove: boolean;
  onOrder: (command: string) => void;
  onExportLogs: () => void;
}) => (
  <>
    <section>
      <h2 className={`${heading} mb-4`}>Selected Regiment</h2>
      <AnimatePresence mode="wait">
        {selected ? (
          <motion.div key={selected.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-4">
            <RegimentCard unit={selected} state={state} canCommand={canCommand} onOrder={onOrder} />
          </motion.div>
        ) : (
          <div className="p-8 border border-dashed border-[#141414]/30 text-center opacity-40">
            <Info className="mx-auto mb-2" size={24} />
            <p className="text-xs">Choose a regiment on the map</p>
          </div>
        )}
      </AnimatePresence>
    </section>

    <section>
      <h2 className={`${heading} mb-3`}>Casualties</h2>
      <CasualtyPanel state={state} />
    </section>

    <Reinforcements state={state} side={side} disabled={!humanToMove} onOrder={onOrder} />

    <section className="mt-auto">
      <div className="flex justify-between items-center mb-4">
        <h2 className={heading}>Battlefield Logs</h2>
        <button onClick={onExportLogs} className="text-[9px] uppercase font-mono px-2 py-1 border border-[#141414]/20 hover:bg-[#141414] hover:text-[#E4E3E0] transition-all">Export Logs</button>
      </div>
      <div className="space-y-2 font-mono text-[10px]">
        {state.battlefieldLogs.map((log, i) => (
          <div key={i} className={cn('p-2 border-l-2 border-[#141414] bg-white/30', i > 0 && 'opacity-60')}>{log}</div>
        ))}
      </div>
    </section>
  </>
);
