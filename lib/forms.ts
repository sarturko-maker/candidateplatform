// Reading what someone typed into a form, or put in an address. Never trust either.
export const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' ? value.replaceAll('\r\n', '\n').trim() : ''; // Browsers end lines with both.
};
export const isId = (text: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(text);
// Plain letters only, so that no address can pass for another that looks like it.
export const isEmail = (text: string) => text.length <= 254 && /^[\x21-\x7e]+$/.test(text) && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]+$/.test(text);
export const isName = (text: string) => text.length > 0 && text.length <= 200;
export const longest = 20_000; // Letters in one large box. A page holds about 4,000.
// Documents that someone adds when writing a test. Vercel takes up to 4.5 MB at a time.
export const mostDocuments = 10;
export const mostMegabytes = 4;
export const mostWords = 200_000; // Letters in all of them together.

// A real day, written like 2027-01-31, which is what a date box gives.
export function isDay(text: string) {
  const day = /^20\d\d-\d\d-\d\d$/.test(text) ? new Date(`${text}T00:00:00Z`) : null;
  return !!day && !Number.isNaN(day.getTime()) && day.toISOString().startsWith(text);
}
// "250" or "£1,250.50" in pence, or null if it isn't an amount of money.
export function pence(text: string) {
  const plain = text.replace(/^£/, '').replaceAll(',', '');
  return /^\d{1,7}(\.\d\d)?$/.test(plain) ? Math.round(Number(plain) * 100) : null;
}

// "a", "a and b", or "a, b and c".
export const listed = (words: string[]) => new Intl.ListFormat('en-GB').format(words);
export const showDay = (day: string) => new Date(`${day}T00:00:00Z`)
  .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const showMoney = (amount: number) => (amount / 100)
  .toLocaleString('en-GB', { style: 'currency', currency: 'GBP', trailingZeroDisplay: 'stripIfInteger' });
// 25 as "25 minutes", and 31.25 as "31 minutes 15 seconds".
export function showMinutes(minutes: number) {
  const seconds = Math.round(minutes * 60) % 60;
  return `${Math.floor(minutes)} minutes${seconds ? ` ${seconds} seconds` : ''}`;
}

// What a request holds, or null if it is too big. One that says so is refused before it is read,
// so that the page gets an answer and not a dropped connection. The rest is counted as it
// arrives, because the length that a request gives for itself can be missing or wrong.
export async function readBody(request: Request, most: number): Promise<Blob | null> {
  if (Number(request.headers.get('content-length')) > most) return null;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    for await (const part of request.body ?? []) {
      if ((size += part.length) > most) return null;
      parts.push(new Uint8Array(part));
    }
    return new Blob(parts);
  } catch {
    return null;
  }
}
