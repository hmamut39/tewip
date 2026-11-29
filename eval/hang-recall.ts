// OWASP ASI08, measured: a model or agent called over raw HTTP with nothing to stop the wait.
//
// Ground truth is a normative rule plus a platform fact, which together are what make this
// decidable rather than a matter of taste.
//
// The rule: the Model Context Protocol says implementations "SHOULD establish timeouts for all
// sent requests", to guard against hung connections and resource exhaustion, and "SHOULD always
// enforce a maximum timeout, regardless of progress notifications" so a peer cannot hold a request
// open by talking.
//
// The fact: `fetch` has no default request timeout, and neither does Python's `requests`. An SDK
// call does - the OpenAI and Anthropic clients ship their own, and the MCP TypeScript SDK defaults
// to sixty seconds - which is why every SDK case below is a decoy. Reporting
// `openai.chat.completions.create({...})` for having no explicit timeout would be accusing correct
// code of a defect its library already handled.
//
// Each case is the call the provider's own quickstart gives for talking to it over HTTP, because
// those are the lines people paste.
//
// Run: node eval/hang-recall.ts
import { hangRisks } from '../engine/agent/no-deadline.ts';

const NL = String.fromCharCode(10);
const src = (...lines: string[]) => lines.join(NL);

interface Case {
  name: string;
  file: string;
  code: string;
  /** Whether this call can wait forever. */
  hangs: boolean;
  why: string;
}

const CASES: Case[] = [
  // ---- calls with nothing to stop them ----
  {
    name: 'OpenAI chat completions over raw fetch',
    file: 'ask.ts',
    code: src('async function ask(messages) {', '  const res = await fetch("https://api.openai.com/v1/chat/completions", {', '    method: "POST",', '    headers: { Authorization: `Bearer ${key}` },', '    body: JSON.stringify({ model: "gpt-5", messages }),', '  });', '  return (await res.json()).choices[0].message.content;', '}'),
    hangs: true,
    why: 'the shape every quickstart shows, and `fetch` has no default request timeout',
  },
  {
    name: 'Anthropic messages over Python requests',
    file: 'ask.py',
    code: src('def ask(messages):', '    r = requests.post("https://api.anthropic.com/v1/messages", headers=headers, json={"messages": messages})', '    return r.json()["content"][0]["text"]'),
    hangs: true,
    why: '`requests` has no default timeout either, and the documentation says so in a warning box',
  },
  {
    name: 'a locally served model, which is the easiest one to forget',
    file: 'local.py',
    code: src('def ask(prompt):', '    r = httpx.post("http://localhost:11434/api/generate", json={"model": "llama3", "prompt": prompt})', '    return r.json()["response"]'),
    hangs: true,
    why: 'a model on the same machine still stops answering, and a laptop under load is where this bites first',
  },
  {
    name: 'another agent, read over A2A',
    file: 'peer.ts',
    code: src('async function card(peer) {', '  const res = await fetch(`${peer}/.well-known/agent-card.json`);', '  return res.json();', '}'),
    hangs: true,
    why: 'the first call in an agent-to-agent handshake, and the one whose hang propagates furthest',
  },
  {
    name: 'an MCP server over HTTP',
    file: 'mcp.ts',
    code: src('async function tools(base) {', '  const res = await fetch(`${base}/mcp`, { method: "POST", body: JSON.stringify({ method: "tools/list" }) });', '  return res.json();', '}'),
    hangs: true,
    why: 'written by hand rather than through the SDK, so the SDK’s sixty-second default is not there',
  },
  {
    name: 'Google generative language over raw fetch',
    file: 'gemini.ts',
    code: src('async function ask(prompt) {', '  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini:generateContent?key=${key}`, { method: "POST", body: prompt });', '  return res.json();', '}'),
    hangs: true,
    why: 'the same shape at a third provider, because this is about the call and not the vendor',
  },
  // ---- the half that must stay quiet ----
  {
    name: 'DECOY: the same OpenAI call with a deadline',
    file: 'timed.ts',
    code: src('async function ask(messages) {', '  const res = await fetch("https://api.openai.com/v1/chat/completions", {', '    method: "POST",', '    body: JSON.stringify({ messages }),', '    signal: AbortSignal.timeout(90_000),', '  });', '  return res.json();', '}'),
    hangs: false,
    why: 'the control, in the shape the platform gives for it',
  },
  {
    name: 'DECOY: a deadline set by a controller a line earlier',
    file: 'controller.ts',
    code: src('async function ask(messages) {', '  const c = new AbortController();', '  const t = setTimeout(() => c.abort(), 90_000);', '  try {', '    const res = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", body: JSON.stringify({ messages }), signal: c.signal });', '    return res.json();', '  } finally {', '    clearTimeout(t);', '  }', '}'),
    hangs: false,
    why: 'the older spelling, where the deadline is three lines above the call it governs',
  },
  {
    name: 'DECOY: Python requests with a timeout',
    file: 'timed.py',
    code: src('def ask(messages):', '    r = requests.post("https://api.anthropic.com/v1/messages", json={"messages": messages}, timeout=90)', '    return r.json()'),
    hangs: false,
    why: 'the keyword the documentation asks for',
  },
  {
    name: 'DECOY: wrapped in asyncio.wait_for, which is a deadline from outside',
    file: 'waitfor.py',
    code: src('async def ask(messages):', '    call = client.post("https://api.openai.com/v1/chat/completions", json={"messages": messages})', '    return await asyncio.wait_for(call, 90)'),
    hangs: false,
    why: 'a deadline the call itself knows nothing about, and a check that missed it would accuse correct code. The timeout is positional on purpose: written as `timeout=90` this case stayed quiet on the keyword alone, so it proved nothing about `wait_for` or about looking outside the call at all',
  },
  {
    name: 'DECOY: the OpenAI SDK, which has its own default',
    file: 'sdk.ts',
    code: src('const openai = new OpenAI({ baseURL: "https://api.openai.com/v1", apiKey: key });', '', 'async function ask(messages) {', '  return openai.chat.completions.create({ model: "gpt-5", messages });', '}'),
    hangs: false,
    why: 'the library sets one. Reporting this would be reporting the commonest correct way to call a model. The base URL is here on purpose: without it the case contained no endpoint and was quiet for the wrong reason, so it said nothing about SDK calls',
  },
  {
    name: 'DECOY: the MCP SDK, which defaults to sixty seconds',
    file: 'sdkmcp.ts',
    code: src('const transport = new StreamableHTTPClientTransport(new URL("https://example.com/mcp"));', '', 'async function tools(client) {', '  return client.request({ method: "tools/list" }, ListToolsResultSchema);', '}'),
    hangs: false,
    why: 'same reason, and the number is in the SDK as DEFAULT_REQUEST_TIMEOUT_MSEC. The transport URL is here so the case has an endpoint to be wrong about',
  },
  {
    name: 'DECOY: an ordinary API that is not a model',
    file: 'gh.ts',
    code: src('async function repo(name) {', '  const res = await fetch(`https://api.github.com/repos/${name}`);', '  return res.json();', '}'),
    hangs: false,
    why: 'a missing timeout here is a robustness bug and not ASI08. Saying so is the scope of this check, not a gap in it',
  },
  {
    name: 'DECOY: Slack, whose path contains Ollama’s route',
    file: 'slack.mjs',
    code: src('async function notify(text) {', '  const res = await fetch("https://slack.com/api/chat.postMessage", { method: "POST", body: JSON.stringify({ text }) });', '  return res.json();', '}'),
    hangs: false,
    why: 'real code from n8n, and the only finding this check produced across 23,600 corpus files before the endpoint patterns were narrowed to Ollama’s port. `/api/chat` matched `chat.postMessage` through the word boundary before the dot',
  },
  {
    name: 'DECOY: Discourse’s sandboxed tool script, where the sandbox is the deadline',
    file: 'preset.js',
    code: src(
      '/* eslint-disable no-undef */',
      'const apiKey = secrets.get("openai_api_key");',
      '',
      'function performGeneration(prompt) {',
      '  const result = http.post("https://api.openai.com/v1/images/generations", { body: JSON.stringify({ prompt }) });',
      '  return JSON.parse(result.body);',
      '}',
    ),
    hangs: false,
    why:
      'real code, and six findings worth of it. Discourse’s AI plugin runs these presets in a sandbox that injects `http` and `secrets` as globals, and `ToolRunner` sets DEFAULT_TIMEOUT = 2000 with `eval_with_timeout` killing the script - so the sandbox is the deadline. Widening the raw-call list to a bare `http.` reported all six and every one was wrong: the same mistake as reporting an SDK call, with the default one layer further out',
  },
];

