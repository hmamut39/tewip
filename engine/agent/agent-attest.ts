// The agent audit as an artifact somebody can keep, check later, and hand to an auditor.
//
// `tewip agent` ends in one verdict, and until now that verdict was markdown. Markdown is a claim
// anybody can edit, from an engine nobody can identify, about a commit nobody recorded. The test
// side of this project has not had that problem since Phase 15: a run becomes a bundle with a
// digest, a signature when a key exists, and - the part that makes it worth anything - the refusals.
//
// The rule this file keeps is the rule attest.ts keeps: **nothing enters a bundle that Tewip did
// not establish itself, and anything undecided is stated as undecided rather than dropped.** A
// bundle that lists what was not checked is a stronger claim about what was.
//
// Two things here are specific to auditing an agent rather than a test run:
//
//   - **Every row carries the measured accuracy of the layer that decided it.** A verdict is a
//     composition of eight checks, each with its own published recall and precision, and a reader
//     signing it should not have to go and find those numbers. They are matched by the harness the
//     row already names, so a row cannot drift away from the figure it rests on.
//   - **The capability fingerprint.** The thing an IT department approves is not the prose; it is
//     the list of what this agent may do. That list already hashes stably, so a bundle carries the
//     fingerprint and a later bundle can be compared against it by one string.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { seal, type Seal } from '../attest/seal.ts';
import { signingKey } from '../attest/attest.ts';
import { AGENT_MEASURED } from '../evidence/confidence-agent.ts';
import { PROJECT_ROOT } from '../../reporters/store.ts';
import { inventoryOf, type Capability } from './inventory.ts';
import { FRAMEWORKS_READ } from './tools.ts';
import type { AgentDecision, AgentVerdict } from './agent-verdict.ts';
import type { AgentScan } from './scan.ts';

/**
 * A Windows path separator, written as a character code.
 *
 * Spelled this way because every quoting layer between a script and a file eats a lone backslash,
 * and the result is a `split` on nothing that silently never splits. This project has produced
 * that defect often enough to stop writing the character.
 */
const SLASH = String.fromCharCode(92);

/** Something this bundle will not vouch for, said out loud rather than left out. */
export interface AgentRefusal {
  what: string;
  why: string;
}

/** A row of the verdict, with the published accuracy of whatever decided it. */
export interface AttestedCheck {
  question: string;
  standing: string;
  answer: string;
  decidedBy: string;
  /** True where a `not-met` here is why the exit code is non-zero. */
  carriesTheExitCode: boolean;
  /**
   * The published figures for the layer named in `decidedBy`, or null where that layer publishes
   * none. Null is a real answer: attaching somebody else's number would be worse.
   */
  accuracy: { recall: string; precision: string; from: string } | null;
  /**
   * Why this row publishes no figure, set only where `accuracy` is null.
   *
   * Found by reading four real bundles rather than by reasoning: every one of them had a bare
   * `null` on the trifecta row - and that row is **one of the two that carry the exit code**. An
   * artifact somebody signs cannot fail a build on a row and then say nothing about how good that
   * row is. It still publishes no figure, because the trifecta is a grouping of the tool list and
   * the capability classification under it has no harness of its own; what changes is that the
   * bundle says which accuracy it does rest on instead of leaving a hole.
   */
  accuracyAbsent?: string;
}

export interface AgentAttestation {
  /** The resolved path that was audited, spelled with forward slashes. */
  project: string;
  /**
   * The repository this is an audit of, which is what identifies it across machines.
   *
   * The path cannot do that job and the first version of this tried to make it. `tewip agent .`
   * recorded `"."` while `tewip agent /srv/bot` recorded the path, so the same project audited two
   * ways refused to compare - with a message blaming the reader for pointing at the wrong bundle.
   * A CI checkout at /home/runner/work/x/x and a laptop checkout of the same repository have the
   * same problem and it is not fixable by resolving the path, because both are correct.
   *
   * Empty where the audited project is not a git checkout or has no origin, and the comparison
   * then falls back to the resolved path, which is the best identity left.
   */
  repository: string;
  /** The commit this describes, when the audited project is a git checkout. */
  commit: string;
  at: string;
  verdict: AgentVerdict;
  headline: string;
  checks: AttestedCheck[];
  /** The rows that blocked. Empty unless the verdict is blocking. */
  blockers: string[];
  /**
   * What this agent may do: the fingerprint somebody approves, and the list it is a fingerprint of.
   *
   * The list is in the bundle on purpose. Without it a later reader can compare two hashes and
   * learn only that something moved - never which tool arrived, which is the question. An
   * attestation of a capability list that does not contain the capability list is a fingerprint of
   * something the reader cannot see.
   */
  capabilities: { fingerprint: string; count: number; list: Capability[] };
  /** How much was read, so a clean answer cannot hide an empty one. */
  read: { files: number; frameworks: string[] };
  refusals: AgentRefusal[];
  producedBy: { tool: string; engine: string; at: string };
  seal?: Seal;
}

