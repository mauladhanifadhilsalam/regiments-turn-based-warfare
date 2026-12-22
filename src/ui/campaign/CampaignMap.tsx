import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Flag, Home, Mountain, Route, Star, Sword, Trees, Users, ZoomIn, ZoomOut } from 'lucide-react';
import { borders, Chart, chartOf } from '../../campaign/chart';
import { Move } from '../../campaign/choices';
import { corpsAt, linkBetween, menAtStart, menReady, nameOf } from '../../campaign/rules';
import { Campaign, Corps } from '../../campaign/types';
import { Point, Side, Tile } from '../../game/types';
import { SIDE_COLOUR } from '../theme';
import { armyColour, count, shortName, thousands } from './names';

/** Size of a tile in the drawing. The drawing is then scaled to fit. */
const U = 32;
/** Below this many pixels per tile the names cannot be read any more, and the map scrolls instead. */
const SMALLEST = 26;
const ZOOMS = [1, 1.4, 1.9];

/** The same colours as on the battlefield. */
const TERRAIN: Partial<Record<Tile['terrain'], { fill: string; icon?: typeof Users }>> = {
  grass: { fill: '#8BC34A' },
  forest: { fill: '#558B2F', icon: Trees },
  mountain: { fill: '#33691E', icon: Mountain },
  river: { fill: '#0288D1' },
  buildings: { fill: '#795548', icon: Home },
  road: { fill: '#9E9E9E', icon: Route },
  command_center: { fill: '#F5F5F5' },
};
const KIND_COLOUR = { march: '#1d4ed8', track: '#1d4ed8', force: '#ea580c', attack: '#b91c1c' } as const;

/** The ground. It never changes, so it is drawn once. */
const Ground = React.memo(({ chart }: { chart: Chart }) => (
  <g>
    {chart.tiles.map((row, y) => row.map(({ terrain, region }, x) => {
      const { fill, icon: Icon } = TERRAIN[terrain]!;
      return (
        <g key={`${x}:${y}`} opacity={region ? 1 : 0.35}>
          <rect x={x * U} y={y * U} width={U} height={U} fill={region || terrain !== 'grass' ? fill : '#b9c2a4'} stroke="#141414" strokeOpacity={0.12} strokeWidth={1} />
          {Icon && <Icon x={x * U + 7} y={y * U + 7} size={18} color="#141414" opacity={0.25} />}
        </g>
      );
    }))}
    {chart.roads.filter(r => r.track).map(({ between, path }) => (
      <polyline key={between.join()} points={path.map(p => `${(p.x + 0.5) * U},${(p.y + 0.5) * U}`).join(' ')}
        fill="none" stroke="#6b5b45" strokeWidth={5} strokeDasharray="7 8" strokeLinecap="round" />
    ))}
  </g>
));

/** The outline of every region, a little inside its own edge so that both neighbours can be told apart. */
const outlines = (chart: Chart): { [region: string]: string } => {
  const paths: { [region: string]: string } = {};
  const inset = 2;
  chart.tiles.forEach((row, y) => row.forEach(({ region }, x) => {
    if (!region) return;
    const { north, west, south, east } = borders(chart, x, y);
    const l = x * U + (west ? inset : 0), r = (x + 1) * U - (east ? inset : 0), t = y * U + (north ? inset : 0), b = (y + 1) * U - (south ? inset : 0);
    paths[region] = (paths[region] ?? '')
      + (north ? `M${l} ${t}H${r}` : '') + (south ? `M${l} ${b}H${r}` : '') + (west ? `M${l} ${t}V${b}` : '') + (east ? `M${r} ${t}V${b}` : '');
  }));
  return paths;
};
const patches = (chart: Chart): { [region: string]: string } => {
  const paths: { [region: string]: string } = {};
  chart.tiles.forEach((row, y) => row.forEach(({ region }, x) => { if (region) paths[region] = `${paths[region] ?? ''}M${x * U} ${y * U}h${U}v${U}h${-U}z`; }));
  return paths;
};

/** Makes a part of the drawing work like a button, with the keyboard too. */
const press = (label: string, act: () => void) => ({
  role: 'button',
  tabIndex: 0,
  'aria-label': label,
  onClick: (e: React.MouseEvent) => { e.stopPropagation(); act(); },
  onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } },
  className: 'cursor-pointer outline-none [&:focus-visible_.focus-ring]:stroke-yellow-400 [&:focus-visible_.focus-ring]:[stroke-width:4]',
});

