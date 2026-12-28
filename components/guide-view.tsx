// A template's marking guide, for a company that uses it. Nothing to change here.
import type { OpenGuide } from '@/lib/open-tests';
import { label } from '@/lib/version-rules';

export function GuideView({ modelAnswer, replyGuide, twistGuide, traps }: OpenGuide) {
  return (
    <section className="mt-12 border-t pt-8" aria-labelledby="guide-heading">
      <h2 id="guide-heading" className="text-2xl font-semibold tracking-tight">Marking guide</h2>
      <p className="mt-2 text-muted-foreground">Only your company sees this. Candidates never do.</p>
      <h3 className="mt-6 font-medium">What to look for</h3>
      <ul className="mt-3 grid gap-5">
        {traps.map((trap) => (
          <li key={trap.id} className="border-l-2 pl-4">
            <p><span className="font-medium">{label(trap)}.</span> {trap.whatItDoes}</p>
            {([['Caught', trap.caught], ['Partly caught', trap.partlyCaught], ['Interview question', trap.interviewQuestion]])
              .map(([name, words]) => words && <p key={name} className="mt-1 text-sm">{name}: {words}</p>)}
          </li>
        ))}
      </ul>
      <h3 className="mt-8 font-medium">Model answer</h3>
      <p className="mt-2 whitespace-pre-wrap wrap-break-word">{modelAnswer}</p>
      {([['How to mark the reply to sales', replyGuide], ['How to mark the twist', twistGuide]] as const).map(([name, scores]) => (
        <div key={name}>
          <h3 className="mt-8 font-medium">{name}</h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5">{scores.map((words, i) => <li key={i}>{words}</li>)}</ol>
        </div>
      ))}
    </section>
  );
}