/**
 * The released version of Tewip itself, which is what identifies the code that produced the audit.
 *
 * Deliberately not `ENGINE_VERSION`. That names the triage **rule engine**, and a triage bundle is
 * right to record it because the rules are what decided every claim in one. In an agent audit the
 * rule engine decides nothing: the rows come from the tool reader, the flow readers and the guard
 * patterns, and those ship with the package. Recording `rules-9` here would name a component that
 * had no part in the answer.
 */
function toolVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(join(PROJECT_ROOT, 'package.json'), 'utf8')) as { version?: unknown };
    return typeof pkg.version === 'string' ? pkg.version : 'unknown';
  } catch {
    // A bundle that cannot name its own version says so, rather than claiming one.
    return 'unknown';
  }
}

/** The commit, or '' when this is not a git checkout. Never throws: a bundle is still a bundle. */
function originOf(root: string): string {
  try {
    const url = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    // A clone of a folder is not an identity. `git clone ./repo` leaves an origin that is a
    // filesystem path, which says no more about which project this is than the project path
    // already does - and comparing one against a real remote produces a confident refusal that
    // sets a path beside a URL and calls them different repositories. Treated as absent, so the
    // comparison falls back to the path and says plainly that neither names a repository.
    if (!/^(?:https?:\/\/|git@|ssh:\/\/|git:\/\/)/i.test(url)) return '';
    // Normalised so the same repository reached over ssh and over https is one repository.
    const origin = url
      .replace(/^git@([^:]+):/, 'https://$1/')
      .replace(/\.git$/, '')
      .replace(/\/+$/, '')
      .toLowerCase();
    // **And where in it.** `git` walks up, so asking a directory for its origin answers with the
    // origin of whatever repository happens to contain it - a scratch folder under somebody's home
    // directory reports the home directory's repository, and two unrelated projects under one
    // parent would then compare as the same project. Found by a test run from a temporary
    // directory on a machine where the home directory is a checkout.
    //
    // It is also the honest answer for a monorepo, where `packages/bot` and `packages/web` are two
    // agents in one repository and the repository alone cannot tell them apart.
    const top = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const within = relative(top, resolve(root)).split(SLASH).join('/');
    return within ? `${origin}#${within}` : origin;
  } catch {
    return '';
  }
}