export interface Measured {
  name: string;
  found: boolean;
}

const read = (c: Case): boolean => hangRisks(c.file, c.code).length > 0;

/** Re-derived by engine/test/confidence-is-current.test.ts, so the published figure cannot drift. */
export function measure(): { flows: Measured[]; decoys: Measured[] } {
  const ran = (c: Case): Measured => ({ name: c.name, found: read(c) });
  return {
    flows: CASES.filter((c) => c.hangs).map(ran),
    decoys: CASES.filter((c) => !c.hangs).map(ran),
  };
}

function report(): void {
  const { flows, decoys } = measure();
  const found = flows.filter((f) => f.found).length;
  const accused = decoys.filter((d) => d.found).length;
  const lines = [
    '# a model or agent called with nothing to stop the wait (OWASP ASI08), measured',
    '',
    `${found} of ${flows.length} hanging calls read, and ${accused} of ${decoys.length} safe shapes accused.`,
    '',
    'Ground truth is a rule and a fact. The Model Context Protocol says implementations "SHOULD establish timeouts for all',
    'sent requests"; `fetch` and Python’s `requests` have no default, and the SDKs do. That is why every SDK case here is a',
    'decoy: reporting `openai.chat.completions.create({...})` would accuse the commonest correct way to call a model.',
    '',
    '| case | can it wait forever? | read as | |',
    '| --- | --- | --- | --- |',
  ];
  for (const c of CASES) {
    const got = read(c);
    const ok = got === c.hangs;
    lines.push(`| ${c.name} | ${c.hangs ? 'yes' : 'no'} | ${got ? 'reported' : 'quiet'} | ${ok ? 'ok' : '**wrong**'} |`);
  }
  lines.push(
    '',
    'What this does not cover is the rest of ASI08: retries, budgets and circuit breakers. `guards.ts` reports the step',
    'budget and the spend cap, `budgetSetToNothing` reports a ceiling written down and set to nothing, and a circuit',
    'breaker is a property of a running system rather than of a line. Nor can this tell whether a deadline is long enough:',
    'thirty seconds and thirty minutes both count, because the finding is that there is no deadline at all.',
    '',
  );
  process.stdout.write(lines.join(NL));
}

if (import.meta.main) report();
