'use client';

// The email and the files on the left, and the contract in the widest part. A file
// opens as a tab beside the contract. A candidate's test and its preview both use this.
import { FileText, Mail, PanelLeftClose, PanelLeftOpen, PencilLine } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

export type Paper = { name: string; text: string };
export const emailName = 'Email';

type Props = {
  papers: Paper[]; // The first one's tab is open from the start.
  start?: string; // The tab that is open at the start.
  contract: React.ReactNode;
  top?: React.ReactNode; // Above the list of files.
  writing?: { name: string; box: React.ReactNode }; // Below it, such as the reply.
};

// With less room than this, the contract needs all of it, so that no card beside it is
// cut off. The files then fold down to a strip of icons, and open over the contract.
const roomy = '(min-width: 1270px)';
const watch = (changed: () => void) => {
  const query = matchMedia(roomy);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

export function Workspace({ papers, start = 'Contract', contract, top, writing }: Props) {
  const [open, setOpen] = useState([start === 'Contract' ? papers[0].name : start]);
  const [tab, setTab] = useState(start);
  const [folded, setFolded] = useState<boolean>();
  const wide = useSyncExternalStore(watch, () => matchMedia(roomy).matches, () => true);
  const closed = folded ?? !wide;
  const show = (name: string) => {
    setOpen((now) => (name === 'Contract' || now.includes(name) ? now : [...now, name]));
    setTab(name);
    if (!wide) setFolded(true);
  };
  const Icon = closed ? PanelLeftOpen : PanelLeftClose;

  return (
    <div className="relative flex min-h-0 flex-1">
      <div className="flex w-11 shrink-0 flex-col items-center gap-1 border-r py-2">
        <Button variant="ghost" size="icon" aria-expanded={!closed} aria-controls="files" title="Files and writing" onClick={() => setFolded(!closed)}>
          <Icon aria-hidden /><span className="sr-only">Files and writing</span>
        </Button>
        {closed && papers.map(({ name }) => (
          <Button key={name} variant="ghost" size="icon" title={name} onClick={() => show(name)}>
            {name === emailName ? <Mail aria-hidden /> : <FileText aria-hidden />}<span className="sr-only">{name}</span>
          </Button>
        ))}
        {closed && writing && (
          <Button variant="ghost" size="icon" title={writing.name} onClick={() => setFolded(false)}><PencilLine aria-hidden /><span className="sr-only">{writing.name}</span></Button>
        )}
      </div>
      {/* Folded away and not taken out, so that nothing typed here is lost. */}
      <div id="files" className={cn('w-64 shrink-0 overflow-y-auto border-r bg-background px-4 py-4', closed && 'hidden',
        !wide && 'absolute inset-y-0 left-11 z-20 w-80 shadow-lg')}>
        {top}
        <h2 className="text-sm font-semibold">Files</h2>
        <ul className="mt-1.5 -ml-2.5">
          {papers.map(({ name }) => (
            <li key={name}>
              <Button variant="ghost" className="w-full justify-start" aria-pressed={tab === name} onClick={() => show(name)}>
                {name === emailName ? <Mail aria-hidden /> : <FileText aria-hidden />}{name}
              </Button>
            </li>
          ))}
        </ul>
        {writing?.box}
      </div>
      <Tabs value={tab} onValueChange={(name) => setTab(name as string)} className="min-w-0 flex-1 gap-0">
        <TabsList variant="line" className="h-11! w-full shrink-0 justify-start gap-4 border-b px-5">
          {['Contract', ...open].map((name) => (
            <TabsTrigger key={name} value={name} className="flex-none text-foreground/70">{name}</TabsTrigger>
          ))}
        </TabsList>
        <div className="relative min-h-0 flex-1">
          {/* Out of sight behind another tab, the contract keeps its size, or the editor would lose its place. */}
          <div role="tabpanel" aria-label="Contract" className={cn('absolute inset-0', tab !== 'Contract' && 'invisible')}>{contract}</div>
          {papers.filter(({ name }) => open.includes(name)).map(({ name, text }) => (
            <TabsContent key={name} value={name} className="absolute inset-0 overflow-y-auto bg-background px-8 py-6 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset">
              <p className="max-w-2xl text-[15px] leading-relaxed whitespace-pre-wrap wrap-break-word">{text || 'Empty'}</p>
            </TabsContent>
          ))}
        </div>
      </Tabs>
    </div>
  );
}