const Counter = ({ state, corps, at, selected, joining, spent, onPick }: {
  state: Campaign; corps: Corps; at: Point; selected: boolean; joining: boolean; spent: boolean; onPick: () => void;
}) => {
  const name = shortName(corps);
  const w = 2 * U - 4, h = U - 4;
  const share = menReady(corps) / menAtStart(corps);
  return (
    <motion.g
      initial={false}
      animate={{ x: at.x * U + 2, y: at.y * U + 2, opacity: spent ? 0.62 : 1 }}
      transition={{ type: 'spring', stiffness: 90, damping: 18 }}
      {...press(`${corps.name}, ${count(menReady(corps))} men`, onPick)}
      data-corps={corps.id}
    >
      {(selected || joining) && <rect x={-3} y={-3} width={w + 6} height={h + 6} fill="none" stroke="#facc15" strokeWidth={4} strokeDasharray={selected ? undefined : '6 4'} />}
      <rect className="focus-ring" width={w} height={h} fill={armyColour(state.operation, corps.army)} stroke="#141414" strokeWidth={1.5} />
      <text x={4} y={11.5} fill="#fff" fontSize={name.length > 9 ? 8.5 : name.length > 7 ? 9.5 : 10.5} fontWeight={700} className="font-sans">{name}</text>
      {corps.cavalry ? <Sword x={4} y={13.5} size={10} color="#fff" /> : <Users x={4} y={13.5} size={10} color="#fff" strokeWidth={2.5} />}
      <text x={18} y={22} fill="#fff" fontSize={9} className="font-mono">{thousands(menReady(corps))}</text>
      <rect y={h - 4} width={w} height={4} fill="#000" opacity={0.35} />
      <rect y={h - 4} width={w * share} height={4} fill="#fff" />
    </motion.g>
  );
};

/** An attack that is planned or under way. It ends just inside the region, so that the defenders can still be seen. */
const AttackArrow = ({ chart, from, to, side }: { chart: Chart; from: string; to: string; side: Side }) => {
  const road = chart.roads.find(r => r.between.includes(from) && r.between.includes(to))!;
  const path = road.between[0] === from ? road.path : [...road.path].reverse();
  const enters = path.findIndex(p => chart.tiles[p.y][p.x].region === to);
  const middle = ({ x, y }: Point) => ({ x: (x + 0.5) * U, y: (y + 0.5) * U });
  const a = middle(path[1]), tip = middle(path[Math.min(enters + 1, path.length - 2)]);
  const far = Math.max(1, Math.hypot(tip.x - a.x, tip.y - a.y)), dx = (tip.x - a.x) / far, dy = (tip.y - a.y) / far;
  const neck = { x: tip.x - dx * 24, y: tip.y - dy * 24 };
  return (
    <g pointerEvents="none" fill={SIDE_COLOUR[side]} stroke="#fff" strokeWidth={2} strokeLinejoin="round">
      <line x1={a.x} y1={a.y} x2={neck.x} y2={neck.y} strokeWidth={14} />
      <line x1={a.x} y1={a.y} x2={neck.x} y2={neck.y} stroke={SIDE_COLOUR[side]} strokeWidth={10} />
      <polygon points={`${tip.x},${tip.y} ${neck.x - dy * 16},${neck.y + dx * 16} ${neck.x + dy * 16},${neck.y - dx * 16}`} />
    </g>
  );
};

