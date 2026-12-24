import { ReactNode } from 'react';
import { Download, Eye, Film, LogOut, Repeat, Shuffle, Trophy } from 'lucide-react';
import { BattleResult, sideStats } from '../game/battle';
import { DOCTRINES, NATIONS, commanderOf, doctrineOf, nationOf } from '../game/engine';
import { CONTROLLER_NAMES, MatchSettings, SIDES } from '../game/match';
import { ProviderIcon } from './ProviderIcon';
import { CommanderPortrait } from './CommanderPortrait';
import { BattleRecord, armyOf, generalInfo, sameGround } from '../game/history';
import { Ending, GameState, Nation, Regiment, Side, Tile } from '../game/types';
import { ARMY_COLOR, StrengthChart } from './StrengthChart';

const fmt = (n: number) => n.toLocaleString('en-US');

/** How a side won, after its name. */
const REASON_TEXT: Record<Ending, string> = {
  command_center: 'took the enemy Command Center',
  held: 'held the ground long enough',
  destroyed: 'destroyed the enemy army',
  broke: 'broke the enemy army',
  withdrew: 'saw the enemy withdraw',
  time: 'was ahead when time ran out',
};
export const describeEnd = ({ winner, reason, turns }: Pick<BattleRecord, 'winner' | 'reason' | 'turns'>) =>
  winner === 'draw' ? `nothing to choose after turn ${turns}` : `${REASON_TEXT[reason]}, turn ${turns}`;

