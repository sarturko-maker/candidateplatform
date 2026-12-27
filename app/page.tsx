import { buttonVariants } from '@/components/ui/button';
import { siteName } from '@/lib/site';

const steps = [
  'You invite a candidate by email.',
  'They redline a one-page contract and reply to a sales manager, in 30 minutes.',
  'Someone on your team marks the answer, using our guide.',
  'You get a one-page result to use at the interview.',
];

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <p className="font-medium">{siteName}</p>
      <h1 className="mt-10 text-4xl font-semibold tracking-tight">
        See how a contracts lawyer works before the interview
      </h1>
      <p className="mt-4 text-lg">
        Candidates redline a one-page contract against the clock. A person marks the answer.
      </p>
      <a href="#how-it-works" className={buttonVariants({ size: 'lg', className: 'mt-8' })}>
        How it works
      </a>
      <section id="how-it-works" aria-labelledby="how-it-works-title" className="mt-20 border-t pt-10">
        <h2 id="how-it-works-title" className="text-2xl font-semibold tracking-tight">
          How it works
        </h2>
        <ol className="mt-4 list-decimal space-y-3 pl-5">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
    </main>
  );
}
