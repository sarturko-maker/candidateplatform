'use client';

// Tells our server the first time that each file is opened. The rules page says that we record it.
import { useCallback, useEffect, useRef } from 'react';

const again = 5000; // Before trying once more, if the connection has dropped.

export function useOpened(id: string) {
  const told = useRef(new Set<string>());
  const waiting = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => { const all = waiting.current; return () => { for (const one of all) clearTimeout(one); }; }, []);
  return useCallback((file: string) => {
    if (told.current.has(file)) return;
    told.current.add(file);
    const tell = async () => {
      try {
        // It goes out even if the page closes straight afterwards.
        const { status } = await fetch(`/candidate/${id}/opened`, { method: 'POST', body: JSON.stringify({ file }), headers: { 'content-type': 'application/json' }, keepalive: true, redirect: 'error' });
        if (status < 500) return;
      } catch { /* No connection. */ }
      const timer = setTimeout(() => { waiting.current.delete(timer); void tell(); }, again);
      waiting.current.add(timer);
    };
    void tell();
  }, [id]);
}
