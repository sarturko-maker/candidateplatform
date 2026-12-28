// The bar above both parts of a preview. Links here don't load ahead, so that
// nothing arrives except what a candidate would get.
import Link from 'next/link';

const style = 'text-primary underline underline-offset-4';

export function PreviewFrame({ id, draft, mine, links, children }: {
  id: string; draft: boolean; mine: boolean; links: [string, string][]; children: React.ReactNode;
}) {
  const test = `/tests/${id}`;
  const all = [...links, [`${test}/guide`, 'Guide'], ...(draft ? [[`${test}/wording`, 'Edit by hand']] : []), [test, mine && draft ? 'Finish and approve' : 'Leave the preview']];
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-baseline gap-x-6 gap-y-1 border-b px-6 py-3">
        <h1 className="text-lg font-semibold">Preview</h1>
        <p className="mr-auto text-sm">What a candidate gets. Typing in the contract here changes nothing.</p>
        <nav aria-label="Preview" className="flex gap-5 text-sm">
          {all.map(([href, name]) => <Link key={name} href={href} prefetch={false} className={style}>{name}</Link>)}
        </nav>
      </header>
      {children}
    </div>
  );
}
