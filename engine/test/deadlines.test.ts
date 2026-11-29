// Every outbound request this project makes has a deadline.
//
// OWASP ASI08, Cascading Failures, asked of this repository and answered badly: ten of fourteen
// outbound calls had none - GitHub, GitLab, Figma, Slack, Linear, Azure Boards, Jira and Rally.
// Node's `fetch` has no default request timeout, so each of those could wait forever on a
// connection that was accepted and then went quiet.
//
// Tewip runs in CI, which is what makes it more than theoretical. A tracker behind a VPN that
// accepts the connection and never answers would stall the job until GitHub killed it, and the
// only evidence anybody would get is "the build hung" - no error, no cause, no line to look at.
//
// This test is a `wc -l`-style conformance check rather than a unit test, like the 300-line rule
// in CI: it reads the tree and refuses a new call that forgets. The alternative is remembering,
// and the ten above are what remembering produced. Phase 234.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';
import { blank } from '../agent/source-text.ts';
import { scanSourceFiles } from '../walk.ts';

const ROOT = join(import.meta.dirname, '..', '..');

/** A deadline, in any of the shapes the platform offers. */
const DEADLINE = /\bsignal\s*:|AbortSignal\.timeout|\btimeout\s*:/;

/** The call's arguments, from its `(` to the matching `)`. */
function callArguments(flat: string, at: number): string {
  const open = flat.indexOf('(', at);
  let depth = 0;
  for (let i = open; i < flat.length; i += 1) {
    const ch = flat[i];
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') {
      depth -= 1;
      if (depth === 0) return flat.slice(open + 1, i);
    }
  }
  return flat.slice(open + 1);
}

describe('every outbound request has a deadline', () => {
  it('finds no fetch in this repository without one', () => {
    const naked: string[] = [];
    let total = 0;
    for (const path of scanSourceFiles(ROOT, 20_000, (f) => /\.ts$/i.test(f)).files) {
      const where = relative(ROOT, path).replace(/\\/g, '/');
      // Tests and harnesses plant examples on purpose; `eval/` is full of them by design.
      if (/\.test\.ts$|(?:^|\/)(?:node_modules|dist|out|eval|fixtures)\//.test(where)) continue;
      let text: string;
      try {
        text = readFileSync(path, 'utf8');
      } catch {
        continue;
      }
      // The blanked text, so a `fetch(` written inside a comment or a string is not counted. The
      // script that added these deadlines did its own blanking and got this wrong first: an
      // apostrophe in an English comment opened a quote that swallowed the rest of the file, and
      // it reported two of the files as having no outbound calls at all. source-text.ts exists
      // because of that mistake being made twice before.
      const flat = blank(text, false).calls;
      for (const m of flat.matchAll(/(?<![.\w])fetch\s*\(/g)) {
        total += 1;
        if (DEADLINE.test(callArguments(flat, m.index ?? 0))) continue;
        naked.push(`${where}:${text.slice(0, m.index).split(String.fromCharCode(10)).length}`);
      }
    }
    assert.ok(total >= 14, `this test found only ${total} outbound calls, which means it has stopped reading them rather than that they are gone`);
    assert.deepEqual(
      naked,
      [],
      `these outbound calls have no deadline and will wait forever on a connection that goes quiet: ${naked.join(', ')}. ` +
        'Add `signal: deadline()` from engine/net/deadline.ts.',
    );
  });

  it('keeps the two timeouts apart, because the two kinds of wait are not alike', async () => {
    const { API_TIMEOUT_MS, MODEL_TIMEOUT_MS, deadline } = await import('../net/deadline.ts');
    assert.ok(API_TIMEOUT_MS < MODEL_TIMEOUT_MS, 'a tracker that has not answered in half a minute is not thinking; a model might be');
    // A function, not a shared signal: `AbortSignal.timeout` starts counting when it is created,
    // so one instance would abort every later call at a moment the first one decided.
    assert.notEqual(deadline(), deadline());
  });
});