/** A short line key in an army's colour, so identity never rests on colour alone. */
const Key = ({ nation }: { nation: Nation }) => (
  <svg width="14" height="4" aria-hidden className="shrink-0">
    <line x1="1" y1="2" x2="13" y2="2" stroke={ARMY_COLOR[nation]} strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

/** Live losses for the sidebar: regiments and men each army has standing and has lost. */
export function CasualtyPanel({ state }: { state: GameState }) {
  return (
    <table className="w-full text-[10px] font-mono tabular-nums">
      <thead>
        <tr className="text-[9px] uppercase text-[#141414]/50">
          <th className="text-left font-normal pb-1">Army</th>
          <th className="text-right font-normal pb-1">Regiments</th>
          <th className="text-right font-normal pb-1">Men</th>
        </tr>
      </thead>
      <tbody>
        {[1, 2].map(p => {
          const s = sideStats(state, p);
          const nation = nationOf(state, p);
          return (
            <tr key={p} className="border-t border-[#141414]/10 align-top">
              <td className="py-1.5">
                <span className="flex items-center gap-1.5 uppercase font-bold"><Key nation={nation} />{NATIONS[nation].adjective}</span>
              </td>
              <td className="py-1.5 text-right">
                <span className="font-bold">{s.regiments}</span>
                <span className="block text-[9px] text-[#141414]/55">{s.lostRegiments ? `${s.lostRegiments} lost` : 'none lost'}</span>
              </td>
              <td className="py-1.5 text-right">
                <span className="font-bold">{fmt(s.men)}</span>
                <span className="block text-[9px] text-[#141414]/55">{s.lostMen ? `${fmt(s.lostMen)} lost` : 'none lost'}</span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const TERRAIN_FILL: Record<Tile['terrain'], string> = {
  grass: '#8BC34A', forest: '#558B2F', mountain: '#33691E', river: '#0288D1', buildings: '#795548',
  road: '#9E9E9E', command_center: '#F5F5F5', supply_node: '#FFD54F', capture_point: '#f4b4b4',
};

/** A thumbnail of a battlefield with each army's starting regiments, for picking a map code. */
export function MapPreview({ map, regiments, nations, size = 140 }: {
  map: Tile[][];
  regiments: Regiment[];
  nations: { [player: number]: Nation };
  size?: number;
}) {
  const n = map.length;
  return (
    <svg viewBox={`0 0 ${n} ${n}`} width={size} height={size} className="block border border-[#141414]" role="img" aria-label="Map preview: Player 1 starts in the south, Player 2 in the north">
      {map.flat().map(t => (
        <rect key={`${t.x}-${t.y}`} x={t.x} y={t.y} width="1.02" height="1.02" fill={TERRAIN_FILL[t.terrain]} />
      ))}
      {map.flat().filter(t => t.terrain === 'command_center').map(t => (
        <rect key={`cc${t.x}-${t.y}`} x={t.x + 0.1} y={t.y + 0.1} width="0.8" height="0.8" fill="none" stroke={ARMY_COLOR[nations[t.owner ?? 1]]} strokeWidth="0.2" />
      ))}
      {regiments.map(r => (
        <rect key={r.id} x={r.x + 0.2} y={r.y + 0.2} width="0.6" height="0.6" fill={ARMY_COLOR[nations[r.owner]]} stroke="#fff" strokeWidth="0.1" />
      ))}
    </svg>
  );
}

const Stat = ({ value, note }: { value: string; note?: string }) => (
  <>
    <span className="font-bold text-[#141414]">{value}</span>
    {note && <span className="text-[#141414]/55"> {note}</span>}
  </>
);

const button = 'px-4 py-2.5 border border-[#141414] text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 hover:bg-[#141414] hover:text-[#E4E3E0]';

/** The end-of-battle report: who won and how, each side's account, strength over time, and earlier battles on this ground. */
export function BattleReport({ state, result, match, side, battleId, history, onRematch, onExport, onViewField, onLeave, leaveLabel, onOpenRecords, onWatch }: {
  state: GameState;
  result: BattleResult;
  /** Who commanded the two sides at the end. */
  match: MatchSettings;
  /** The side of the one person who has won or lost here, or null if there are two people or none. */
  side: Side | null;
  battleId: string;
  /** Earlier battles. Left out where a battle is not one of many on the same ground. */
  history?: BattleRecord[];
  /** Left out where a battle counts and cannot be fought again. */
  onRematch?: (swapSides: boolean) => void;
  onExport: () => void;
  onViewField: () => void;
  onLeave: () => void;
  leaveLabel: string;
  onOpenRecords?: () => void;
  /** Shows the battle move by move. Only for a battle that was auto-resolved. */
  onWatch?: () => void;
}) {
  const { winner } = result;
  const { terms } = state;
  const sides = SIDES.map(p => ({
    player: p, nation: nationOf(state, p), name: terms.armies[p].name, commander: commanderOf(state, p), who: generalInfo(match, p),
    army: state.doctrines && DOCTRINES[doctrineOf(state, p)].name, s: sideStats(state, p),
  }));
  const won = winner === 'draw' ? null : sides[winner - 1];
  const here = { scenario: state.mapCode ? undefined : terms.id, seed: state.mapCode ?? '' };
  const onThisMap = history?.filter(b => sameGround(b, here)).slice(0, 8) ?? [];
  const ground = state.mapCode ? `map ${state.mapCode}` : `the field of ${terms.title}`;

  type Cell = (sd: (typeof sides)[number]) => ReactNode;
  const supply = terms.economy === 'supply';
  const rows: { label: string; cell: Cell }[] = [
    { label: 'Regiments standing', cell: ({ s }) => <Stat value={fmt(s.regiments)} note={`of ${s.startRegiments + s.raised}`} /> },
    { label: 'Regiments lost', cell: ({ s }) => <Stat value={fmt(s.lostRegiments)} /> },
    { label: 'Men standing', cell: ({ s }) => <Stat value={fmt(s.men)} note={`of ${fmt(s.startMen + s.raisedMen)}`} /> },
    { label: 'Men lost', cell: ({ s }) => <Stat value={fmt(s.lostMen)} note={s.startMen + s.raisedMen ? `(${Math.round((s.lostMen / (s.startMen + s.raisedMen)) * 100)}%)` : undefined} /> },
    ...(supply ? [{ label: 'Reinforcements raised', cell: (({ s }) => <Stat value={fmt(s.raised)} note={s.raised ? `for ${fmt(s.supplySpent)} supply` : undefined} />) as Cell }] : []),
    { label: 'Attacks', cell: ({ s }) => <Stat value={fmt(s.attacks)} note={s.charges ? `(${s.charges} bayonet charge${s.charges === 1 ? '' : 's'})` : undefined} /> },
    ...(supply ? [{ label: 'Supply earned', cell: (({ s }) => <Stat value={fmt(s.supplyEarned)} />) as Cell }] : []),
    { label: `Turns holding ${terms.objectives.length === 1 ? `the ${terms.objectives[0].name}` : 'every objective'}`, cell: ({ s }) => <Stat value={fmt(s.capturePointTurns)} /> },
    ...(terms.attacker === null && terms.turnLimit !== null ? [{ label: 'Points for ground held', cell: (({ player }) => <Stat value={fmt(state.groundHeld[player])} />) as Cell }] : []),
    { label: 'Orders rejected', cell: ({ s }) => <Stat value={fmt(s.ordersRejected)} /> },
  ];

  return (
    <div className="fixed inset-0 z-[95] overflow-y-auto bg-[#141414]/85 backdrop-blur-sm p-2 sm:p-8">
      <div className="max-w-3xl mx-auto bg-[#E4E3E0] border-2 border-[#141414] shadow-2xl">
        <header className="p-4 sm:p-6 border-b border-[#141414]">
          <p className="text-[10px] uppercase tracking-[0.25em] font-mono text-[#141414]/60">
            Battle report · {CONTROLLER_NAMES[match[1].controller]} vs {CONTROLLER_NAMES[match[2].controller]} · {state.mapCode ? <>Map <span className="font-bold text-[#141414]">{state.mapCode}</span></> : terms.title}
          </p>
          <h2 className="mt-2 text-3xl sm:text-4xl font-serif italic font-bold tracking-tight">
            {won && side !== null && `${winner === side ? 'Victory' : 'Defeat'}. `}{won ? `${won.name} carry the field` : 'Neither army carries the field'}
          </h2>
          <p className="mt-2 text-sm">
            {result.reason} {won && <>The battle ended on turn {state.turn}, with <span className="font-bold">{won.commander}</span> (Player {winner}, {won.who.label}) the victor.</>}
            {onWatch && ' Two computer generals fought it out.'}
          </p>
        </header>

        <section className="p-4 sm:p-6 border-b border-[#141414]/20">
          <table className="w-full text-xs">
            <thead>
              <tr>
                <th className="w-1/3 sm:w-2/5" />
                {sides.map(sd => (
                  <th key={sd.player} className="text-left font-normal pb-3 pl-3 align-bottom">
                    <span className="flex items-center gap-1.5 text-sm font-bold uppercase">
                      <Key nation={sd.nation} /> {sd.name.replace(/^The /, '')}
                      {sd.player === winner && <span className="ml-1 px-1.5 py-0.5 text-[9px] tracking-widest bg-[#141414] text-[#E4E3E0]">Victor</span>}
                    </span>
                    <span className="flex items-center gap-2 mt-1">
                      <CommanderPortrait name={sd.commander} nation={sd.nation} size={30} />
                      <span className="font-serif italic text-base leading-tight">{sd.commander}</span>
                    </span>
                    {sd.army && <span className="block text-[10px] font-mono uppercase text-[#141414]/80 mt-0.5">{sd.army}</span>}
                    <span className="flex items-center gap-1 text-[10px] font-mono uppercase text-[#141414]/60 mt-0.5">
                      <ProviderIcon provider={sd.who.provider} model={sd.who.model} size={11} />
                      Player {sd.player} · {sd.who.label}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {rows.map(r => (
                <tr key={r.label} className="border-t border-[#141414]/10">
                  <td className="py-1.5 text-[10px] uppercase text-[#141414]/60">{r.label}</td>
                  {sides.map(sd => <td key={sd.player} className="py-1.5 pl-3">{r.cell(sd)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="p-4 sm:p-6 border-b border-[#141414]/20 bg-white">
          <h3 className="text-[11px] uppercase tracking-widest font-serif italic text-[#141414]/60 mb-3">Men under arms, turn by turn</h3>
          <StrengthChart state={state} />
        </section>

        {history && <section className="p-4 sm:p-6 border-b border-[#141414]/20">
          <h3 className="text-[11px] uppercase tracking-widest font-serif italic text-[#141414]/60 mb-3">Battles on {ground}</h3>
          {onThisMap.length > 1 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-[10px] font-mono tabular-nums">
                <thead className="text-[#141414]/55 uppercase">
                  <tr>
                    <th className="text-left font-normal pb-1">Ended</th>
                    <th className="text-left font-normal pb-1">Player 1</th>
                    <th className="text-left font-normal pb-1">Player 2</th>
                    <th className="text-left font-normal pb-1">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {onThisMap.map(b => (
                    <tr key={b.battleId} className={b.battleId === battleId ? 'border-t border-[#141414]/10 bg-white/70' : 'border-t border-[#141414]/10'}>
                      <td className="py-1.5 pr-2 whitespace-nowrap">{new Date(b.endedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                      {[1, 2].map(p => (
                        <td key={p} className="py-1.5 pr-2">
                          <span className="flex items-center gap-1.5 font-bold uppercase"><Key nation={b.sides[p].nation} />{NATIONS[b.sides[p].nation].adjective}{armyOf(b, p) && <span className="font-normal text-[#141414]/60">· {armyOf(b, p)}</span>}</span>
                          <span className="block text-[#141414]/60">{b.sides[p].commander ? `${b.sides[p].commander} · ` : ''}{b.sides[p].general} · lost {fmt(b.sides[p].lostMen)} men</span>
                        </td>
                      ))}
                      <td className="py-1.5">
                        <span className="font-bold">{b.winner === 'draw' ? 'Draw' : `${NATIONS[b.sides[b.winner].nation].adjective} won`}</span>
                        <span className="block text-[#141414]/60">{describeEnd(b)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-[#141414]/70">
              {onThisMap.length ? 'The first battle recorded on this ground.' : 'This battle is not recorded: nobody commanded one side from start to finish.'} Rematch with sides swapped to see how each general fares on the other side.
            </p>
          )}
        </section>}

        <footer className="p-4 sm:p-6 flex flex-wrap gap-2">
          {!onRematch && <button onClick={onLeave} className={`${button} bg-[#141414] text-[#E4E3E0]`}><LogOut size={14} /> {leaveLabel}</button>}
          {onWatch && <button onClick={onWatch} className={button} title="See the battle move by move"><Film size={14} /> Watch it</button>}
          {onRematch && (
            <>
              <button onClick={() => onRematch(true)} className={`${button} bg-[#141414] text-[#E4E3E0]`} title="The same ground; each general takes the other's place">
                <Shuffle size={14} /> Rematch, swap sides
              </button>
              <button onClick={() => onRematch(false)} className={button} title="The same ground, the same sides"><Repeat size={14} /> Rematch</button>
            </>
          )}
          <button onClick={onExport} className={button} title="Download this report, the turn-by-turn strength and the generals' dispatches as JSON"><Download size={14} /> Export report</button>
          <button onClick={onViewField} className={button}><Eye size={14} /> View battlefield</button>
          {onOpenRecords && <button onClick={onOpenRecords} className={button}><Trophy size={14} /> Leaderboard</button>}
          {onRematch && <button onClick={onLeave} className={`${button} ml-auto`}><LogOut size={14} /> {leaveLabel}</button>}
        </footer>
      </div>
    </div>
  );
}
