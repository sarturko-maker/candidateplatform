import { buttonVariants } from '@/components/ui/button';
import { contactEmail } from '@/lib/site';
import { cn } from '@/lib/utils';

// For a test made to order, or more candidates than the trial has. The address is
// written out too, because the button does nothing without an email program.
export function ContactUs({ children = 'Want us to write a test for you?' }: { children?: React.ReactNode }) {
  const email = contactEmail();
  return (
    <aside aria-label="Contact us" className="mt-14 flex flex-wrap items-center gap-x-6 gap-y-4 border-t pt-8">
      <div className="mr-auto">
        <p className="font-medium">{children}</p>
        <p className="text-sm text-muted-foreground">Write to {email}</p>
      </div>
      <a href={`mailto:${email}`} className={cn(buttonVariants({ variant: 'outline', size: 'lg' }))}>Contact us</a>
    </aside>
  );
}
