import Link from 'next/link';

// Tests to look through, each on a line of its own.
export function TestList({ under, tests }: { under: string; tests: { id: string; title: string; about: string }[] }) {
  return (
    <ul className="mt-8 border-t">
      {tests.map(({ id, title, about }) => (
        <li key={id} className="border-b">
          <Link href={`${under}/${id}`} className="block px-1 py-5 hover:bg-muted">
            <span className="block text-lg font-medium">{title}</span>
            {about && <span className="mt-1 block text-muted-foreground">{about}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
