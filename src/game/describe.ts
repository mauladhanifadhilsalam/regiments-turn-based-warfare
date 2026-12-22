import { GameState, Side, Tile } from './types';

/** "a", "a and b", "a, b and c" */
const list = (items: string[], word = 'and') =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${word} ${items[items.length - 1]}`;

const percent = (share: number) => `${Math.round(share * 100)}%`;

const commandCenter = (map: Tile[][], side: Side) => map.flat().find(t => t.terrain === 'command_center' && t.owner === side);

/** How one side can win this battle, one way per line. People and AI generals read the same list. */
export const waysToWin = ({ terms, map }: Pick<GameState, 'terms' | 'map'>, side: Side): string[] => {
  const foe: Side = side === 1 ? 2 : 1;
  const { attacker, objectives, holdTurns, turnLimit } = terms;
  const names = objectives.map(o => `the ${o.name} (${o.x}:${o.y})`);
  const ways: string[] = [];

  if (attacker === null || attacker === side) {
    const orOnTime = attacker === side && turnLimit !== null ? `, or when turn ${turnLimit} ends` : '';
    ways.push(`Own ${list(names)} at the end of ${holdTurns} of your turns in a row${orOnTime}.`);
  } else if (turnLimit !== null) {
    ways.push(`Still own ${objectives.length > 1 ? 'at least one of ' : ''}${list(names, 'or')} when turn ${turnLimit} ends.`);
  }
  if (attacker === null && turnLimit !== null) {
    ways.push(`When turn ${turnLimit} ends, have more points than the enemy. Every objective you own at the end of your turn is worth 1 point, each turn. If the points are equal, have lost a smaller share of your men.`);
  }

  const { breakPoint } = terms.armies[foe];
  ways.push(breakPoint === null ? 'Destroy every enemy regiment.' : `Break the enemy army: it gives way once it has lost ${percent(breakPoint)} of its men.`);

  const center = commandCenter(map, foe);
  if (center) ways.push(`Move any unit onto the enemy Command Center (${center.x}:${center.y}).`);
  return ways;
};

/** What makes a side lose, apart from the enemy reaching one of its own ways to win. */
export const breakWarning = ({ terms, reserves }: Pick<GameState, 'terms' | 'reserves'>, side: Side): string => {
  const { breakPoint } = terms.armies[side];
  return breakPoint === null
    ? 'Your army fights to the last regiment.'
    : `Your army breaks, and you lose, once it has lost ${percent(breakPoint)} of its men.${reserves[side].length ? ' Reserves that have not arrived count as part of the army.' : ''}`;
};

/** Everything on the map that is not grass, row by row, with runs of equal tiles joined: "y=5: forest 3-4, 9; road 12". */
export const describeGround = ({ map, terms }: Pick<GameState, 'map' | 'terms'>): string => map.map((row, y) => {
  const runs = new Map<string, string[]>();
  for (let x = 0; x < row.length; x++) {
    const { terrain } = row[x];
    if (terrain === 'grass') continue;
    const from = x;
    while (terrain !== 'capture_point' && row[x + 1]?.terrain === terrain) x++;
    const objective = terms.objectives.find(o => o.x === from && o.y === y);
    const name = objective ? `objective "${objective.name}"` : terrain.replace('_', ' ');
    runs.set(name, [...(runs.get(name) ?? []), from === x ? `${x}` : `${from}-${x}`]);
  }
  return runs.size ? `y=${y}: ${[...runs].map(([name, xs]) => `${name} ${xs.join(', ')}`).join('; ')}` : null;
}).filter(Boolean).join('\n');
