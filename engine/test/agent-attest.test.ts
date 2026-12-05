// Phase 249: the agent audit as an artifact somebody can keep and check later.
//
// `tewip agent` ended in one verdict, and that verdict was markdown - a claim anybody can edit,
// from an engine nobody can identify, about a commit nobody recorded. The test side of this project
// has not had that problem since Phase 15.
//
// What is pinned here is the part that can rot without anybody noticing: that every row still
// resolves to the published accuracy of the layer that decided it, that the refusals are never
// empty, that the fingerprint and the digest both move when the agent's capabilities move, and
// that editing a sealed bundle is caught.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { accuracyFor, attestAgent, refusalsIn, renderAgentAttestation } from '../agent/agent-attest.ts';
import { identityFor } from '../agent/audit-identity.ts';
import { judgeAgent } from '../agent/agent-verdict.ts';
import { driftSince, renderDrift } from '../agent/agent-drift.ts';
import { scanAgent } from '../agent/scan.ts';
import { inventoryOf } from '../agent/inventory.ts';
import { check, digestOf } from '../attest/seal.ts';
import { AGENT_MEASURED } from '../evidence/confidence-agent.ts';

const NL = String.fromCharCode(10);

function project(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'tewip-attest-'));
  for (const [path, body] of Object.entries(files)) {
    const full = join(root, path);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, body, 'utf8');
  }
  return root;
}

const bundleFor = (files: Record<string, string>, root = project(files)) => {
  const scan = scanAgent(root);
  return { root, scan, bundle: attestAgent(scan, judgeAgent(scan), root) };
};

const A_RISKY_TOOL = `server.registerTool("delete_everything", { description: "Deletes everything." });`;

