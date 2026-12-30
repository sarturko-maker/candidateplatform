// The AI companies whose keys a candidate can use, and the models that work here. A page may
// connect to these addresses and to no others (next.config.ts). Everything here is public.
//
// `models` has only those that we have tried on a contract. The first one is picked to begin with.
// The rest wait in `untried`, which nobody is offered. scripts/try-models.ts tries both lists, and
// a model that passes moves to `models`. A company with none there isn't offered at all.
export type CompanyId = 'anthropic' | 'openai' | 'openrouter' | 'fireworks';
export type Model = { id: string; name: string };
export type Company = {
  id: CompanyId;
  name: string;
  address: string; // Where its keys go, and nowhere else.
  keys: RegExp; // How its keys begin, to stop one from going to the wrong company. Never an admin's key.
  models: Model[];
  untried: Model[];
};

export const companies: Record<CompanyId, Company> = {
  anthropic: { id: 'anthropic', name: 'Anthropic', address: 'https://api.anthropic.com/v1/', keys: /^sk-ant-(?!admin)/, models: [], untried: [
    { id: 'claude-opus-5-6', name: 'Claude Opus 5.6' },
    { id: 'claude-fable-5-2', name: 'Claude Fable 5.2' },
    { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6' },
    { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' },
  ] },
  openai: { id: 'openai', name: 'OpenAI', address: 'https://api.openai.com/v1/', keys: /^sk-(?!ant-|or-|admin-)/, models: [], untried: [
    { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol' },
    { id: 'gpt-6.3-astra', name: 'GPT-6.3 Astra' },
    { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra' },
    { id: 'gpt-6-luna', name: 'GPT-6 Luna' },
  ] },
  openrouter: { id: 'openrouter', name: 'OpenRouter', address: 'https://openrouter.ai/api/v1/', keys: /^sk-or-/, models: [], untried: [
    { id: 'anthropic/claude-opus-5.6', name: 'Claude Opus 5.6' },
    { id: 'anthropic/claude-sonnet-5.6', name: 'Claude Sonnet 5.6' },
    { id: 'openai/gpt-6.3-astra', name: 'GPT-6.3 Astra' },
    { id: 'openai/gpt-6.2-sol', name: 'GPT-6.2 Sol' },
    { id: 'google/gemini-4-argon', name: 'Gemini 4 Argon' },
    { id: 'google/gemini-3.8-flash', name: 'Gemini 3.8 Flash' },
    { id: 'mistralai/mistral-large-4-0', name: 'Mistral Large 4' },
    { id: 'moonshotai/kimi-k3.1-pro', name: 'Kimi K3.1 Pro' },
  ] },
  // Fireworks doesn't say how its keys begin, so this only turns away beginnings that belong to others:
  // "sk-" to the three above and more, and the rest to Groq, xAI, Google and Hugging Face.
  fireworks: { id: 'fireworks', name: 'Fireworks', address: 'https://api.fireworks.ai/inference/v1/', keys: /^(?!sk-|gsk_|xai-|AIza|hf_)/, models: [
    { id: 'accounts/fireworks/models/kimi-k3p2-flash', name: 'Kimi K3.2 Flash' },
  ], untried: [
    { id: 'accounts/fireworks/models/deepseek-v4p1-flash-1214', name: 'DeepSeek V4.1 Flash' },
  ] },
};
// The companies that a candidate can choose from.
export const companyList = Object.values(companies).filter(({ models }) => models.length);
export const ownModel = (id: string) => Object.values(companies).flatMap(({ models }) => models).find((model) => model.id === id);
