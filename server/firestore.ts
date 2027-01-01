import { DocumentSnapshot, Firestore, Timestamp } from '@google-cloud/firestore';
import { Saved } from './match';
import { KEEP_MS, Kept, Store } from './store';

/** The answers of Firestore that are no faults, but tell who was first. */
const NOT_FOUND = 5, ALREADY_EXISTS = 6, FAILED_PRECONDITION = 9;

/**
 * Keeps matches in Firestore, one document each. A document's last change is its version: Firestore
 * itself refuses a save that names an older one. It also deletes documents once `expires` has passed,
 * where a policy for that is set up (see the README), if up to a day late.
 */
export const firestoreStore = (db = new Firestore(), collection = 'battles'): Store => {
  const doc = (code: string) => db.collection(collection).doc(code);
  const written = (match: Saved) => ({ match: JSON.stringify(match), expires: Timestamp.fromMillis(Date.now() + KEEP_MS) });
  const read = (found: DocumentSnapshot): Kept | null =>
    found.exists && found.get('expires').toMillis() > Date.now() ? { match: JSON.parse(found.get('match')), version: found.updateTime } : null;
  const unless = async (codes: number[], saving: Promise<{ writeTime: Timestamp }>, match: Saved): Promise<Kept | null> => {
    try {
      return { match, version: (await saving).writeTime };
    } catch (error) {
      if (codes.includes((error as { code: number }).code)) return null;
      throw error;
    }
  };
  return {
    create: match => unless([ALREADY_EXISTS], doc(match.code).create(written(match)), match),
    load: async code => read(await doc(code).get()),
    save: (match, version) => unless([FAILED_PRECONDITION, NOT_FOUND], doc(match.code).update(written(match), { lastUpdateTime: version as Timestamp }), match),
    watch: (code, see, fail) => doc(code).onSnapshot(found => { const kept = read(found); if (kept) see(kept); }, fail),
  };
};
