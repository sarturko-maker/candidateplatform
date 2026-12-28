// The box beside a draft for asking the AI to change it. Its answer says which
// parts changed and nothing about what is in the guide.
import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { TextField } from '@/components/form-field';
import { AiProblem, aiIsPrepared } from '@/lib/ai';
import { changedDraft } from '@/lib/drafting';
import { field, isId, listed, longest } from '@/lib/forms';
import { signedIn } from '@/lib/people';
import { changedParts } from '@/lib/version-rules';
import { instructions, replaceDraft, version } from '@/lib/versions';

async function ask(id: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('admin', 'company');
  const before = isId(id) ? await version(me, id) : null;
  if (!before) notFound();
  const change = field(form, 'change');
  if (!change) return { problem: 'Say what should change.' };
  if (change.length > longest) return { problem: 'That is too long.' };
  if (before.state !== 'draft') return { problem: 'This test isn’t a draft any more, so it can’t change.' };
  try {
    const after = await changedDraft(await instructions(me), before, change);
    const parts = changedParts(before, { ...before, ...after, traps: after.traps.map((trap, i) => ({ ...trap, id: String(i) })) });
    if (!parts.length) return { problem: 'The AI changed nothing. Say it another way, or edit the test by hand.' };
    if (!(await replaceDraft(me, id, before, after))) {
      return { problem: 'Someone changed this test while the AI was working, so its answer wasn’t saved. Reload the page and ask again.' };
    }
    revalidatePath(`/tests/${id}`, 'layout');
    return { done: `Changed ${listed(parts)}.` };
  } catch (e) {
    if (e instanceof AiProblem) return { problem: e.message };
    throw e;
  }
}

export function AskForChange({ id }: { id: string }) {
  return (
    <ActionForm action={ask.bind(null, id)} button="Change it" waiting="The AI is changing the test. This can take a minute or two.">
      <TextField name="change" label="What should change?" className="max-h-40 min-h-16"
        hint={aiIsPrepared() ? 'The AI is switched off here, so you get a prepared change whatever you ask for.' : 'Say it in your own words. The AI changes that, and whatever depends on it.'} />
    </ActionForm>
  );
}
