/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import type { Session } from './campaign/play';
import { pendingBattle } from './campaign/rules';
import { createBattle, createSkirmish, SKIRMISH_TERMS } from './game/battle';
import { doctrineOf, nationOf, randomMapCode } from './game/engine';
import { BattleRecord, loadBattles, recordBattle, saveBattle } from './game/history';
import { defaultMatch, MatchSettings, onlyHuman, SIDES, swapGenerals, withControllers } from './game/match';
import { GameState, Side } from './game/types';
import { SCENARIOS } from './scenarios';
import { BattleReport } from './ui/BattleReport';
import { BattleScreen } from './ui/battle/BattleScreen';
import { exportReport } from './ui/battle/exports';
import { RunningBattle, useBattle } from './ui/battle/useBattle';
import { BriefingDialog } from './ui/BriefingDialog';
import { CampaignScreen } from './ui/campaign/CampaignScreen';
import { Confirm } from './ui/campaign/dialogs';
import { useCampaign } from './ui/campaign/useCampaign';
import { MainMenu } from './ui/MainMenu';
import { MatchSettingsDialog } from './ui/MatchSettingsDialog';
import { RecordsView } from './ui/RecordsView';
import { useArmies } from './ui/usePreferences';

/** Everything that depends on chance in a battle or an operation follows from its seed. */
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const newMapCode = () => randomMapCode(Math.random);

const humanOn = (side: Side | null) => [side === 1 ? 'human' : 'bot', side === 2 ? 'human' : 'bot'] as const;

