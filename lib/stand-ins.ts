// On Vercel the site must not start with a local stand-in for a service.
// Each connector that has one adds its setting here.
type Settings = Record<string, string | undefined>;

export function refuseStandIns(settings: Settings) {
  if (!settings.VERCEL) return;
  const local = Object.entries({ FILES: 'supabase' })
    .filter(([name, live]) => settings[name] !== live)
    .map(([name, live]) => `${name} must be "${live}"`);
  if (local.length) throw new Error(`Refusing to start on Vercel: ${local.join(', ')}.`);
}