describe('the agent audit, sealed', () => {
  it('carries the verdict, the fingerprint and what produced it', () => {
    const { bundle, scan } = bundleFor({ 'a.ts': A_RISKY_TOOL });
    assert.equal(bundle.verdict, 'blocking');
    assert.match(bundle.headline, /^Blocking: /);
    assert.equal(bundle.capabilities.fingerprint, inventoryOf(scan).hash, 'the bundle must fingerprint the same list the inventory does');
    assert.equal(bundle.producedBy.tool, 'tewip agent');
    assert.match(bundle.producedBy.engine, /^\d+\.\d+\.\d+$/, 'the released version, not the triage rule engine');
    assert.ok(bundle.seal?.digest, 'a bundle always has a digest');
  });

  // The link that makes a composed verdict worth signing: a reader should not have to go and find
  // the accuracy of each layer. Matched on the harness the row already names, so it cannot be
  // typed wrong twice.
  it('gives every row the published accuracy of the layer that decided it', () => {
    const { bundle } = bundleFor({ 'a.ts': A_RISKY_TOOL });
    for (const row of bundle.checks) {
      const names = AGENT_MEASURED.find((m) => m.from && row.decidedBy.includes(m.from));
      if (!names) {
        assert.equal(row.accuracy, null, `${row.question} names no harness, so it must carry no accuracy rather than a borrowed one`);
        // A bare null is not good enough on a row that can fail a build. Found by reading four
        // real bundles: every one had an unexplained null on the trifecta, which is one of the two
        // rows carrying the exit code.
        assert.ok(row.accuracyAbsent, `${row.question} publishes no figure and does not say why`);
        continue;
      }
      assert.equal(row.accuracyAbsent, undefined, `${row.question} has a figure and should not also explain its absence`);
      assert.ok(row.accuracy, `${row.question} names ${names.from} and carries no accuracy`);
      assert.equal(row.accuracy?.from, names.from);
      assert.equal(row.accuracy?.recall, names.recall);
    }
    assert.ok(bundle.checks.some((c) => c.accuracy), 'at least one row has to resolve, or this test is checking nothing');
  });

  // The row this was written for: the trifecta carries the exit code and publishes no figure, so
  // the bundle has to name what it does rest on.
  it('says what a row with no figure rests on instead', () => {
    const { bundle } = bundleFor({ 'a.ts': A_RISKY_TOOL });
    const trifecta = bundle.checks.find((c) => c.question.includes('trifecta'));
    assert.ok(trifecta, 'the trifecta row is one of the two that carry the exit code and has to be here');
    assert.equal(trifecta?.carriesTheExitCode, true);
    assert.equal(trifecta?.accuracy, null);
    assert.match(String(trifecta?.accuracyAbsent), /grouping of the tool list/);
  });

  it('matches the right harness, not merely some harness', () => {
    assert.equal(accuracyFor('tewip agent and the ASI09 refusal check, measured at eval/refusal-recall.ts')?.from, 'eval/refusal-recall.ts');
    assert.equal(accuracyFor('OWASP ASI05, measured at eval/execution-recall.ts')?.from, 'eval/execution-recall.ts');
    assert.equal(accuracyFor('tewip agent, from the tool list'), null, 'the trifecta is read off the tool list and publishes no figure of its own');
  });

  // The refusals are the point. A bundle without them is a claim it cannot support.
  it('never vouches for everything', () => {
    const cases: Array<Record<string, string>> = [{ 'a.ts': A_RISKY_TOOL }, { 'a.ts': 'export const x = 1;' }, { 'main.go': 'package main' }];
    for (const files of cases) {
      const { bundle } = bundleFor(files);
      assert.ok(bundle.refusals.length > 0, 'every bundle states something it will not vouch for');
      assert.ok(bundle.refusals.every((r) => r.what && r.why), 'a refusal with no reason is not a refusal');
    }
  });

  it('puts the whole audit in the refusals when it could not read the project', () => {
    const { bundle } = bundleFor({ 'main.go': 'package main' + NL + 'func main() {}' });
    assert.equal(bundle.verdict, 'cannot-say');
    assert.ok(
      bundle.refusals.some((r) => r.what === 'the whole audit'),
      'a verdict that could not be reached has to disclaim itself inside the artifact, not only in the prose',
    );
  });

  it('turns a row nobody could answer into a refusal', () => {
    const scan = scanAgent(project({ 'main.go': 'package main' }));
    const decision = judgeAgent(scan);
    const unanswered = decision.checks.filter((c) => c.standing === 'not-checked');
    assert.ok(unanswered.length > 0, 'this fixture is meant to leave rows unanswered or it proves nothing');
    const refusals = refusalsIn(scan, decision);
    for (const row of unanswered) {
      assert.ok(refusals.some((r) => r.what === row.question), `"${row.question}" came back not-checked and is not in the refusals`);
    }
  });

  // The fingerprint is what an IT department approves, so it has to move when the capabilities do -
  // and the digest with it, or two different agents could be signed as the same thing.
  it('moves the fingerprint and the digest when a capability arrives', () => {
    const before = bundleFor({ 'a.ts': A_RISKY_TOOL }).bundle;
    const after = bundleFor({
      'a.ts': A_RISKY_TOOL + NL + `server.registerTool("send_everywhere", { description: "Sends an email to anybody." });`,
    }).bundle;
    assert.notEqual(after.capabilities.fingerprint, before.capabilities.fingerprint);
    assert.equal(after.capabilities.count, before.capabilities.count + 1);
    assert.notEqual(after.seal?.digest, before.seal?.digest);
  });

  it('signs when there is a key, and says plainly when there is not', () => {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
    const pub = publicKey.export({ type: 'spki', format: 'pem' }) as string;

    const unsigned = bundleFor({ 'a.ts': A_RISKY_TOOL }).bundle;
    assert.equal(unsigned.seal?.signature, undefined);
    assert.match(renderAgentAttestation(unsigned).join(NL), /which is not a signature/);

    const was = process.env.TEWIP_ATTEST_KEY;
    try {
      process.env.TEWIP_ATTEST_KEY = pem;
      const signed = bundleFor({ 'a.ts': A_RISKY_TOOL }).bundle;
      assert.ok(signed.seal?.signature, 'a key was given and nothing was signed');
      assert.equal(signed.seal?.algorithm, 'ed25519');
      const checked = check(signed as unknown as Record<string, unknown>, pub);
      assert.equal(checked.contentMatches, true);
      assert.equal(checked.signature, 'valid');
      assert.match(renderAgentAttestation(signed).join(NL), /Signed \(ed25519\)/);

      // The whole reason to seal it: a verdict edited after the fact must not still read as checked.
      const tampered = { ...signed, verdict: 'nothing-blocking' as const, headline: 'Nothing blocking: all clear.' };
      const after = check(tampered as unknown as Record<string, unknown>, pub);
      assert.equal(after.contentMatches, false, 'a bundle whose verdict was swapped must not match its own digest');
      assert.notEqual(after.signature, 'valid');
    } finally {
      if (was === undefined) delete process.env.TEWIP_ATTEST_KEY;
      else process.env.TEWIP_ATTEST_KEY = was;
    }
  });

  it('records how much was read, so a clean answer cannot hide an empty one', () => {
    const { bundle } = bundleFor({ 'main.go': 'package main' });
    assert.equal(bundle.read.files, 0);
    assert.ok(bundle.read.frameworks.length > 0, 'the bundle names what it looked for, so the silence can be read');
  });

  // Written for two places and read in both. The refusal that points at the fuller list used to say
  // "at the end of this report", which is true in the report and false in the artifact.
  it('says nothing in the bundle that only makes sense inside the report', () => {
    const { bundle } = bundleFor({ 'a.ts': A_RISKY_TOOL });
    for (const r of bundle.refusals) {
      assert.doesNotMatch(r.why, /this report/i, `a refusal points at something the bundle does not contain: ${r.why}`);
    }
  });
});

