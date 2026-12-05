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
import { readFileSync, realpathSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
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
 * Pure, and exported, so the branches below can be shown rather than argued for. The escaping case
 * is the reason: once both paths are real it cannot be produced from a real directory, so a test
 * driving `originOf` could only ever assert that it does not happen - which passes whether the
 * guard is there or not. A guard with a vacuous test around it is worse than no guard, because it
 * reads as protection.
 */
export function identityFor(origin: string, top: string, here: string): string {
  const within = relative(top, here).split(SLASH).join('/');
  // A path that climbs out of the repository it is supposed to be inside is not an identity; it is
  // evidence that the two paths were never comparable. Better none than a string that looks like
  // one and matches nothing.
  if (within.startsWith('..')) return '';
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
    // Both sides through `realpathSync`, because `git` answers with the real path and `resolve`
    // does not follow symlinks. On macOS every temporary directory is a symlink - `/var/folders/…`
    // is `/private/var/folders/…` - so this subtraction produced `..\link-1796487806945\pkg`
    // instead of `pkg`, and the identity became a repository plus a path that escapes it. Windows
    // temporary directories are not symlinks, which is why only CI saw it; reproduced locally
    // through a junction rather than guessed at from the log.
    const top = realpathSync(execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
    return identityFor(origin, top, realpathSync(resolve(root)));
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

