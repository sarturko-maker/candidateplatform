import { Clock } from 'lucide-react';
import type { Metadata } from 'next';
import { revalidatePath } from 'next/cache';
import { notFound, redirect, RedirectType } from 'next/navigation';
import { ActionForm, type Outcome } from '@/components/action-form';
import { TextField } from '@/components/form-field';
import { SignedInPage } from '@/components/signed-in-page';
import { emailName } from '@/components/workspace';
import { aiIsPrepared } from '@/lib/ai';
import { houseAsks } from '@/lib/ai-chat';
import { acceptRules, asksOf, attempt, begin, chooseRoute, type Attempt, type Route } from '@/lib/attempt';
import { madeUpNumber } from '@/lib/contract';
import { field, isId, listed, longest, showDay, showMinutes } from '@/lib/forms';
import { companyList } from '@/lib/own-ai';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';
import { replyWords, twistWords } from '@/lib/words';
import { Begin } from './begin';
import { KeyBox } from './key-box';
import { Sitting } from './sitting';
import { Twist } from './twist';

export const metadata: Metadata = { title: `Your test – ${siteName}` };

const moved = { problem: 'That didn’t go through, because this test has moved on. Reload the page.' };

async function accept(id: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('candidate');
  const needs = field(form, 'needs');
  if (needs.length > longest) return { problem: 'That is too long.' };
  if (!isId(id) || !(await acceptRules(me, id, needs))) return moved;
  revalidatePath(`/candidate/${id}`);
  return null;
}

const ownCompanies = new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(companyList.map(({ name }) => name));
const ways: { route: Route; name: string; what: string }[] = [
  { route: 'by hand', name: 'By hand', what: 'You type straight into the contract. You can still open the AI chat later.' },
  { route: 'house AI', name: 'With our AI', what: 'You can still edit the contract yourself. An AI beside it can make edits when you ask, up to ' + houseAsks + ' times.' },
  { route: 'own key', name: 'With your own AI key', what: 'You can still edit the contract yourself. The AI beside it runs on your own key, from ' + ownCompanies + '.' },
];

async function choose(id: string, _: Outcome, form: FormData): Promise<Outcome> {
  'use server';
  const me = await signedIn('candidate');
  const way = ways.find(({ route }) => route === field(form, 'route'));
  if (!way) return { problem: 'Choose how to work.' };
  if (!isId(id) || !(await chooseRoute(me, id, way.route))) return moved;
  revalidatePath(`/candidate/${id}`);
  redirect(`/candidate/${id}`, RedirectType.replace);
}

async function start(id: string): Promise<Outcome> {
  'use server';
  const me = await signedIn('candidate');
  if (!isId(id) || !(await begin(me, id))) return moved;
  revalidatePath(`/candidate/${id}`);
  return null;
}

// The screen for the stage that the test is at, by the database's clock.
export default async function Test({ params, searchParams }: PageProps<'/candidate/[id]'>) {
  const me = await signedIn('candidate');
  const { id } = await params;
  const test = isId(id) ? await attempt(me, id) : null;
  if (!test) notFound();
  const { state, copy } = test;
  if (state === 'running' || state === 'twist') {
    const papers = [{ name: emailName, text: copy.email }, ...copy.files];
    const same = { id, title: `${test.jobTitle}, ${test.company}`, author: test.author, saves: test.saves, msLeft: test.msLeft };
    return state === 'running'
      ? <Sitting {...same} papers={papers} actsFor={copy.actsFor} reply={test.reply} twistMinutes={test.twistMinutes}
          route={test.route} chat={{ ...await asksOf(me, id), prepared: aiIsPrepared() }} />
      : <Twist {...same} papers={[...papers, { name: 'Your reply', text: test.reply }]} twist={copy.twist} answer={test.twistAnswer} />;
  }

  const over = state === 'done';
  const choosing = !test.route || !!(await searchParams).choose;
  const screen = over ? <Finished {...test} />
    : test.closed ? <p className="mt-6">The last day to take this test was {showDay(test.closesOn)}. If you think that is a mistake, ask {test.company}.</p>
    : test.waiting ? <Waiting {...test} />
    : state === 'invited' ? <Rules {...test} />
    : choosing ? <Choose {...test} /> : <Brief {...test} />;
  const title = over ? 'Thank you. You’ve handed in' : test.closed ? 'This test has closed' : test.waiting ? `Waiting for ${test.company}`
    : state === 'invited' ? 'Before you start' : choosing ? 'Choose how to work' : 'Your brief';
  return (
    <SignedInPage me={me} title={title} note={over || test.closed ? undefined : <NotStarted />}>
      <p className="mt-2 text-muted-foreground">{test.jobTitle}, {test.company}</p>
      <div className="max-w-2xl">{screen}</div>
      <p className="mt-12"><a href="/candidate" className={link}>Back to your tests</a></p>
    </SignedInPage>
  );
}

const link = 'text-primary underline underline-offset-4';
const NotStarted = () => (
  <p className="mb-6 flex w-fit items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm font-medium"><Clock aria-hidden className="size-4" />The clock hasn’t started</p>
);
const Practise = ({ id }: { id: string }) => (
  <p className="mt-8">New to this editor? <a href={`/candidate/${id}/practice`} className={link}>Practise on another contract</a> first. Nobody sees what you do there, and it isn’t saved.</p>
);
const List = ({ title, children }: { title: string; children: string[] }) => (
  <section>
    <h2 className="mt-8 text-xl font-semibold">{title}</h2>
    <ul className="mt-3 list-disc space-y-2 pl-5">{children.map((line) => <li key={line}>{line}</li>)}</ul>
  </section>
);

