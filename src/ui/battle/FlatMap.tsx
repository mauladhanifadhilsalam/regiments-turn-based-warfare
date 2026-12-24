import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { ArrowUp, CircleDot, Fence, Flag, Home, MapPin, Mountain, Route, Shield, Square, Target, Trees } from 'lucide-react';
import { getTerrainDefenseFor, getZoCStatus, isTargetInFiringLine, nationOf } from '../../game/engine';
import { costTo, Reach } from '../../game/reach';
import { GameState, Regiment, Tile } from '../../game/types';
import { ARMY_UI, cn } from '../theme';
import { UnitIcon } from '../UnitIcon';
import { GameAnimations, TILE_SIZE } from './animations';

const GROUND: Record<Tile['terrain'], string> = {
  grass: 'bg-[#8BC34A]', forest: 'bg-[#558B2F]', mountain: 'bg-[#33691E]', river: 'bg-[#0288D1]', buildings: 'bg-[#795548]',
  road: 'bg-[#9E9E9E]', command_center: 'bg-[#F5F5F5]', supply_node: 'bg-[#FFD54F]', capture_point: 'bg-[#FF5252]/20',
};
const FACING = { north: 'rotate-0', east: 'rotate-90', south: 'rotate-180', west: '-rotate-90' };
const swing = { type: 'spring', stiffness: 100, damping: 20 } as const;
const badge = 'absolute bg-white text-[#141414] p-0.5 rounded-full border border-[#141414] z-10';

const TerrainIcon = ({ tile, state }: { tile: Tile; state: GameState }) => {
  const army = tile.owner ? ARMY_UI[nationOf(state, tile.owner)] : null;
  const frame = 'absolute inset-0 flex items-center justify-center';
  switch (tile.terrain) {
    case 'forest': return <Trees size={24} />;
    case 'mountain': return <Mountain size={24} />;
    case 'buildings': return <Home size={24} />;
    case 'road': return <Route size={24} />;
    case 'supply_node': return (
      <div className={cn(frame, 'border-2 border-dotted', army?.ring60 ?? 'border-[#141414]/20')}>
        <CircleDot size={20} className={army?.textSoft ?? 'text-[#141414]/40'} />
      </div>
    );
    case 'capture_point': return (
      <div className={cn(frame, 'border-4 border-double', army?.ring80 ?? 'border-[#141414]/40')}>
        <Target size={28} className={cn('animate-pulse', army?.textSoft ?? 'text-[#141414]/60')} />
      </div>
    );
    case 'command_center': return (
      <div className={cn(frame, 'border-2 border-dashed', army?.ring40)}><Flag size={24} className={army?.textSoft} /></div>
    );
    default: return null;
  }
};

const Counter = ({ unit, state, selected, mapRotation }: { unit: Regiment; state: GameState; selected: boolean; mapRotation: number }) => (
  <motion.div
    layoutId={unit.id}
    className={cn(
      'absolute inset-2 flex flex-col items-center justify-center border-2 shadow-sm',
      ARMY_UI[nationOf(state, unit.owner)].unit,
      selected && 'ring-4 ring-yellow-400 ring-offset-2',
      unit.mp === 0 && unit.hasAttacked && 'grayscale opacity-80',
    )}
  >
    <div className="relative w-full h-full flex items-center justify-center">
      <div className={cn('absolute inset-0 flex items-center justify-center transition-transform duration-300', FACING[unit.facing])}>
        <ArrowUp size={12} className="absolute -top-2 left-1/2 -translate-x-1/2 opacity-60" />
      </div>
      {/* Upright for the reader, however the map is turned. */}
      <motion.div animate={{ rotate: -mapRotation }} transition={swing}><UnitIcon type={unit.type} /></motion.div>
    </div>
    {unit.isEntrenched && <div className={`${badge} -top-1 -right-1`}><Shield size={8} /></div>}
    {unit.isPalisaded && <div className={`${badge} -top-1 -right-1`}><Fence size={8} /></div>}
    {unit.isBoxFormation && <div className={`${badge} -top-1 -left-1`}><Square size={8} /></div>}
    {getTerrainDefenseFor(unit.type, state.map[unit.y][unit.x].terrain) > 0 && <div className={`${badge} -bottom-1 -right-1`}><MapPin size={8} /></div>}
    <div className="absolute bottom-0 left-0 w-full h-1 bg-black/20">
      <div className="h-full bg-white" style={{ width: `${(unit.men / unit.maxMen) * 100}%` }} />
    </div>
  </motion.div>
);

