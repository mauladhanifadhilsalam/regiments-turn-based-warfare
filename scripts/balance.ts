/**
 * Lets the bot play every battle in the menu against itself, and writes what
 * happened to docs/BALANCE.md. Run it after changing a rule, a map or an army:
 *
 *   npm run balance            1200 battles each
 *   npm run balance -- 200     fewer battles, for a quick look
 *
 * The seeds are fixed, so the report only changes when the game does.
 */
import { fork } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createBattle, getResult } from '../src/game/battle';
import { autoResolve } from '../src/game/resolve';
import { Ending } from '../src/game/types';
import { SCENARIOS } from '../src/scenarios';

interface Job { id: string; from: number; battles: number }
interface Outcome { id: string; winner: 1 | 2 | 'draw'; ending: Ending; turns: number; lost: [number, number] }

const fight = ({ id, from, battles }: Job): Outcome[] => {
  const { setup } = SCENARIOS.find(s => s.terms.id === id)!;
  return Array.from({ length: battles }, (_, i) => {
    const { winner, ending, turns, armies } = getResult(autoResolve(createBattle(setup(from + i))))!;
    return { id, winner, ending, turns, lost: [1 - armies[1].left / armies[1].men, 1 - armies[2].left / armies[2].men] };
  });
};

/** Shares the jobs out over child processes running this same file. */
const fightAll = (jobs: Job[]): Promise<Outcome[]> => {
  const queue = [...jobs], outcomes: Outcome[] = [];
  const work = () => new Promise<void>((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), ['--worker']);
    const next = () => { const job = queue.shift(); if (job) child.send(job); else child.disconnect(); };
    child.on('message', (done: Outcome[]) => { outcomes.push(...done); next(); });
    child.on('error', reject);
    child.on('exit', code => (code ? reject(new Error(`A worker stopped with code ${code}`)) : resolve()));
    next();
  });
  return Promise.all(Array.from({ length: Math.min(availableParallelism(), jobs.length) }, work)).then(() => outcomes);
};

const percent = (share: number) => `${Math.round(share * 100)}%`;
const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];
const ENDINGS: Record<Ending, string> = {
  command_center: 'command centre taken', held: 'objectives held', destroyed: 'army destroyed', broke: 'army broke', withdrew: 'withdrew', time: 'time ran out',
};

const report = (outcomes: Outcome[], battles: number) => {
  // Two standard errors of a win rate near one half: the real rate is very probably within this distance.
  const margin = Math.round(100 / Math.sqrt(battles));
  const rows = SCENARIOS.map(({ terms }) => {
    const all = outcomes.filter(o => o.id === terms.id);
    const share = (test: (o: Outcome) => boolean) => all.filter(test).length / all.length;
    const endings = (Object.keys(ENDINGS) as Ending[]).map(e => [e, share(o => o.ending === e)] as const)
      .filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).map(([e, s]) => `${ENDINGS[e]} ${percent(s)}`).join(', ');
    const role = terms.attacker === null ? 'nobody' : terms.armies[terms.attacker].name;
    const gap = Math.abs(share(o => o.winner === 1) - share(o => o.winner === 2));
    return {
      terms, gap,
      row: `| ${terms.title} | ${role} | ${terms.armies[terms.firstPlayer].name} | ${percent(share(o => o.winner === 1))} | ${percent(share(o => o.winner === 2))} | ${median(all.map(o => o.turns))} | ${percent(median(all.map(o => o.lost[0])))} / ${percent(median(all.map(o => o.lost[1])))} | ${endings} |`,
    };
  });
  const gapOf = (id: string) => rows.find(r => r.terms.id === id)!.gap;
  const verdict = (g: number) => `${Math.round(g * 100)} points, give or take ${2 * margin} (**${g < 0.1 ? 'met' : 'NOT met'}**)`;
  return {
    // Fail only if chance cannot explain it.
    unfair: Math.max(gapOf('meeting'), gapOf('skirmish')) - (2 * margin) / 100 >= 0.1,
    text: `# Balance

Written by \`npm run balance\`. Do not edit it by hand.

The bot played each battle ${battles} times against itself, with another seed each time. Every general has its own temperament. A win rate can be off by about ${margin} points through chance alone, and people and LLMs will get different numbers from the bot.

| Battle | Attacker | Moves first | Player 1 wins | Player 2 wins | Turns (median) | Men lost (median) P1 / P2 | How it ends |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- |
${rows.map(r => r.row).join('\n')}

**Is moving first an advantage?** In two battles the ground and the armies are the same for both sides, so what sets them apart is who moves first. In the Skirmish, the side that moves second starts with more supply to make up for part of it. The goal is that swapping sides changes the win rate by less than 10 points.

- The Two Farms: ${verdict(gapOf('meeting'))}
- Skirmish: ${verdict(gapOf('skirmish'))}
`,
  };
};

if (process.argv[2] === '--worker') {
  process.on('message', (job: Job) => process.send!(fight(job)));
} else {
  const battles = Number(process.argv[2] ?? 1200);
  if (!Number.isInteger(battles) || battles < 1) throw new Error('Usage: npm run balance -- <battles per scenario>');
  const PART = 25;
  const jobs = SCENARIOS.flatMap(({ terms }) => Array.from({ length: Math.ceil(battles / PART) }, (_, i): Job =>
    ({ id: terms.id, from: 1 + i * PART, battles: Math.min(PART, battles - i * PART) })));
  const { unfair, text } = report(await fightAll(jobs), battles);
  writeFileSync(new URL('../docs/BALANCE.md', import.meta.url), text);
  console.log(`${text}\nWritten to docs/BALANCE.md`);
  if (unfair) process.exitCode = 1;
}
