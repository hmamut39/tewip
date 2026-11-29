// The three answers a distribution channel can give, and the one that used to be missing.
//
// The standing rule on this project is to check every channel after every improvement, because a
// stale channel looks exactly like a current one. Doing it by hand failed twice in a single day -
// not by being skipped, but by asking the MCP registry a question that returns a capped version
// history. It answered with a plausible version number that was two releases old, and it would
// have answered just as plausibly if nothing were wrong.
//
// So `unverified` is a first-class verdict here, and these tests exist mostly to hold it apart from
// `current`. Folding an unanswered query into "fine" is the whole failure.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { compareVersions, judge, renderChannels, shippedPathspecs, type ChannelReading } from '../release/channels.ts';
import { npmChannel } from '../../scripts/channels.ts';

const NL = String.fromCharCode(10);
const reading = (over: Partial<ChannelReading> = {}): ChannelReading =>
  ({ name: 'npm', expected: '0.70.14', actual: '0.70.14', asked: 'GET /x', ...over });

describe('what a channel answered', () => {
  it('is current when it carries the expected version', () => {
    const v = judge(reading());
    assert.equal(v.verdict, 'current');
    assert.match(v.says, /has 0\.70\.14/);
  });

  it('is behind when it carries an older one, and says which', () => {
    const v = judge(reading({ actual: '0.70.12' }));
    assert.equal(v.verdict, 'behind');
    assert.match(v.says, /has 0\.70\.12, but this repository is at 0\.70\.14/);
    assert.match(v.says, /did not reach it/);
  });

  it('is ahead, not broken, when it carries a newer one', () => {
    // The editor extension keeps its own version line, and a checkout can legitimately be behind
    // what is published. That is not a release failure and must not be reported as one.
    assert.equal(judge(reading({ actual: '0.71.0' })).verdict, 'ahead');
  });

  it('is unverified when it could not be read, and refuses to call that fine', () => {
    const v = judge(reading({ actual: null, problem: 'the registry answered 503' }));
    assert.equal(v.verdict, 'unverified');
    assert.match(v.says, /503/);
    assert.match(v.says, /not the same as being up to date/);
  });
});

describe('comparing versions', () => {
  it('orders by number, not by text', () => {
    // '0.70.9' > '0.70.14' as strings. This is the comparison the whole verdict rests on.
    assert.equal(compareVersions('0.70.9', '0.70.14') < 0, true);
    assert.equal(compareVersions('0.70.14', '0.70.9') > 0, true);
    assert.equal(compareVersions('0.70.14', '0.70.14'), 0);
  });

  it('treats a missing part as zero', () => {
    assert.equal(compareVersions('0.70', '0.70.1') < 0, true);
    assert.equal(compareVersions('0.70', '0.70.0'), 0);
  });
});

describe('the report a person reads', () => {
  const four = (): ChannelReading[] => [
    reading({ name: 'npm' }),
    reading({ name: 'MCP registry' }),
    reading({ name: 'Open VSX', expected: '0.13.0', actual: '0.13.0' }),
    reading({ name: 'VS Code Marketplace', expected: '0.13.0', actual: '0.13.0' }),
  ];

  it('says so plainly when everything is current', () => {
    const out = renderChannels(four());
    assert.equal(out.behind, 0);
    assert.equal(out.unverified, 0);
    assert.match(out.text, /Every channel answered, and every one has this release\./);
  });

  it('counts a channel that missed the release', () => {
    const readings = four();
    readings[1] = reading({ name: 'MCP registry', actual: '0.70.12' });
    const out = renderChannels(readings);
    assert.equal(out.behind, 1);
    assert.match(out.text, /1 channel\(s\) did not get this release: MCP registry/);
    assert.doesNotMatch(out.text, /Every channel answered/);
  });

  it('counts an unreadable channel separately from a stale one', () => {
    // Folding these together is how an unanswered query becomes a clean report, so they are
    // counted apart and said apart.
    const readings = four();
    readings[1] = reading({ name: 'MCP registry', actual: null, problem: 'timeout' });
    readings[2] = reading({ name: 'Open VSX', expected: '0.13.0', actual: '0.12.0' });
    const out = renderChannels(readings);
    assert.equal(out.behind, 1);
    assert.equal(out.unverified, 1);
    assert.match(out.text, /did not get this release: Open VSX/);
    assert.match(out.text, /could not be checked at all: MCP registry/);
    assert.match(out.text, /Nothing above says whether those are current/);
  });

  it('prints the question it asked, not only the answer', () => {
    // The wrong question is what went undetected for two releases. A question nobody can see is a
    // question nobody can correct.
    const out = renderChannels([reading({ asked: 'GET /v0/servers?search=<name>&version=latest' })]);
    assert.match(out.text, /How each was asked:/);
    assert.match(out.text, /npm: GET \/v0\/servers\?search=<name>&version=latest/);
  });

  it('never prints an unverified channel as ok', () => {
    const out = renderChannels([reading({ actual: null, problem: 'timeout' })]);
    const row = out.text.split(NL).find((l) => l.includes('npm') && !l.startsWith('  npm:'));
    assert.ok(row, 'the channel has a row');
    assert.match(row, /UNVERIFIED/);
    assert.doesNotMatch(row, /^\s+ok\s/);
  });
});

