// Puts the private instructions for the AI into the database, from the folders that Git leaves
// out: one for drafting a test, and one for explaining an answer. `npm run skill` does this, and so does a reset.
import { existsSync, readFileSync } from 'node:fs';
import { asSystem } from '../lib/db.ts';

const root = '.claude/skills';
const skills = { 'write-a-test': ['SKILL.md', 'recipe.md', 'shape.md'], 'explain-an-answer': ['SKILL.md'] };
type Skill = keyof typeof skills;

// One text, without the lines at the top of SKILL.md that only Claude Code needs.
export function readSkill(name: Skill = 'write-a-test'): string | null {
  const folder = `${root}/${name}`;
  if (!existsSync(folder)) return null;
  return skills[name].filter((name) => existsSync(`${folder}/${name}`))
    .map((name) => `<!-- ${name} -->\n${readFileSync(`${folder}/${name}`, 'utf8').replace(/^---\n.*?\n---\n/s, '').trim()}`).join('\n\n');
}

// Gives back the names of any that aren't on this computer.
export async function loadSkills(): Promise<Skill[]> {
  const names = Object.keys(skills) as Skill[];
  const found = names.flatMap((id) => { const words = readSkill(id); return words ? [{ id, words }] : []; });
  for (const { id, words } of found) await asSystem((db) => db.query(
    `insert into app.skill (id, words) values ($1, $2)
     on conflict (id) do update set words = excluded.words, loaded_at = now()`, [id, words]));
  return names.filter((id) => !found.some((one) => one.id === id));
}

if (import.meta.main) {
  const missing = await loadSkills();
  console.log(missing.length ? `There is nothing to load in ${missing.map((id) => `${root}/${id}`).join(' or ')}.` : 'Done. The AI now works from the latest instructions.');
  process.exit(missing.length ? 1 : 0);
}
