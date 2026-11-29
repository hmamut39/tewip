// Phase 245: a regex that compiles, never matches, and looks exactly like one that works.
//
// Writing source through a shell heredoc collapses an escape in the payload before the file is
// written. `\b` becomes byte 0x08, and `/\bNext\.$/` becomes `/<BS>Next\.$/` - still a valid
// regular expression, still green in review, and unable ever to match. It happened four times in
// one day, and the fourth time it reached a *test*, which is the worst place for it: an assertion
// that cannot hold is an assertion that cannot fail, and the suite stays green while checking
// nothing. The defect found itself only because the test was expected to pass and did not.
//
// `sed`, `cat` and every diff viewer render 0x08 as nothing or as `\b`, so it cannot be seen by
// reading. `od -c` is how it was confirmed, and this is how it stops being confirmed by hand.
//
// Scoped to the bytes that have no business in source and would be invisible if present. Tab and
// newline are excluded because they are ordinary; everything else below 0x20 is not, and the three
// above it are the ones that have cost this project time before - a BOM mid-file, a zero-width
// space, and a non-breaking space in a pattern somebody expected to match a plain one. Phase 67
// found three of those in `tewip standards` and fixed them where they were; this is the sweep.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = join(import.meta.dirname, '..', '..');

/** Control bytes that are never meant to be in source, by name, so a failure can be read. */
const FORBIDDEN = new Map<number, string>([
  [0x00, 'NUL'],
  [0x07, 'BEL'],
  [0x08, 'BACKSPACE - this is the heredoc escape collapse'],
  [0x0b, 'VERTICAL TAB'],
  [0x0c, 'FORM FEED'],
  [0x1b, 'ESCAPE - an ANSI colour code written into a file'],
  [0x7f, 'DELETE'],
  [0x200b, 'ZERO WIDTH SPACE'],
  [0x00a0, 'NON-BREAKING SPACE'],
  [0xfeff, 'BYTE ORDER MARK'],
]);

/**
 * A BOM as the very first character of a file is a different thing from one in the middle.
 *
 * It is how some editors mark UTF-8 and it is harmless at the start. In the middle of a pattern or
 * a string it is a character nobody can see that stops a comparison matching, which is the Phase 67
 * defect. So position decides, rather than the byte.
 */
const allowedAt = (code: number, index: number): boolean => code === 0xfeff && index === 0;

describe('no invisible byte reaches source', () => {
  const tracked = execFileSync('git', ['ls-files', '*.ts', '*.js', '*.mjs', '*.json', '*.md', '*.yml', '*.yaml'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  })
    .split(String.fromCharCode(10))
    .filter((f) => f && !/(?:^|[/])(?:node_modules|dist|out)[/]/.test(f));

  it('reads a real list of files', () => {
    // Without this the sweep below passes on a project of nothing, which is the defect this
    // repository has found in its own commands six times. `git ls-files` reads the index, so it
    // works in CI's depth-1 checkout.
    assert.ok(tracked.length > 200, `only ${tracked.length} tracked files were read, so this test looked at almost nothing`);
  });

  it('finds no byte in any tracked file that a reader could not see', () => {
    const bad: string[] = [];
    for (const file of tracked) {
      let text: string;
      try {
        text = readFileSync(join(ROOT, file), 'utf8');
      } catch {
        continue;
      }
      for (let i = 0; i < text.length; i += 1) {
        const code = text.charCodeAt(i);
        if (code === 0x09 || code === 0x0a || code === 0x0d) continue;
        const name = FORBIDDEN.get(code);
        if (!name || allowedAt(code, i)) continue;
        const line = text.slice(0, i).split(String.fromCharCode(10)).length;
        bad.push(`${file}:${line} holds ${name} (0x${code.toString(16)})`);
        break;
      }
    }
    assert.deepEqual(bad, [], `invisible bytes in source, which render as nothing and break patterns silently:${String.fromCharCode(10)}${bad.join(String.fromCharCode(10))}`);
  });
});
