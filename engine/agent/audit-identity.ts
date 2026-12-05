// What an audit is *of*, and what produced it.
//
// Split from agent-attest.ts when it crossed this project's 300-line rule, and the seam is a real
// one: everything here answers a question about provenance rather than about the agent. Two of
// the three cost a phase each to get right, and both were found by running the thing rather than
// reasoning about it.
//
// `git` walks up, so asking a directory for its origin answers with the origin of whatever
// repository happens to contain it - a scratch folder under somebody’s home directory reports
// the home directory's repository, and two unrelated projects under one parent then compare as
// the same project. And `git` answers with the **real** path while `resolve` does not follow
// symlinks, so on macOS, where every temporary directory is a symlink, subtracting one from the
// other produced a path that climbed out of the repository it was supposed to be inside.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROJECT_ROOT } from '../../reporters/store.ts';

/**
 * A Windows path separator, written as a character code.
 *
 * Spelled this way because every quoting layer between a script and a file eats a lone backslash,
 * and the result is a `split` on nothing that silently never splits. This project has produced
 * that defect often enough to stop writing the character.
 */
export const SLASH = String.fromCharCode(92);


/**
 * The released version of Tewip itself, which is what identifies the code that produced the audit.
 *
 * Deliberately not `ENGINE_VERSION`. That names the triage **rule engine**, and a triage bundle is
 * right to record it because the rules are what decided every claim in one. In an agent audit the
 * rule engine decides nothing: the rows come from the tool reader, the flow readers and the guard
 * patterns, and those ship with the package. Recording `rules-9` here would name a component that
 * had no part in the answer.
 */
export function toolVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(join(PROJECT_ROOT, 'package.json'), 'utf8')) as { version?: unknown };
    return typeof pkg.version === 'string' ? pkg.version : 'unknown';
  } catch {
    // A bundle that cannot name its own version says so, rather than claiming one.
    return 'unknown';
  }
}

/**
 * The identity of a place in a repository: the origin, and where inside it this is.
 *
 * `prefix` is git's own answer to "where in the repository is this?" - `rev-parse --show-prefix`,
 * which is empty at the root and `packages/bot/` below it, always with forward slashes.
 *
 * It used to be computed instead, by subtracting the repository root from the audited path, and
 * that cost two phases. Subtracting two independently-derived paths means agreeing with another
 * program about symlinks (macOS temporary directories are symlinks and `resolve` does not follow
 * them), about 8.3 short names (`RUNNER~1`), about drive-letter case and about separators - and
 * disagreeing about any one of them produces a wrong answer, not an error. Asking the program that
 * already knows removes the whole class rather than the instance that was found.
 */
export function identityFor(origin: string, prefix: string): string {
  const within = prefix.trim().replace(/^[/\\]+|[/\\]+$/g, '');
  return within ? `${origin}#${within}` : origin;
}

/** The commit, or '' when this is not a git checkout. Never throws: a bundle is still a bundle. */
export function originOf(root: string): string {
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
    //
    // Asked of git rather than computed. See `identityFor`: subtracting the repository root from
    // the audited path meant agreeing with git about symlinks, short names, drive case and
    // separators, and it was wrong on macOS and then wrong on Windows in two different ways.
    const prefix = execFileSync('git', ['rev-parse', '--show-prefix'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return identityFor(origin, prefix);
  } catch {
    return '';
  }
}

export function commitOf(root: string): string {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

