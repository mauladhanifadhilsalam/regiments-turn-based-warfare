/**
 * Lets bots play the operation against each other, and writes to
 * docs/OPERATION_REPORT.md whether it works as a game. Run it after changing a
 * campaign rule, the map, an army or the campaign bot:
 *
 *   npm run operations           400 operations, and 80 for each opening
 *   npm run operations -- 100    fewer, for a quick look
 *
 * The seeds are fixed, so the report only changes when the game does. It fails if
 * a bot is refused an order, or if one of the questions in the report has a bad
 * answer that chance cannot explain.
 */
import { writeFileSync } from 'node:fs';
import { giveOrders, playOut } from '../src/campaign/bot';
import { applyOrders } from '../src/campaign/commands';
import { HUNDRED_DAYS } from '../src/campaign/hundredDays';
import { armyLoss, createCampaign, nameOf, regionOf } from '../src/campaign/rules';
import { Campaign } from '../src/campaign/types';
import { Side } from '../src/game/types';
import { shareOut, work } from './parallel';

/** What the French could do on the first turn. The bot carries on from there. */
const OPENINGS: [string, string[]][] = [
  ['Wait', []],
  ['The Guard and Vandamme attack Ligny', ['attack ligny guard vandamme']],
  ['The same, and the left wing takes Quatre Bras', ['attack ligny guard vandamme', 'march erlon quatre-bras', 'march reille quatre-bras']],
  ['The same, but the left wing closes up to Charleroi', ['attack ligny guard vandamme', 'march erlon charleroi', 'march reille charleroi']],
  ['Only the left wing moves, to Quatre Bras', ['march erlon quatre-bras', 'march reille quatre-bras']],
  ['Everybody to Quatre Bras, cavalry to Genappe', ['march grouchy quatre-bras', 'march grouchy genappe', 'march guard quatre-bras', 'march reille quatre-bras', 'march erlon quatre-bras']],
];

interface Job { from: number; operations: number; opening: number | null }
interface Outcome {
  opening: number | null;
  winner: Side;
  level: 'decisive' | 'minor';
  reason: string;
  turn: number;
  lost: { [army: string]: number };
  battles: { turn: number; region: string; attacker: Side; winner: Side }[];
}

const obey = (state: Campaign, order: string): Campaign => {
  const answer = applyOrders(state, order);
  if (answer.error) throw new Error(`"${order}" was refused: ${answer.error}`);
  return answer.state;
};

/** Plays the first French turn as told. Only the answers to it come from the bots. */
const openWith = (state: Campaign, orders: string[]): Campaign => {
  for (const order of orders) {
    state = obey(state, order);
    while (state.pending) state = obey(state, giveOrders(state).next().value as string);
  }
  return obey(state, 'end');
};

const play = ({ from, operations, opening }: Job): Outcome[] => Array.from({ length: operations }, (_, i) => {
  const start = createCampaign(from + i);
  const end = playOut(opening === null ? start : openWith(start, OPENINGS[opening][1]));
  return {
    ...end.result!,
    opening,
    turn: end.turn,
    lost: Object.fromEntries(end.operation.armies.map(a => [a.id, armyLoss(end, a.id)])),
    battles: end.battles.map(({ turn, region, attacker, winner }) => ({ turn, region, attacker, winner })),
  };
});

const percent = (share: number) => `${Math.round(share * 100)}%`;
const mean = (values: number[]) => values.reduce((sum, n) => sum + n, 0) / values.length;

