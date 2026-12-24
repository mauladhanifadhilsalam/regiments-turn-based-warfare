import { useEffect, useMemo, useRef, useState } from 'react';
import { playAiTurn } from '../../ai/turn';
import { getResult } from '../../game/battle';
import { botTurn } from '../../game/bot';
import { applyCommands } from '../../game/commands';
import { generalInfo, generalKey } from '../../game/history';
import { MatchSettings, SIDES, withControllers } from '../../game/match';
import { autoResolve } from '../../game/resolve';
import { GameState, Side } from '../../game/types';
import { exportLogs } from './exports';

/** Time between two orders of the computer, so that people can follow what it does. */
const BOT_PACE = 500;
/** Time before a machine starts its turn. */
const TURN_DELAY = 1000;
/** How long an animation is shown. */
const ANIMATION_TIME = 1000;

/** What a person may still ask while it is not their turn, since it changes nothing. */
const QUESTIONS = new Set(['help', 'status', 'whoami', 'ls', 'idle', 'export', 'clear']);

export interface Battle {
  /** Another one for every battle, even on the same ground. */
  id: string;
  startedAt: number;
  state: GameState;
  /** Who commands the two sides. */
  match: MatchSettings;
  /** Whether the battle can go into the records: not if somebody else took over halfway, or if it belongs to an operation. */
  counts: boolean;
  /** Where the battle stood when it was auto-resolved, to show it again from there. */
  resolvedFrom: GameState | null;
  /** Counts how often that has been shown, or 0 while it is not. Two bots then stand in for whoever commands. */
  watching: number;
}