// Phase 229: a channel can be behind and also publishing something wrong, and being behind is not
// the more interesting of the two.
//
// The Claude Code plugin marketplace joined this check and was 47 days behind while shipping
// `npx -y tewip-ai@latest` - an unpinned server, which is the defect Tewip's own ASI04 check
// reports, in Tewip's own distribution. The first version of that reading said only "waiting -
// normal this soon after a release", because the content differences were read on the branch where
// the versions agree and patience was granted on the age of a tag that had nothing to do with it.
describe('a channel that is behind and also wrong', () => {
  const stale = (over: Partial<ChannelReading> = {}): ChannelReading =>
    ({
      name: 'Claude Code plugin marketplace',
      expected: '0.88.0',
      actual: '0.33.0',
      asked: 'GET raw.githubusercontent.com/.../plugin.json',
      defects: ['.mcp.json ships `npx -y tewip-ai@latest mcp`, which is not pinned'],
      ...over,
    });

  it('says what else is wrong, not only that it is behind', () => {
    const v = judge(stale({ ageHours: 1132 }));
    assert.equal(v.verdict, 'behind');
    assert.match(v.says, /this repository is at 0\.88\.0/);
    assert.match(v.says, /What it publishes is also wrong/);
    assert.match(v.says, /not pinned/, 'the thing somebody has to fix has to appear in the sentence');
  });

  it('gives no patience to a channel that is already publishing something wrong', () => {
    // Patience exists for a channel about to catch up on its own. One shipping an unpinned server
    // is not waiting for anything, and a fresh tag must not buy it a day of silence.
    const v = judge(stale({ ageHours: 0.2 }));
    assert.equal(v.verdict, 'behind', 'a fresh tag does not excuse content that is wrong');
    assert.match(v.says, /not pinned/);
  });

  it('grants patience to a plugin that is one release behind and consistent with itself', () => {
    // Phase 231. The pin used to be compared against *our* version, which turned the version gap
    // into a second finding: a plugin published at 0.88.0, pinning 0.88.0, is internally
    // consistent and right for what it is - and it was reported as content differing from this
    // tree one minute after the 0.89.0 tag, which stripped the patience the gap had earned. One
    // problem counted twice, with the second copy doing the damage. The pin is now compared
    // against the manifest beside it, so what strips patience is a defect wrong at any version.
    const v = judge(stale({ ageHours: 0.03, expected: '0.89.0', actual: '0.88.0', defects: undefined }));
    assert.equal(v.verdict, 'waiting', 'a hand-published channel cannot have a release that is two minutes old');
  });

  it('still grants patience to npm while this tree has simply moved on', () => {
    // The third time one rule bit. `changedSince` means *this tree* changed after the version was
    // set, which during a release is normal - commits land after a tag - and says nothing about
    // what npm published. Folded into the same field as a real fault, it called npm BEHIND ten
    // minutes after the 0.89.0 tag because one source file had changed since. Found in CI, which
    // had the history to notice while the local run did not.
    const v = judge(stale({ ageHours: 0.2, expected: '0.89.0', actual: '0.88.0', name: 'npm', defects: undefined, changedSince: ['engine/release/channels.ts'] }));
    assert.equal(v.verdict, 'waiting', 'a release in flight is not a channel publishing something wrong');
  });

  it('still grants patience to a fresh gap with nothing else wrong', () => {
    // The behaviour this must not break: npm is staged minutes after a tag and then waits for a
    // person, and calling that BEHIND on every release is how a check stops being read.
    assert.equal(judge(stale({ ageHours: 0.2, defects: undefined })).verdict, 'waiting');
  });
});