const outline = 'after:absolute after:inset-2 after:border-2 after:border-dashed';

/** The classic battlefield, seen from straight above. */
export const FlatMap = ({ state, selected, canCommand, reach, hovered, onHover, onTile, mapRotation, compact, battleId }: {
  state: GameState;
  selected: Regiment | undefined;
  /** Whether the selected regiment takes orders right now. */
  canCommand: boolean;
  reach: Reach | null;
  hovered: Tile | null;
  onHover: (tile: Tile | null) => void;
  onTile: (x: number, y: number) => void;
  mapRotation: number;
  compact: boolean;
  battleId: string;
}) => {
  // The army of whoever is looking stands at the bottom, and a small screen should not open on the enemy.
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const { scrollWidth, clientWidth, scrollHeight } = frame.current!;
    frame.current!.scrollTo((scrollWidth - clientWidth) / 2, scrollHeight);
  }, [battleId]);
  // The panels at the side slide in and out. What is in the middle of the map stays there.
  useEffect(() => {
    const field = frame.current!;
    let width = field.clientWidth;
    const watch = new ResizeObserver(() => {
      field.scrollLeft += (width - field.clientWidth) / 2;
      width = field.clientWidth;
    });
    watch.observe(field);
    return () => watch.disconnect();
  }, []);
  const canMarch = selected && canCommand && !selected.isBoxFormation && !selected.isPalisaded && !selected.isEntrenched;
  return (
    <div ref={frame} className={cn('absolute inset-0 overflow-auto flex', compact ? 'p-4' : 'p-12')}>
      <motion.div
        animate={{ rotate: mapRotation }}
        transition={swing}
        className="grid gap-0 border border-[#141414] shadow-2xl relative shrink-0 m-auto"
        style={{
          gridTemplateColumns: `repeat(${state.map[0].length}, ${TILE_SIZE}px)`,
          gridTemplateRows: `repeat(${state.map.length}, ${TILE_SIZE}px)`,
        }}
      >
        <GameAnimations animations={state.animations} mapRotation={mapRotation} />
        {state.map.flat().map(tile => {
          const { x, y } = tile;
          const unit = state.regiments.find(r => r.x === x && r.y === y);
          const dist = selected ? Math.max(Math.abs(selected.x - x), Math.abs(selected.y - y)) : 0;
          const inRange = selected && dist > 0 && dist <= selected.range && isTargetInFiringLine(selected, x, y);
          const canMoveTo = canMarch && !unit && dist === 1 && reach !== null && costTo(reach, x, y) !== null;
          const canAttack = canCommand && inRange && unit && unit.owner !== state.currentPlayer && !selected.hasAttacked && selected.mp >= 1;
          return (
            <div
              key={`${x}-${y}`}
              onClick={() => onTile(x, y)}
              onMouseEnter={() => onHover(tile)}
              onMouseLeave={() => onHover(null)}
              className={cn(
                'relative border-[0.5px] border-[#141414]/10 cursor-pointer transition-all',
                GROUND[tile.terrain],
                hovered?.x === x && hovered?.y === y && 'bg-[#141414]/5',
                inRange && 'bg-red-500/10',
                canMoveTo && [outline, getZoCStatus(x, y, selected, state.regiments).takesDamage ? 'after:border-orange-500/60' : 'after:border-blue-500/40'],
                canAttack && [outline, 'after:border-red-500/40'],
              )}
              style={{ width: TILE_SIZE, height: TILE_SIZE }}
            >
              <div className="absolute inset-0 flex items-center justify-center opacity-20 pointer-events-none" style={{ rotate: `${-mapRotation}deg` }}>
                <TerrainIcon tile={tile} state={state} />
              </div>
              {unit && <Counter unit={unit} state={state} selected={selected?.id === unit.id} mapRotation={mapRotation} />}
            </div>
          );
        })}
      </motion.div>
    </div>
  );
};