/** The battle on the screen: runs its rules, and the turns of the machines that take part. */
export const useBattle = () => {
  const [battle, setBattle] = useState<Battle | null>(null);
  /** 'before' the battle, which waits for it to be read, or opened again 'during' the battle. */
  const [briefing, setBriefing] = useState<'before' | 'during' | null>(null);
  const [paused, setPaused] = useState(false);
  const [thinking, setThinking] = useState(false);
  /** An AI general could not finish its turn. It waits to be tried again instead of failing over and over. */
  const [stalled, setStalled] = useState(false);
  /** Counts the turns of machines that were started or called off, so that an old one can tell it is no longer wanted. */
  const run = useRef(0);
  const [attempt, setAttempt] = useState(0);
  const [manual, setManual] = useState('');
  const latest = useRef(battle);
  latest.current = battle;

  useEffect(() => {
    fetch('/llm_instruction.md')
      .then(res => res.text())
      .then(setManual)
      .catch(err => console.error('Failed to load the manual of the AI generals', err));
  }, []);

  const update = (change: (state: GameState) => GameState) => setBattle(prev => {
    if (!prev) return prev;
    const state = change(prev.state);
    return state === prev.state ? prev : { ...prev, state };
  });

  // Animations play for a second and are then dropped. The rules do not use a
  // clock, so the moment each one first appeared is remembered here.
  const seen = useRef(new Map<string, number>());
  const animations = battle?.state.animations;
  useEffect(() => {
    if (!animations?.length) return;
    const now = Date.now();
    for (const { id } of animations) if (!seen.current.has(id)) seen.current.set(id, now);
    const next = Math.min(...animations.map(a => seen.current.get(a.id)! + ANIMATION_TIME));
    const timer = setTimeout(() => {
      const time = Date.now();
      update(state => ({ ...state, animations: state.animations.filter(a => time < (seen.current.get(a.id) ?? time) + ANIMATION_TIME) }));
    }, Math.max(0, next - now));
    return () => clearTimeout(timer);
  }, [animations]);

  const commanders = useMemo(() => battle && (battle.watching ? withControllers(battle.match, 'bot', 'bot') : battle.match), [battle?.match, battle?.watching]);
  const mover = (battle?.state.currentPlayer === 2 ? 2 : 1) as Side;
  const over = !!battle?.state.winner;
  const machineToMove = !!commanders && commanders[mover].controller !== 'human';

  /** Shows what a machine has just done. Leaves alone what the player has selected, and animations that are still playing. */
  const show = (next: GameState, by: Side) => update(prev => ({
    ...next,
    selectedUnitId: next.winner || next.currentPlayer !== by ? null : prev.selectedUnitId,
    animations: [...prev.animations, ...next.animations],
  }));

  const playMachine = async () => {
    const { state } = latest.current!;
    const { controller, ai } = commanders![mover];
    const mine = ++run.current;
    const isCalledOff = () => mine !== run.current;
    setThinking(true);
    if (controller === 'bot') {
      let now = state;
      const turn = botTurn(now);
      for (let step = turn.next(); step.done !== true; step = turn.next(now)) {
        now = applyCommands(now, step.value).newState;
        show(now, mover);
        if (now.winner || now.currentPlayer !== mover) break;
        await new Promise(resolve => setTimeout(resolve, BOT_PACE));
        if (isCalledOff()) return;
      }
    } else {
      const outcome = await playAiTurn({
        state, manual, config: ai, isCalledOff, onExport: exportLogs, show: next => { if (!isCalledOff()) show(next, mover); },
        against: commanders![mover === 1 ? 2 : 1].controller === 'human' ? 'human' : 'machine',
      });
      if (isCalledOff()) return;
      if (outcome === 'failed') setStalled(true);
    }
    setThinking(false);
  };

  const active = battle !== null && briefing !== 'before';
  useEffect(() => {
    if (!active || !machineToMove || over || thinking || paused || stalled) return;
    const timer = setTimeout(playMachine, TURN_DELAY);
    return () => clearTimeout(timer);
  }, [active, battle?.id, battle?.state.turn, mover, machineToMove, over, thinking, paused, stalled, attempt]);

  /** Drops a machine's turn in progress. If it is still its turn afterwards, it starts afresh from where it stopped. */
  const callOff = () => {
    run.current += 1;
    setAttempt(n => n + 1);
    setThinking(false);
    setStalled(false);
  };
  useEffect(() => () => { run.current += 1; }, []);

  const note = (message: string) => update(state => ({ ...state, battlefieldLogs: [message, ...state.battlefieldLogs].slice(0, 20) }));

  /** Runs what a person orders or asks. Returns why it was refused, or null. */
  const command = (text: string): string | null => {
    if (!battle) return null;
    if (machineToMove && !over) {
      const orders = text.split('\n').map(l => l.split('#')[0].trim().toLowerCase().split(/\s+/)[0]).filter(word => word && !QUESTIONS.has(word));
      if (orders.length) return `It is the enemy's turn. Until it ends, you can only ask: ${[...QUESTIONS].join(', ')}.`;
    }
    const { newState, error, exportRequested } = applyCommands(battle.state, text);
    update(prev => ({ ...newState, animations: [...prev.animations, ...newState.animations] }));
    if (exportRequested) exportLogs(newState);
    return error;
  };

  return {
    battle,
    commanders,
    result: battle && getResult(battle.state),
    mover,
    humanToMove: !!battle && !machineToMove && !over,
    thinking, stalled, paused, setPaused,
    briefing, setBriefing,
    note, command,
    /** Clicks and buttons use the same commands as the command line and the AI generals. Refused orders are explained in the log. */
    order: (text: string) => {
      const error = command(text);
      if (error) note(error);
    },
    select: (id: string | null) => update(state => ({ ...state, selectedUnitId: id })),

    enter: (state: GameState, match: MatchSettings, { counts = true, briefed = false }: { counts?: boolean; briefed?: boolean } = {}) => {
      callOff();
      seen.current.clear();
      setPaused(false);
      setBriefing(briefed ? null : 'before');
      setBattle({ id: crypto.randomUUID(), startedAt: Date.now(), state, match, counts, resolvedFrom: null, watching: 0 });
    },
    leave: () => {
      callOff();
      setBriefing(null);
      setBattle(null);
    },
    /** Tries the turn of an AI general again. */
    retry: callOff,

    /** Lets two bots fight the battle to its end, from where it stands. */
    resolve: () => {
      callOff();
      setBriefing(null);
      setBattle(prev => prev && {
        ...prev, resolvedFrom: prev.state, watching: 0, state: { ...autoResolve(prev.state), animations: [], selectedUnitId: null },
      });
    },
    /** Goes back to where the battle was auto-resolved and shows it move by move. It ends the same way. */
    watch: () => {
      callOff();
      seen.current.clear();
      setPaused(false);
      setBattle(prev => prev?.resolvedFrom ? { ...prev, watching: prev.watching + 1, state: { ...prev.resolvedFrom, animations: [], selectedUnitId: null } } : prev);
    },
    /** Changes who commands during a battle. */
    appoint: (match: MatchSettings) => {
      callOff();
      setBattle(prev => prev && {
        ...prev, match, watching: 0,
        // Whoever takes over now decides how the battle ends.
        resolvedFrom: prev.state.winner ? prev.resolvedFrom : null,
        counts: prev.counts && !prev.watching && SIDES.every(s => generalKey(generalInfo(match, s)) === generalKey(generalInfo(prev.match, s))),
      });
    },
  };
};

export type BattleControl = ReturnType<typeof useBattle>;
/** The same while there is a battle. */
export type RunningBattle = BattleControl & { battle: Battle; commanders: MatchSettings };
