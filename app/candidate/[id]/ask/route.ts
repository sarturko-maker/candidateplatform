import { notFound } from 'next/navigation';
import { checkEdits, longestAsk, noAnswer } from '@/lib/ai-chat';
import { askHouse, asksOf, endOwn, startOwn } from '@/lib/attempt';
import { isId } from '@/lib/forms';
import { signedIn } from '@/lib/people';

export const maxDuration = 90; // Seconds. The AI has 60 to answer.
const mostSent = 1024 * 1024;

// What has been asked and answered. The page looks here if the line dropped while our AI was thinking.
export async function GET(_: Request, { params }: RouteContext<'/candidate/[id]/ask'>) {
  const me = await signedIn('candidate');
  const { id } = await params;
  if (!isId(id)) notFound();
  return answer(await asksOf(me, id));
}

// One instruction to an AI. Ours is asked from here. For a candidate's own, their browser says
// so first, asks it, and then sends what came back, and never the key.
export async function POST(request: Request, { params }: RouteContext<'/candidate/[id]/ask'>) {
  const me = await signedIn('candidate');
  const { id } = await params;
  if (!isId(id)) notFound();
  const sent = await body(request);
  if (sent?.way === 'own key' && 'ask' in sent) {
    const [ask, edits, why] = [sent.ask, checkEdits(sent.edits), sent.why];
    return Number.isSafeInteger(ask) && edits && isWords(why, 200) ? answer(await endOwn(me, id, Number(ask), edits, why && noAnswer(why))) : wrong();
  }
  const [instruction, files, model] = [sent?.instruction, sent?.files, sent?.model];
  if (!sent || !isWords(instruction, longestAsk) || !instruction.trim() || !Array.isArray(files) || files.length > 10 || !files.every((name) => isWords(name, 200))) return wrong();
  if (sent.way === 'house AI') return answer(await askHouse(me, id, { instruction, files }));
  return sent.way === 'own key' && isWords(model, 200) ? answer(await startOwn(me, id, { instruction, files, model })) : wrong();
}

const isWords = (value: unknown, most: number): value is string => typeof value === 'string' && value.length <= most;
const wrong = () => new Response('That can’t be sent.', { status: 400 });
// Nothing comes back once the main part is over.
const answer = (given: object | null) => Response.json(given ?? { over: true }, { headers: { 'Cache-Control': 'no-store' } });

async function body(request: Request): Promise<Record<string, unknown> | null> {
  if (Number(request.headers.get('content-length')) > mostSent) return null;
  try {
    const text = await request.text();
    const found: unknown = text.length <= mostSent && JSON.parse(text);
    return found && typeof found === 'object' ? found as Record<string, unknown> : null;
  } catch {
    return null;
  }
}