describe('a release in flight is not a release that failed', () => {
  // Found on the first morning this check ran for real. npm publishing here is staged: the tag is
  // pushed, CI builds, and the version then waits for a person to approve it with a passkey. The
  // MCP registry lists only what npm already carries, and its own read view caught up about five
  // minutes after a publish that had already reported success.
  //
  // channels.yml runs on tag push. At that moment npm does not have the release and neither does
  // anything downstream, so every channel would have been called BEHIND on every release - a false
  // alarm at exactly the moment somebody is watching. A check that cries wolf on every release is
  // one people stop reading, which would have cost more than the silence it replaced.
  const gap = (over: Partial<ChannelReading> = {}): ChannelReading =>
    ({ name: 'MCP registry', expected: '0.70.15', actual: '0.70.14', asked: 'GET /x', ...over });

  it('calls a fresh gap waiting, and says how fresh', () => {
    const v = judge(gap({ ageHours: 0.1 }));
    assert.equal(v.verdict, 'waiting');
    assert.match(v.says, /6 minute\(s\) ago/);
    assert.match(v.says, /a problem if it is still true tomorrow/);
  });

  it('reports hours once it is hours', () => {
    assert.match(judge(gap({ ageHours: 3.5 })).says, /3\.5 hour\(s\) ago/);
  });

  it('calls an old gap behind, and says how old', () => {
    // This morning's real case: the release was 15.8 hours old and the registry had never got it.
    const v = judge(gap({ ageHours: 15.8 }));
    assert.equal(v.verdict, 'behind');
    assert.match(v.says, /The release did not reach it/);
    assert.match(v.says, /It has been 16 hour\(s\)/);
  });

  it('treats an unknown age as old, not as fresh', () => {
    // Not knowing how long a channel has been behind is not a reason to assume it just happened.
    assert.equal(judge(gap({ ageHours: null })).verdict, 'behind');
    assert.equal(judge(gap()).verdict, 'behind');
  });

  it('counts waiting apart from behind, and does not call it a failure', () => {
    const out = renderChannels([
      { name: 'npm', expected: '0.70.15', actual: '0.70.15', asked: 'x' },
      gap({ ageHours: 0.2 }),
    ]);
    assert.equal(out.waiting, 1);
    assert.equal(out.behind, 0);
    assert.match(out.text, /have not caught up with this release yet: MCP registry/);
    assert.doesNotMatch(out.text, /did not get this release/);
    assert.doesNotMatch(out.text, /Every channel answered/);
  });

  it('still fails on a gap that has had long enough', () => {
    const out = renderChannels([gap({ ageHours: 48 })]);
    assert.equal(out.behind, 1);
    assert.equal(out.waiting, 0);
  });
});

// Phase 117: the right version number, carrying the wrong thing.
//
// The editor extension keeps its own version line, bumped only when the extension changes, and
// both marketplaces render its README on the listing page. Phase 114 corrected a sentence in that
// README; the version did not move, because no code changed. This check then said
//
//   ok    Open VSX    has 0.13.0.
//
// which was true, while both listings went on showing the old sentence - and it said it to the
// standing rule's own face: a stale channel looks exactly like a current one, and here the check
// written to stop that was the thing making it look current.
//
// Comparing versions is not comparing content, and this is the only place where every number can
// agree and the channel still be wrong.
describe('a channel can carry the right version and the wrong content', () => {
  it('says so, and names what changed', () => {
    const v = judge(reading({ changedSince: ['extensions/vscode/README.md'] }));
    assert.equal(v.verdict, 'stale-content');
    assert.match(v.says, /has 0\.70\.14, which is the version this repository expects/);
    assert.match(v.says, /extensions\/vscode\/README\.md/, 'the reader is told which file, not just that one exists');
    assert.match(v.says, /what is published is not what is here/);
  });

  it('is plainly current when nothing changed since that version was set', () => {
    const v = judge(reading({ changedSince: [] }));
    assert.equal(v.verdict, 'current');
    assert.equal(v.says, 'has 0.70.14.');
  });

  it('never reports an unmade content check as a clean one', () => {
    // A shallow CI checkout has no history to search. "Could not tell" is not "nothing changed",
    // and this whole file exists because those two were once the same sentence.
    const v = judge(reading({ contentProblem: 'a shallow clone cannot answer this' }));
    assert.equal(v.verdict, 'current', 'the version really did check out');
    assert.match(v.says, /could not be checked: a shallow clone cannot answer this/);
  });

  it('counts the stale ones separately from the behind ones and the unreadable ones', () => {
    const { text, behind, unverified, stale } = renderChannels([
      reading({ name: 'npm', actual: '0.70.12' }),
      reading({ name: 'MCP registry', actual: null, problem: 'timed out' }),
      reading({ name: 'Open VSX', changedSince: ['extensions/vscode/README.md'] }),
      reading({ name: 'VS Code Marketplace', changedSince: [] }),
    ]);
    assert.deepEqual({ behind, unverified, stale }, { behind: 1, unverified: 1, stale: 1 });
    assert.match(text, /1 channel\(s\) carry the right version and the wrong content: Open VSX/);
    assert.doesNotMatch(text, /Every channel answered, and every one has this release/, 'a stale channel is not everything being fine');
    assert.ok(text.split(NL).some((l) => l.startsWith('  STALE ')), 'and it is marked so it cannot be skimmed past');
  });

  it('lists the channels whose content nobody could check', () => {
    const { text, stale } = renderChannels([reading({ name: 'Open VSX', contentProblem: 'a shallow clone cannot answer this' })]);
    assert.equal(stale, 0, 'not knowing is not the same as being stale');
    assert.match(text, /whether their content is current could not be checked: Open VSX/);
  });
});

