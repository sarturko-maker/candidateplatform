'use client';

import { useEffect, useState } from 'react';
import { LazyContractEditor, openContract } from '@/components/lazy-contract-editor';

export function Practice({ address, author }: { address: string; author: string }) {
  const [file, setFile] = useState<ArrayBuffer>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let left = false;
    openContract(address).then((opened) => { if (!left) setFile(opened.file); }, () => { if (!left) setFailed(true); });
    return () => { left = true; };
  }, [address]);
  if (failed) return <p role="alert" className="p-8 font-medium">The editor didn’t open. Reload this page to try again.</p>;
  return file
    ? <LazyContractEditor file={file} author={author} onReady={() => {}} onFailure={() => setFailed(true)} />
    : <p role="status" className="p-8">Opening the contract…</p>;
}
