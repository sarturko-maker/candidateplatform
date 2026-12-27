import { randomUUID } from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import { get, link, openLink, put, remove } from '../../lib/files.ts';

const bytes = (text: string) => new TextEncoder().encode(text);
const newName = () => `test/${randomUUID()}/a.txt`;
const query = (address: string) => new URL(address, 'http://site').searchParams;
afterEach(() => { vi.useRealTimers(); });

test('a file can be saved, replaced, read and removed', async () => {
  const name = newName();
  expect(await get(name)).toBeNull();
  await put(name, bytes('first'));
  await put(name, bytes('second'));
  expect(await get(name)).toEqual(bytes('second'));
  await remove(name);
  await remove(name); // Removing it again does no harm.
  expect(await get(name)).toBeNull();
});

test.each(['../secret', '/etc/passwd', 'a/../../b', 'a//b', 'a\\b', '.env', 'a/.env', ''])(
  'the name %j is refused', async (name) => {
    await expect(put(name, bytes('x'))).rejects.toThrow('Bad file name');
    await expect(get(name)).rejects.toThrow('Bad file name');
    await expect(remove(name)).rejects.toThrow('Bad file name');
    await expect(link(name)).rejects.toThrow('Bad file name');
  });

test('a link opens its own file for five minutes', async () => {
  const name = newName();
  await put(name, bytes('hello'));
  vi.useFakeTimers({ toFake: ['Date'] });
  const address = query(await link(name));
  vi.setSystemTime(Date.now() + 5 * 60_000 - 1000);
  expect(await openLink(address)).toEqual(bytes('hello'));
  vi.setSystemTime(Date.now() + 1000);
  expect(await openLink(address)).toBeNull();
});

test('a changed link opens nothing', async () => {
  const [mine, theirs] = [newName(), newName()];
  await put(mine, bytes('mine'));
  await put(theirs, bytes('theirs'));
  for (const [field, value] of [
    ['name', theirs], ['until', String(Date.now() + 1e9)], ['signature', 'x'], ['signature', ''],
  ]) {
    const address = query(await link(mine));
    address.set(field, value);
    expect(await openLink(address)).toBeNull();
  }
  expect(await openLink(new URLSearchParams())).toBeNull();
});
