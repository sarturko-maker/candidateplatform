import { CircleAlert } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { longest } from '@/lib/forms';

type Help = {
  name: string;
  label: string;
  hint?: string; // Always there, under the label.
  example?: string; // Folded away until someone asks for it.
  note?: string; // What needs another look in this box, and how to put it right.
};
const describedBy = ({ name, hint, note }: Help) =>
  [hint && `${name}-hint`, note && `${name}-note`].filter(Boolean).join(' ') || undefined;

function Field({ name, label, hint, example, note, children }: Help & { children: React.ReactNode }) {
  return (
    <div className="grid scroll-mt-6 gap-2" id={`${name}-box`}>
      <Label htmlFor={name}>{label}</Label>
      {hint && <p id={`${name}-hint`} className="text-sm text-muted-foreground">{hint}</p>}
      {example && (
        <details className="text-sm">
          <summary className="w-fit cursor-pointer text-primary">See an example<span className="sr-only">: {label}</span></summary>
          <p className="mt-2 border-l-2 pl-3 whitespace-pre-wrap text-muted-foreground">{example}</p>
        </details>
      )}
      {children}
      {note && (
        <p id={`${name}-note`} className="flex gap-2 text-sm font-medium">
          <CircleAlert aria-hidden className="size-5 shrink-0" />{note}
        </p>
      )}
    </div>
  );
}

// One labelled box in a form, with any help beside it.
export function FormField({ label, hint, example, note, ...box }: React.ComponentProps<'input'> & Help) {
  const help = { name: box.name, label, hint, example, note };
  return <Field {...help}><Input id={box.name} aria-describedby={describedBy(help)} {...box} /></Field>;
}

// The same with a large box, which grows as it fills.
export function TextField({ label, hint, example, note, ...box }: React.ComponentProps<'textarea'> & Help) {
  const help = { name: box.name, label, hint, example, note };
  return (
    <Field {...help}>
      <Textarea id={box.name} aria-describedby={describedBy(help)} maxLength={longest} className="min-h-24" {...box} />
    </Field>
  );
}
