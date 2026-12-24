import { useCallback, useState } from 'react';
import { DEFAULT_COMMANDERS, isDoctrine, nationsFor, normalizeCommander } from '../game/engine';
import { ArmyDoctrine, Nation } from '../game/types';

/** A choice this browser remembers. Where storage is switched off, it lasts until the page is closed. */
export const useStored = <T,>(key: string, read: (saved: string | null) => T, write: (value: T) => string = String) => {
  const [value, setValue] = useState<T>(() => {
    try {
      return read(localStorage.getItem(key));
    } catch {
      return read(null);
    }
  });
  const store = useCallback((next: T) => {
    setValue(next);
    try {
      localStorage.setItem(key, write(next));
    } catch {
      /* storage unavailable */
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return [value, store] as const;
};

const parsed = (saved: string | null): Record<string, unknown> => JSON.parse(saved ?? '{}') ?? {};
const nationOr = (fallback: Nation) => (saved: string | null): Nation => (saved === 'french' || saved === 'british' ? saved : fallback);

/** Who leads the armies of a single battle and what a skirmish is fought with, kept per army in this browser. */
export const useArmies = () => {
  const [p1Nation, setP1Nation] = useStored<Nation>('regiments.p1Nation', nationOr('british'));
  const [names, setNames] = useStored<Record<Nation, string>>('regiments.commanders', saved => {
    const { british, french } = parsed(saved);
    return {
      british: typeof british === 'string' ? british : DEFAULT_COMMANDERS.british,
      french: typeof french === 'string' ? french : DEFAULT_COMMANDERS.french,
    };
  }, JSON.stringify);
  const [doctrines, setDoctrines] = useStored<Record<Nation, ArmyDoctrine>>('regiments.doctrines', saved => {
    const { british, french } = parsed(saved);
    return { british: isDoctrine(british) ? british : 'balanced', french: isDoctrine(french) ? french : 'balanced' };
  }, JSON.stringify);
  /** A name while it is being typed can be empty; the battle then uses the best known general. */
  const commander = (nation: Nation) => normalizeCommander(names[nation]) || DEFAULT_COMMANDERS[nation];

  return {
    p1Nation, setP1Nation,
    nations: nationsFor(p1Nation),
    names, commander,
    setName: (nation: Nation, name: string) => setNames({ ...names, [nation]: name.slice(0, 40) }),
    doctrines,
    setDoctrine: (nation: Nation, doctrine: ArmyDoctrine) => setDoctrines({ ...doctrines, [nation]: doctrine }),
  };
};

export type Armies = ReturnType<typeof useArmies>;
