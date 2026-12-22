import React, { useEffect, useState } from 'react';
import { ChevronRight, FastForward, Info, LogOut, Save, Undo2 } from 'lucide-react';
import { canMove, couldJoin, Move, movesOf } from '../../campaign/choices';
import { armyLoss, corpsOf, nameOf, RULES, sideName, suppliedRegions, toAct, turnName, verdict } from '../../campaign/rules';
import { Campaign, Corps } from '../../campaign/types';
import { Session } from '../../campaign/play';
import { mainButton, plainButton } from '../Dialog';
import { percent, sideText } from '../theme';
import { CampaignMap } from './CampaignMap';
import { BattlePrompt, BattleReport, CampaignBriefing, OperationEnd, SavesDialog } from './dialogs';
import { armyColour, isBroken } from './names';
import { AttackedPanel, CorpsPanel, Overview, PlanPanel, RegionPanel, RetreatPanel } from './panels';
import { CampaignGame } from './useCampaign';

type Picked = { corps: string } | { region: string } | null;

/** The operation: the map, and everything the player can order on it. */
export const CampaignScreen = ({ game, session, briefed, onBriefed, onFight, onAgain, onMenu }: {
  game: CampaignGame;
  session: Session;
  /** Whether the player has read what this operation is about. */
  briefed: boolean;
  onBriefed: () => void;
  /** Opens the battlefield. With `watch`, two computer generals fight the battle there. */
  onFight: (watch: boolean) => void;
  onAgain: () => void;
  onMenu: () => void;
}) => {
  const { side } = session;
  const state = game.shown!;
  const [picked, setPicked] = useState<Picked>(null);
  // What was chosen or refused in one position of the operation says nothing about the next one.
  const [planned, setPlan] = useState<{ on: Campaign; move: Move; ids: string[] } | null>(null);
  const [refused, setRefused] = useState<{ on: Campaign; why: string } | null>(null);
  const plan = planned?.on === state ? planned : null;
  const problem = refused?.on === state ? refused.why : null;
  const setProblem = (why: string | null) => setRefused(why ? { on: state, why } : null);
  const [open, setOpen] = useState<'briefing' | 'saves' | null>(null);
  const [endSeen, setEndSeen] = useState(false);

  const busy = game.move !== null;
  const { pending, result, operation } = state;
  const reading = !briefed || game.report !== null;
  const canOrder = !busy && !reading && !pending && !result && state.side === side;
  const chosen = picked && 'corps' in picked ? corpsOf(state, picked.corps) : null;
  const own = chosen?.side === side;
  const moves = canOrder && chosen && own && !plan ? movesOf(state, chosen) : [];

  useEffect(() => { if (chosen && !chosen.at && !chosen.arrives) setPicked(null); }, [chosen]);
  useEffect(() => {
    const listen = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role=dialog]')) return;
      setProblem(null);
      if (plan) setPlan(null); else setPicked(null);
    };
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, [plan]);

  const order = (text: string) => setProblem(game.order(text));

  /** A plain march is ordered at once, because it can be taken back. Everything with a price is shown first. */
  const go = (corps: Corps, move: Move) => {
    if (move.refusal) setProblem(move.refusal);
    else if (move.kind === 'march') order(`march ${corps.id} ${move.to}`);
    else { setProblem(null); setPlan({ on: state, move, ids: [corps.id] }); }
  };
  const join = (corps: Corps) => setPlan(p => p && {
    ...p, ids: !p.ids.includes(corps.id) ? [...p.ids, corps.id] : p.ids.length > 1 ? p.ids.filter(id => id !== corps.id) : p.ids,
  });
  const pickRegion = (id: string) => {
    const move = moves.find(m => m.to === id);
    if (chosen && move) return go(chosen, move);
    setProblem(null); setPlan(null); setPicked({ region: id });
  };
  const pickCorps = (corps: Corps) => {
    if (plan?.move.kind === 'attack' && (plan.ids.includes(corps.id) || couldJoin(state, plan.move.to, plan.ids).includes(corps))) return join(corps);
    // The enemy's corps stand for the region they are in.
    if (corps.side !== side && moves.some(m => m.to === corps.at)) return pickRegion(corps.at!);
    setProblem(null); setPlan(null);
    setPicked(chosen?.id === corps.id ? null : { corps: corps.id });
  };

  const attack = pending?.kind === 'attack' || pending?.kind === 'battle'
    ? { from: pending.attackers.map(a => a.from), to: pending.region, side: pending.attacker }
    : plan?.move.kind === 'attack' ? { from: plan.ids.map(id => corpsOf(state, id).at!), to: plan.move.to, side } : null;
  const ready = canOrder ? state.corps.filter(c => c.side === side && c.marches && canMove(state, c)).length : 0;
  const hungry = state.corps.filter(c => c.side === side && c.at && !suppliedRegions(state, side).has(c.at)).length;
  const news = busy ? game.move!.output.filter(Boolean).slice(-3) : [];
  const asked = !busy && !reading && pending && toAct(state) === side ? pending.kind : null;
  const headerButton = `${plainButton} p-2 flex items-center gap-2 text-[10px] tracking-tighter`;

  return (
    <div className="h-screen flex flex-col bg-[#E4E3E0] text-[#141414] font-sans overflow-hidden">
      <header className="border-b border-[#141414] px-4 py-2 sm:py-3 flex justify-between items-center gap-x-4">
        <div>
          <h1 className="hidden sm:block text-2xl font-bold tracking-tighter italic font-serif leading-none">{operation.title}</h1>
          <p className="text-xs sm:mt-1">You command <span className={`font-bold ${sideText(side)}`}>{nameOf(state, side)}</span></p>
        </div>
        <div className="flex items-center gap-3 lg:gap-6">
          <div className="text-right">
            <p className="text-sm sm:text-lg font-bold leading-tight whitespace-nowrap">{turnName(state)}</p>
            <p className="text-xs">Turn {state.turn} of {operation.turns.length}<span className="hidden sm:inline">, {result ? 'finished' : <span className={sideText(state.side)}>{nameOf(state, state.side)} to move</span>}</span></p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setOpen('briefing')} className={headerButton} title="What it is about and how it is played"><Info size={14} /><span className="hidden sm:inline">Briefing</span></button>
            <button onClick={() => setOpen('saves')} className={headerButton} title="Save or load an operation"><Save size={14} /><span className="hidden sm:inline">Saves</span></button>
            <button onClick={onMenu} className={headerButton} title="Back to the main menu. The operation is saved."><LogOut size={14} /><span className="hidden sm:inline">Menu</span></button>
          </div>
        </div>
      </header>

      <div className="border-b border-[#141414] px-4 py-2 flex flex-wrap items-center gap-x-3 sm:gap-x-6 gap-y-1 text-[11px]" aria-label="State of the operation">
        {operation.armies.map(a => {
          const lost = armyLoss(state, a.id);
          return (
            <span key={a.id} className="flex items-center gap-2" title={`An army breaks once it has lost ${percent(RULES.armyBreak)} of its men for good`}>
              <span className="w-3 h-3 border border-[#141414]" style={{ background: armyColour(operation, a.id) }} />
              <span className="font-bold">{a.name.replace(/^The /, '').replace(/ army$/, '')}<span className="hidden sm:inline">{/ army$/.test(a.name) && ' army'}</span></span>
              <span className="w-14 h-1.5 bg-[#141414]/15 hidden sm:block"><span className="block h-full" style={{ width: percent(Math.min(1, lost / RULES.armyBreak)), background: armyColour(operation, a.id) }} /></span>
              <span className="font-mono">{isBroken(state, a.id) ? 'broken' : <>{percent(lost)}<span className="hidden sm:inline"> of {percent(RULES.armyBreak)} lost</span></>}</span>
            </span>
          );
        })}
        {hungry > 0 && <span className="font-bold text-red-700">{hungry} of your corps out of supply</span>}
        {!result && <span className="hidden sm:inline ml-auto">If it ended now, <span className={`font-bold ${sideText(verdict(state).winner)}`}>{nameOf(state, verdict(state).winner)}</span> would win</span>}
      </div>

      <main className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <section className="relative flex-1 min-h-0 bg-[#D1D0CC]">
          <CampaignMap
            state={state} side={side} moves={moves} busy={busy} attack={attack}
            picked={plan ? plan.ids : chosen ? [chosen.id] : []}
            region={plan?.move.to ?? (picked && 'region' in picked ? picked.region : null)}
            onCorps={pickCorps} onRegion={pickRegion}
          />
          {busy && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 w-[min(92%,34rem)] bg-[#141414] text-[#E4E3E0] p-3 text-sm flex items-start gap-3 shadow-2xl" role="status">
              <div className="flex-1">{news.map((n, i) => <p key={i}>{n}</p>)}</div>
              <button onClick={game.skip} className="border border-[#E4E3E0] px-2 py-1 text-[10px] uppercase font-bold flex items-center gap-1 hover:bg-[#E4E3E0] hover:text-[#141414]"><FastForward size={12} /> Skip</button>
            </div>
          )}
        </section>

        <aside className="lg:w-[340px] h-[46%] lg:h-auto shrink-0 border-t lg:border-t-0 lg:border-l border-[#141414] flex flex-col min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
            {problem && <p className="p-2 border-l-4 border-red-700 bg-white/60 text-sm" role="alert">{problem}</p>}
            {busy ? <p className="text-sm">{sideName(state, side === 1 ? 2 : 1)} are moving.</p>
              : asked === 'attack' ? <React.Fragment key={state.dispatches.length}><AttackedPanel state={state} onOrder={order} /></React.Fragment>
              : asked === 'retreat' ? <RetreatPanel state={state} onOrder={order} />
              : plan ? <PlanPanel state={state} plan={plan} onJoin={join} onOrder={order} onCancel={() => setPlan(null)} />
              : chosen ? (
                <>
                  {moves.some(m => !m.refusal) && <p className="text-sm">Click a region with a dashed edge, or choose an order here.</p>}
                  <CorpsPanel state={state} corps={chosen} own={!!own && canOrder} onMove={m => go(chosen, m)} />
                </>
              )
              : picked && 'region' in picked ? <RegionPanel state={state} region={picked.region} onPick={c => setPicked({ corps: c.id })} />
              : result ? <p className="text-sm font-bold">{result.reason} {result.level === 'decisive' ? 'A decisive' : 'A minor'} victory for {nameOf(state, result.winner)}.</p>
              : <Overview state={state} side={side} onPick={c => setPicked({ corps: c.id })} />}

            {(picked || plan) && !busy && !asked && !plan && <button onClick={() => { setPicked(null); setProblem(null); }} className={`${plainButton} w-full py-2 text-[10px]`}>All corps</button>}

            <details className="border-t border-[#141414]/20 pt-3" open={!picked && !plan && !asked}>
              <summary className="text-[11px] uppercase tracking-widest opacity-60 font-serif italic cursor-pointer">Dispatches</summary>
              <ol className="mt-2 space-y-1.5 text-xs">
                {state.dispatches.slice(-40).reverse().map((d, i) => (
                  <li key={state.dispatches.length - i} className={`pl-2 border-l-2 border-[#141414] ${operation.turns.includes(d.slice(0, -1)) ? 'font-bold' : ''}`}>{d}</li>
                ))}
              </ol>
            </details>
          </div>

          <div className={`border-t border-[#141414] p-2 sm:p-3 gap-2 ${asked || plan ? 'hidden lg:[@media(min-height:850px)]:flex' : 'flex'}`}>
            {result ? <button onClick={() => setEndSeen(false)} className={`${mainButton} flex-1 py-3`}>See the result</button> : (
              <>
                <button onClick={game.undo} disabled={!canOrder || !game.canUndo} className={`${plainButton} px-3 flex items-center gap-2 text-[10px]`} title="Take back the last march"><Undo2 size={16} /> Undo</button>
                <button onClick={() => { setPicked(null); order('end'); }} disabled={!canOrder} className={`${mainButton} flex-1 py-2.5`}>
                  <span className="flex items-center justify-center gap-2">End turn <ChevronRight size={18} /></span>
                  <span className="block text-[10px] normal-case tracking-normal font-normal">{!canOrder ? 'Not now' : ready ? `${ready} corps can still march` : 'Nobody can march any more'}</span>
                </button>
              </>
            )}
          </div>
        </aside>
      </main>

      {!briefed ? <CampaignBriefing state={session.campaign} side={side} begin onClose={onBriefed} />
        : open === 'briefing' ? <CampaignBriefing state={state} side={side} begin={false} onClose={() => setOpen(null)} />
        : open === 'saves' ? <SavesDialog session={session} onLoad={s => { setOpen(null); setPicked(null); setEndSeen(false); game.resume(s); }} onClose={() => setOpen(null)} />
        : game.report !== null ? <BattleReport state={state} side={side} index={game.report} onClose={game.readReport} />
        : !busy && pending?.kind === 'battle' ? <BattlePrompt state={state} side={side} onFight={() => onFight(false)} onWatch={() => onFight(true)} onResolve={() => order('auto')} />
        : !busy && result && !endSeen && <OperationEnd state={state} side={side} onMap={() => setEndSeen(true)} onAgain={onAgain} onMenu={onMenu} />}
    </div>
  );
};
