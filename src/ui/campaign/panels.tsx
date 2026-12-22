import React, { useMemo, useState } from 'react';
import { canMove, couldJoin, defence, Move, movesOf, Outlook, outlook } from '../../campaign/choices';
import {
  corpsAt, corpsOf, listed, mayGiveWay, menAtStart, menReady, nameOf, possibleSupport, regionOf, RULES, sideName, suppliedRegions, toAct, waysOut,
} from '../../campaign/rules';
import { Campaign, Corps } from '../../campaign/types';
import { Side } from '../../game/types';
import { mainButton, plainButton } from '../Dialog';
import { percent, sideText } from '../theme';
import { UnitIcon } from '../UnitIcon';
import { armyColour, conditionOf, count, shortName } from './names';

const title = 'text-[11px] uppercase tracking-widest opacity-60 font-serif italic';
const small = 'text-[10px]';

const Bar = ({ share }: { share: number }) => (
  <span className="block w-full h-1 bg-[#141414]/15"><span className="block h-full bg-[#141414]" style={{ width: percent(share) }} /></span>
);

/** One line for a corps in a list. */
export const CorpsRow = ({ state, corps, pressed, onClick }: { state: Campaign; corps: Corps; pressed?: boolean; onClick: () => void }) => (
  <button
    onClick={onClick}
    aria-pressed={pressed}
    className={`w-full text-left p-2 border border-l-4 text-xs transition-colors ${pressed ? 'bg-[#141414] text-[#E4E3E0]' : 'bg-white/60 hover:bg-white'}`}
    style={{ borderColor: '#141414', borderLeftColor: armyColour(state.operation, corps.army) }}
  >
    <span className="flex justify-between gap-2"><span className="font-bold">{corps.name}</span><span className="font-mono">{count(menReady(corps))}</span></span>
    <span className="block opacity-70">{corps.at && `${regionOf(state, corps.at).name}. `}{conditionOf(state, corps).join('. ')}</span>
  </button>
);

/** All the player's corps, for when nothing is selected. */
export const Overview = ({ state, side, onPick }: { state: Campaign; side: Side; onPick: (corps: Corps) => void }) => {
  const own = state.corps.filter(c => c.side === side);
  const able = own.filter(c => canMove(state, c));
  const ready = able.filter(c => c.marches), tired = able.filter(c => !c.marches);
  const rest = own.filter(c => c.at && !able.includes(c)), away = own.filter(c => !c.at);
  const list = (heading: string, corps: Corps[]) => corps.length > 0 && (
    <section className="space-y-1.5">
      <h2 className={title}>{heading}</h2>
      {corps.map(c => <React.Fragment key={c.id}><CorpsRow state={state} corps={c} onClick={() => onPick(c)} /></React.Fragment>)}
    </section>
  );
  return (
    <>
      <p className="text-sm">{ready.length ? 'Choose a corps, here or on the map, to give it orders.' : tired.length ? 'Everyone has marched. End the turn, or force a corps to go further.' : 'Nobody can march any more this turn.'}</p>
      {list('Can march', ready)}
      {list('Only by forced march', tired)}
      {list('Cannot march now', rest)}
      {list('Not on the map', away)}
    </>
  );
};

const VERB: Record<Move['kind'], string> = { march: 'March to', force: 'Forced march to', track: 'Take the track to', attack: 'Attack' };

