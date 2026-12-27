import type { Metadata } from 'next';
import { SignedInPage } from '@/components/signed-in-page';
import { signedIn } from '@/lib/people';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Your tests – ${siteName}` };

// Chunk 5 puts the tiles here, one for each invitation.
export default async function CandidateHome() {
  const me = await signedIn('candidate');
  return (
    <SignedInPage me={me} title="Your tests">
      <p className="mt-4">Invitations from employers will be listed here.</p>
    </SignedInPage>
  );
}
