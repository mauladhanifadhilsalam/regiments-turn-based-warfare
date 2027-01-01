import { Battle, Regiment, Tile, TurnSnapshot } from '../game/types';
import { withLog } from '../game/orders';

/**
 * What turns one battle into the next. Only what differs is in it, so an order costs a few hundred
 * bytes on the line instead of the whole field.
 */
export interface Patch {
  /** Small fields, whole. */
  set?: Partial<Battle>;
  /** Regiments that are new (all of them) or changed (the id, and what is different). */
  regiments?: (Partial<Regiment> & { id: string })[];
  /** Regiments no longer in the field. */
  gone?: string[];
  tiles?: Tile[];
  /** New lines of the battle log, the newest first. */
  log?: string[];
  timeline?: TurnSnapshot[];
}

/** The fields with a way of their own. */
const APART = ['map', 'regiments', 'battlefieldLogs', 'timeline'];

/** Battles are plain data, and the same battle read twice from a store shares no objects: so their contents decide. */
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

const entriesThatDiffer = (before: object, after: object) =>
  Object.entries(after).filter(([key, value]) => !same((before as Record<string, unknown>)[key], value));

/** How many lines the log gained on top; its oldest may have dropped off at the end. */
const newLines = (before: string[], after: string[]) => {
  for (let n = 0; n < after.length; n++) if (same([...after.slice(0, n), ...before].slice(0, after.length), after)) return n;
  return after.length;
};

export const changes = (before: Battle, after: Battle): Patch => {
  const set = Object.fromEntries(entriesThatDiffer(before, after).filter(([key]) => !APART.includes(key)));
  const was = new Map(before.regiments.map(r => [r.id, r])), still = new Set(after.regiments.map(r => r.id));
  const regiments = after.regiments.flatMap(r => {
    const old = was.get(r.id);
    if (!old) return [r];
    const now = old === r ? [] : entriesThatDiffer(old, r);
    return now.length ? [{ id: r.id, ...Object.fromEntries(now) }] : [];
  });
  const gone = before.regiments.filter(r => !still.has(r.id)).map(r => r.id);
  const tiles = after.map.flatMap((row, y) => (row === before.map[y] ? [] : row.filter((tile, x) => !same(before.map[y][x], tile))));
  const log = after.battlefieldLogs.slice(0, newLines(before.battlefieldLogs, after.battlefieldLogs));
  const timeline = after.timeline.slice(before.timeline.length);
  return {
    ...(Object.keys(set).length && { set }),
    ...(regiments.length && { regiments }),
    ...(gone.length && { gone }),
    ...(tiles.length && { tiles }),
    ...(log.length && { log }),
    ...(timeline.length && { timeline }),
  };
};

/** A battle with a patch on it. What the patch leaves alone stays the same object. */
export const applied = <S extends Battle>(battle: S, { set, regiments = [], gone = [], tiles = [], log = [], timeline = [] }: Patch): S => {
  const next = { ...battle, ...set };
  if (regiments.length || gone.length) {
    const now = new Map(regiments.map(r => [r.id, r])), here = new Set(battle.regiments.map(r => r.id));
    next.regiments = [
      ...battle.regiments.filter(r => !gone.includes(r.id)).map(r => (now.has(r.id) ? { ...r, ...now.get(r.id) } : r)),
      ...regiments.filter((r): r is Regiment => !here.has(r.id)),
    ];
  }
  if (tiles.length) {
    const now = new Map(tiles.map(t => [`${t.x}:${t.y}`, t]));
    next.map = battle.map.map(row => row.map(t => now.get(`${t.x}:${t.y}`) ?? t));
  }
  if (timeline.length) next.timeline = [...battle.timeline, ...timeline];
  return withLog(next, [...log].reverse());
};
