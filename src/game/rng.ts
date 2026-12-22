/**
 * Seeded random numbers (mulberry32). The whole state is one number, so a battle
 * can carry it along: the same seed and the same orders give the same battle.
 */
export const randomStream = (state: number) => {
  let a = state >>> 0;
  return {
    /** Next value in [0, 1). */
    next: () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    /** Pass this to `randomStream` to carry on from here. */
    state: () => a,
  };
};

export type Random = () => number;
