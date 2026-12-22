import { SKIRMISH_TERMS, skirmishSetup } from '../game/battle';
import { Scenario } from './build';
import { meeting } from './meeting';
import { rearguard } from './rearguard';
import { village } from './village';

export type { Scenario } from './build';

const skirmish: Scenario = {
  terms: SKIRMISH_TERMS,
  summary: 'A random map, the same for both sides, and reinforcements for supply.',
  setup: skirmishSetup,
};

/** Every battle in the menu, in the order they are shown. */
export const SCENARIOS: Scenario[] = [skirmish, meeting, village, rearguard];
