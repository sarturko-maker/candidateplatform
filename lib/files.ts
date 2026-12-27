// Private files. This is the local version, which keeps them in a folder on the
// laptop. The live version, a private Supabase bucket, comes in chunk 10.
// The "turbopackIgnore" notes stop the build from packing up the whole project
// because it can't tell which files will be read.
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

if ((process.env.FILES || 'local') !== 'local') {
  throw new Error('FILES can only be "local" until Supabase is connected.');
}

const root = resolve(/* turbopackIgnore: true */ process.env.FILES_FOLDER || '.data/files');
const secretFile = `${root}-link-secret`; // Beside the folder, so no link can reach it.
const linkMinutes = 5;

// Names are lower-case words joined by slashes, such as "trial/1a2b/contract.docx".
function place(name: string) {
  if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*(\.[a-z0-9]+)?$/.test(name)) throw new Error('Bad file name');
  return join(/* turbopackIgnore: true */ root, name);
}
const missing = (e: unknown) => (e as NodeJS.ErrnoException).code === 'ENOENT';

export async function put(name: string, bytes: Uint8Array) {
  const file = place(name);
  await mkdir(dirname(file), { recursive: true });
  // Written beside the old file, then swapped, so a crash can't leave half a file.
  const part = `${file}.${randomUUID()}.part`;
  try {
    await writeFile(part, bytes);
    await rename(part, file);
  } catch (e) {
    await rm(part, { force: true });
    throw e;
  }
}

export async function get(name: string): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    return new Uint8Array(await readFile(/* turbopackIgnore: true */ place(name)));
  } catch (e) {
    if (missing(e)) return null;
    throw e;
  }
}

export async function remove(name: string) {
  await rm(place(name), { force: true });
}

// An address on this site that opens one file and stops working after five minutes.
export async function link(name: string) {
  place(name);
  const until = String(Date.now() + linkMinutes * 60_000);
  return `/files?${new URLSearchParams({ name, until, signature: await sign(name, until) })}`;
}

// Only app/files/route.ts uses this. It gives nothing for a changed or old link.
export async function openLink(query: URLSearchParams) {
  const [name, until, signature] = ['name', 'until', 'signature'].map((k) => query.get(k) ?? '');
  const given = Buffer.from(signature);
  const right = Buffer.from(await sign(name, until));
  if (given.length !== right.length || !timingSafeEqual(given, right)) return null;
  return Number(until) > Date.now() ? get(name) : null;
}

async function sign(name: string, until: string) {
  return createHmac('sha256', await secret()).update(`${until}:${name}`).digest('base64url');
}

// Made the first time it is needed, then kept, because nothing stays in memory.
async function secret() {
  try {
    await mkdir(dirname(secretFile), { recursive: true });
    await writeFile(secretFile, randomBytes(32), { flag: 'wx', mode: 0o600 });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
  }
  return readFile(/* turbopackIgnore: true */ secretFile);
}
