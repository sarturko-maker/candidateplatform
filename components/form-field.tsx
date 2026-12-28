import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { longest } from '@/lib/forms';

type Props = React.ComponentProps<'input'> & { name: string; label: string; hint?: string };

// One labelled box in a form, with a hint under the label if it needs one.
export function FormField({ name, label, hint, ...box }: Props) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      {hint && <p id={`${name}-hint`} className="text-sm text-muted-foreground">{hint}</p>}
      <Input id={name} name={name} aria-describedby={hint && `${name}-hint`} {...box} />
    </div>
  );
}

// The same with a large box, which grows as it fills.
export function TextField({ name, label, hint, ...box }: React.ComponentProps<'textarea'> & Pick<Props, 'name' | 'label' | 'hint'>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      {hint && <p id={`${name}-hint`} className="text-sm text-muted-foreground">{hint}</p>}
      <Textarea id={name} name={name} aria-describedby={hint && `${name}-hint`} maxLength={longest} className="min-h-24" {...box} />
    </div>
  );
}
