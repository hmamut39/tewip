// Phase 184: a plan that stopped a hundred phases ago, and did not say so.
//
// ROADMAP.md is the document somebody opens to find out where this project is. Its phase log ends
// at Phase 83 and the work continued to 183, with the hundred phases between them recorded only in
// the commit history. Nothing in the file said that, so it read as current.
//
// That is the defect this project spends its phases hunting elsewhere, in its own planning
// document: something stale that looks exactly like something current. The fix is a section saying
// where the log stops. These tests are what keep that section from going stale in its turn - a
// marker that names the wrong phase would be worse than no marker, because it would look checked.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { lf } from '../lines.ts';

const ROADMAP = lf(readFileSync(join(import.meta.dirname, '..', '..', 'ROADMAP.md'), 'utf8'));

/** Every `### Phase N:` heading in the log, as numbers. */
const documented = [...ROADMAP.matchAll(/^### Phase (\d+)[:.]/gm)].map((m) => Number(m[1]));

describe('the roadmap says where its own log stops', () => {
  it('has the section at all', () => {
    assert.match(ROADMAP, /^## Where this log stops$/m, 'without it the file reads as a current plan');
  });

  it('names the last phase it actually documents', () => {
    const last = Math.max(...documented);
    const claimed = /phase log above ends at Phase (\d+)/i.exec(ROADMAP);
    assert.ok(claimed, 'the section has to name the phase the log ends at, not gesture at it');
    assert.equal(
      Number(claimed[1]),
      last,
      `the log's last documented phase is ${last} and the marker claims ${claimed[1]}. ` +
        'A marker naming the wrong phase is worse than none, because it looks checked.',
    );
  });

  // The line this section leads with, held to the thing it describes.
  //
  // It said "as of 2026-11-15 the project is at Phase 183" while the project was at Phase 244 -
  // stale by sixty-one phases, in the paragraph written to stop exactly that. The four tests above
  // guard where the *log* stops and none of them looked at this.
  //
  // Compared as "at least", not "equal", on purpose. The roadmap is edited in the commit that
  // becomes the newest phase, so for the length of that commit the file is one ahead of the
  // history, and a test demanding equality would fail on the change that fixes it. Staleness is
  // the only direction that can be wrong, and that is the direction this catches.
  it('names the phase the project is actually on', () => {
    const subjects = execFileSync('git', ['log', '--format=%s', '-50'], { cwd: join(import.meta.dirname, '..', '..'), encoding: 'utf8' });
    const phases = [...subjects.matchAll(/^Phase (\d+)[:.]/gm)].map((m) => Number(m[1]));
    // CI checks out at depth 1, so this usually reads one commit. That commit is the newest phase,
    // which is the number wanted. A merge commit names no phase, and then there is nothing to
    // compare against - stated rather than passed quietly, because a test that silently checks
    // nothing is the defect this whole file is about.
    if (phases.length === 0) {
      assert.ok(subjects.trim() !== '', 'git log returned nothing at all, so this test read no history');
      return;
    }
    const newest = Math.max(...phases);
    const claimed = /the project is at Phase (\d+)/i.exec(ROADMAP);
    assert.ok(claimed, 'the section has to name the phase the project is on');
    assert.ok(
      Number(claimed[1]) >= newest,
      `the newest phase in the git history is ${newest} and the roadmap says the project is at ${claimed[1]}. ` +
        'This line went stale by sixty-one phases once already.',
    );
  });

  it('sends the reader somewhere that is actually current', () => {
    const section = ROADMAP.slice(ROADMAP.indexOf('## Where this log stops'));
    assert.match(section, /git log/, 'the commit history is where the phases since then are');
    assert.match(section, /engine\/measured\.ts/, 'and the figures with the harnesses that re-derive them');
  });

  it('does not quietly disown the parts that are still in force', () => {
    // The risk of admitting one part is stale is that a reader discounts the whole file. The
    // design principles and the anti-scope-creep rules still govern - Phase 178 and Phase 183 were
    // both argued from principle 4 - so the section has to say which parts those are.
    const section = ROADMAP.slice(ROADMAP.indexOf('## Where this log stops'));
    assert.match(section, /not\*\* stale/, 'the section must say which parts still hold');
    for (const heading of ['## Anti-Scope-Creep Rules', '## Reality Check Gate', '## Working Agreement']) {
      assert.ok(ROADMAP.includes(heading), `${heading} is referred to as still in force and is not in the file`);
    }
  });

  // The plan, which lived only in a conversation until Phase 245 - and that conversation had
  // already been compacted once. A plan nobody can re-read is not a plan.
  //
  // The invariant is the useful part: **exactly one step is marked `Next.`** Marking a step done
  // without pointing at the one after it is how a plan becomes a list of things that happened, and
  // the four steps here were agreed in an order on purpose.
  it('carries the current plan, with exactly one next step', () => {
    const i = ROADMAP.indexOf('## The plan now');
    assert.notEqual(i, -1, 'the plan is kept in this file so it survives a lost conversation');
    const plan = ROADMAP.slice(i, ROADMAP.indexOf(String.fromCharCode(10) + '## ', i + 10));
    const steps = [...plan.matchAll(/^\d+\. \*\*/gm)];
    assert.equal(steps.length, 4, `the plan was agreed as four steps and has ${steps.length}`);
    const next = [...plan.matchAll(/\bNext\.$/gm)];
    assert.equal(next.length, 1, `exactly one step is the next one, and ${next.length} are marked`);
    // The dashboard step is the one most likely to be read as contradicting the rule below it.
    assert.match(plan, /separate repository/, 'the dashboard is deliberately not in this repo');
    assert.ok(ROADMAP.includes('## Anti-Scope-Creep Rules'), 'the plan defers to that section and it has to exist');
  });

  it('keeps the phase log a log: no gaps claimed as documented', () => {
    // There is no Phase 20 in this file - the planned run goes 19 then 21. That is a fact about
    // the numbering, not an error, and this records it so a future reader does not go looking for
    // a section that never existed.
    assert.ok(!documented.includes(20), 'Phase 20 has never existed in this roadmap');
    assert.ok(documented.includes(19) && documented.includes(21), 'the planned run goes 19 then 21');
  });
});
