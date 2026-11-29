// OWASP ASI08, Cascading Failures: a model or agent called with nothing to stop the wait.
//
// `eval/hang-recall.ts` measures this and `confidence-is-current.test.ts` re-derives the figure.
// These are the behaviours underneath it, and the ones that matter most are the decoys: an SDK
// call has its own default timeout, so reporting it would accuse the commonest correct way to
// call a model. Phase 235.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ENDPOINTS, hangRisks } from '../agent/no-deadline.ts';
import { renderAgent, scanAgent } from '../agent/agent-command.ts';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const NL = String.fromCharCode(10);
const run = (file: string, ...lines: string[]) => hangRisks(file, lines.join(NL));

describe('a model or agent called with nothing to stop the wait', () => {
  it('reads a raw call to a model endpoint, and quotes the endpoint', () => {
    const got = run('ask.ts', 'async function ask(m) {', '  const res = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", body: m });', '  return res.json();', '}');
    assert.equal(got.length, 1);
    assert.equal(got[0].endpoint, 'api.openai.com');
    assert.match(got[0].what, /OpenAI-shaped model API/);
    assert.match(got[0].evidence, /api\.openai\.com/, 'the line is quoted, so the finding can be checked');
  });

  it('says nothing when a deadline is there, in any of the shapes', () => {
    const shapes: Array<[string, string[]]> = [
      ['signal.ts', ['const r = await fetch("https://api.openai.com/v1/chat/completions", { body: m, signal: AbortSignal.timeout(90000) });']],
      ['python.py', ['r = requests.post("https://api.anthropic.com/v1/messages", json=m, timeout=90)']],
      // Positional, not `timeout=90`: with the keyword this case stayed quiet on the keyword alone
      // and proved nothing about `wait_for`, nor about looking outside the call for a deadline.
      ['waitfor.py', ['call = client.post("https://api.openai.com/v1/chat/completions", json=m)', 'r = await asyncio.wait_for(call, 90)']],
      ['session.py', ['r = session.post("https://api.openai.com/v1/chat/completions", json=m, timeout=90)']],
    ];
    for (const [file, lines] of shapes) assert.deepEqual(run(file, ...lines), [], `${file} has a deadline and was reported anyway`);
  });

  it('finds a deadline set a few lines before the call it governs', () => {
    // The older spelling. A check that only looked inside the call's own brackets would report
    // this, and it is correct code.
    assert.deepEqual(
      run(
        'controller.ts',
        'async function ask(m) {',
        '  const c = new AbortController();',
        '  const t = setTimeout(() => c.abort(), 90_000);',
        '  const res = await fetch("https://api.openai.com/v1/chat/completions", { body: m, signal: c.signal });',
        '  clearTimeout(t);',
        '}',
      ),
      [],
    );
  });

  it('leaves an SDK call alone, because the library already has a deadline', () => {
    // The decoy that matters most. The OpenAI and Anthropic clients ship their own defaults, and
    // the MCP TypeScript SDK uses sixty seconds. Reporting these would accuse the commonest
    // correct way to call a model, which is how a check gets switched off.
    // The base URL and the transport URL are here on purpose. Without an endpoint in the file
    // these cases were quiet because nothing matched at all, which said nothing about SDK calls -
    // sabotage proved it by adding `.create(` to the raw-call list and changing no answer.
    assert.deepEqual(
      run('sdk.ts', 'const openai = new OpenAI({ baseURL: "https://api.openai.com/v1", apiKey: k });', 'const out = await openai.chat.completions.create({ model: "gpt-5", messages: m });'),
      [],
    );
    assert.deepEqual(
      run('mcp.ts', 'const t = new StreamableHTTPClientTransport(new URL("https://example.com/mcp"));', 'const tools = await client.request({ method: "tools/list" }, ListToolsResultSchema);'),
      [],
    );
  });

  it('leaves an ordinary API alone, because that is a different defect', () => {
    // A missing timeout on a GitHub call is a robustness bug and not ASI08. Saying so is this
    // check's scope rather than a gap in it: `engine/test/deadlines.test.ts` is where this
    // repository holds *itself* to the broader rule.
    assert.deepEqual(run('gh.ts', 'const res = await fetch(`https://api.github.com/repos/${name}`);'), []);
  });

  it('knows Ollama by its port, not by a path half the web uses', () => {
    // The only finding this produced across 23,600 corpus files, and it was wrong: Slack's
    // `/api/chat.postMessage` matched a pattern for Ollama's `/api/chat` through the word boundary
    // before the dot, and n8n's notifier was reported as a locally served model.
    assert.deepEqual(run('slack.mjs', 'const res = await fetch("https://slack.com/api/chat.postMessage", { method: "POST", body: b });'), []);
    assert.equal(run('local.py', 'r = httpx.post("http://localhost:11434/api/generate", json=d)').length, 1);
  });

  it('reads an endpoint out of a string, not out of a blanked one', () => {
    // The endpoint *is* a string literal, so this check reads the text with strings kept and
    // comments gone - the opposite choice from the flow checks next door, which look for calls.
    // Getting it the other way round would blank the very URL the finding is about.
    assert.equal(run('ask.ts', 'const res = await fetch("https://api.anthropic.com/v1/messages", { body: m });').length, 1);
    // And a URL written only in a comment is not a call.
    assert.deepEqual(run('note.ts', '// we should call https://api.openai.com/v1/chat/completions here', 'const res = await fetch(internalUrl);'), []);
  });

  it('counts one finding per call, however many endpoint patterns match it', () => {
    // The host and the path both match here, and it is one problem.
    assert.equal(run('both.ts', 'const res = await fetch("https://api.openai.com/v1/chat/completions", { body: m });').length, 1);
    // Two calls on one line are two problems, even though they share a line to fix. There used to
    // be a per-line collapse here; sabotage showed it changed no answer, so it is gone.
    assert.equal(
      run('two.ts', 'const [a, b] = await Promise.all([fetch("https://api.openai.com/v1/chat/completions"), fetch("https://api.anthropic.com/v1/messages")]);').length,
      2,
    );
  });

  it('says so in the report, and not only in the data', () => {
    // Nothing rendered this section, so deleting it from the report changed no test. The data
    // being right is not the same as a reader being told.
    const root = mkdtempSync(join(tmpdir(), 'tewip-hang-'));
    writeFileSync(join(root, 'package.json'), '{"name":"d","version":"1.0.0"}' + NL, 'utf8');
    writeFileSync(
      join(root, 'agent.ts'),
      ['export async function ask(messages: unknown) {', '  const res = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", body: JSON.stringify(messages) });', '  return res.json();', '}'].join(NL) + NL,
      'utf8',
    );
    const scan = scanAgent(root);
    assert.equal(scan.hangs.length, 1, 'the scan finds it');
    const page = renderAgent(scan, root);
    assert.match(page, /called with nothing to stop the wait/, 'and the report says so');
    assert.match(page, /api\.openai\.com/, 'quoting the endpoint, so it can be checked');
    assert.match(page, /SHOULD establish timeouts for all sent requests/, 'with the rule it is held to');
  });

  it('leaves a sandboxed tool script alone, where the sandbox is the deadline', () => {
    // Six findings' worth of real code. Discourse's AI plugin runs these presets in a sandbox
    // that injects `http` and `secrets` as globals, and its ToolRunner sets DEFAULT_TIMEOUT = 2000
    // with `eval_with_timeout` killing the script - so the call cannot hang. Widening the raw-call
    // list to a bare `http.` reported all six, and every one was wrong.
    assert.deepEqual(
      run(
        'preset.js',
        '/* eslint-disable no-undef */',
        'const apiKey = secrets.get("openai_api_key");',
        'const result = http.post("https://api.openai.com/v1/images/generations", { body: b });',
      ),
      [],
    );
    // A session or client carrying the URL is a hand-written call, and is still read.
    assert.equal(run('s.py', 'r = client.post("https://api.openai.com/v1/chat/completions", json=m)').length, 1);
  });

  it('names every endpoint it claims to know', () => {
    // A guard on the list rather than on the logic: an entry with no words to describe it would
    // produce a finding a reader cannot act on.
    for (const { re, what } of ENDPOINTS) {
      assert.ok(what.length > 8, `${re} has no readable description`);
      assert.doesNotMatch(what, /^an? (?:endpoint|API)$/i, `${re} describes itself too vaguely to be useful`);
    }
  });
});
