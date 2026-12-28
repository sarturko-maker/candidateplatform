export const stateNames = { draft: 'Draft', live: 'Live', retired: 'Retired' };
export const kindNames = { template: 'Template', demo: 'Demo', company: 'One company’s own' };
// Who the test is for. The admin sees which company it belongs to.
export const forWhom = ({ kind, companyName }: { kind: keyof typeof kindNames; companyName: string | null }) =>
  (kind === 'company' ? `Only ${companyName}` : kindNames[kind]);

const locked = 'Its wording and guide can’t change.';
const kept = 'for a new role. Roles that already use it keep it.';
export function stateMeans({ state, kind }: { state: keyof typeof stateNames; kind: keyof typeof kindNames }, mine: boolean) {
  if (mine) return { draft: 'Draft. Nobody can use it until you approve it.', live: `Approved. You can use it for a role. ${locked}`, retired: `Retired. You can’t choose it ${kept}` }[state];
  const [draft, live] = { template: ['Companies can’t see it yet.', 'Companies can choose it.'], demo: ['Nobody can see it yet.', 'Anyone can open it, signed in or not.'],
    company: ['The company can see it, but can’t use it yet.', 'The company can use it.'] }[kind];
  return { draft: `Draft. ${draft}`, live: `Live. ${live} ${locked}`, retired: `Retired. Companies can’t choose it ${kept}` }[state];
}