const report = (outcomes: Outcome[]) => {
  const all = outcomes.filter(o => o.opening === null);
  const n = all.length;
  const { turns, armies, sides } = HUNDRED_DAYS;
  const state = createCampaign(1);
  const share = (test: (o: Outcome) => boolean, of = all) => of.filter(test).length / Math.max(1, of.length);
  // Two standard errors of a share near one half.
  const margin = (count: number) => 1 / Math.sqrt(Math.max(1, count));
  const counted = <T,>(values: T[]) => [...values.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map<T, number>())].sort((a, b) => b[1] - a[1]);

  const reasons = counted(all.map(o => o.reason)).map(([reason, count]) => {
    const [{ winner, level }] = all.filter(o => o.reason === reason);
    return `| ${reason} | ${sides[winner].name}, ${level} | ${percent(count / n)} |`;
  });

  // The three questions of the plan.
  const fought = all.filter(o => o.battles.length);
  const firstWins = share(o => o.battles[0].winner === o.winner, fought);
  const half = turns.length / 2;
  const dull = share(o => o.turn === turns.length && !o.battles.some(b => b.turn > half));
  const french = share(o => o.winner === 2);
  const openings = OPENINGS.map(([name], i) => {
    const played = outcomes.filter(o => o.opening === i);
    return { name, wins: share(o => o.winner === 2, played), decisive: share(o => o.winner === 2 && o.level === 'decisive', played), margin: margin(played.length) };
  }).sort((x, y) => y.wins - x.wins);
  const [best] = openings;
  const answers = [
    { bad: firstWins - margin(fought.length) > 0.75, good: firstWins <= 0.75, text: `**Does the winner of the first battle win the operation?** In ${percent(firstWins)} of the operations with a battle, give or take ${Math.round(100 * margin(fought.length))}. The goal is at most 75%.` },
    { bad: dull - margin(n) > 0.5, good: dull <= 0.5, text: `**Does it drag on to the last turn without fighting?** In ${percent(dull)} it lasts to the end with no battle in the second half. The goal is less than half.` },
    { bad: best.wins - best.margin > 0.75, good: best.wins <= 0.75, text: `**Does one opening nearly always win?** The best of the ${openings.length} tried wins ${percent(best.wins)}, give or take ${Math.round(100 * best.margin)}. The goal is at most 75%.` },
    { bad: Math.abs(french - 0.5) - margin(n) > 0.1, good: Math.abs(french - 0.5) <= 0.1, text: `**Can both sides win?** The French win ${percent(french)}, give or take ${Math.round(100 * margin(n))}. The goal is between 40% and 60%.` },
  ];

  const places = counted(all.flatMap(o => o.battles.map(b => b.region))).map(([region, count]) => `${regionOf(state, region).name} ${percent(count / all.flatMap(o => o.battles).length)}`);
  const battles = all.flatMap(o => o.battles);
  return {
    failed: answers.some(a => a.bad),
    text: `# The operation, played by bots

Written by \`npm run operations\`. Do not edit it by hand.

Bots played ${HUNDRED_DAYS.title} ${n} times against each other, with another seed each time, and fought every battle for real. No order was refused. The bots look one enemy turn ahead and have no long plan, so people will find things that they do not.

| | |
| :--- | ---: |
| Operations won by ${nameOf(state, 1)} | ${percent(share(o => o.winner === 1))} (decisive ${percent(share(o => o.winner === 1 && o.level === 'decisive'))}) |
| Operations won by ${nameOf(state, 2)} | ${percent(french)} (decisive ${percent(share(o => o.winner === 2 && o.level === 'decisive'))}) |
| Battles per operation | ${mean(all.map(o => o.battles.length)).toFixed(1)} |
| Battles won by the attacker | ${percent(battles.filter(b => b.winner === b.attacker).length / battles.length)} |
${armies.map(a => `| Men lost for good, ${a.name.replace(/^The/, 'the')} | ${percent(mean(all.map(o => o.lost[a.id])))} |`).join('\n')}

## The questions from the plan

${answers.map(a => `- ${a.text} **${a.good ? 'Met' : 'NOT met'}.**`).join('\n')}

## How it ends

| Reason | Victory | Share |
| :--- | :--- | ---: |
${reasons.join('\n')}

## Where and when they fight

Battles: ${places.join(', ')}.

| Turn | Battles per operation | Operations that end |
| :--- | ---: | ---: |
${turns.map((name, i) => `| ${i + 1}. ${name} | ${(battles.filter(b => b.turn === i + 1).length / n).toFixed(2)} | ${percent(share(o => o.turn === i + 1))} |`).join('\n')}

## French openings

The bot nearly always opens in the same way, so these first turns were forced on it. It played on from there as it liked.

| First turn | French win | of which decisive |
| :--- | ---: | ---: |
${openings.map(o => `| ${o.name} | ${percent(o.wins)} | ${percent(o.decisive)} |`).join('\n')}
`,
  };
};

if (process.argv[2] === '--worker') {
  work(play);
} else {
  const operations = Number(process.argv[2] ?? 400);
  if (!Number.isInteger(operations) || operations < 1) throw new Error('Usage: npm run operations -- <number of operations>');
  // Better to find out now than after a few minutes that an opening is no longer possible.
  for (const [, orders] of OPENINGS) openWith(createCampaign(1), orders);
  const PART = 5;
  const split = (total: number, from: number, opening: number | null): Job[] => Array.from({ length: Math.ceil(total / PART) }, (_, i) =>
    ({ from: from + i * PART, operations: Math.min(PART, total - i * PART), opening }));
  const jobs = [...split(operations, 1, null), ...OPENINGS.flatMap((_, i) => split(Math.ceil(operations / 5), 100001, i))];
  const { failed, text } = report(await shareOut<Job, Outcome>(import.meta.url, jobs));
  writeFileSync(new URL('../docs/OPERATION_REPORT.md', import.meta.url), text);
  console.log(`${text}\nWritten to docs/OPERATION_REPORT.md`);
  if (failed) process.exitCode = 1;
}