const OwnModels = () => (
  <dl className="mt-3 grid gap-3">
    {companyList.map(({ id, name, models }) => <div key={id}><dt className="font-medium">{name}</dt><dd>{listed(models.map((model) => model.name))}</dd></div>)}
  </dl>
);

function Rules({ id, company, mainMinutes, twistMinutes }: Attempt) {
  return (
    <>
      <List title="What happens">{[
        'You get an email from a sales manager, a few files and a one-page contract from the other side. You mark up the contract and write a short reply to the email.',
        'Some clauses need changing and some don’t.',
        `You have ${showMinutes(mainMinutes)} for that. Then you are told a new fact, and have ${showMinutes(twistMinutes)} to say what it changes.`,
        'The clock starts when you press Begin, which comes later. After that it doesn’t stop, even if you close the page. Your work is saved as you go.',
        'You have one go. You can’t change your work after you hand it in.',
      ]}</List>
      <List title="What we record, and who sees it">{[
        'We keep your changes to the contract, your reply and your answer about the new fact.',
        'We also record how you work: the way of working you choose, when you first open each file, when you make each change, to the minute, the order in which you change the clauses, and when you hand in. If you use our AI or your own, we record what you ask it and what you do with its suggestions.',
        'If you want to use your own AI key, make a new one with a small spending limit and delete it afterwards. It stays in the page you have open and goes straight to the AI company. We never see it.',
        'We don’t record each key you press, your mouse, or anything else on your screen.',
        `${company} sees all of this, with your name.`,
        `The people who run this site look at your work only if ${company} needs help.`,
        `AI may explain to ${company} how you approached the work. It gives no score. ${company} gets your whole answer too, and any decision is theirs.`,
      ]}</List>
      <section>
        <h2 className="mt-8 text-xl font-semibold">If you use your own AI key</h2>
        <p className="mt-3">Nobody needs one. If you want to use yours, it has to be from {ownCompanies}, and these models work here.</p>
        <OwnModels />
      </section>
      <Practise id={id} />
      <ActionForm action={accept.bind(null, id)} button="Accept and carry on">
        <TextField name="needs" label="Do you need extra time or another format? (optional)"
          hint={`Say what would help. You don’t have to say why. ${company} reads this, and your test opens once they have answered.`} />
      </ActionForm>
    </>
  );
}

const Waiting = ({ id, company, closesOn }: Attempt) => (
  <>
    <p className="mt-6">We’ve passed on what you asked for. Your test opens once {company} has answered, so look at this page again later. The last day to take it is {showDay(closesOn)}.</p>
    <Practise id={id} />
  </>
);

const Choose = ({ id, route }: Attempt) => (
  <>
    <p className="mt-6">Your test starts with this choice. We record it, and no choice is better than another.</p>
    <ActionForm action={choose.bind(null, id)} button="Continue" wide>
      <fieldset className="grid gap-3">
        <legend className="sr-only">How to work</legend>
        {ways.map((way) => (
          <label key={way.route} className="flex gap-4 rounded-2xl border border-input p-5 has-checked:border-foreground has-checked:bg-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
            <input type="radio" name="route" value={way.route} required defaultChecked={way.route === route}
              className="mt-1 size-4 shrink-0 accent-foreground outline-none" />
            <span>
              <span className="block font-medium">{way.name}</span>
              <span className="mt-1 block text-foreground/75">{way.what}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </ActionForm>
    <Practise id={id} />
  </>
);

const Brief = ({ id, copy, route, mainMinutes, twistMinutes }: Attempt) => (
  <>
    <p className="mt-6 text-lg">You act for: {copy.actsFor}</p>
    <List title="What to do">{[
      'Read the email from the sales manager, and the files.',
      'Change what needs changing in the contract. Every change is tracked.',
      `Reply to the sales manager in up to ${replyWords} words: what has to change, what can stay and what you still need to know.`,
      `Hand in. You then hear something new, and say what it changes in up to ${twistWords} words.`,
    ]}</List>
    <h2 className="mt-8 text-xl font-semibold">How long it takes</h2>
    <p className="mt-3">{showMinutes(mainMinutes)} for the contract and the reply, and then {showMinutes(twistMinutes)} for what is new.</p>
    <p className="mt-3">You chose to work {ways.find((way) => way.route === route)?.name.replace(/^./, (first) => first.toLowerCase())}. <a href={`/candidate/${id}?choose=yes`} className={link}>Choose again</a></p>
    {route === 'own key' && (
      <section>
        <h2 className="mt-8 mb-3 text-xl font-semibold">Your own AI key</h2>
        <KeyBox />
        <p className="mt-3 text-sm text-muted-foreground">Testing it is free. You can also begin without it and add it later, but the clock will be running.</p>
        <h3 className="mt-6 font-medium">Models that work here</h3>
        <OwnModels />
      </section>
    )}
    <Practise id={id} />
    <Begin action={start.bind(null, id)} address={`/candidate/${id}/practice/contract`} author={madeUpNumber} />
  </>
);

const Finished = ({ company }: Attempt) => (
  <p className="mt-6">{company} has your work, and there is nothing more to do. You can close this page.</p>
);
