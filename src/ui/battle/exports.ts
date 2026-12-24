import { getResult, sideStats } from '../../game/battle';
import { DOCTRINES, doctrineOf, nationOf } from '../../game/engine';
import { generalInfo, modeOf } from '../../game/history';
import { MatchSettings, SIDES } from '../../game/match';
import { GameState } from '../../game/types';

const download = (name: string, type: string, content: string) => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
};

const fileName = (state: GameState) => `${state.terms.id}${state.mapCode ? `_${state.mapCode}` : ''}_turn_${state.turn}`;

/** What has happened so far, as text. */
export const exportLogs = (state: GameState) => {
  const result = getResult(state);
  download(`regiments_${fileName(state)}.txt`, 'text/plain', [
    `Battle: ${state.terms.title}`,
    ...(state.mapCode ? [`Map code: ${state.mapCode}`] : []),
    `Seed: ${state.seed}`,
    ...(result ? [`Result: ${result.reason}`] : []),
    '', '--- BATTLEFIELD LOGS ---', ...state.battlefieldLogs,
    '', '--- CLI HISTORY ---', ...state.cliHistory,
  ].join('\n'));
};

/** The battle report as JSON: result, each side's account, strength turn by turn, and the generals' dispatches. */
export const exportReport = (state: GameState, match: MatchSettings) => download(
  `regiments_report_${fileName(state)}.json`, 'application/json',
  JSON.stringify({
    game: 'Regiments',
    battle: state.terms.title,
    map: state.mapCode,
    mode: modeOf(match),
    turns: state.turn,
    winner: state.winner,
    ending: state.ending,
    sides: SIDES.map(p => ({
      player: p, nation: nationOf(state, p), army: DOCTRINES[doctrineOf(state, p)].name, general: generalInfo(match, p).label, ...sideStats(state, p),
    })),
    timeline: state.timeline,
    dispatches: state.monologueHistory,
    battlefieldLog: state.battlefieldLogs,
  }, null, 2),
);
