import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { HUNDRED_DAYS } from './hundredDays';
import { regionOf, RULES, createCampaign } from './rules';

const guide = readFileSync(new URL('../../docs/OPERATION.md', import.meta.url), 'utf8');
const percent = (share: number) => `${Math.round(share * 100)}%`;

it('the guide to the operation gives the numbers the game uses', () => {
  const { recovered, pursuit } = RULES;
  for (const fact of [
    `lasts ${HUNDRED_DAYS.turns.length} turns`,
    `lost ${percent(RULES.armyBreak)} of its men for good`,
    `A road takes ${RULES.roadCapacity} regiments of a side per turn, and a region feeds ${RULES.regionCapacity}`,
    `${percent(RULES.forcedMarch)} of the men fall behind, and the corps rests until the end of your next turn. |`,
    `${percent(RULES.givingWay)} of the men fall behind. A corps can do this once per turn`,
    `Out of supply, ${percent(RULES.noSupply)} of its men`,
    `arrive on battle turn ${RULES.supportArrives}, and cannot march`,
    `has ${RULES.battleTurns} turns to take the objective and hold it for ${RULES.holdTurns} turns`,
    `lost ${percent(RULES.battleBreak)} of its men.`,
    `starts with ${RULES.deployed} regiments on the field at most. The rest come on during battle turn ${RULES.overflowArrives}`,
    `${percent(recovered.winner)} of the winner's losses and ${percent(recovered.loser)} of the loser's`,
    `${percent(pursuit.share)} of his last men for each time the winner outnumbers him, and ${percent(pursuit.atMost)} at most`,
    `less than ${percent(RULES.dispersed)} of its men left`,
  ]) expect(guide).toContain(fact);
});

it('the guide shows every region, and names the goals', () => {
  const state = createCampaign(1);
  for (const { name } of HUNDRED_DAYS.regions) expect(guide).toContain(name);
  for (const { name } of HUNDRED_DAYS.regions.filter(r => r.depot)) expect(guide).toContain(`${name}*`);
  expect(guide).toContain(`Hold ${regionOf(state, HUNDRED_DAYS.sides[2].goal).name}, in supply`);
  expect(guide).toContain(`Hold ${regionOf(state, HUNDRED_DAYS.sides[1].goal).name}, in supply`);
  expect(guide).toContain(`Hold ${regionOf(state, HUNDRED_DAYS.foothold).name}, in supply`);
});