// Phase 176. The content check above existed only for the editor extension, so `npm run channels`
// compared npm's version against package.json's version - the same string until somebody bumps it -
// and printed "every one has this release" while seventeen commits sat unshipped, two of them fixes
// for silent wrong answers on Windows and one a ten-point correction to the README that ships in
// the tarball. These tests are about what the npm check is allowed to stop looking at.
describe('which files npm is held to', () => {
  const build = JSON.parse(readFileSync('tsconfig.build.json', 'utf8'));
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

  it('covers every source root the tarball is built from', () => {
    const specs = shippedPathspecs(pkg.files ?? [], build.include ?? [], build.exclude ?? []);
    assert.ok((build.include ?? []).length > 0, 'the build config has to name its roots for this to mean anything');
    for (const root of build.include) {
      assert.ok(specs.includes(root), `${root} compiles into dist/ but nothing would notice it changing`);
    }
  });

  it('holds the documents that ship beside the code, by name', () => {
    const specs = shippedPathspecs(pkg.files ?? [], build.include ?? [], build.exclude ?? []);
    // Named rather than derived. These two carried the accuracy figure that was ten points high for
    // six days on npm, and a test that only checks "whatever files says" would have passed on the
    // day somebody dropped one of them from the list.
    for (const doc of ['README.md', 'TEAM-GUIDE.md']) {
      assert.ok(pkg.files.includes(doc), `${doc} must ship in the npm package`);
      assert.ok(specs.includes(doc), `${doc} ships, so a change to it makes npm stale`);
    }
    assert.ok(specs.includes('package.json'), 'package.json ships, so a dependency change is a content change');
  });

  it('asks git about sources rather than about the build output', () => {
    const specs = shippedPathspecs(['README.md', 'dist/'], ['engine'], []);
    assert.deepEqual(specs, ['README.md', 'engine', 'package.json']);
    assert.ok(!specs.includes('dist'), 'dist/ is untracked, so git would answer "nothing changed" about it');
  });

  it('excludes tests the way a .gitignore would, not the way luck would', () => {
    const specs = shippedPathspecs([], ['engine'], ['**/test/**', '**/*.test.ts']);
    assert.deepEqual(specs.slice(-2), [':(exclude,glob)**/test/**', ':(exclude,glob)**/*.test.ts']);
  });

  it('extends itself when a build root is added, with nobody editing this check', () => {
    const before = shippedPathspecs([], ['engine'], []);
    const after = shippedPathspecs([], ['engine', 'brand-new-root'], []);
    assert.ok(!before.includes('brand-new-root'));
    assert.ok(after.includes('brand-new-root'), 'a hand-written list is the defect this check exists to catch');
  });

  // The tests above cover the derivation and the verdict. Neither covers the wiring between them,
  // and the wiring is what was actually missing: `shippedPathspecs` can be perfect and npm will
  // still report ok if the reading does not carry its result.
  //
  // The first version of this guard read the script as text and asserted it mentioned
  // `changedSince`. Stripping the two fields out of the returned object left that guard green and
  // npm back to "ok" - it had matched the line that destructures the value, not the line that uses
  // it. So this calls the real function with a stubbed registry instead.
  it('hands npm its content check, so a stale tarball cannot report ok', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ 'dist-tags': { latest: '9.9.9' } }), { status: 200 })) as typeof fetch;
    try {
      const reading = await npmChannel({ changedSince: ['README.md', 'engine/iac/compose.ts'] });
      assert.deepEqual(reading.changedSince, ['README.md', 'engine/iac/compose.ts'], 'the reading has to carry what changed');
      // The version is made to match so the only thing that can make it stale is the content.
      const verdict = judge({ ...reading, expected: '9.9.9' });
      assert.equal(verdict.verdict, 'stale-content');
      assert.match(verdict.says, /2 file\(s\) changed since that version was set/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('passes on a content check nobody could make, rather than calling it clean', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ 'dist-tags': { latest: '9.9.9' } }), { status: 200 })) as typeof fetch;
    try {
      const reading = await npmChannel({ contentProblem: 'a shallow clone cannot answer this' });
      assert.equal(reading.contentProblem, 'a shallow clone cannot answer this');
      const verdict = judge({ ...reading, expected: '9.9.9' });
      assert.equal(verdict.verdict, 'current');
      assert.match(verdict.says, /could not be checked: a shallow clone cannot answer this/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
