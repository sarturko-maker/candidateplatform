// Runs every check, the same way here and on GitHub. Shows only failures and a
// final count.
import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { stripVTControlCharacters } from 'node:util';

type Check = { name: string; command: string };

const quick: Check[] = [
  { name: 'Types', command: 'npx next typegen && npx tsc --noEmit' },
  { name: 'Who may import what', command: 'node scripts/boundaries.ts' },
  { name: 'Unit and database tests', command: 'npx vitest run' },
];
// These need the computer and the test database to themselves, so they run after the others.
const slow: Check[] = [
  { name: 'Browser and accessibility tests', command: 'npx playwright test' },
];

let failed = 0;

function run({ name, command }: Check) {
  const start = performance.now();
  return new Promise<void>((done) => {
    let output = '';
    const child = spawn(command, { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (part) => (output += part));
    child.stderr.on('data', (part) => (output += part));
    child.on('close', (code) => {
      const seconds = Math.round((performance.now() - start) / 1000);
      // Vitest counts files first and tests last, so take the last count.
      const tests = [...stripVTControlCharacters(output).matchAll(/(\d+) passed/g)].at(-1);
      if (code === 0) {
        console.log(`Passed  ${name}${tests ? `: ${tests[1]} tests` : ''} (${seconds}s)`);
      } else {
        failed++;
        console.log(`FAILED  ${name} (${seconds}s)\n${output}`);
      }
      done();
    });
  });
}

await Promise.all(quick.map(run));
for (const check of slow) await run(check);

const total = quick.length + slow.length;
console.log(failed ? `\n${failed} of ${total} checks failed.` : `\nAll ${total} checks passed.`);
process.exit(failed ? 1 : 0);
