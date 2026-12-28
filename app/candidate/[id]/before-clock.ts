import type { Attempt } from '@/lib/attempt';

// Whether the test can still be started, which is when someone may practise.
export const beforeClock = (test: Attempt | null): test is Attempt =>
  !!test && !test.closed && (test.state === 'invited' || test.state === 'ready');
