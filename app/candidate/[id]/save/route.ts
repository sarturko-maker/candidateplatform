import { notFound } from 'next/navigation';
import { saveTwist, saveWork } from '@/lib/attempt';
import { field, isId, longest } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { readContract } from '@/lib/redline';

const mostSent = 4 * 1024 * 1024; // Vercel takes a little more.
const mostListed = 1024 * 1024; // Letters in the list of changes, or of comments.

// One save from the page. The database decides whether it came in time (lib/attempt.ts).
export async function POST(request: Request, { params }: RouteContext<'/candidate/[id]/save'>) {
  const me = await signedIn('candidate');
  const { id } = await params;
  if (!isId(id)) notFound();
  const form = await sentForm(request);
  if (!form) return wrong();

  const from = { page: field(form, 'page'), base: count(form, 'base'), turn: count(form, 'turn') };
  const words = field(form, 'words');
  if (!isId(from.page) || from.base === null || from.turn === null || words.length > longest) return wrong();
  const at = { page: from.page, base: from.base, turn: from.turn };
  const typed = field(form, 'last');
  const last = typed === 'pressed' || typed === 'at zero' ? typed : null;
  if (field(form, 'part') === 'twist') return answer(await saveTwist(me, id, at, { words, last }));

  const file = form.get('contract');
  const contract = file instanceof File ? readContract(new Uint8Array(await file.arrayBuffer())) : null;
  const [revisions, comments] = [list(form, 'revisions'), list(form, 'comments')];
  if ((file && !contract) || !revisions || !comments) return wrong();
  // `ask` is the AI's answer whose edits go into this contract, and `without` the ones whose edits the page doesn't have.
  const without = (list(form, 'without') ?? []).map(Number);
  const saved = await saveWork(me, id, at, { reply: words, contract, revisions, comments, ask: count(form, 'ask'), without, undone: field(form, 'undone'), last });
  return saved ? answer(saved) : wrong();
}

const answer = (saved: object) => Response.json(saved, { headers: { 'Cache-Control': 'no-store' } });
const wrong = () => new Response('That can’t be saved.', { status: 400 });

// The form, or null if it is too big. One that says so is refused before it is read, so that
// the page gets an answer and not a dropped connection. The rest is counted as it arrives,
// because the length that a request gives for itself can be missing or wrong.
async function sentForm(request: Request) {
  if (Number(request.headers.get('content-length')) > mostSent) return null;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    for await (const part of request.body ?? []) {
      if ((size += part.length) > mostSent) return null;
      parts.push(new Uint8Array(part));
    }
    return await new Response(new Blob(parts), { headers: { 'Content-Type': request.headers.get('content-type') ?? '' } }).formData();
  } catch {
    return null;
  }
}
function count(form: FormData, name: string) {
  const typed = field(form, name);
  return /^\d{1,9}$/.test(typed) ? Number(typed) : null;
}
function list(form: FormData, name: string): unknown[] | null {
  const sent = field(form, name);
  if (sent.length > mostListed) return null;
  try {
    const found: unknown = JSON.parse(sent || '[]');
    return Array.isArray(found) ? found : null;
  } catch {
    return null;
  }
}
