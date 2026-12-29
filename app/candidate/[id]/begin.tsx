'use client';

// The button that starts the clock. It appears only once the editor has opened a
// contract out of sight, so that nobody spends their time waiting for it to load.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { ActionForm, type Outcome } from '@/components/action-form';
import { LazyContractEditor, openContract } from '@/components/lazy-contract-editor';

const wideEnough = '(min-width: 1024px)';
const watch = (changed: () => void) => {
  const query = matchMedia(wideEnough);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

export function Begin({ action, address, author }: { action: () => Promise<Outcome>; address: string; author: string }) {
  const wide = useSyncExternalStore(watch, () => matchMedia(wideEnough).matches, () => true);
  const [file, setFile] = useState<ArrayBuffer>();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let left = false;
    openContract(address).then((opened) => { if (!left) setFile(opened.file); }, () => { if (!left) setFailed(true); });
    return () => { left = true; };
  }, [address]);

  if (!wide) return <p role="alert" className="mt-8 font-medium">This test needs a laptop or a larger screen, because the contract has to fit on it. Make this window wider, or open this page on another computer. The clock hasn’t started.</p>;
  return (
    <>
      {ready ? (
        <>
          <ActionForm action={action} button="Begin" />
          <p className="mt-3 text-sm text-muted-foreground">The clock starts when you press this.</p>
        </>
      ) : failed
        ? <p role="alert" className="mt-8 font-medium">The editor didn’t open, so you can’t begin yet. Reload this page to try again. The clock hasn’t started.</p>
        : <p role="status" className="mt-8 font-medium">Getting the editor ready. The Begin button will be here in a moment.</p>}
      {file && !failed && (
        <div aria-hidden inert className="pointer-events-none invisible fixed inset-0 -z-10 overflow-hidden">
          <LazyContractEditor file={file} author={author} onReady={() => setReady(true)} onFailure={() => setFailed(true)} />
        </div>
      )}
    </>
  );
}
