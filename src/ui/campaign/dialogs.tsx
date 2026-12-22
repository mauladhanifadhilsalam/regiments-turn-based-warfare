import React, { useMemo, useState } from 'react';
import { corpsOf, menReady, nameOf, other, pendingBattle, regionOf, RULES, sideName, turnName } from '../../campaign/rules';
import { deleteSave, readSave, Save, Slot, SLOTS, writeSave } from '../../campaign/saves';
import { Session } from '../../campaign/play';
import { Campaign, Participant } from '../../campaign/types';
import { SIDES } from '../../game/match';
import { Side } from '../../game/types';
import { Dialog, mainButton, plainButton } from '../Dialog';
import { OddsPanel } from '../OddsPanel';
import { percent, sideText } from '../theme';
import { count } from './names';

const heading = 'text-3xl font-bold font-serif italic tracking-tight';

/** What it is about and how it is played, for someone who has never seen it. */
export const CampaignBriefing = ({ state, side, begin, onClose }: { state: Campaign; side: Side; begin: boolean; onClose: () => void }) => {
  const { operation } = state;
  const rules: [string, string][] = [
    ['March', 'Click one of your corps, then a region with a dashed edge. Infantry marches one region in a turn, cavalry two. A dashed line on the map is a track: it takes two turns.'],
    ['Attack', 'March into a region that the enemy holds. Corps of the same army that stand next to it can attack together, and should.'],
    ['When you are attacked', `Stand and fight, call in corps from next door, or fall back. Falling back costs no battle, but ${percent(RULES.givingWay)} of the men fall behind.`],
    ['Fight', 'Command each battle yourself on the battlefield, or let two computer generals fight it for you.'],
    ['Supply', `A corps needs a road through your own regions back to a depot. Without one, ${percent(RULES.noSupply)} of its men drift away every turn.`],
    ['Losses', `An army that has lost ${percent(RULES.armyBreak)} of its men for good breaks and leaves the campaign.`],
  ];
  return (
    <Dialog label="Briefing" onClose={onClose} wide>
      <div className="border-b border-[#141414] pb-4">
        <h2 className={heading}>{operation.title}</h2>
        <p className="mt-2 text-sm leading-relaxed">{operation.situation}</p>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        {[side, other(side)].map(s => (
          <section key={s} className="p-4 border border-[#141414]/30 bg-white/60 text-xs leading-relaxed">
            <h3 className={`text-lg font-bold ${sideText(s)}`}>{s === side ? `You command ${nameOf(state, s)}` : sideName(state, s)}</h3>
            <p className="mt-1">{operation.sides[s].task}</p>
          </section>
        ))}
      </div>
      <section>
        <h3 className="font-bold text-sm mb-2">How it is played</h3>
        <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-xs leading-relaxed">
          {rules.map(([term, text]) => <div key={term}><dt className="font-bold">{term}</dt><dd>{text}</dd></div>)}
        </dl>
        <p className="mt-3 text-xs">There are {operation.turns.length} turns. {sideName(state, operation.firstSide)} move first in each. A star on the map marks a place that can decide the operation. The game saves itself after every order.</p>
      </section>
      <button autoFocus onClick={onClose} className={`${mainButton} p-4`}>{begin ? 'Begin' : 'Back to the map'}</button>
    </Dialog>
  );
};

