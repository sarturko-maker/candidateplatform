// On Vercel the site must not start with a local stand-in for a service.
// Each connector that has one adds its setting here.
type Settings = Record<string, string | undefined>;

// True only if the database is on the same computer as the site. No setting, or
// one that can't be read, counts as somewhere else.
export function databaseIsHere(address = process.env.DATABASE_URL) {
  if (!address || !URL.canParse(address)) return false;
  return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(address).hostname);
}

export function refuseStandIns(settings: Settings) {
  if (!settings.VERCEL) return;
  const wrong = Object.entries({ FILES: 'supabase', SIGN_IN: 'supabase', MAIL: 'resend', AI: 'live' })
    .filter(([name, live]) => settings[name] !== live)
    .map(([name, live]) => `${name} must be "${live}"`);
  if (!settings.SITE_URL?.startsWith('https://')) wrong.push('SITE_URL must be the site’s own https address');
  if (!settings.CONTACT_EMAIL?.includes('@') || settings.CONTACT_EMAIL.endsWith('.example')) wrong.push('CONTACT_EMAIL must be a real address');
  if (wrong.length) throw new Error(`Refusing to start on Vercel: ${wrong.join(', ')}.`);
}