function commitOf(root: string): string {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

/**
 * The published figures for the layer a row names.
 *
 * Matched on the harness path the row already carries, so the link cannot be typed wrong twice.
 * A row naming a harness that publishes nothing gets null rather than a borrowed number.
 */
export function accuracyFor(decidedBy: string): AttestedCheck['accuracy'] {
  const found = AGENT_MEASURED.find((m) => m.from && decidedBy.includes(m.from));
  if (!found) return null;
  return { recall: found.recall, precision: found.precision, from: found.from };
}

/** What a row with no figure of its own rests on instead. Keyed by what decided it. */
export function accuracyAbsentFor(decidedBy: string): string {
  if (decidedBy.includes('from the tool list')) {
    return 'this row is a grouping of the tool list rather than a check of its own, so it rests on the accuracy of the tool reader in the first row and the capability classification under it, which has no harness of its own';
  }
  return 'the layer named here publishes no measured figure in confidence.ts';
}

/**
 * What this bundle will not vouch for.
 *
 * Three sources, and the first is the one that matters most: a row nobody could answer. A verdict
 * of `nothing-blocking` on a project where half the questions came back `not-checked` is the
 * clean-answer-from-nothing this project spends its phases hunting, and the only defence is to put
 * those rows in the bundle as refusals rather than leaving the reader to notice a word in a table.
 */
export function refusalsIn(scan: AgentScan, decision: AgentDecision): AgentRefusal[] {
  const refusals: AgentRefusal[] = [];
  for (const check of decision.checks) {
    if (check.standing !== 'not-checked') continue;
    refusals.push({ what: check.question, why: check.answer });
  }
  if (decision.verdict === 'cannot-say' || decision.verdict === 'no-agent-found') {
    refusals.push({ what: 'the whole audit', why: decision.headline });
  }
  for (const line of decision.notChecked) refusals.push({ what: 'the verdict itself', why: line });
  refusals.push({
    what: 'any framework not in the list this bundle records as read',
    why: 'a tool declared in a shape this does not read is invisible here, and silence about a framework is silence rather than approval',
  });
  if (scan.config.read.length === 0) {
    refusals.push({
      what: 'what the installed coding agent was permitted to do',
      why: 'no .claude or .mcp configuration was found in this project, so there was nothing to read',
    });
  }
  return refusals;
}

export function attestAgent(scan: AgentScan, decision: AgentDecision, root: string, now = new Date()): AgentAttestation {
  const inventory = inventoryOf(scan, now);
  const bundle: AgentAttestation = {
    project: resolve(root).split(SLASH).join('/'),
    repository: originOf(root),
    commit: commitOf(root),
    at: now.toISOString(),
    verdict: decision.verdict,
    headline: decision.headline,
    checks: decision.checks.map((c) => ({
      question: c.question,
      standing: c.standing,
      answer: c.answer,
      decidedBy: c.decidedBy,
      carriesTheExitCode: Boolean(c.blocks),
      accuracy: accuracyFor(c.decidedBy),
      ...(accuracyFor(c.decidedBy) ? {} : { accuracyAbsent: accuracyAbsentFor(c.decidedBy) }),
    })),
    blockers: decision.blockers,
    capabilities: { fingerprint: inventory.hash, count: inventory.capabilities.length, list: inventory.capabilities },
    read: { files: scan.filesRead, frameworks: [...FRAMEWORKS_READ] },
    refusals: refusalsIn(scan, decision),
    producedBy: { tool: 'tewip agent', engine: toolVersion(), at: now.toISOString() },
  };
  // Sealed through the same path `tewip attest` signs by. Two ways to find a signing key is two
  // ways to silently find none, and a bundle quietly carrying a digest where somebody expected a
  // signature is the failure the attest module is written around.
  bundle.seal = seal(bundle as unknown as Record<string, unknown>, signingKey());
  return bundle;
}

const NL = String.fromCharCode(10);

/** The bundle as a person reads it. The refusals are not a footnote; they are the point. */
export function renderAgentAttestation(a: AgentAttestation): string[] {
  const lines = [
    '## The audit, as something you can keep',
    '',
    `Verdict **${a.verdict}**, ${a.read.files} file(s) read, capability fingerprint \`${a.capabilities.fingerprint}\` over ${a.capabilities.count} capabilit(ies).`,
    a.commit ? `Commit \`${a.commit.slice(0, 12)}\`, produced by ${a.producedBy.tool} on engine ${a.producedBy.engine}.` : `Produced by ${a.producedBy.tool} on engine ${a.producedBy.engine}. This project is not a git checkout, so no commit is recorded.`,
    '',
  ];
  lines.push(
    a.seal?.signature
      ? `Signed (${a.seal.algorithm}); digest \`${a.seal.digest.slice(0, 16)}…\`. Check it with \`tewip attest --verify <bundle.json> --key <public.pem>\`.`
      : `Digest \`${a.seal?.digest.slice(0, 16)}…\`, **which is not a signature**: it shows the bundle is undamaged, not that nobody edited it. Set \`TEWIP_ATTEST_KEY\` to sign.`,
    '',
    `**${a.refusals.length} thing(s) this bundle will not vouch for**, which is what makes the rest of it worth reading:`,
    '',
  );
  for (const r of a.refusals.slice(0, 12)) lines.push(`- **${r.what}** — ${r.why}`);
  if (a.refusals.length > 12) lines.push(`- …and ${a.refusals.length - 12} more, all of them in the bundle`);
  lines.push('');
  return lines;
}

export const bundleText = (a: AgentAttestation): string => `${JSON.stringify(a, null, 2)}${NL}`;
