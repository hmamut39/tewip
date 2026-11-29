// OWASP ASI08, Cascading Failures: a model or agent called over raw HTTP with no deadline.
//
// ASI08 is a failure in one component propagating through the agents connected to it. The shape
// that lives in source, rather than in a runbook, is a call that can never finish: an agent waits
// on a model that accepted the connection and went quiet, the caller waiting on that agent waits
// too, and nothing anywhere decides to stop.
//
// The Model Context Protocol states the rule and the reason: implementations "SHOULD establish
// timeouts for all sent requests", to guard against hung connections and resource exhaustion. It
// also says to enforce a maximum regardless of progress notifications, so a peer cannot hold a
// request open by talking.
//
// **The scope is narrow on purpose, and the reason is the difference between a check and a lint.**
// `fetch` has no default request timeout and neither does Python's `requests`, so a raw call to a
// model endpoint can wait forever. An SDK call cannot: the OpenAI and Anthropic clients ship
// their own defaults, and the MCP TypeScript SDK defaults to sixty seconds. Reporting
// `openai.chat.completions.create({...})` for having no explicit timeout would be accusing correct
// code of a defect its library already handled - and a check whose findings are mostly correct
// code is one somebody switches off.
//
// So this reports one thing: a **raw HTTP call to a model or agent endpoint** with nothing to stop
// it. That is decidable from the line, because the endpoint is written in it.
//
// What it does not do:
//   - It says nothing about retries, budgets or circuit breakers, which are the rest of ASI08.
//     `guards.ts` reports the step budget and the spend cap, and `budgetSetToNothing` reports a
//     ceiling written down and set to nothing. A circuit breaker is a runtime property.
//   - It does not follow a URL through a variable from another function. One body, as everywhere.
//   - It cannot tell whether a deadline is long enough. Thirty seconds and thirty minutes both
//     count; the finding is that there is no deadline at all.
//
// **It would not have found Phase 234, and that is worth stating rather than blurring.** That
// phase fixed ten outbound calls in this repository that could wait forever - and every one of
// them was an issue tracker or a CI API, which this check says nothing about. Tewip's two model
// calls, `llm/client.ts` and `llm/anthropic.ts`, were among the four that already had deadlines.
// Run against the commit before that fix, this reports zero.
//
// The claim that it would have caught them was written in this comment first and checked second,
// and it was false. Two different concerns wear the same words: "a call with no timeout" in an
// agent's path to a model is ASI08, and "a call with no timeout" anywhere in a program is a
// robustness bug. The first is this file. The second is `engine/test/deadlines.test.ts`, which
// reads this whole tree and is not a judgement about anybody else's code.
import { blank, type Blanked } from './source-text.ts';


const NL = String.fromCharCode(10);

export interface HangRisk {
  file: string;
  line: number;
  /** The endpoint, quoted from the code, so the finding can be checked rather than believed. */
  endpoint: string;
  /** What is on the other end, in words. */
  what: string;
  /** The call that has no deadline. */
  call: string;
  evidence: string;
}

/**
 * An endpoint whose other end is a model or an agent.
 *
 * Written as hosts and paths rather than as a guess about intent, because that is what makes this
 * decidable. Every one of these is a thing that thinks before it answers, which is exactly why a
 * hung one is invisible: a model taking four minutes looks the same as a model taking forever.
 */
