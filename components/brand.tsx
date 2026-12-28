import { siteName } from '@/lib/site';

// The caret, the mark people make by hand to add words.
export function Brand() {
  return (
    <span className="flex items-center gap-2.5 font-semibold">
      <svg viewBox="0 0 48 48" aria-hidden className="size-7" fill="none" stroke="currentColor" strokeWidth="7" strokeMiterlimit="10">
        <path d="M2 12h14M32 12h14M9 42 24 17l15 25" />
      </svg>
      {siteName}
    </span>
  );
}
