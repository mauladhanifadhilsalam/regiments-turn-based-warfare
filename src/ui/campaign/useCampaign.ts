import { useCallback, useEffect, useState } from 'react';
import { applyOrders } from '../../campaign/commands';
import { ComputerMove, computerMoves, concludeBattle, isPlayersMove, Session } from '../../campaign/play';
import { createCampaign } from '../../campaign/rules';
import { writeSave } from '../../campaign/saves';
import { Campaign } from '../../campaign/types';
import { GameState, Side } from '../../game/types';

/** Time between two orders of the computer, so that people can follow what it does. */
const PACE = 900;

interface Game {
  /** Where the operation stands. */
  session: Session;
  /** What the computer has just done and the screen still has to show, one move after the other. */
  moves: ComputerMove[];
  /** Earlier positions of this turn, the latest last, to take marches back. */
  past: Session[];
  /** A battle that has just been fought and that the player has not read about yet: its place in `campaign.battles`. */
  report: number | null;
}

/** Lets the computer act, if it is its turn. The result is there at once, and `moves` tells the screen how it came about. */
const carryOn = (session: Session): Game => {
  const moves = isPlayersMove(session) ? [] : [...computerMoves(session)];
  return { session: moves.length ? { ...session, campaign: moves[moves.length - 1].campaign } : session, moves, past: [], report: null };
};

/** Goes on after an order or a battle. News of a battle comes before anything the computer does next. */
const after = (before: Session, campaign: Campaign, past: Session[]): Game => {
  const session: Session = { ...before, campaign, battle: null };
  if (campaign.battles.length > before.campaign.battles.length) return { session, moves: [], past: [], report: campaign.battles.length - 1 };
  // Only a march can be taken back: it does not depend on luck and tells nothing about the enemy.
  const marched = campaign.side === before.campaign.side && campaign.turn === before.campaign.turn && !campaign.pending && !before.campaign.pending;
  return { ...carryOn(session), past: marched ? [...past, before] : [] };
};

/** An operation against the computer. It is saved after every order. */
export const useCampaign = () => {
  const [game, setGame] = useState<Game | null>(null);
  const session = game?.session ?? null;
  const moves = game?.moves ?? [];

  useEffect(() => {
    if (session) writeSave(localStorage, 'auto', session, Date.now());
  }, [session]);

  useEffect(() => {
    if (!moves.length) return;
    const timer = setTimeout(() => setGame(g => g && { ...g, moves: g.moves.slice(1) }), PACE);
    return () => clearTimeout(timer);
  }, [moves]);

  return {
    session,
    /** The move of the computer that is being shown, or null when the player can act. */
    move: moves[0] ?? null,
    /** What the map should show: the operation as it is, or as it was after the move being shown. */
    shown: moves[0]?.campaign ?? session?.campaign ?? null,
    report: game?.report ?? null,
    canUndo: !!game?.past.length,

    start: (side: Side, seed: number) => setGame(carryOn({ campaign: createCampaign(seed), side, battle: null })),
    /** Goes on with a saved operation. */
    resume: (saved: Session) => setGame(saved.battle ? { session: saved, moves: [], past: [], report: null } : carryOn(saved)),
    close: () => setGame(null),

    /** Gives an order, in the words of `HELP`. Returns why it is refused, or null. */
    order: (text: string): string | null => {
      if (!game) return null;
      const { state, error } = applyOrders(game.session.campaign, text);
      if (!error) setGame(after(game.session, state, game.past));
      return error;
    },
    undo: () => setGame(g => (g?.past.length ? { ...g, session: g.past[g.past.length - 1], past: g.past.slice(0, -1) } : g)),
    /** Shows at once how the computer's turn ends. */
    skip: () => setGame(g => g && { ...g, moves: [] }),
    /** Closes the news of a battle, and lets the operation go on. */
    readReport: () => setGame(g => g && carryOn(g.session)),
    /** Takes the result of a battle that was fought on the battlefield back to the operation. */
    conclude: (battle: GameState) => setGame(g => {
      const campaign = g && concludeBattle(g.session.campaign, battle);
      return campaign ? after(g.session, campaign, []) : g;
    }),
    /** Saves a battle in progress, so that the player can come back to it. */
    keepBattle: useCallback((battle: GameState) => {
      if (session) writeSave(localStorage, 'auto', { ...session, battle: { ...battle, animations: [], selectedUnitId: null } }, Date.now());
    }, [session]),
  };
};

export type CampaignGame = ReturnType<typeof useCampaign>;
