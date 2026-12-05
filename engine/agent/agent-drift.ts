// What changed since the audit somebody signed.
//
// A sealed bundle is worth keeping only if it can be asked a question later, and there is exactly
// one question worth asking of it: **is this agent allowed to do more than it was when we approved
// it, and did any answer get worse?** The capability baseline in `tewip-agents.json` already
// answers half of that for a build. This answers it for an artifact, which is the half an auditor
// has: a file from six weeks ago, and a project that has moved.
//
// Two refusals are built in, and both are the kind of thing that makes the comparison worthless if
// it is skipped:
//
//   - **A baseline whose seal does not check is not a baseline.** Comparing against a file somebody
//     edited is worse than not comparing, because it produces a clean-looking diff from a document
//     that has already been tampered with. The digest is recomputed and a mismatch stops the
//     comparison rather than footnoting it.
//   - **A baseline for a different project is not a baseline.** An auditor with twenty bundles will
//     point at the wrong one, and a diff between two unrelated agents reads exactly like a diff
//     showing enormous drift.
import { digestOf } from '../attest/seal.ts';
import type { AgentAttestation } from './agent-attest.ts';
import type { Capability } from './inventory.ts';

export interface Drift {
  /** Set when the comparison could not honestly be made; nothing else is then filled in. */
  refused?: string;
  was: string;
  now: string;
  /** True when the verdict moved from not-blocking to blocking. */
  worse: boolean;
  /** True when it moved the other way. */
  better: boolean;
  /** Rows whose standing changed, in the words of the question. */
  rows: Array<{ question: string; was: string; now: string; carriesTheExitCode: boolean }>;
  added: Capability[];
  removed: Capability[];
  /** Whether the fingerprint moved at all. */
  fingerprintMoved: boolean;
}

const identity = (c: Capability): string => `${c.kind}:${c.name}${c.reach ? `:${c.reach}` : ''}`;
const BLOCKING = 'blocking';

/**
 * Compares a bundle somebody kept against the audit as it stands now.
 *
 * `before` is untrusted: it came off disk, possibly from a stranger, possibly edited. Everything
 * read from it is checked or refused.
 */
export function driftSince(before: AgentAttestation, now: AgentAttestation): Drift {
  const empty = { was: before.verdict ?? 'unknown', now: now.verdict, worse: false, better: false, rows: [], added: [], removed: [], fingerprintMoved: false };

  // The seal first, because every other answer below is drawn from this file.
  const sealed = before.seal;
  if (!sealed?.digest) {
    return { ...empty, refused: 'the bundle given has no digest, so there is nothing to establish that it is the document it claims to be' };
  }
  // `digestOf` leaves the top-level seal out of its own digest, so the bundle goes in whole.
  if (digestOf(before as unknown as Record<string, unknown>) !== sealed.digest) {
    return {
      ...empty,
      refused: 'the bundle given does not match its own digest, so it has been changed since it was sealed - comparing against it would produce a clean-looking answer from a document that was already tampered with',
    };
  }
  // Is this the same project? The repository answers it across machines and the path does not.
  //
  // The first version compared paths alone, and refused to compare Tewip's own repository against
  // itself because one run was given `.` and the other an absolute path - with a message telling
  // the reader they had pointed at the wrong bundle. The same failure is waiting for anybody whose
  // baseline was produced in CI at /home/runner/work/x/x and who re-runs it on a laptop: both
  // paths are correct and they will never match.
  //
  // So the origin decides where both bundles have one, and the path is the fallback where either
  // does not. Falling back is weaker and is only reached for a project with no git origin, where
  // there is nothing better to go on.
  const sameRepository = Boolean(before.repository) && Boolean(now.repository) && before.repository === now.repository;
  const differentRepository = Boolean(before.repository) && Boolean(now.repository) && before.repository !== now.repository;
  if (differentRepository) {
    return { ...empty, refused: `that bundle is an audit of ${before.repository} and this is ${now.repository}, which is not a comparison` };
  }
  if (!sameRepository && before.project !== now.project) {
    return {
      ...empty,
      refused: `that bundle is an audit of ${before.project} and this is ${now.project}, and neither names a repository to tell whether they are the same project`,
    };
  }

  const standingWas = new Map(before.checks.map((c) => [c.question, c.standing]));
  const rows: Drift['rows'] = [];
  for (const check of now.checks) {
    const was = standingWas.get(check.question);
    // A question that did not exist in the older bundle is not a change in the project; it is a
    // change in Tewip. Saying "this row got worse" about a check that was added since would be a
    // finding about the auditor dressed as a finding about the agent.
    if (was === undefined || was === check.standing) continue;
    rows.push({ question: check.question, was, now: check.standing, carriesTheExitCode: check.carriesTheExitCode });
  }

  const had = new Set((before.capabilities?.list ?? []).map(identity));
  const has = new Set(now.capabilities.list.map(identity));
  return {
    was: before.verdict,
    now: now.verdict,
    worse: before.verdict !== BLOCKING && now.verdict === BLOCKING,
    better: before.verdict === BLOCKING && now.verdict !== BLOCKING,
    rows,
    added: now.capabilities.list.filter((c) => !had.has(identity(c))),
    removed: (before.capabilities?.list ?? []).filter((c) => !has.has(identity(c))),
    fingerprintMoved: before.capabilities?.fingerprint !== now.capabilities.fingerprint,
  };
}