export const ENDPOINTS: Array<{ re: RegExp; what: string }> = [
  { re: /api\.openai\.com|\/v1\/chat\/completions|\/v1\/responses\b/, what: 'an OpenAI-shaped model API' },
  { re: /api\.anthropic\.com|\/v1\/messages\b/, what: 'an Anthropic-shaped model API' },
  { re: /generativelanguage\.googleapis\.com|\/v1beta\/models\//, what: 'the Google generative language API' },
  { re: /api\.mistral\.ai|api\.cohere\.(?:ai|com)|openrouter\.ai|api\.groq\.com|api\.together\.xyz/, what: 'a hosted model API' },
  // The port, not the path. `/api/generate` and `/api/chat` are Ollama's routes and also half the
  // web's: `https://slack.com/api/chat.postMessage` matched `/api/chat` through the word boundary
  // before the dot, and n8n's Slack notifier was reported as a locally served model with no
  // deadline. It was the only finding this check produced across 23,600 files, and it was wrong.
  { re: /(?:localhost|127\.0\.0\.1|\[::1\]):11434|\bollama\b/i, what: 'a locally served model' },
  { re: /\.well-known\/agent-card\.json|\/a2a\b/, what: 'another agent, over A2A' },
  { re: /\/sse\b|\/mcp\b|\/messages\/\?session_id/, what: 'an MCP server over HTTP' },
];

/** A raw HTTP call: one with no library default to fall back on. */
export const RAW_CALL =
  /(?<![.\w])fetch\s*\(|\b(?:requests|httpx|aiohttp|session|client)\s*\.\s*(?:get|post|put|patch|delete|request)\s*\(|\burllib\.request\.urlopen\s*\(/g;

// `session.` and `client.` are in that list, and they are the reason it is worth a comment.
//
// A real `httpx` or `requests` call is usually made through a session rather than the module -
// `client.post(url, json=...)` - and without those names this check could not see the shape its
// own harness used for `asyncio.wait_for`. That fixture called `client.post` and was therefore
// quiet whatever the rest of the code did, which sabotage found by changing the deadline logic and
// breaking no test.
//
// A bare `http.` is **not** in that list, and Discourse is why. Its AI plugin runs tool scripts in
// a sandbox that injects `http` and `secrets` as globals, and six of its presets call
// `http.post("https://api.openai.com/v1/images/generations", {...})` with no deadline in sight.
// They are not hangs: `ToolRunner` sets `DEFAULT_TIMEOUT = 2000` and `eval_with_timeout` kills the
// whole script, so the sandbox is the deadline. Widening this list to `http.` produced six
// findings on real code and every one was wrong - the same mistake as reporting an SDK call, with
// the default one layer further out. A bare global named `http` is what a sandbox provides.
//
// They are safe to include only because the endpoint must appear **inside the call's arguments**.
// An SDK client's method does not take a URL - `openai.chat.completions.create({ model, messages })`
// has no endpoint in it, and the base URL was given to the constructor on another line - so a
// `client.post` carrying a model URL is a hand-written HTTP call by construction.

/**
 * Something that will stop the wait.
 *
 * Every shape the two platforms offer, because a check that only knew one would report the others
 * as having none. `signal:` covers both `AbortSignal.timeout` and a controller; `timeout` covers
 * the Python keyword and the options key; `wait_for` and `Promise.race` are how people write it
 * when the client has no option for it.
 */
const DEADLINE = /\bsignal\s*[:=]|AbortSignal\.timeout|\btimeout\s*[:=]|\bwait_for\s*\(|Promise\s*\.\s*race\s*\(|\.\s*timeout\s*\(/;

const lineOf = (text: string, at: number): number => text.slice(0, at).split(NL).length;

/** The call's arguments, from its `(` to the matching `)`. */
function argumentsOf(flat: string, at: number): { text: string; close: number } {
  const open = flat.indexOf('(', at);
  if (open === -1) return { text: '', close: at };
  let depth = 0;
  for (let i = open; i < flat.length && i < open + 4000; i += 1) {
    const ch = flat[i];
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') {
      depth -= 1;
      if (depth === 0) return { text: flat.slice(open + 1, i), close: i };
    }
  }
  return { text: flat.slice(open + 1, Math.min(flat.length, open + 4000)), close: at };
}

/**
 * The statement the call sits in, so a deadline set on the line above still counts.
 *
 * A window rather than a parsed body, and generous in the direction of staying quiet: an
 * `AbortController` is constructed a line or two before the call that uses it, and
 * `asyncio.wait_for(...)` wraps it from outside. Both are deadlines, and neither is inside the
 * call's own brackets.
 */
const around = (flat: string, at: number, close: number): string => flat.slice(Math.max(0, at - 400), Math.min(flat.length, close + 200));

/** Every raw call to a model or agent endpoint that nothing will stop. */
export function hangRisks(file: string, text: string, blanked?: Blanked): HangRisk[] {
  const parts = blanked ?? blank(text, /\.py$/i.test(file));
  // The endpoint is a string literal, so `code` - comments gone, strings kept - is what to search.
  // `calls` would have blanked the very URL this check is about.
  const withStrings = parts.code;
  const flat = parts.calls;
  const found: HangRisk[] = [];

  for (const hit of flat.matchAll(RAW_CALL)) {
    const at = hit.index ?? 0;
    const { close } = argumentsOf(flat, at);
    // Read the arguments with their strings intact, to find the endpoint.
    const args = withStrings.slice(at, close + 1);
    const endpoint = ENDPOINTS.map(({ re, what }) => {
      const m = re.exec(args);
      return m ? { at: m.index, text: m[0], what } : null;
    }).find(Boolean);
    if (!endpoint) continue;
    // A deadline anywhere the call can see: in its own arguments, or set just before it.
    if (DEADLINE.test(around(withStrings, at, close))) continue;

    const line = lineOf(withStrings, at);
    found.push({
      file,
      line,
      endpoint: endpoint.text,
      what: endpoint.what,
      call: hit[0].replace(/\s*\($/, ''),
      evidence: (withStrings.split(NL)[line - 1] ?? '').trim().slice(0, 160),
    });
  }

  // No de-duplication, and that is a deletion rather than an omission. Only the first matching
  // endpoint is taken per call, so a line cannot produce two findings for one call - and
  // sabotage showed a per-line collapse changed no answer, which is the definition of a line to
  // remove. Two calls written on one line are two problems, even if they share a line to fix.
  return found;
}
