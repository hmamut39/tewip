// Phase 231: the content half of the channels check was answering "ok" in CI, and had been since
// Phase 176 added it.
//
// `channels.test.ts` has a test that hands `changedSinceVersionSet` a `contentProblem` and asserts
// the verdict reports it. That proves the reporting and nothing about the detection - which is why
// a detection that never fired went unnoticed for fifty-four phases.
//
// `actions/checkout` fetches one commit by default, and in a shallow clone the root commit looks to
// git like it introduced every line of every file. So `git log -S '"version": "0.88.0"'` answers
// **HEAD**, the diff is HEAD against HEAD, nothing has changed, and npm reads "has 0.88.0." with no
// caveat - while the same run locally, with history, said STALE and named three files. The old
// guard waited for *no* match. A shallow clone always matches, and fails towards clean.
//
// These tests build the real thing - commits, then a depth-1 clone of them - because what is being
// tested is a property of git, and no fixture short of a shallow clone has it.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { changedSinceVersionSet } from '../../scripts/channels.ts';
import { pluginDefects, pluginReading } from '../release/plugin-channel.ts';

const NL = String.fromCharCode(10);
const git = (args: string[], cwd: string) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

/** A repository where 2.0.0 was set by a commit that is not HEAD, and a depth-1 clone of it. */
function built(): { full: string; shallow: string } {
  const full = mkdtempSync(join(tmpdir(), 'tewip-full-'));
  git(['init', '-q', '-b', 'main'], full);
  git(['config', 'user.email', 'test@example.com'], full);
  git(['config', 'user.name', 'test'], full);
  const pkg = (version: string) => writeFileSync(join(full, 'package.json'), `${JSON.stringify({ name: 'x', version }, null, 2)}${NL}`);

  pkg('1.0.0');
  git(['add', '-A'], full);
  git(['commit', '-q', '-m', 'one'], full);

  pkg('2.0.0');
  git(['add', '-A'], full);
  git(['commit', '-q', '-m', 'set 2.0.0'], full);

  // A file changing *after* the version was set, which is the case this check exists to find.
  writeFileSync(join(full, 'README.md'), `changed after the version was set${NL}`);
  git(['add', '-A'], full);
  git(['commit', '-q', '-m', 'edit the readme'], full);

  const into = mkdtempSync(join(tmpdir(), 'tewip-shallow-'));
  const shallow = join(into, 'clone');
  git(['clone', '-q', '--depth', '1', `file://${full.replace(/\\/g, '/')}`, shallow], into);
  return { full, shallow };
}

describe('a content check that cannot see the history', () => {
  it('names the changed file when the history is there', () => {
    const { full } = built();
    const got = changedSinceVersionSet('package.json', '2.0.0', ['README.md'], full);
    assert.deepEqual(got.changedSince, ['README.md'], 'with history, the file that changed after 2.0.0 is named');
    assert.equal(got.contentProblem, undefined);
  });

  it('is the shape of the bug: a shallow clone says its root commit set the version', () => {
    // Demonstrated rather than asserted about, because this is the step everything else assumed
    // could not happen. The old guard returned "cannot answer" only when nothing matched.
    const { shallow } = built();
    const matched = git(['log', '-1', '--format=%H', '-S', '"version": "2.0.0"', '--', 'package.json'], shallow).trim();
    const head = git(['rev-parse', 'HEAD'], shallow).trim();
    assert.equal(matched, head, 'a shallow clone really does report its own root commit as the one that set the version');
    assert.equal(git(['diff', '--name-only', `${head}..HEAD`, '--', 'README.md'], shallow).trim(), '', 'and the diff is then empty, which reads as nothing changed');
  });

  it('refuses on a shallow clone rather than calling it clean', () => {
    const { shallow } = built();
    const got = changedSinceVersionSet('package.json', '2.0.0', ['README.md'], shallow);
    assert.equal(got.changedSince, undefined, 'an empty list of changes reads as clean, and must not be returned here');
    assert.match(got.contentProblem ?? '', /shallow clone/);
  });

  it('keeps the workflow fetching the history, so the refusal is not the only answer it ever gives', () => {
    // Both halves of the fix, and neither works alone: without the depth this would honestly
    // report "cannot answer" every night, which is useless; without the refusal the depth could be
    // dropped again and the check would go back to lying.
    const workflow = readFileSync(join(import.meta.dirname, '..', '..', '.github', 'workflows', 'channels.yml'), 'utf8');
    assert.match(workflow, /fetch-depth:\s*0/, 'channels.yml must fetch the full history, or the content check can only ever refuse');
  });
});