/** The battle that has to be fought now, and the ways to do that. */
export const BattlePrompt = ({ state, side, onFight, onWatch, onResolve }: {
  state: Campaign; side: Side; onFight: () => void; onWatch: () => void; onResolve: () => void;
}) => {
  const pending = state.pending as Extract<Campaign['pending'], { kind: 'battle' }>;
  const battle = useMemo(() => pendingBattle(state), [state]);
  const row = (who: Participant[], s: Side) => (
    <section className="p-4 border border-[#141414]/30 bg-white/60 text-xs leading-relaxed">
      <h3 className={`text-base font-bold ${sideText(s)}`}>{sideName(state, s)} {s === pending.attacker ? 'attack' : 'defend'}{s === side && ' (you)'}</h3>
      <ul className="mt-1">
        {who.map(p => (
          <li key={p.corps} className="flex justify-between gap-3">
            <span>{corpsOf(state, p.corps).name}{p.from !== who[0].from && <span className="opacity-60">, from {regionOf(state, p.from).name}, arrives later</span>}</span>
            <span className="font-mono">{count(menReady(corpsOf(state, p.corps)))}</span>
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <Dialog label="Battle" wide>
      <div className="border-b border-[#141414] pb-4">
        <h2 className={heading}>The battle of {regionOf(state, pending.region).name}</h2>
        <p className="mt-2 text-sm">
          {sideName(state, pending.attacker)} have {RULES.battleTurns} battle turns to take the {regionOf(state, pending.region).ground.objective} or to break the enemy. Both sides stand, so it has to be fought.
        </p>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        {row(pending.attackers, pending.attacker)}
        {row(pending.defenders, other(pending.attacker))}
      </div>
      <OddsPanel state={battle} />
      <div className="flex flex-wrap gap-3">
        <button autoFocus onClick={onFight} className={`${mainButton} flex-1 basis-60 p-4`}>Command it yourself</button>
        <button onClick={onResolve} title="Two computer generals fight it by the same rules, and you see the result" className={`${plainButton} px-6 py-4`}>Auto-resolve</button>
        <button onClick={onWatch} title="The same battle as auto-resolve, shown move by move" className={`${plainButton} px-6 py-4`}>Watch it</button>
      </div>
    </Dialog>
  );
};

/** How a battle ended and what it means for the operation. */
export const BattleReport = ({ state, side, index, onClose }: { state: Campaign; side: Side; index: number; onClose: () => void }) => {
  const battle = state.battles[index];
  const place = regionOf(state, battle.region).name;
  // The battle itself is told in the table. What follows it is told in the dispatches.
  const told = state.dispatches.map((d, i) => ({ d, i })).filter(({ d }) => d.startsWith(`Battle of ${place}:`)).pop();
  const since = told ? state.dispatches.slice(told.i + 1) : [];
  return (
    <Dialog label="Battle report" onClose={onClose}>
      <div className="border-b border-[#141414] pb-4">
        <p className="text-xs">The battle of {place}</p>
        <h2 className={heading}>{battle.winner === side ? 'Victory' : 'Defeat'}</h2>
        <p className="mt-2 text-sm">{battle.reason}</p>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs opacity-60 border-b border-[#141414]/30">
            <th className="text-left font-normal py-1">Side</th><th className="text-right font-normal">Men</th><th className="text-right font-normal">Lost</th><th className="text-right font-normal">Captured</th>
          </tr>
        </thead>
        <tbody>
          {SIDES.map(s => (
            <tr key={s} className="border-b border-[#141414]/15">
              <th className={`text-left py-1.5 ${sideText(s)}`}>{sideName(state, s)}</th>
              <td className="text-right font-mono">{count(battle.men[s])}</td>
              <td className="text-right font-mono">{count(battle.lost[s])} ({percent(battle.lost[s] / battle.men[s])})</td>
              <td className="text-right font-mono">{s === battle.winner ? 0 : count(battle.prisoners)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs leading-relaxed">
        {percent(RULES.recovered.winner)} of the winner's losses and {percent(RULES.recovered.loser)} of the loser's will find their way back to their regiments as stragglers. The rest are gone for good.
      </p>
      {since.length > 0 && <ul className="text-sm space-y-1">{since.map((d, i) => <li key={i}>{d}</li>)}</ul>}
      <button autoFocus onClick={onClose} className={`${mainButton} p-4`}>Back to the campaign</button>
    </Dialog>
  );
};

/** The end of the operation. */
export const OperationEnd = ({ state, side, onMap, onAgain, onMenu }: {
  state: Campaign; side: Side; onMap: () => void; onAgain: () => void; onMenu: () => void;
}) => {
  const { winner, level, reason } = state.result!;
  return (
    <Dialog label="The end of the operation" onClose={onMap} wide>
      <div className="border-b border-[#141414] pb-4">
        <p className="text-xs">{state.operation.title}, {turnName(state)}</p>
        <h2 className="text-5xl font-bold font-serif italic tracking-tight">{level === 'decisive' ? 'Decisive' : 'Minor'} {winner === side ? 'victory' : 'defeat'}</h2>
        <p className="mt-2 text-sm">{reason}</p>
      </div>
      {state.battles.length ? (
        <table className="w-full text-xs">
          <thead>
            <tr className="opacity-60 border-b border-[#141414]/30">
              <th className="text-left font-normal py-1">Battle</th><th className="text-left font-normal">Won by</th>
              {SIDES.map(s => <th key={s} className="text-right font-normal">Lost by {nameOf(state, s)}</th>)}
            </tr>
          </thead>
          <tbody>
            {state.battles.map((b, i) => (
              <tr key={i} className="border-b border-[#141414]/15">
                <th className="text-left py-1.5">{regionOf(state, b.region).name}, {state.operation.turns[b.turn - 1]}</th>
                <td className={sideText(b.winner)}>{nameOf(state, b.winner)}</td>
                {SIDES.map(s => <td key={s} className="text-right font-mono">{count(b.lost[s] + (s === b.winner ? 0 : b.prisoners))} of {count(b.men[s])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="text-sm">Not one battle was fought.</p>}
      <div className="flex flex-wrap gap-3">
        <button autoFocus onClick={onAgain} className={`${mainButton} flex-1 p-4`}>Play again</button>
        <button onClick={onMap} className={`${plainButton} px-6 py-4`}>Look at the map</button>
        <button onClick={onMenu} className={`${plainButton} px-6 py-4`}>Main menu</button>
      </div>
    </Dialog>
  );
};

const describeSave = ({ session: { campaign, side, battle }, savedAt }: Save) => {
  const what = campaign.result ? 'finished' : battle ? `${turnName(campaign)}, in the middle of a battle` : turnName(campaign);
  return `${sideName(campaign, side)}, ${what}. Saved ${new Date(savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}.`;
};

/** Saves and loads operations. Without a `session` there is nothing to save. */
export const SavesDialog = ({ session, onLoad, onClose }: { session?: Session; onLoad: (session: Session) => void; onClose: () => void }) => {
  const [saves, setSaves] = useState(() => Object.fromEntries(SLOTS.map(s => [s, readSave(localStorage, s)])) as { [slot in Slot]: Save | null });
  /** What the player has to say yes to, because it cannot be undone. */
  const [sure, setSure] = useState<{ slot: Slot; act: 'save' | 'delete' | 'load' } | null>(null);
  const [failed, setFailed] = useState(false);
  const refresh = (slot: Slot) => setSaves(all => ({ ...all, [slot]: readSave(localStorage, slot) }));

  const run = (slot: Slot, act: 'save' | 'delete' | 'load') => {
    setSure(null);
    if (act === 'load') return onLoad(saves[slot]!.session);
    if (act === 'save') setFailed(!writeSave(localStorage, slot, session!, Date.now()));
    else deleteSave(localStorage, slot);
    refresh(slot);
  };
  // The operation on the screen is in "auto" already, and loading another one writes over it.
  const asks = (slot: Slot, act: 'save' | 'delete' | 'load') =>
    act === 'delete' || (act === 'save' && !!saves[slot]) || (act === 'load' && slot !== 'auto' && (session ? !session.campaign.result : !!saves.auto && !saves.auto.session.campaign.result));
  const ask = (slot: Slot, act: 'save' | 'delete' | 'load') => (asks(slot, act) ? setSure({ slot, act }) : run(slot, act));
  const warnings = { save: 'This replaces what is saved here.', delete: 'This deletes the save.', load: 'The operation in progress will be lost, unless you have saved it in a place of its own.' };
  const button = `${plainButton} px-3 py-2 text-[10px]`;

  return (
    <Dialog label="Saved operations" onClose={onClose} wide>
      <div className="border-b border-[#141414] pb-4">
        <h2 className={heading}>Saved operations</h2>
        <p className="mt-2 text-xs">They are kept in this browser only.</p>
      </div>
      {failed && <p className="text-sm font-bold text-red-700">Your browser did not let the game save. Its storage may be full or switched off.</p>}
      <ul className="space-y-3">
        {SLOTS.map(slot => {
          const save = saves[slot];
          const question = sure?.slot === slot ? sure.act : null;
          return (
            <li key={slot} className="p-3 border border-[#141414]/30 bg-white/60 flex flex-wrap items-center gap-3 text-xs" data-slot={slot}>
              <div className="flex-1 basis-60">
                <p className="font-bold">{slot === 'auto' ? 'Saved by the game after every order' : `Place ${slot}`}</p>
                <p>{question ? warnings[question] : save ? describeSave(save) : 'Empty'}</p>
              </div>
              {question ? (
                <>
                  <button onClick={() => run(slot, question)} className={`${mainButton} px-3 py-2 text-[10px]`}>{question}</button>
                  <button onClick={() => setSure(null)} className={button}>Cancel</button>
                </>
              ) : (
                <>
                  {session && slot !== 'auto' && <button onClick={() => ask(slot, 'save')} className={button}>Save here</button>}
                  {save && !(session && slot === 'auto') && <button onClick={() => ask(slot, 'load')} className={button}>Load</button>}
                  {save && slot !== 'auto' && <button onClick={() => ask(slot, 'delete')} className={button}>Delete</button>}
                </>
              )}
            </li>
          );
        })}
      </ul>
      <button autoFocus onClick={onClose} className={`${mainButton} p-4`}>{session ? 'Back to the map' : 'Back'}</button>
    </Dialog>
  );
};

/** One question with a yes and a no. */
export const Confirm = ({ title, text, yes, onYes, onNo }: { title: string; text: string; yes: string; onYes: () => void; onNo: () => void }) => (
  <Dialog label={title} onClose={onNo}>
    <h2 className="text-2xl font-bold font-serif italic">{title}</h2>
    <p className="text-sm">{text}</p>
    <div className="flex gap-3">
      <button onClick={onYes} className={`${mainButton} flex-1 p-3`}>{yes}</button>
      <button autoFocus onClick={onNo} className={`${plainButton} px-6 py-3`}>Cancel</button>
    </div>
  </Dialog>
);
