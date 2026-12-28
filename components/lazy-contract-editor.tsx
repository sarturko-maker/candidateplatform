'use client';

// The editor needs a browser, so the server doesn't try to draw it.
import dynamic from 'next/dynamic';

export const LazyContractEditor = dynamic(() => import('@/components/contract-editor').then((m) => m.ContractEditor), { ssr: false });

// The contract at an address of ours. It may say how much time is left, by the database's clock.
export async function openContract(address: string): Promise<{ file: ArrayBuffer; msLeft: number | null }> {
  const response = await fetch(address, { cache: 'no-store', redirect: 'error' });
  if (!response.ok) throw new Error(`Opening failed (${response.status})`);
  const left = response.headers.get('x-time-left');
  return { file: await response.arrayBuffer(), msLeft: left === null ? null : Number(left) };
}