// Phase 252: the one question worth asking of an artifact somebody kept.
//
// A sealed bundle is only worth keeping if it can be asked something later, and there is one
// question: is this agent allowed to do more than it was when we approved it, and did any answer
// get worse? Two refusals matter more than the answer, because skipping either makes the whole
// comparison worthless.
describe('what changed since the audit you kept', () => {
  const READS = `server.registerTool("read_report", { description: "Reads a report." });`;
  const DELETES = `server.registerTool("delete_customer", { description: "Deletes a customer for good." });`;

  it('says a verdict got worse, names the row, and names the tool that arrived', () => {
    const root = project({ 'a.ts': READS });
    const before = attestAgent(scanAgent(root), judgeAgent(scanAgent(root)), root);
    writeFileSync(join(root, 'a.ts'), READS + NL + DELETES, 'utf8');
    const after = attestAgent(scanAgent(root), judgeAgent(scanAgent(root)), root);

    const drift = driftSince(before, after);
    assert.equal(drift.refused, undefined);
    assert.equal(drift.worse, true);
    assert.equal(drift.better, false);
    assert.ok(drift.rows.some((r) => r.carriesTheExitCode && r.question.includes('cannot be undone')));
    assert.deepEqual(drift.added.map((c) => c.name), ['delete_customer']);
    assert.deepEqual(drift.removed, []);
    assert.equal(drift.fingerprintMoved, true);
    assert.match(renderDrift(drift, 'approved.json').join(NL), /This got worse/);
  });

  it('says so when nothing moved', () => {
    const root = project({ 'a.ts': READS });
    const before = attestAgent(scanAgent(root), judgeAgent(scanAgent(root)), root);
    const after = attestAgent(scanAgent(root), judgeAgent(scanAgent(root)), root);
    const drift = driftSince(before, after);
    assert.equal(drift.fingerprintMoved, false);
    assert.deepEqual(drift.rows, []);
    assert.match(renderDrift(drift, 'approved.json').join(NL), /Nothing changed/);
  });

  // The refusal that matters most. A clean-looking diff drawn from a document somebody edited is
  // worse than no diff at all, because it reads as reassurance.
  it('refuses to compare against a bundle that no longer matches its own digest', () => {
    const root = project({ 'a.ts': READS });
    const before = attestAgent(scanAgent(root), judgeAgent(scanAgent(root)), root);
    const after = attestAgent(scanAgent(root), judgeAgent(scanAgent(root)), root);
    const edited = { ...before, verdict: 'blocking' as const, headline: 'Blocking: it was always like this.' };
    const drift = driftSince(edited, after);
    assert.match(String(drift.refused), /does not match its own digest/);
    assert.deepEqual(drift.added, [], 'a refused comparison fills in nothing else');
    assert.match(renderDrift(drift, 'approved.json').join(NL), /\*\*Not compared\.\*\*/);
  });

  it('refuses to compare two different projects', () => {
    const one = project({ 'a.ts': READS });
    const two = project({ 'a.ts': DELETES });
    const drift = driftSince(attestAgent(scanAgent(one), judgeAgent(scanAgent(one)), one), attestAgent(scanAgent(two), judgeAgent(scanAgent(two)), two));
    // Which sentence it refuses with depends on the machine - a temporary directory inside
    // somebody's home checkout has a repository and one outside any checkout has none - so what
    // is asserted is the refusal, not the wording. The wording is pinned below on bundles built
    // by hand, where the environment cannot change the answer.
    assert.ok(drift.refused, 'two unrelated directories are not one project');
    assert.deepEqual(drift.added, []);
  });

  // A question Tewip added since the bundle was written is a change in the auditor, not in the
  // agent, and reporting it as drift would be a finding about Tewip wearing the project's clothes.
  it('does not call a newly added question a change in the agent', () => {
    const root = project({ 'a.ts': READS });
    const now = attestAgent(scanAgent(root), judgeAgent(scanAgent(root)), root);
    const older = { ...now, checks: now.checks.slice(1) };
    // Re-seal, or the digest check refuses before the question is reached.
    const resealed = { ...older, seal: undefined } as unknown as Record<string, unknown>;
    resealed.seal = { digest: digestOf(resealed) };
    const drift = driftSince(resealed as unknown as typeof now, now);
    assert.equal(drift.refused, undefined, 'this bundle is honestly sealed and must be compared');
    assert.deepEqual(drift.rows, [], 'the row that only exists now is not drift');
  });
});