/** A corps, its regiments and where it can go. */
export const CorpsPanel = ({ state, corps, own, onMove }: { state: Campaign; corps: Corps; own: boolean; onMove: (move: Move) => void }) => {
  const moves = own ? movesOf(state, corps) : [];
  return (
    <>
      <section className="p-3 border border-[#141414] bg-white/60 space-y-2">
        <div className="flex justify-between items-start gap-2">
          <div>
            <h2 className="text-lg font-bold leading-tight">{corps.name}</h2>
            <p className="text-xs">{state.operation.armies.find(a => a.id === corps.army)!.name}{corps.at && `, in ${regionOf(state, corps.at).name}`}</p>
          </div>
          <span className="w-4 h-4 shrink-0 border border-[#141414]" style={{ background: armyColour(state.operation, corps.army) }} />
        </div>
        <p className="font-mono text-sm">{count(menReady(corps))} of {count(menAtStart(corps))} men</p>
        <Bar share={menReady(corps) / menAtStart(corps)} />
        <ul className="flex flex-wrap gap-1.5">
          {conditionOf(state, corps).map(n => (
            <li key={n} className={`px-2 py-0.5 border border-[#141414] ${small} font-bold ${n === 'Out of supply' ? 'bg-red-700 text-white' : ''}`}>{n}</li>
          ))}
        </ul>
      </section>
      {moves.length > 0 && (
        <section className="space-y-1.5">
          <h2 className={title}>Orders</h2>
          {moves.map(m => (
            <button key={m.to} onClick={() => onMove(m)} disabled={!!m.refusal} title={m.refusal ?? undefined} data-move={m.to}
              className={`w-full text-left p-2 border border-[#141414] text-xs font-bold bg-white/60 enabled:hover:bg-[#141414] enabled:hover:text-[#E4E3E0] disabled:opacity-60 transition-colors ${m.kind === 'attack' ? 'text-red-700' : ''}`}>
              {VERB[m.kind]} {regionOf(state, m.to).name}
              {m.refusal && <span className="block font-normal text-[#141414]">{m.refusal}</span>}
            </button>
          ))}
        </section>
      )}
      <section>
        <h2 className={`${title} mb-1.5`}>Regiments</h2>
        <ul className="space-y-1">
          {corps.regiments.map(r => (
            <li key={r.id} className={`text-xs ${r.men ? '' : 'opacity-50'}`}>
              <span className="flex items-center gap-2">
                <UnitIcon type={r.type} scale={0.6} />
                <span className="flex-1 truncate">{r.name}</span>
                <span className="font-mono">{r.men ? count(r.men) : 'destroyed'}</span>
              </span>
              <Bar share={r.men / r.full} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
};

/** A region and who is in it. */
export const RegionPanel = ({ state, region, onPick }: { state: Campaign; region: string; onPick: (corps: Corps) => void }) => {
  const { name, depot, ground } = regionOf(state, region), { operation } = state;
  const holder = state.control[region], here = corpsAt(state, region);
  const due = state.corps.filter(c => c.arrives?.at[0] === region);
  const stake = ([1, 2] as const).filter(s => operation.sides[s].goal === region).map(s => `${sideName(state, s)} win at once if they hold it with supplies until their next turn.`);
  if (operation.foothold === region) stake.push(`${sideName(state, operation.firstSide)} win a minor victory if they hold it at the end.`);
  return (
    <>
      <section className="p-3 border border-[#141414] bg-white/60 space-y-1 text-xs">
        <h2 className="text-lg font-bold leading-tight">{name}</h2>
        <p>Held by <span className={`font-bold ${sideText(holder)}`}>{nameOf(state, holder)}</span>{!suppliedRegions(state, holder).has(region) && ', out of supply'}.</p>
        {depot && <p>Supplies for {nameOf(state, depot)} come in here.</p>}
        {stake.map(s => <p key={s} className="font-bold">{s}</p>)}
        <p>A battle here is about the {ground.objective}. {ground.river ? 'A river crosses the field.' : 'There is no river on the field.'}</p>
      </section>
      {here.length > 0 && (
        <section className="space-y-1.5">
          <h2 className={title}>In {name}</h2>
          {here.map(c => <React.Fragment key={c.id}><CorpsRow state={state} corps={c} onClick={() => onPick(c)} /></React.Fragment>)}
        </section>
      )}
      {due.length > 0 && <p className="text-xs">Expected here: {listed(due.map(c => `${c.name} on ${operation.turns[c.arrives!.turn - 1]}`))}.</p>}
    </>
  );
};

const chances = (share: number) => (share <= 0.05 ? 'almost none' : share >= 0.95 ? 'almost certain' : `about ${Math.round(share * 20) * 5}%`);

/** A march with a price, or an attack, before it is ordered. */
export const PlanPanel = ({ state, plan, onJoin, onOrder, onCancel }: {
  state: Campaign;
  plan: { move: Move; ids: string[] };
  onJoin: (corps: Corps) => void;
  onOrder: (text: string) => void;
  onCancel: () => void;
}) => {
  const { move: { to, kind }, ids } = plan;
  const name = regionOf(state, to).name, lead = corpsOf(state, ids[0]);
  const joiners = kind === 'attack' ? couldJoin(state, to, ids) : [];
  const view = useMemo((): Outlook | string | null => (kind === 'attack' ? outlook(state, to, ids) : null), [state, kind, to, ids]);
  const enemies = corpsAt(state, to).filter(c => c.side !== lead.side);
  const order = kind === 'attack' ? `attack ${to} ${ids.join(' ')}` : `${kind === 'force' ? 'force' : 'march'} ${lead.id} ${to}`;
  return (
    <>
      <section className="p-3 border-2 border-[#141414] bg-white/60 space-y-2 text-xs leading-relaxed" data-testid="plan">
        <h2 className="text-lg font-bold leading-tight">{VERB[kind]} {name}</h2>
        {kind === 'force' && <p>{lead.name} goes one region further now. {percent(RULES.forcedMarch)} of its men fall behind, and it cannot march or help anyone in its next turn.</p>}
        {kind === 'track' && <p>{lead.name} gets half way this turn. Order the same march again next turn, and it arrives.</p>}
        {kind === 'attack' && (
          <>
            <p>Held by {listed(enemies.map(c => `${c.name} (${count(menReady(c))} men)`))}.</p>
            <p>You attack with {count(ids.reduce((sum, id) => sum + menReady(corpsOf(state, id)), 0))} men.</p>
          </>
        )}
        {typeof view === 'string' && <p className="font-bold text-red-700">{view}</p>}
        {view && typeof view === 'object' && (
          <div className="border-t border-[#141414]/20 pt-2 space-y-1">
            <p>Your chance if they fight alone: <strong>{chances(view.alone)}</strong></p>
            {view.helped !== null && <p>If {listed(view.helpers.map(shortName))} {view.helpers.length > 1 ? 'come' : 'comes'} to help: <strong>{chances(view.helped)}</strong></p>}
            <p>{view.canFallBack ? 'They can also fall back without a fight.' : 'They cannot fall back.'} These are rough estimates.</p>
          </div>
        )}
      </section>
      {kind === 'attack' && (ids.length > 1 || joiners.length > 0) && (
        <section className="space-y-1.5">
          <h2 className={title}>Who attacks</h2>
          {[...ids.map(id => corpsOf(state, id)), ...joiners].map(c => (
            <React.Fragment key={c.id}><CorpsRow state={state} corps={c} pressed={ids.includes(c.id)} onClick={() => onJoin(c)} /></React.Fragment>
          ))}
          {ids.some(id => corpsOf(state, id).at !== lead.at) && <p className="text-xs">{lead.name} leads. Corps that do not start from {regionOf(state, lead.at!).name} arrive on battle turn {RULES.supportArrives}.</p>}
        </section>
      )}
      <div className="flex gap-2">
        <button onClick={() => onOrder(order)} disabled={typeof view === 'string'} className={`${mainButton} flex-1 py-3 text-xs`}>{kind === 'attack' ? 'Attack' : 'March'}</button>
        <button onClick={onCancel} className={`${plainButton} px-4 py-3 text-xs`}>Cancel</button>
      </div>
    </>
  );
};

/** The player is attacked and has to answer. */
export const AttackedPanel = ({ state, onOrder }: { state: Campaign; onOrder: (text: string) => void }) => {
  const pending = state.pending as Extract<Campaign['pending'], { kind: 'attack' }>;
  const [helpers, setHelpers] = useState<string[]>([]);
  const side = toAct(state), name = regionOf(state, pending.region).name;
  const mine = corpsAt(state, pending.region, side), help = possibleSupport(state);
  const chance = useMemo(() => defence(state, helpers), [state, helpers]);
  const ways = waysOut(state, pending.region, side);
  const sum = (corps: Corps[]) => count(corps.reduce((n, c) => n + menReady(c), 0));
  const enemies = pending.attackers.map(a => corpsOf(state, a.corps));
  return (
    <>
      <section className="p-3 border-2 border-red-700 bg-white/60 space-y-2 text-xs leading-relaxed" data-testid="question">
        <h2 className="text-lg font-bold leading-tight">You are attacked at {name}</h2>
        <p>{listed(enemies.map(c => c.name))} {enemies.length > 1 ? 'attack' : 'attacks'} with {sum(enemies)} men. There you have {listed(mine.map(c => c.name))} with {sum(mine)}.</p>
        {typeof chance === 'string'
          ? <p className="font-bold text-red-700">{chance}</p>
          : <p>Your chance to hold: <strong>{chances(1 - chance)}</strong>. This is a rough estimate.</p>}
      </section>
      {help.length > 0 && (
        <section className="space-y-1.5">
          <h2 className={title}>Call for help</h2>
          {help.map(c => (
            <React.Fragment key={c.id}>
              <CorpsRow state={state} corps={c} pressed={helpers.includes(c.id)} onClick={() => setHelpers(h => (h.includes(c.id) ? h.filter(id => id !== c.id) : [...h, c.id]))} />
            </React.Fragment>
          ))}
          <p className="text-xs">They arrive on battle turn {RULES.supportArrives}, go back afterwards, and cannot march in their next turn.</p>
        </section>
      )}
      <button onClick={() => onOrder(['stand', ...helpers].join(' '))} disabled={typeof chance === 'string'} className={`${mainButton} w-full py-3 text-xs`}>
        {helpers.length ? `Stand, with help from ${listed(helpers.map(id => shortName(corpsOf(state, id))))}` : 'Stand and fight'}
      </button>
      <section className="space-y-1.5">
        <h2 className={title}>Or fall back without a fight</h2>
        {!mayGiveWay(state, pending.region, side)
          ? <p className="text-xs">You have already fallen back this turn. Now you have to stand.</p>
          : !ways.length ? <p className="text-xs">You are surrounded and cannot fall back.</p>
          : (
            <>
              {ways.map(r => <button key={r} onClick={() => onOrder(`yield ${r}`)} data-yield={r} className={`${plainButton} w-full py-2 text-xs`}>Fall back to {regionOf(state, r).name}</button>)}
              <p className="text-xs">You lose {name}, and {percent(RULES.givingWay)} of the men fall behind.</p>
            </>
          )}
      </section>
    </>
  );
};

/** Beaten corps have to go somewhere. */
export const RetreatPanel = ({ state, onOrder }: { state: Campaign; onOrder: (text: string) => void }) => {
  const pending = state.pending as Extract<Campaign['pending'], { kind: 'retreat' }>;
  const supplied = suppliedRegions(state, pending.side);
  return (
    <section className="p-3 border-2 border-red-700 bg-white/60 space-y-2 text-xs leading-relaxed" data-testid="question">
      <h2 className="text-lg font-bold leading-tight">Where do they retreat to?</h2>
      <p>{listed(pending.corps.map(id => corpsOf(state, id).name))} {pending.corps.length > 1 ? 'have' : 'has'} lost the battle and must leave.</p>
      {pending.options.map(r => (
        <button key={r} onClick={() => onOrder(`retreat ${r}`)} data-retreat={r} className={`${plainButton} w-full py-2 text-xs`}>
          {regionOf(state, r).name}{!supplied.has(r) && ' (out of supply)'}
        </button>
      ))}
    </section>
  );
};
