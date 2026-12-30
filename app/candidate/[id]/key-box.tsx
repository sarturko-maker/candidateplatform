'use client';

// Where a candidate types their own key, before the clock starts or in the chat.
import { CircleAlert } from 'lucide-react';
import { useRef, useState, useSyncExternalStore } from 'react';
import { useStarted } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { companies, companyList, type CompanyId } from '@/lib/own-ai';
import { forgetKey, keyNow, noKey, pickModel, tryKey, watchKey } from './own-key';

export function KeyBox() {
  const { company, models, model } = useSyncExternalStore(watchKey, keyNow, noKey);
  const [from, setFrom] = useState<CompanyId | ''>('');
  // Read once from the page and wiped, so that the key is never in React's own state.
  const box = useRef<HTMLInputElement>(null);
  const [trying, setTrying] = useState(false);
  const [problem, setProblem] = useState('');
  const started = useStarted();
  const check = async () => {
    if (!from) return;
    const typed = box.current!.value.trim();
    box.current!.value = '';
    setTrying(true);
    setProblem(await tryKey(from, typed));
    setTrying(false);
  };
  if (company) return (
    <div className="grid gap-2">
      <p role="status" className="text-sm font-medium">Your {companies[company].name} key works.</p>
      <Label htmlFor="model">Model</Label>
      <NativeSelect id="model" value={model} onChange={(e) => pickModel(e.target.value)} className="w-full">
        {models.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
      </NativeSelect>
      <Button variant="outline" className="justify-self-start" onClick={forgetKey}>Forget this key</Button>
    </div>
  );
  const name = from && companies[from].name;
  return (
    <div className="grid gap-2">
      <Label htmlFor="key-from">Which company is your key from?</Label>
      <NativeSelect id="key-from" value={from} disabled={trying || !started} onChange={(e) => { setFrom(e.target.value as CompanyId); setProblem(''); }} className="w-full">
        {!from && <NativeSelectOption value="">Choose a company</NativeSelectOption>}
        {companyList.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
      </NativeSelect>
      {from && (
        <>
          <Label htmlFor="own-key" className="mt-1">Your {name} API key</Label>
          <p id="own-key-hint" className="text-sm text-muted-foreground">It stays in this page and goes straight to {name}, never to us. Reloading or closing the page forgets it.</p>
          {/* Not a password box, or the browser would offer to keep it. The dots come from the style.
              Another company means another box, so that a key typed for one can't be sent to the next. */}
          <Input key={from} ref={box} id="own-key" type="text" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} data-1p-ignore data-lpignore="true"
            disabled={trying} aria-describedby="own-key-hint" className="[-webkit-text-security:disc]"
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void check(); } }} />
          <Button variant="outline" className="justify-self-start" disabled={trying} onClick={() => void check()}>{trying ? 'Testing the key…' : 'Test the key'}</Button>
        </>
      )}
      {problem && <p role="alert" className="flex gap-1.5 text-sm font-medium"><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />{problem}</p>}
    </div>
  );
}
