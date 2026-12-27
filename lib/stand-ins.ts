// On Vercel the site must not start with a local stand-in for a service.
// Each connector that has one adds its setting here.
type Settings = Record<string, string | undefined>;

export function refuseStandIns(settings: Settings) {
  if (!settings.VERCEL) return;
  const wrong = Object.entries({ FILES: 'supabase', SIGN_IN: 'supabase', MAIL: 'resend' })
    .filter(([name, live]) => settings[name] !== live)
    .map(([name, live]) => `${name} must be "${live}"`);
  if (!settings.SITE_URL?.startsWith('https://')) wrong.push('SITE_URL must be the site’s own https address');
  if (wrong.length) throw new Error(`Refusing to start on Vercel: ${wrong.join(', ')}.`);
}
