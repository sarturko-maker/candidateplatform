// Puts the private instructions for drafting a test into the database, from the
// folder that Git leaves out. `npm run skill` does this, and so does a reset.
import { existsSync, readFileSync } from 'node:fs';
import { asSystem } from '../lib/db.ts';

const folder = '.claude/skills/write-a-test';
const files = ['SKILL.md', 'recipe.md', 'shape.md'];

// One text, without the lines at the top of SKILL.md that only Claude Code needs.
export function readSkill(): string | null {
  if (!existsSync(folder)) return null;
  return files.filter((name) => existsSync(`${folder}/${name}`))
    .map((name) => `<!-- ${name} -->\n${readFileSync(`${folder}/${name}`, 'utf8').replace(/^---\n.*?\n---\n/s, '').trim()}`).join('\n\n');
}

export async function loadSkill(): Promise<boolean> {
  const words = readSkill();
  if (!words) return false;
  await asSystem((db) => db.query(
    `insert into app.skill (id, words) values ('write-a-test', $1)
     on conflict (id) do update set words = excluded.words, loaded_at = now()`, [words]));
  return true;
}

if (import.meta.main) {
  const loaded = await loadSkill();
  console.log(loaded ? 'Done. The AI now works from the latest instructions.' : `There is nothing in ${folder} to load.`);
  process.exit(loaded ? 0 : 1);
}