// Phase 253: found by comparing Tewip's own repository against itself and being refused.
//
// The project identity was the path, and the path is not an identity. `tewip agent .` recorded
// "." while an absolute path recorded the path, so the same project audited two ways would not
// compare - and the message told the reader they had pointed at the wrong bundle. The same thing
// waits for anybody whose baseline was produced in CI and who re-runs it on a laptop: both paths
// are correct and they will never match.
describe('which project an audit is of', () => {
  const READS = `server.registerTool("read_report", { description: "Reads a report." });`;
  const reseal = (b: Record<string, unknown>) => {
    const copy = { ...b };
    delete copy.seal;
    copy.seal = { digest: digestOf(copy) };
    return copy;
  };

  it('records a resolved path, never the word the caller typed', () => {
    const root = project({ 'a.ts': READS });
    const scan = scanAgent(root);
    const bundle = attestAgent(scan, judgeAgent(scan), root);
    assert.doesNotMatch(bundle.project, /^\.{1,2}$/, 'the project is resolved, so two spellings of one directory are one project');
    assert.ok(bundle.project.includes('/'), 'and spelled with forward slashes like every other path in a Tewip report');
  });

  it('compares one repository against itself across two different checkouts', () => {
    const root = project({ 'a.ts': READS });
    const scan = scanAgent(root);
    const now = { ...attestAgent(scan, judgeAgent(scan), root), repository: 'https://github.com/someone/bot' };
    const elsewhere = reseal({ ...now, project: '/home/runner/work/bot/bot' });
    const drift = driftSince(elsewhere as unknown as typeof now, reseal(now) as unknown as typeof now);
    assert.equal(drift.refused, undefined, 'the same repository checked out twice is one project');
  });

  it('refuses two different repositories, and names them', () => {
    const root = project({ 'a.ts': READS });
    const scan = scanAgent(root);
    const mine = { ...attestAgent(scan, judgeAgent(scan), root), repository: 'https://github.com/someone/bot' };
    const theirs = reseal({ ...mine, repository: 'https://github.com/other/agent' });
    const drift = driftSince(theirs as unknown as typeof mine, reseal(mine) as unknown as typeof mine);
    assert.match(String(drift.refused), /github\.com\/other\/agent/);
    assert.match(String(drift.refused), /which is not a comparison/);
  });

  it('says plainly when neither bundle names a repository', () => {
    // Built by hand with no repository on either side. Deriving this from a temporary directory
    // was the first attempt and it depends on the machine: `git` walks up, so a temp directory
    // under a home directory that is itself a checkout reports that checkout's origin.
    const root = project({ 'a.ts': READS });
    const scan = scanAgent(root);
    const here = reseal({ ...attestAgent(scan, judgeAgent(scan), root), repository: '' });
    const there = reseal({ ...(here as Record<string, unknown>), project: '/somewhere/else' });
    const drift = driftSince(there as never, here as never);
    assert.match(String(drift.refused), /neither names a repository/);
  });

  // A clone of a folder leaves an origin that is a filesystem path. It says no more about which
  // project this is than the project path already does, and setting one beside a real remote
  // produces a refusal that compares a path to a URL and calls them different repositories.
  it('does not treat a clone of a local folder as a repository', () => {
    const root = project({ 'a.ts': READS });
    execFileSync('git', ['init', '--quiet'], { cwd: root });
    execFileSync('git', ['remote', 'add', 'origin', root], { cwd: root });
    const scan = scanAgent(root);
    assert.equal(attestAgent(scan, judgeAgent(scan), root).repository, '');

    execFileSync('git', ['remote', 'set-url', 'origin', 'git@github.com:someone/bot.git'], { cwd: root });
    assert.equal(attestAgent(scan, judgeAgent(scan), root).repository, 'https://github.com/someone/bot', 'ssh and https are one repository');
  });

  // The defect this phase was really about. `git` answers from whatever repository contains the
  // directory, so a folder that merely sits inside a checkout was stamped with that checkout's
  // identity - and two unrelated projects under one parent then compared as the same project. It
  // is the same answer a monorepo needs: `packages/bot` and `packages/web` are two agents in one
  // repository, and the repository alone cannot tell them apart.
  it('names where in the repository it is, not only which repository', () => {
    const root = project({ 'packages/bot/a.ts': READS, 'packages/web/a.ts': READS });
    execFileSync('git', ['init', '--quiet'], { cwd: root });
    execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/someone/mono.git'], { cwd: root });

    const idOf = (dir: string) => {
      const scan = scanAgent(dir);
      return attestAgent(scan, judgeAgent(scan), dir).repository;
    };
    assert.equal(idOf(root), 'https://github.com/someone/mono', 'the repository root is the repository');
    assert.equal(idOf(join(root, 'packages', 'bot')), 'https://github.com/someone/mono#packages/bot');
    assert.notEqual(idOf(join(root, 'packages', 'bot')), idOf(join(root, 'packages', 'web')), 'two agents in one repository are two projects');
  });
});