export default function App() {
  const [scenario, setScenario] = useState(SCENARIOS[0]);
  const armies = useArmies();
  const [mapCode, setMapCode] = useState(newMapCode);
  /** How the last battle was commanded, with the API keys, which are kept in memory only. */
  const [match, setMatch] = useState<MatchSettings>(defaultMatch);
  const control = useBattle();
  const { battle } = control;
  /** Settings being edited, and the battle they are for if it has not begun. */
  const [editing, setEditing] = useState<{ match: MatchSettings; next: GameState | null } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [records, setRecords] = useState<BattleRecord[]>(loadBattles);
  const [showRecords, setShowRecords] = useState(false);
  /** The operation being played, if there is one. Its battles are fought on this same battlefield. */
  const operation = useCampaign();
  const { session, keepBattle } = operation;
  const [briefed, setBriefed] = useState(true);

  // -- single battles ------------------------------------------------------------

  const start = (state: GameState, settings: MatchSettings) => {
    setMatch(settings);
    setEditing(null);
    control.enter(state, settings);
  };

  /** The battle chosen in the menu. */
  const chosenBattle = () => {
    if (scenario.terms.id !== SKIRMISH_TERMS.id) {
      return createBattle({ ...scenario.setup(newSeed()), commanders: { 1: armies.commander('british'), 2: armies.commander('french') } });
    }
    const { nations, doctrines, commander } = armies;
    return createSkirmish(newSeed(), {
      mapCode: mapCode || undefined, nations,
      doctrines: { 1: doctrines[nations[1]], 2: doctrines[nations[2]] },
      commanders: { 1: commander(nations[1]), 2: commander(nations[2]) },
    });
  };

  /** Fights on the same ground again. Generals who swap sides in a skirmish take their armies with them. */
  const rematch = ({ battle: { state, match: settings } }: RunningBattle, swap: boolean) => {
    const generals = swap ? swapGenerals(settings) : settings;
    if (!state.mapCode) {
      const { setup } = SCENARIOS.find(s => s.terms.id === state.terms.id)!;
      start(createBattle({ ...setup(newSeed()), commanders: state.commanders }), generals);
      return;
    }
    const [one, two] = swap ? [2, 1] : [1, 2];
    start(createSkirmish(newSeed(), {
      mapCode: state.mapCode,
      nations: { 1: nationOf(state, one), 2: nationOf(state, two) },
      doctrines: { 1: doctrineOf(state, one), 2: doctrineOf(state, two) },
      commanders: state.commanders && { 1: state.commanders[one], 2: state.commanders[two] },
    }), generals);
  };

  const leave = () => {
    control.leave();
    operation.close();
    setEditing(null);
    setLeaving(false);
    setMapCode(newMapCode());
  };

  // Every battle that is over is recorded once, so that rematches on the same ground can be compared.
  const finished = battle?.counts && !battle.resolvedFrom && battle.state.winner ? battle : null;
  useEffect(() => {
    if (!finished || records.some(b => b.battleId === finished.id)) return;
    const record = recordBattle(finished.state, finished.match, finished, Date.now());
    if (record) setRecords(saveBattle(record));
  }, [finished?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // -- the operation -------------------------------------------------------------

  const startOperation = (side: Side) => {
    operation.start(side, newSeed());
    setBriefed(false);
  };

  /** Goes on with a saved operation, on the battlefield if it was saved there. */
  const resumeOperation = (saved: Session) => {
    operation.resume(saved);
    setBriefed(true);
    if (saved.battle) control.enter(saved.battle, withControllers(match, ...humanOn(saved.side)), { counts: false, briefed: true });
  };

  /** Fights the battle that the operation is waiting for. */
  const fightForOperation = (watch: boolean) => control.enter(
    pendingBattle(session!.campaign), withControllers(match, ...humanOn(watch ? null : session!.side)), { counts: false, briefed: watch },
  );

  const backToOperation = (state: GameState) => {
    control.leave();
    operation.conclude(state);
  };

  // A battle of the operation can be left and gone on with later. One that only the computer fights can just as well be started again.
  const toKeep = battle && session && !battle.watching && SIDES.some(s => battle.match[s].controller !== 'bot') ? battle.state : null;
  useEffect(() => { if (toKeep) keepBattle(toKeep); }, [toKeep, keepBattle]);

  // -- what is on the screen -----------------------------------------------------

  const recordsView = showRecords && (
    <RecordsView
      records={records}
      onChange={setRecords}
      onClose={() => setShowRecords(false)}
      onPlayMap={battle ? undefined : record => {
        setScenario(SCENARIOS.find(s => s.terms.id === (record.scenario ?? SKIRMISH_TERMS.id)) ?? SCENARIOS[0]);
        if (!record.scenario) setMapCode(record.seed);
        setShowRecords(false);
      }}
    />
  );
  const settings = (inBattle: GameState | null) => editing && (
    <MatchSettingsDialog
      match={editing.match}
      battle={editing.next ?? inBattle!}
      submitLabel={editing.next ? 'To Battle' : 'Apply'}
      onSubmit={chosen => {
        if (editing.next) return start(editing.next, chosen);
        setMatch(chosen);
        setEditing(null);
        control.appoint(chosen);
      }}
      onClose={() => setEditing(null)}
    />
  );

  if (!battle && session) {
    return (
      <CampaignScreen
        game={operation}
        session={session}
        briefed={briefed}
        onBriefed={() => setBriefed(true)}
        onFight={fightForOperation}
        onAgain={() => startOperation(session.side)}
        onMenu={operation.close}
      />
    );
  }

  if (!battle) {
    return (
      <>
        <MainMenu
          scenario={scenario}
          onPick={setScenario}
          armies={armies}
          mapCode={mapCode}
          onMapCode={setMapCode}
          onRandomMap={() => setMapCode(newMapCode())}
          recorded={records.length}
          onRecords={() => setShowRecords(true)}
          onStart={startOperation}
          onResume={resumeOperation}
          onPlay={(one, two) => {
            const generals = withControllers(match, one, two);
            if (one === 'human' && two === 'human') start(chosenBattle(), generals);
            else setEditing({ match: generals, next: chosenBattle() });
          }}
        />
        {settings(null)}
        {recordsView}
      </>
    );
  }

  const running = control as RunningBattle;
  const { state } = battle;
  const { commanders } = running;
  const { terms } = state;
  /** The result of a battle that counts for an operation cannot be changed by fighting it again. */
  const settled = !!session && battle.watching > 0;
  return (
    <>
      <BattleScreen
        control={running}
        subtitle={session ? `The battle of ${terms.title}` : terms.title}
        onPlayers={settled || state.winner ? undefined : () => setEditing({ match: commanders, next: null })}
        onLeave={() => (session || state.winner ? leave() : setLeaving(true))}
        leaveTitle={session ? 'Back to the main menu. The operation and this battle are saved.' : 'Leave this battle and choose another'}
        report={close => (
          <BattleReport
            state={state}
            result={control.result!}
            match={battle.resolvedFrom ? withControllers(battle.match, 'bot', 'bot') : battle.match}
            side={session?.side ?? onlyHuman(battle.match)}
            battleId={battle.id}
            history={session ? undefined : records}
            onRematch={session ? undefined : swap => rematch(running, swap)}
            onExport={() => exportReport(state, battle.match)}
            onViewField={close}
            onLeave={() => (session ? backToOperation(state) : leave())}
            leaveLabel={session ? 'Back to the campaign' : 'Main menu'}
            onOpenRecords={session ? undefined : () => setShowRecords(true)}
            onWatch={battle.resolvedFrom ? control.watch : undefined}
          />
        )}
      />
      {settings(state)}
      {control.briefing && (
        <BriefingDialog
          state={state}
          match={commanders}
          closeLabel={control.briefing === 'before' ? 'Begin' : 'Back to the battle'}
          onClose={() => control.setBriefing(null)}
          onResolve={state.winner || (session && control.briefing === 'before') ? undefined : control.resolve}
        />
      )}
      {leaving && (
        <Confirm title="Leave this battle?" text="It is not saved. You can start another one from the main menu." yes="Leave" onYes={leave} onNo={() => setLeaving(false)} />
      )}
      {recordsView}
    </>
  );
}
