import { Saved } from './match';

/** A match as the store has it, with the mark by which the store knows whether anyone has saved it since. */
export interface Kept {
  match: Saved;
  version: unknown;
}

/**
 * Where matches are kept. Several copies of the server may run at once, and two opponents may each be
 * on a line to a different one, so the store is the one place where a match is what it is: a change
 * counts once it is saved here, and every copy with a player in the match is told of it.
 */
export interface Store {
  /** Keeps a new match, or answers null if its code is taken. */
  create(match: Saved): Promise<Kept | null>;
  load(code: string): Promise<Kept | null>;
  /** Saves a match if nobody else has since `version`; otherwise changes nothing and answers null. */
  save(match: Saved, version: unknown): Promise<Kept | null>;
  /** Shows a match as it is now and after every change, whoever made it, until the function it answers with is called. */
  watch(code: string, see: (kept: Kept) => void, fail: (error: unknown) => void): () => void;
}

/** A match is deleted so long after the last change to it. */
export const KEEP_MS = 7 * 24 * 60 * 60_000;

/** Keeps matches in this process, for playing on one's own network and for tests: they are gone when it stops. */
export const memoryStore = (): Store => {
  // As text, as the real store does, so that nothing is shared with whoever saved it.
  const kept = new Map<string, { text: string; version: number; expires: number }>();
  const watchers = new Map<string, Set<(kept: Kept) => void>>();
  const read = (code: string): Kept | null => {
    const found = kept.get(code);
    return found && found.expires > Date.now() ? { match: JSON.parse(found.text), version: found.version } : null;
  };
  const write = (match: Saved, version: number) => {
    kept.set(match.code, { text: JSON.stringify(match), version, expires: Date.now() + KEEP_MS });
    for (const see of watchers.get(match.code) ?? []) see(read(match.code)!);
    return read(match.code);
  };
  return {
    async create(match) {
      for (const [code, { expires }] of kept) if (expires <= Date.now()) kept.delete(code);
      return kept.has(match.code) ? null : write(match, 1);
    },
    async load(code) { return read(code); },
    async save(match, version) { return read(match.code)?.version === version ? write(match, (version as number) + 1) : null; },
    watch(code, see) {
      const all = watchers.get(code) ?? new Set();
      watchers.set(code, all.add(see));
      const now = read(code);
      if (now) see(now);
      return () => { all.delete(see); if (!all.size && watchers.get(code) === all) watchers.delete(code); };
    },
  };
};
