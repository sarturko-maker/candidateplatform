// Stands in for the AI service, so that the checks can see what the site sends
// it and how the site copes with a bad answer. It never leaves this computer.
import { createServer, type IncomingHttpHeaders, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

type Sent = {
  headers: IncomingHttpHeaders;
  body: { model: string; messages: { role: string; content: string }[] } & Record<string, unknown>;
};
type Reply = (response: ServerResponse) => void;

export const madeUpKey = 'made-up-key-0123456789';

export const send = (status: number, body: unknown, headers: Record<string, string> = {}): Reply => (response) => {
  response.writeHead(status, { 'content-type': 'application/json', ...headers });
  response.end(typeof body === 'string' ? body : JSON.stringify(body));
};
// What the service sends when all is well, with the AI's own words inside it.
export const answer = (content: unknown, finish = 'stop') => send(200, {
  choices: [{ finish_reason: finish, message: { role: 'assistant', content: typeof content === 'string' || content === null ? content : JSON.stringify(content) } }],
  usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
});
export const nothing: Reply = () => {}; // Never answers.

// Gives each reply in turn, then repeats the last. Switches the "live" AI on, at this address.
export async function pretendAi(...replies: Reply[]) {
  const sent: Sent[] = [];
  const server = createServer(async (request, response) => {
    let text = '';
    for await (const part of request) text += part;
    sent.push({ headers: request.headers, body: JSON.parse(text) });
    replies[Math.min(sent.length, replies.length) - 1](response);
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const before = { ...process.env };
  Object.assign(process.env, {
    AI: 'live', AI_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}/chat`, AI_MODEL: 'made-up-model', AI_KEY: madeUpKey,
  });
  return {
    sent,
    // What the site told the AI to do, and the material it gave it.
    told: (i = 0) => sent[i].body.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n'),
    given: (i = 0) => JSON.parse(sent[i].body.messages.find((m) => m.role === 'user')!.content),
    stop: async () => {
      for (const name of ['AI', 'AI_URL', 'AI_MODEL', 'AI_KEY']) {
        if (before[name] === undefined) delete process.env[name];
        else process.env[name] = before[name];
      }
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    },
  };
}
