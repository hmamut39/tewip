// Unit tests for the rule engine on hand-built records. These check that each rule does
// what it claims; they say nothing about accuracy on real CI failures.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RunSummary, TriageRecord } from '../../reporters/types.ts';
import { diagnose } from '../engine.ts';
import { HistoryIndex } from '../history.ts';
import type { SnapshotElement } from '../snapshot.ts';
import { extractPageSnapshot } from '../snapshot.ts';

const NOT_FOUND = (locator: string) => `TimeoutError: locator.click: Timeout 2000ms exceeded.\nCall log:\n  - waiting for ${locator}\n`;
const MISMATCH = (expected: string, received: string) =>
  `Error: expect(locator).toHaveText(expected) failed\n\nLocator:  locator('#price')\nExpected: "${expected}"\nReceived: "${received}"\nTimeout:  2000ms\n\nCall log:\n  - waiting for locator('#price')\n    9 × locator resolved to <span id="price">x</span>\n`;

function record(testId: string, runId: string, errorMessage: string, minute = 0): TriageRecord {
  return {
    schemaVersion: 1,
    testId,
    file: `tests/${testId}.spec.ts`,
    status: 'failed',
    errorMessage,
    errorStack: errorMessage,
    duration: 100,
    retry: 0,
    attachments: [],
    runId,
    gitSha: '',
    timestamp: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(),
  };
}

function summary(runId: string, minute: number, testIds: string[]): RunSummary {
  const at = new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString();
  // Real CI records which commit it tested, and some rules may only reason about a test flipping
  // when that is known - otherwise code that kept changing is indistinguishable from a flake.
  return { schemaVersion: 1, runId, gitSha: `c0ffee${minute}`, startedAt: at, finishedAt: at, status: 'failed', attempts: Object.fromEntries(testIds.map((t) => [t, 1])) };
}

/** Builds runs from a per-test outcome script: 'P' = pass, any other string = failure message. */
function history(script: Record<string, Array<'P' | string>>) {
  const runsCount = Math.max(...Object.values(script).map((s) => s.length));
  const records: TriageRecord[] = [];
  const summaries: RunSummary[] = [];
  for (let i = 0; i < runsCount; i++) {
    const runId = `run-${i + 1}`;
    const tests = Object.keys(script).filter((t) => script[t][i] !== undefined);
    summaries.push(summary(runId, i, tests));
    for (const t of tests) if (script[t][i] !== 'P') records.push(record(t, runId, script[t][i], i));
  }
  return { index: new HistoryIndex(records, summaries), records };
}

function diagnoseLast(script: Record<string, Array<'P' | string>>, testId: string, snapshot: SnapshotElement[] | null = null) {
  const { index, records } = history(script);
  const target = records.filter((r) => r.testId === testId).at(-1)!;
  return diagnose({ record: target, history: index.historyAsOf(testId, target.runId), run: index.runContext(target.runId), loadSnapshot: () => snapshot });
}

const SHOP_SNAPSHOT = extractPageSnapshot(
  '# Page snapshot\n\n```yaml\n- generic [ref=e1]:\n  - heading "Fixture Shop" [level=1] [ref=e2]\n  - button "Add to cart" [ref=e6]\n  - button "Proceed to checkout" [ref=e7]\n  - paragraph [ref=e5]: "Price: $24.99"\n```\n',
)!;

describe('snapshot parsing', () => {
  it('finds the snapshot of an expect() failure, which Playwright writes without a heading', () => {
    const md = '# Error details\n\n```\nError: expect(locator).toBeVisible() failed\n```\n\n```yaml\n- heading "Your order" [level=2]\n```\n\n# Test source\n';
    assert.deepEqual(extractPageSnapshot(md)?.map((e) => e.name), ['Your order']);
  });

  it('reads roles, names, inline text and refs from an ARIA snapshot', () => {
    assert.deepEqual(SHOP_SNAPSHOT.find((e) => e.ref === 'e7'), { role: 'button', name: 'Proceed to checkout', text: '', ref: 'e7' });
    assert.equal(SHOP_SNAPSHOT.find((e) => e.ref === 'e5')?.text, 'Price: $24.99');
  });
});

describe('history index', () => {
  it('computes the failing streak and what came before it, point in time', () => {
    const { index } = history({ t: ['P', 'P', 'boom', 'boom', 'P'] });
    const h = index.historyAsOf('t', 'run-4');
    assert.equal(h.runs, 4); // run-5 is in the future relative to run-4
    assert.equal(h.failingStreak, 2);
    assert.equal(h.passesBeforeStreak, 2);
    assert.equal(h.failuresBeforeStreak, 0);
  });
});