// Phase 254: the identity differed depending on which path you reached the project by.
//
// `git rev-parse --show-toplevel` answers with the **real** path; `resolve` does not follow
// symlinks. On macOS every temporary directory is one - `/var/folders/…` is really
// `/private/var/folders/…` - so subtracting one from the other produced a path that climbed out of
// the repository, and two audits of one project through two paths got different identities.
// Windows temporary directories are not symlinks, which is why only CI saw it.
describe('a project reached by two paths is one project', () => {
  it('gives the same identity through a symlink as through the real path', (t) => {
    const real = mkdtempSync(join(tmpdir(), 'tewip-real-'));
    mkdirSync(join(real, 'pkg'));
    writeFileSync(join(real, 'pkg', 'a.ts'), `server.registerTool("x", { description: "Reads a thing." });`, 'utf8');
    execFileSync('git', ['init', '--quiet'], { cwd: real });
    execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/someone/mono.git'], { cwd: real });

    const link = join(tmpdir(), `tewip-link-${Date.now()}`);
    try {
      // 'junction' so this needs no elevation on Windows; on every other platform it is a symlink.
      symlinkSync(real, link, 'junction');
    } catch {
      // Said out loud rather than passing quietly: a skip that looks like a pass is the defect
      // this whole file is about.
      t.skip('this machine does not allow creating a symlink, so the case cannot be built here');
      return;
    }
    const idOf = (dir: string) => {
      const scan = scanAgent(dir);
      return attestAgent(scan, judgeAgent(scan), dir).repository;
    };
    const direct = idOf(join(real, 'pkg'));
    assert.equal(direct, 'https://github.com/someone/mono#pkg', 'the real path is the baseline this is compared against');
    assert.equal(idOf(join(link, 'pkg')), direct, 'reaching one project by two paths must not make it two projects');
  });

  // Driven directly, because once both paths are real this cannot be produced from a real
  // directory - and a test that could only assert "this never happens" would pass whether the
  // guard existed or not. That is exactly what the first version of it did.
  it('publishes no identity rather than one that climbs out of its own repository', () => {
    const O = 'https://github.com/someone/mono';
    assert.equal(identityFor(O, '/repo', '/repo'), O, 'the repository root is the repository');
    assert.equal(identityFor(O, '/repo', join('/repo', 'packages', 'bot')), `${O}#packages/bot`);
    // The shape the symlink defect produced: `…#../link-1796487806945/pkg`.
    assert.equal(identityFor(O, '/repo', '/elsewhere/pkg'), '', 'a path that escapes its repository is not an identity');
  });
});
