import { Battle, Regiment } from '../src/game/types';
import { Dice, arrivalTiles, canStrike, choosesArrival, isTargetInFiringLine, rangeAt, reachOf, reinforcementProblem } from '../src/game/engine';
import { isCavalry, isGuns, isHeavyInfantry, unitTypesFor } from '../src/game/units';

type Spot = { x: number; y: number };
const between = (a: Spot, b: Spot) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/**
 * A general for the tests. Plays one turn as typed commands: sensible ones on the whole, some of
 * every kind there is, and now and then a mistake. `look` shows it the battle as it stands after
 * each command, and `luck` makes its choices, so the same luck plays the same battle.
 */
export function* turnOf(look: () => Battle, luck: Dice): Generator<string> {
  const pick = <T>(list: T[]): T => list[Math.floor(luck() * list.length)];
  const me = look().currentPlayer;

  const kinds = unitTypesFor(look().nations[me]).filter(t => !reinforcementProblem(look(), me, t));
  if (kinds.length && luck() < 0.5) {
    const kind = pick(kinds), spot = choosesArrival(kind) && luck() < 0.7 ? pick(arrivalTiles(look(), me, kind)) : null;
    yield `spawn ${kind}${spot ? ` ${spot.x}:${spot.y}` : ''}`;
  }

  for (const { id } of look().regiments.filter(r => r.owner === me)) {
    for (let i = 0; i < 3; i++) {
      const battle = look(), r = battle.regiments.find(o => o.id === id);
      if (battle.winner) return;
      const order = r && nextFor(battle, r, luck, pick);
      if (!order) break;
      yield order;
    }
  }
  yield 'end';
}

/** What to do with a regiment now, or nothing more this turn. */
const nextFor = (battle: Battle, r: Regiment, luck: Dice, pick: <T>(list: T[]) => T): string | null => {
  const { map, regiments } = battle, chance = luck();
  const foes = regiments.filter(e => e.owner !== r.owner).sort((a, b) => between(a, r) - between(b, r));
  if (chance < 0.03) return pick([`mv ${r.id} ${Math.floor(luck() * 21)}:${Math.floor(luck() * 21)}`, `eg ${r.id} ${pick(regiments).id}`, `ent ${r.id}`, `box ${r.id}`, `pal ${r.id}`, `rtl ${r.id}`]);

  const near = foes.filter(e => between(e, r) <= rangeAt(r, map) && canStrike(r, e));
  const target = near.find(e => isTargetInFiringLine(r, e.x, e.y));
  if (r.mp >= 1 && !r.hasAttacked && target) return `eg ${r.id} ${target.id}`;
  if (r.isPalisaded) return !near.length && r.mp >= 1 ? `pal ${r.id}` : null;
  if (r.mp >= 1 && !r.hasAttacked && near.length && !r.isBoxFormation) {
    const dx = near[0].x - r.x, dy = near[0].y - r.y;
    return `${Math.abs(dy) >= Math.abs(dx) ? (dy < 0 ? 'rtn' : 'rts') : dx > 0 ? 'rte' : 'rtw'} ${r.id}`;
  }
  if (r.isBoxFormation) return r.mp >= 1 && chance < 0.6 ? `box ${r.id}` : null;
  if (r.isEntrenched) return r.mp >= 1 && chance < 0.6 ? `ent ${r.id}` : null;
  if (r.mp < 1 || r.holding) return null;
  if (isGuns(r) && foes.length && between(foes[0], r) <= 7 && chance < 0.3) return `pal ${r.id}`;
  if (isHeavyInfantry(r) && foes.some(e => isCavalry(e) && between(e, r) <= 4) && chance < 0.3) return `box ${r.id}`;
  if (chance < 0.08) return `ent ${r.id}`;
  if (chance < 0.12) return `hold ${r.id}`;

  // March: each regiment has its own aim, and takes the open tile nearest to it.
  const tiles = map.flat(), theirs = tiles.find(t => t.terrain === 'command_center' && t.owner !== r.owner)!;
  const node = tiles.filter(t => t.terrain === 'supply_node' && t.owner !== r.owner).sort((a, b) => between(a, r) - between(b, r))[0];
  const aims: Spot[] = [{ x: 10, y: 10 }, foes[0], node ?? theirs, foes[0], theirs];
  const aim = aims[[...r.id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % aims.length];
  const off = (t: Spot) => (t.x - aim.x) ** 2 + (t.y - aim.y) ** 2;
  let best: Spot & { off: number } = { x: r.x, y: r.y, off: off(r) };
  for (const key of reachOf(r, battle).keys()) {
    const t = { x: key % map.length, y: Math.floor(key / map.length) };
    if (off(t) < best.off) best = { ...t, off: off(t) };
  }
  return best.x === r.x && best.y === r.y ? null : `mv ${r.id} ${best.x}:${best.y}`;
};
