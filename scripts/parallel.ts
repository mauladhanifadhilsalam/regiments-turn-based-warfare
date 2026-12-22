import { ChildProcess, fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

/**
 * Shares jobs out over child processes that run the script itself with
 * `--worker`, one job at a time for each of them, and collects the answers.
 */
export const shareOut = <Job extends object, Outcome>(script: string, jobs: Job[]): Promise<Outcome[]> => {
  const queue = [...jobs], outcomes: Outcome[] = [];
  const work = () => new Promise<void>((resolve, reject) => {
    const child: ChildProcess = fork(fileURLToPath(script), ['--worker']);
    const next = () => { const job = queue.shift(); if (job) child.send(job); else child.disconnect(); };
    child.on('message', (done: Outcome[]) => { outcomes.push(...done); next(); });
    child.on('error', reject);
    child.on('exit', code => (code ? reject(new Error(`A worker stopped with code ${code}`)) : resolve()));
    next();
  });
  return Promise.all(Array.from({ length: Math.min(availableParallelism(), jobs.length) }, work)).then(() => outcomes);
};

/** What the worker does with each job. */
export const work = <Job, Outcome>(answer: (job: Job) => Outcome[]) => process.on('message', (job: Job) => process.send!(answer(job)));