describe('ENV rules', () => {
  it('many tests failing with the same infrastructure error in one run → ENV', () => {
    const NAV = (path: string) => `TimeoutError: page.goto: Timeout 30000ms exceeded.\nCall log:\n  - navigating to "http://app/${path}"\n`;
    const d = diagnoseLast({ a: [NAV('a')], b: [NAV('b')], c: [NAV('c')], d: ['P'] }, 'a');
    assert.equal(d.category, 'ENV');
    assert.equal(d.ruleId, 'env-mass-failure');
  });

  it('many tests unable to find their elements is a UI change, not ENV', () => {
    const d = diagnoseLast({ a: [NOT_FOUND("locator('#a')")], b: [NOT_FOUND("locator('#b')")], c: [NOT_FOUND("locator('#c')")], d: ['P'] }, 'a', []);
    assert.notEqual(d.category, 'ENV');
    assert.ok(d.evidence.some((e) => /could not find their elements/.test(e.message)));
  });

  it('many tests failing with different errors is not ENV by itself', () => {
    const d = diagnoseLast({ a: [NOT_FOUND("locator('#a')")], b: ['Error: x'], c: ['Error: y'] }, 'b', []);
    assert.equal(d.category, 'UNKNOWN');
    assert.ok(d.evidence.some((e) => e.source === 'env-mass-failure' && /different errors/.test(e.message)));
  });

  it('connection errors → ENV', () => {
    const d = diagnoseLast({ a: ['Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:3000/'] }, 'a');
    assert.equal(d.category, 'ENV');
    assert.equal(d.confidence, 0.9);
  });

  it('expected 200 but received 5xx wins over the assertion rule, with a conflict penalty', () => {
    const msg = 'Error: GET /api/orders should return 200\n\nexpect(received).toBe(expected)\n\nExpected: 200\nReceived: 500';
    const d = diagnoseLast({ a: [msg, msg, msg] }, 'a');
    assert.equal(d.category, 'ENV');
    assert.equal(d.confidence, 0.7); // 0.8 minus the penalty, because real-bug-assertion also matched
  });

  it('a "Timeout 500ms" is not mistaken for an HTTP 500', () => {
    const d = diagnoseLast({ a: ["TimeoutError: locator.fill: Timeout 500ms exceeded.\nCall log:\n  - waiting for locator('#q')\n"] }, 'a', []);
    assert.notEqual(d.category, 'ENV');
  });
});

describe('LOCATOR_DRIFT rule', () => {
  it('missing element with a textually similar element on the page → LOCATOR_DRIFT', () => {
    const d = diagnoseLast({ a: [NOT_FOUND("locator('#checkout-button')")] }, 'a', SHOP_SNAPSHOT);
    assert.equal(d.category, 'LOCATOR_DRIFT');
    const data = d.evidence[0].data as { candidate: SnapshotElement };
    assert.equal(data.candidate.name, 'Proceed to checkout');
  });

  it('works with getByRole locators and small typos', () => {
    const d = diagnoseLast({ a: [NOT_FOUND("getByRole('button', { name: 'Add to crat' })")] }, 'a', SHOP_SNAPSHOT);
    assert.equal(d.category, 'LOCATOR_DRIFT');
  });

  it('missing element with nothing similar stays UNKNOWN and says why', () => {
    const d = diagnoseLast({ a: [NOT_FOUND("locator('#newsletter-signup')")] }, 'a', SHOP_SNAPSHOT);
    assert.equal(d.category, 'UNKNOWN');
    assert.equal(d.confidence, 0);
    assert.match(d.evidence[0].message, /nothing similar/);
  });

  it('declines when the test has no passing run: nothing shows the element ever matched', () => {
    const script = { a: [NOT_FOUND("locator('#checkout-button')"), NOT_FOUND("locator('#checkout-button')")] };
    const d = diagnoseLast(script, 'a', SHOP_SNAPSHOT);
    assert.notEqual(d.category, 'LOCATOR_DRIFT');
    assert.match(d.evidence[0].message, /no recorded passing run/);
  });

  it('an element that resolved (actionability problem) is not treated as missing', () => {
    const msg = "TimeoutError: locator.click: Timeout 2000ms exceeded.\nCall log:\n  - waiting for locator('#add')\n    - locator resolved to <button>\n    - element is not enabled\n";
    const d = diagnoseLast({ a: [msg] }, 'a', SHOP_SNAPSHOT);
    assert.notEqual(d.category, 'LOCATOR_DRIFT');
  });
});

