import { get, put } from '@/lib/files';
import { applyAiEdits } from '@/lib/redline';
import { preparedEdit } from '@/lib/sample-contract';
import { isTrialId, trialAuthor, trialFile } from '@/lib/trial';

// Puts the prepared AI edit into the contract as last saved.
export async function POST(_: Request, { params }: RouteContext<'/editor/[id]/ai-edit'>) {
  const { id } = await params;
  const saved = isTrialId(id) ? await get(trialFile(id)) : null;
  if (!saved) return new Response('No such contract.', { status: 404 });
  const nextSecond = Math.ceil(Date.now() / 1000) * 1000;
  // Signed with the candidate's number, never as the AI.
  const { file, applied } = await applyAiEdits(saved, [preparedEdit], trialAuthor, nextSecond);
  if (applied.length) await put(trialFile(id), file);
  return Response.json({ applied: applied.length });
}
