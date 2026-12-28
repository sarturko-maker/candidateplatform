// Only the connector files may import an outside service's package or write to
// disk. BUILD-NOTES.md lists the connectors. Only a few files may skip the
// database's access rules. `npm run check` runs this.
import { readdirSync, readFileSync } from 'node:fs';

const connectors: Record<string, RegExp> = {
  'lib/db.ts': /^pg(\/|$)/,
  'lib/sign-in.ts': /^@supabase\//,
  'lib/files.ts': /^(@supabase\/|(node:)?fs(\/|$))/,
  'lib/mail.ts': /^resend(\/|$)/,
  'lib/ai.ts': /^(@anthropic-ai\/|@ai-sdk\/|@google\/|@mistralai\/|openai(\/|$)|ai(\/|$))/,
};
const outside = Object.values(connectors);
// Sign-in, email, timed jobs, and the admin's tools, which all go through asAdmin.
const mayUseAsSystem = /^(lib\/(db|sign-in|mail|admin)\.ts$|app\/api\/jobs\/route\.ts$|scripts\/|tests\/)/;
const readingOnly = new Set(['existsSync', 'readFile', 'readFileSync', 'readdir', 'readdirSync', 'stat', 'statSync']);

// Each package a file loads, with the text between `import` and `from`.
const loads = /(?:\b(?:import|export)\s+(?:type\s+)?([\w*{][^'";]*?)\s*from\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s*)(['"`])([^'"`]+)\2/g;

export function problems(file: string, code: string): string[] {
  const found: string[] = [];
  if (/\basSystem\b/.test(code) && !mayUseAsSystem.test(file)) {
    found.push(`${file} may not use asSystem. Use asPerson, or asAdmin for the admin's tools.`);
  }
  for (const [, names, , name] of code.matchAll(loads)) {
    if (!outside.some((rule) => rule.test(name)) || connectors[file]?.test(name)) continue;
    if (/^(node:)?fs(\/|$)/.test(name) && onlyReads(names)) continue;
    found.push(`${file} may not import ${name}. Only a connector file may.`);
  }
  return found;
}

function onlyReads(names = '') {
  const list = /^\{([^}]*)\}$/.exec(names.trim());
  return !!list && list[1].split(',').map((n) => n.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0])
    .filter(Boolean).every((n) => readingOnly.has(n));
}

export function checkAll(): string[] {
  const ownTest = 'tests/unit/boundaries.test.ts'; // It quotes forbidden imports.
  const skip = /(^|\/)(node_modules|\.next|\.git|\.data|test-results|playwright-report)(\/|$)/;
  return readdirSync('.', { recursive: true, encoding: 'utf8' })
    .filter((file) => file !== ownTest && !skip.test(file) && /\.[cm]?[jt]sx?$/.test(file))
    .flatMap((file) => problems(file, readFileSync(file, 'utf8')));
}

if (import.meta.main) {
  const found = checkAll();
  if (found.length) {
    console.error(found.join('\n'));
    process.exit(1);
  }
}
