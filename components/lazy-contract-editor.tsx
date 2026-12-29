'use client';

// The editor needs a browser, so the server doesn't try to draw it.
import dynamic from 'next/dynamic';

export const LazyContractEditor = dynamic(() => import('@/components/contract-editor').then((m) => m.ContractEditor), { ssr: false });

// The contract at an address of ours. In a test it comes with how much time is left, by the
// database's clock, and how many saves there have been.
export async function openContract(address: string): Promise<{ file: ArrayBuffer; at: { msLeft: number; saves: number } | null }> {
  const response = await fetch(address, { cache: 'no-store', redirect: 'error' });
  if (!response.ok) throw new Error(`Opening failed (${response.status})`);
  const [left, saves] = ['x-time-left', 'x-saves'].map((name) => response.headers.get(name));
  return { file: await response.arrayBuffer(), at: left && saves ? { msLeft: Number(left), saves: Number(saves) } : null };
}