export const CampaignMap = ({ state, side, picked, region, moves, attack, busy, onCorps, onRegion }: {
  state: Campaign;
  /** The side the player commands. */
  side: Side;
  /** The corps that is selected, first, and those that would attack with it. */
  picked: string[];
  /** The region that is selected or planned to go to. */
  region: string | null;
  /** Where the selected corps can go. */
  moves: Move[];
  attack: { from: string[]; to: string; side: Side } | null;
  /** Whether the computer's moves are being shown, so that nobody is asked for orders. */
  busy: boolean;
  onCorps: (corps: Corps) => void;
  onRegion: (id: string) => void;
}) => {
  const { operation } = state;
  const chart = chartOf(operation);
  const lines = useMemo(() => outlines(chart), [chart]);
  const areas = useMemo(() => patches(chart), [chart]);
  const frame = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(SMALLEST);
  const [zoom, setZoom] = useState(0);
  const size = Math.max(SMALLEST, fit) * ZOOMS[zoom];

  useEffect(() => {
    const el = frame.current!;
    const measure = () => setFit(Math.min((el.clientWidth - 2) / chart.width, (el.clientHeight - 2) / chart.height));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [chart]);

  // Keeps what matters in view where the map is larger than the screen.
  const focus = attack?.to ?? (picked[0] ? state.corps.find(c => c.id === picked[0])!.at : region) ?? null;
  const showTown = (id: string, behavior: ScrollBehavior) => {
    const el = frame.current!, { x, y } = chart.towns[id];
    el.scrollTo({ left: (x + 0.5) * size - el.clientWidth / 2, top: (y + 1) * size - el.clientHeight / 2, behavior });
  };
  useEffect(() => { if (focus) showTown(focus, 'smooth'); }, [focus, size]);
  // At first, and whenever nothing else is chosen on another scale, look at the player's own army.
  useEffect(() => {
    if (focus) return;
    const own = state.corps.filter(c => c.side === side && c.at).map(c => chart.towns[c.at!]).sort((a, b) => a.y - b.y);
    const middle = own[Math.floor(own.length / 2)];
    if (middle) showTown(Object.keys(chart.towns).find(id => chart.towns[id] === middle)!, 'auto');
  }, [size]);

  const from = picked[0] ? state.corps.find(c => c.id === picked[0])!.at : null;
  const canGo = new Map(moves.filter(m => !m.refusal).map(m => [m.to, m.kind]));
  const stars = [operation.sides[1].goal, operation.sides[2].goal, operation.foothold];

  return (
    <div className="absolute inset-0">
      <div ref={frame} className="absolute inset-0 overflow-auto flex" data-testid="campaign-map">
        <svg
          viewBox={`0 0 ${chart.width * U} ${chart.height * U}`}
          style={{ width: chart.width * size, height: chart.height * size }}
          className="m-auto shrink-0 border border-[#141414] shadow-2xl bg-[#D1D0CC] select-none"
          role="group"
          aria-label="Campaign map"
        >
          <Ground chart={chart} />
          {operation.regions.map(r => {
            const owner = SIDE_COLOUR[state.control[r.id]], kind = canGo.get(r.id);
            const what = kind === 'attack' ? ', can be attacked' : kind ? ', can be reached' : '';
            return (
              <g key={r.id} data-region={r.id} data-kind={kind} {...press(`${r.name}, held by ${nameOf(state, state.control[r.id])}${what}`, () => onRegion(r.id))}>
                <path d={areas[r.id]} fill={kind ? KIND_COLOUR[kind] : owner} fillOpacity={kind ? 0.28 : from && from !== r.id && !linkBetween(state, from, r.id) ? 0.05 : 0.1} />
                <path className="focus-ring" d={lines[r.id]} fill="none" stroke={owner} strokeWidth={2.5} strokeOpacity={0.75} strokeLinecap="square" />
                {kind && <path d={lines[r.id]} fill="none" stroke="#fff" strokeWidth={5} strokeDasharray="10 8" />}
                {kind && <path d={lines[r.id]} fill="none" stroke={KIND_COLOUR[kind]} strokeWidth={3.5} strokeDasharray="10 8" />}
                {region === r.id && <path d={lines[r.id]} fill="none" stroke="#facc15" strokeWidth={5} strokeLinecap="square" />}
              </g>
            );
          })}
          <g pointerEvents="none">
            {operation.regions.map(r => {
              const { x, y } = chart.towns[r.id], owner = SIDE_COLOUR[state.control[r.id]];
              return (
                <g key={r.id}>
                  <Flag x={x * U + 5} y={y * U + 5} size={22} color={r.depot ? owner : '#fff'} fill={owner} strokeWidth={r.depot ? 2 : 1.5} />
                  <text x={(x + 0.5) * U} y={y * U - 6} textAnchor="middle" fontSize={15} fontWeight={700} fontStyle="italic" fill="#141414"
                    stroke="#f4f3ee" strokeWidth={4} strokeOpacity={0.9} paintOrder="stroke" strokeLinejoin="round" className="font-serif">
                    {r.name}
                  </text>
                  {stars.includes(r.id) && <Star x={(x + 1) * U} y={y * U - 1} size={16} color="#141414" strokeWidth={1.5} fill="#facc15" />}
                </g>
              );
            })}
          </g>
          {operation.regions.flatMap(r => corpsAt(state, r.id).map((c, i) => {
            const places = chart.places[r.id];
            const last = places[places.length - 1], more = i - places.length + 1;
            // Only a defeat can crowd more corps together than there are places. They then stand on top of each other.
            const at = places[i] ?? { x: last.x + more * 0.25, y: last.y + more * 0.25 };
            return (
              <React.Fragment key={c.id}>
                <Counter state={state} corps={c} at={at} selected={picked[0] === c.id} joining={picked.slice(1).includes(c.id)}
                  spent={!busy && c.side === side && c.side === state.side && !state.pending && !c.marches && !c.canForce} onPick={() => onCorps(c)} />
              </React.Fragment>
            );
          }))}
          {attack && [...new Set(attack.from)].map(from => <React.Fragment key={from}><AttackArrow chart={chart} from={from} to={attack.to} side={attack.side} /></React.Fragment>)}
        </svg>
      </div>
      <div className="absolute left-3 bottom-3 flex border border-[#141414] bg-[#E4E3E0]" role="group" aria-label="Size of the map">
        <button onClick={() => setZoom(z => Math.max(0, z - 1))} disabled={!zoom} className="p-2 enabled:hover:bg-[#141414]/10 disabled:opacity-30" title="Smaller map"><ZoomOut size={16} /></button>
        <button onClick={() => setZoom(z => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoom === ZOOMS.length - 1} className="p-2 enabled:hover:bg-[#141414]/10 disabled:opacity-30" title="Larger map"><ZoomIn size={16} /></button>
      </div>
    </div>
  );
};
