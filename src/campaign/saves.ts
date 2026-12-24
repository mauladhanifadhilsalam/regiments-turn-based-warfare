import { loadCampaign, saveCampaign } from './commands';
import { Session } from './play';

/** 'auto' is written by the game after every order. The others belong to the player. */
export const SLOTS = ['auto', '1', '2', '3'] as const;
export type Slot = (typeof SLOTS)[number];

export interface Save {
  session: Session;
  /** When it was saved, in milliseconds since 1970. */
  savedAt: number;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
/** The browser's storage. Where it is switched off, even naming it is an error, so it is only named when it is used. */
export const BROWSER: Store = {
  getItem: name => localStorage.getItem(name),
  setItem: (name, value) => localStorage.setItem(name, value),
  removeItem: name => localStorage.removeItem(name),
};
const key = (slot: Slot) => `regiments.campaign.${slot}`;

/** Returns false if the browser does not let the game save. */
export const writeSave = (store: Store, slot: Slot, { campaign, side, battle }: Session, savedAt: number): boolean => {
  try {
    store.setItem(key(slot), JSON.stringify({ savedAt, side, battle, campaign: saveCampaign(campaign) }));
    return true;
  } catch {
    return false;
  }
};

/** What is in a slot, or null if it is empty or cannot be read by this version of the game. */
export const readSave = (store: Store, slot: Slot): Save | null => {
  try {
    const { savedAt, side, battle, campaign } = JSON.parse(store.getItem(key(slot)) ?? 'null');
    if (side !== 1 && side !== 2) return null;
    // A battle saved by an older version was fought by other rules. The operation still has it to fight, from its start.
    return { savedAt, session: { side, battle: battle?.timeline ? battle : null, campaign: loadCampaign(campaign) } };
  } catch {
    return null;
  }
};

export const deleteSave = (store: Store, slot: Slot) => {
  try {
    store.removeItem(key(slot));
  } catch {
    /* storage unavailable */
  }
};