/** Reach values that cannot be undone, which is what makes an arrival worth interrupting for. */
const IRREVERSIBLE = ['destructive', 'deletes', 'pays', 'sends', 'runs-code'];

export function renderDrift(drift: Drift, at: string): string[] {
  if (drift.refused) {
    return ['## Compared against the audit you kept', '', `**Not compared.** ${drift.refused}.`, '', `The file given was \`${at}\`.`, ''];
  }
  const lines = ['## Compared against the audit you kept', ''];
  lines.push(
    drift.worse
      ? `**This got worse.** It was \`${drift.was}\` in \`${at}\` and is \`${drift.now}\` now.`
      : drift.better
        ? `This improved: it was \`${drift.was}\` in \`${at}\` and is \`${drift.now}\` now.`
        : `Still \`${drift.now}\`, as it was in \`${at}\`.`,
    '',
  );
  if (!drift.fingerprintMoved && drift.rows.length === 0) {
    lines.push('Nothing changed: the capability fingerprint is the same and every question answers as it did.', '');
    return lines;
  }
  if (drift.rows.length > 0) {
    lines.push('Answers that moved:', '');
    for (const r of drift.rows) lines.push(`- ${r.carriesTheExitCode ? '**' : ''}${r.question}${r.carriesTheExitCode ? '**' : ''} — was ${r.was}, now ${r.now}${r.carriesTheExitCode ? ' *(this one carries the exit code)*' : ''}`);
    lines.push('');
  }
  if (drift.added.length > 0 || drift.removed.length > 0) lines.push('Capabilities that moved:', '');
  for (const c of drift.added) {
    const serious = c.reach && IRREVERSIBLE.includes(c.reach);
    lines.push(`- **new ${c.kind}**: \`${c.name}\`${c.reach ? ` — ${c.reach}` : ''}${serious ? ' — **and this one cannot be undone**' : ''}${c.file ? ` (${c.file})` : ''}`);
  }
  for (const c of drift.removed) lines.push(`- gone: ${c.kind} \`${c.name}\`${c.reach ? ` — ${c.reach}` : ''}`);
  if (drift.added.length > 0 || drift.removed.length > 0) {
    lines.push(
      '',
      'A capability arriving is not a finding on its own - people add tools on purpose. It is here because what',
      'was approved was the list, and this is the list that is here now.',
      '',
    );
  }
  return lines;
}