describe('TIMING rule', () => {
  it('intermittent failures with changing errors → TIMING', () => {
    const d = diagnoseLast({ a: ['P', 'Error: got 0.1', 'P', 'Error: got 0.3', 'P', 'Error: got 0.2'] }, 'a');
    assert.equal(d.category, 'TIMING');
  });

  // Until rules-6 this was left UNKNOWN for the LLM, which read repeated identical failures as a
  // real bug. A test that keeps flipping between passing and failing is not deterministically
  // broken, whatever its error says.
  it('a test that keeps flipping between passing and failing → TIMING, even with one repeating error', () => {
    const d = diagnoseLast({ a: ['P', 'Error: same', 'P', 'Error: same', 'P', 'Error: same'] }, 'a');
    assert.equal(d.category, 'TIMING');
    assert.ok(d.confidence < 0.85, 'stays below the auto-fix threshold');
  });

  it('will not call flipping intermittent when no run recorded a commit', () => {
    // Found while pursuing a goal on a real project: a regression was broken and restored several
    // times, and this rule called it flaky with the confidence it gives a genuine flake. With no
    // commits kept, "the test comes and goes" and "somebody kept changing the code" are the same
    // history, so the claim is not available.
    const script = { a: ['P', 'Error: same', 'P', 'Error: same', 'P', 'Error: same'] as Array<'P' | string> };
    const { index, records } = history(script);
    const target = records.filter((r) => r.testId === 'a').at(-1)!;
    const run = { ...index.runContext(target.runId), commitsKnown: false };
    const d = diagnose({ record: target, history: index.historyAsOf('a', target.runId), run, loadSnapshot: () => null });
    assert.notEqual(d.category, 'TIMING');
    assert.ok(
      d.evidence.some((e) => /no way to tell a flaky test from code that kept changing/.test(e.message)),
      `the refusal is said out loud: ${JSON.stringify(d.evidence.map((e) => e.message))}`,
    );
  });
});

describe('timing-retry-pass rule', () => {
  it('a failure whose retry passed in the same run → TIMING', () => {
    const at = '2026-01-01T00:00:00.000Z';
    const r = record('a', 'run-1', "TimeoutError: locator.click: Timeout 2000ms exceeded.\nCall log:\n  - waiting for locator('#x')\n");
    const s: RunSummary = { schemaVersion: 1, runId: 'run-1', gitSha: '', startedAt: at, finishedAt: at, status: 'passed', attempts: { a: 2 } };
    const index = new HistoryIndex([r], [s]);
    const d = diagnose({ record: r, history: index.historyAsOf('a', 'run-1'), run: index.runContext('run-1'), loadSnapshot: () => SHOP_SNAPSHOT });
    assert.equal(d.category, 'TIMING');
    assert.equal(d.ruleId, 'timing-retry-pass');
  });

  it('a network error that passed on retry stays ENV', () => {
    const at = '2026-01-01T00:00:00.000Z';
    const r = record('a', 'run-1', 'Error: apiRequestContext.fetch: socket hang up');
    const s: RunSummary = { schemaVersion: 1, runId: 'run-1', gitSha: '', startedAt: at, finishedAt: at, status: 'passed', attempts: { a: 2 } };
    const index = new HistoryIndex([r], [s]);
    const d = diagnose({ record: r, history: index.historyAsOf('a', 'run-1'), run: index.runContext('run-1'), loadSnapshot: () => null });
    assert.equal(d.category, 'ENV');
  });
});

