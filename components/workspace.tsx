'use client';

// The email and the files on the left, and the contract in the widest part. A file
// opens as a tab beside the contract. A candidate's test and its preview both use this.
import { FileText, Mail, MessageSquareText, PanelLeftClose, PanelLeftOpen, PencilLine } from 'lucide-react';
import type { PanelImperativeHandle } from 'react-resizable-panels';
import { createContext, useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

export type Paper = { name: string; text: string };
export const emailName = 'Email';
// How many times someone has moved the line between the chat and the contract. The contract
// fits its new room each time.
export const LineMoves = createContext(0);

type Props = {
  papers: Paper[]; // The first one's tab is open from the start.
  start?: string; // The tab that is open at the start.
  contract: React.ReactNode;
  top?: React.ReactNode; // Above the list of files.
  writing?: { name: string; box: React.ReactNode }; // Below it, such as the reply.
  chat?: { open: boolean; box: React.ReactNode }; // Between the files and the contract. `open` is how it starts.
  onOpen?: (name: string) => void; // Each time someone opens the email or a file.
};

// With less room than this, the contract needs all of it. The files then fold down to a strip of icons, and open over the contract.
// The AI chat takes 300 pixels more while it is open. People can make it wider, up to half of what it shares with the contract.
const chatWidth = { least: 240, start: 300, most: '50%' };
const roomy = (chatting: boolean) => `(min-width: ${chatting ? 1570 : 1270}px)`;
const watch = (chatting: boolean) => (changed: () => void) => {
  const query = matchMedia(roomy(chatting));
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

export function Workspace({ papers, start = 'Contract', contract, top, writing, chat, onOpen }: Props) {
  const [chatting, setChatting] = useState(chat?.open ?? false);
  const panel = useRef<PanelImperativeHandle>(null);
  const width = useRef(chatWidth.start); // The chat's last width, to open it at again.
  const [moves, setMoves] = useState(0);
  const [open, setOpen] = useState([start === 'Contract' ? papers[0].name : start]);
  const [tab, setTab] = useState(start);
  const [folded, setFolded] = useState<boolean>();
  const wide = useSyncExternalStore(useCallback((changed: () => void) => watch(chatting)(changed), [chatting]), () => matchMedia(roomy(chatting)).matches, () => !chatting);
  const closed = folded ?? !wide;
  const show = (name: string) => {
    setOpen((now) => (name === 'Contract' || now.includes(name) ? now : [...now, name]));
    setTab(name);
    onOpen?.(name);
    if (!wide) setFolded(true);
  };
  const Icon = closed ? PanelLeftOpen : PanelLeftClose;

  const tabs = (
    <Tabs value={tab} onValueChange={(name) => setTab(name as string)} className="h-full min-w-0 flex-1 gap-0">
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
  );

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
        {chat && (
          <Button variant="ghost" size="icon" aria-expanded={chatting} aria-controls="chat" title="AI chat" className="mt-auto" onClick={() => (chatting ? panel.current?.collapse() : panel.current?.resize(width.current))}>
            <MessageSquareText aria-hidden /><span className="sr-only">AI chat</span>
          </Button>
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
      {chat ? (
        <LineMoves value={moves}>
          <ResizablePanelGroup className="min-w-0 flex-1" onLayoutChanged={(_, { isUserInteraction }) => { if (isUserInteraction) setMoves((n) => n + 1); }}>
            <ResizablePanel id="chat" panelRef={panel} defaultSize={chat.open ? chatWidth.start : 0} minSize={chatWidth.least} maxSize={chatWidth.most}
              collapsible groupResizeBehavior="preserve-pixel-size"
              onResize={({ inPixels }) => { setChatting(inPixels > 0); if (inPixels) width.current = inPixels; }}>
              {/* Folded away and not taken out, like the files. */}
              <div className={cn('h-full', !chatting && 'hidden')}>{chat.box}</div>
            </ResizablePanel>
            <ResizableHandle withHandle disableDoubleClick disabled={!chatting} aria-label="Width of the AI chat" title="Drag to change the width"
              className={cn('[&>div]:h-10 [&>div]:w-1.5 [&>div]:bg-muted-foreground/60', !chatting && 'invisible')} /> {/* Without a place on the page, it would lose the numbers that a screen reader reads out. */}
            <ResizablePanel id="beside">{tabs}</ResizablePanel>
          </ResizablePanelGroup>
        </LineMoves>
      ) : tabs}
    </div>
  );
}
