import { get, put } from '@/lib/files';
import { isTrialId, sentContract, trialFile, wordType } from '@/lib/trial';

type Context = RouteContext<'/editor/[id]/contract'>;

export async function GET(_: Request, { params }: Context) {
  const { id } = await params;
  const file = isTrialId(id) ? await get(trialFile(id)) : null;
  if (!file) return new Response('No such contract.', { status: 404 });
  return new Response(file, { headers: { 'Content-Type': wordType, 'Cache-Control': 'no-store' } });
}

export async function PUT(request: Request, { params }: Context) {
  const { id } = await params;
  if (!isTrialId(id) || !(await get(trialFile(id)))) return new Response('No such contract.', { status: 404 });
  const file = await sentContract(request);
  if (!file) return new Response('That is not a Word file, or it is over 1 MB.', { status: 400 });
  await put(trialFile(id), file);
  return new Response(null, { status: 204 });
}