describe('REAL_BUG rule', () => {
  it('value mismatch after a clean history → REAL_BUG', () => {
    const d = diagnoseLast({ a: ['P', 'P', 'P', MISMATCH('$19.99', '$24.99'), MISMATCH('$19.99', '$24.99')] }, 'a');
    assert.equal(d.category, 'REAL_BUG');
    // This is the strongest case the rule has - three passes, then the same mismatch twice - and it
    // used to claim 0.8. Measured across the six labelled datasets the rule is right 10 times out of
    // 26, so the number is now what it is rather than what the shape of the history suggests. What
    // it decides is unchanged; only the claim about how sure it is.
    assert.equal(d.confidence, 0.4);
  });

  it('a longer failing streak does not buy more confidence', () => {
    // The formula used to pay 0.05 a run for the streak, up to 0.9. Measured across the six
    // labelled datasets, that was not merely unearned, it was inverted: at a streak of 1 the rule
    // is right 10 times in 16 across five projects, and at a streak of 2 or more it is right none
    // of 10. The number must not rise with the thing that makes it worse.
    const two = diagnoseLast({ a: ['P', 'P', 'P', MISMATCH('$19.99', '$24.99'), MISMATCH('$19.99', '$24.99')] }, 'a');
    const five = diagnoseLast({ a: ['P', 'P', 'P', ...Array.from({ length: 5 }, () => MISMATCH('$19.99', '$24.99'))] }, 'a');
    assert.equal(two.category, 'REAL_BUG');
    assert.equal(five.category, 'REAL_BUG');
    assert.equal(five.confidence, two.confidence, 'five failing runs is not more evidence than two');
  });

  it('still answers when the test has never passed', () => {
    // Taken back out after it broke six importers' fixtures. A wrong value that fails every attempt
    // in a single run is a real bug, deliberately, and Phase 64 measured what this rule declining
    // too readily costs: one ticket filed out of 1,964 real failures.
    const d = diagnoseLast({ a: [MISMATCH('4', '3'), MISMATCH('4', '3'), MISMATCH('4', '3')] }, 'a');
    assert.equal(d.category, 'REAL_BUG');
  });

  it('value mismatch on the first ever run is UNKNOWN (cold start)', () => {
    const d = diagnoseLast({ a: [MISMATCH('$19.99', '$24.99')] }, 'a');
    assert.equal(d.category, 'UNKNOWN');
    assert.match(d.evidence[0].message, /first recorded run/);
  });

  it('value mismatch on a test with an on-and-off history is not REAL_BUG', () => {
    const d = diagnoseLast({ a: [MISMATCH('1', '0'), 'P', MISMATCH('1', '0')] }, 'a');
    assert.notEqual(d.category, 'REAL_BUG');
  });
});

describe('rules-4: data collisions and server errors come before the retry rule', () => {
  const run = (attempts: number) => {
    const at = '2026-01-01T00:00:00.000Z';
    return (msg: string, testId = 'suite > creates a table') => {
      const r = record(testId, 'run-1', msg);
      const s: RunSummary = { schemaVersion: 1, runId: 'run-1', gitSha: '', startedAt: at, finishedAt: at, status: 'passed', attempts: { [testId]: attempts } };
      const index = new HistoryIndex([r], [s]);
      return { r, index, testId };
    };
  };

  it('a duplicate-key error that passed on retry is TEST_DATA, not TIMING', () => {
    const { r, index, testId } = run(2)('Error: Database query failed: duplicate key value violates unique constraint "pg_extension_name_index"');
    const d = diagnose({ record: r, history: index.historyAsOf(testId, 'run-1'), run: index.runContext('run-1'), loadSnapshot: () => null });
    assert.equal(d.category, 'TEST_DATA');
  });

  it('a backend 5xx during a test that passed on retry is ENV, not TIMING', () => {
    const { r, index, testId } = run(2)('Error: expect(locator).toBeVisible() failed');
    const d = diagnose({ record: r, history: index.historyAsOf(testId, 'run-1'), run: index.runContext('run-1'), loadSnapshot: () => null, loadFailedRequests: () => [{ url: 'http://localhost:8000/api/tables', status: 502 }] });
    assert.equal(d.category, 'ENV');
    assert.equal(d.ruleId, 'env-server-error');
  });

  it('a 5xx in a test that provokes server errors on purpose is not called ENV by the rules', () => {
    const { r, index, testId } = run(1)('Error: expect(locator).toBeVisible() failed', 'suite > reports a server failure in plain language');
    const d = diagnose({ record: r, history: index.historyAsOf(testId, 'run-1'), run: index.runContext('run-1'), loadSnapshot: () => null, loadFailedRequests: () => [{ url: 'http://localhost/api/media', status: 500 }] });
    assert.notEqual(d.category, 'ENV');
    assert.ok(d.evidence.some((e) => /exercises error handling/.test(e.message)));
  });
});

// Phase 44: a scanner whose answer depends on the machine that ran it is giving an opinion with a
// hostname attached. Found when the corpus harness disagreed with itself across Windows and Linux.
describe('reading somebody else source the same way everywhere', () => {
  it('strips carriage returns and a byte order mark', async () => {
    const { normalise } = await import('../quality/source-text.ts');
    assert.equal(normalise('a\r\nb\r\n'), 'a\nb\n');
    assert.equal(normalise('\uFEFFfirst'), 'first');
    assert.equal(normalise('already\nfine'), 'already\nfine');
  });

  it('keeps the line count, so reported line numbers do not move', async () => {
    const { normalise } = await import('../quality/source-text.ts');
    const crlf = 'one\r\ntwo\r\nthree';
    assert.equal(normalise(crlf).split('\n').length, crlf.split('\n').length);
  });
});
