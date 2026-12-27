import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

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