// Phase 231. Separated from the fetching so it can be tested at all: the pin was compared against
// *our* version once, and sabotaging it back changed no test, because the only path to it ran
// through two network calls. What these defects do is strip the channel's patience, so each one
// has to be wrong at any version - not merely different from this checkout.
describe('what is wrong with a published plugin whatever version it is on', () => {
  const pinned = (args: string[]) => ({ tewip: { command: 'npx', args } });

  it('reports an unpinned server, which is wrong at any version', () => {
    const got = pluginDefects(pinned(['-y', 'tewip-ai@latest', 'mcp']), '0.33.0', [], []);
    assert.equal(got.length, 1);
    assert.match(got[0], /not pinned/);
  });

  it('says nothing about a plugin that is consistent with itself but behind us', () => {
    // The case that mattered: published 0.88.0, pinning 0.88.0, one minute after our 0.89.0 tag.
    // Correct for what it is, and the version gap is reported as a version gap elsewhere.
    assert.deepEqual(pluginDefects(pinned(['-y', 'tewip-ai@0.88.0', 'mcp']), '0.88.0', [], []), []);
  });

  it('reports a pin that disagrees with the manifest beside it', () => {
    const got = pluginDefects(pinned(['-y', 'tewip-ai@0.70.0', 'mcp']), '0.88.0', [], []);
    assert.equal(got.length, 1);
    assert.match(got[0], /pins 0\.70\.0 and its own manifest says 0\.88\.0/);
  });

  it('reports a skill that was never published', () => {
    const got = pluginDefects(pinned(['-y', 'tewip-ai@0.88.0', 'mcp']), '0.88.0', ['a', 'b'], ['a']);
    assert.deepEqual(got, ['skills/ is missing b']);
  });

  it('says nothing when the skill listing could not be read, rather than nothing-is-missing', () => {
    // null is not an empty list. A listing that failed must not read as a plugin with every skill.
    assert.deepEqual(pluginDefects(pinned(['-y', 'tewip-ai@0.88.0', 'mcp']), '0.88.0', ['a', 'b'], null), []);
  });
});

// Phase 233: the wiring, which had no seam either.
//
// `pluginDefects` was pure and tested, and the line that put its result into the reading was not -
// so putting the faults back into `changedSince`, the field that means this tree has moved on,
// changed no test. That is the same miss twice over, and the reason everything after the fetching
// now lives in a function that takes what was fetched.
describe('the plugin marketplace reading, built from what was fetched', () => {
  const base = {
    ourVersion: '0.89.0',
    ageHours: 0.2,
    publishedVersion: '0.88.0',
    servers: { tewip: { command: 'npx', args: ['-y', 'tewip-ai@0.88.0', 'mcp'] } },
    ourSkills: ['a'],
    publishedSkills: ['a'],
  };

  it('reports a published fault as a defect, not as this tree having moved on', () => {
    const got = pluginReading({ ...base, servers: { tewip: { command: 'npx', args: ['-y', 'tewip-ai@latest', 'mcp'] } } });
    assert.match(got.defects?.[0] ?? '', /not pinned/);
    assert.equal(got.changedSince, undefined, 'a fault must never be reported in the field that means a release is in flight');
  });

  it('says nothing is wrong when the plugin is consistent with itself', () => {
    const got = pluginReading(base);
    assert.equal(got.defects, undefined);
    assert.equal(got.actual, '0.88.0');
    assert.equal(got.expected, '0.89.0');
  });

  it('names which half could not be read, rather than reporting a clean answer', () => {
    const got = pluginReading({ ...base, publishedSkills: null, skillsProblem: 'the API answered 403' });
    assert.match(got.contentProblem ?? '', /skills\/: the API answered 403/);
    assert.equal(got.defects, undefined, 'and it does not invent a defect out of what it could not read');
  });

  it('reports an unreadable manifest as unverified rather than as behind', () => {
    const got = pluginReading({ ...base, publishedVersion: null, manifestProblem: 'the request timed out' });
    assert.equal(got.actual, null);
    assert.match(got.problem ?? '', /timed out/);
  });
});
