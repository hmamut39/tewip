// The README's table of OWASP agentic risks, held to the rows that back it.
//
// "Which of the OWASP ten do you cover?" is the question an IT department asks first, and the
// README now answers it in a table. A table is the most citable thing in a document and the most
// likely to go stale: this project has already found a counted README claim drifting four times,
// including "seven rows that count planted decoys" when there were eight, and "three skills" in a
// plugin that shipped five.
//
// So the table is held to `confidence.ts` in both directions. A risk cannot be claimed as checked
// without a measured row carrying that `asi`, and a row cannot be added without the table
// mentioning it. Phase 237.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { MEASURED, NOT_MEASURED } from '../evidence/confidence.ts';
import { lf } from '../lines.ts';

const ALL = ['ASI01', 'ASI02', 'ASI03', 'ASI04', 'ASI05', 'ASI06', 'ASI07', 'ASI08', 'ASI09', 'ASI10'] as const;
const README = lf(readFileSync(join(import.meta.dirname, '..', '..', 'README.md'), 'utf8'));
const section = /### The OWASP Top 10 for Agentic Applications[\s\S]*?\n\n(?=Two things this table is not)/.exec(README);
/** The section as plain text, so nothing below has to narrow a nullable match in a closure. */
const table: string = section?.[0] ?? '';
const rowFor = (asi: string): string => new RegExp(`^\\| \\*\\*${asi}\\*\\*.*$`, 'm').exec(table)?.[0] ?? '';

describe('the README’s OWASP coverage table', () => {
  it('has a row for every one of the ten, and no more', () => {
    assert.notEqual(table, '', 'the README no longer has an OWASP coverage table');
    for (const asi of ALL) {
      const rows = [...table.matchAll(new RegExp(`^\\| \\*\\*${asi}\\*\\*`, 'gm'))];
      assert.equal(rows.length, 1, `${asi} appears in ${rows.length} rows and should appear in exactly one`);
    }
    const claimed = [...table.matchAll(/^\| \*\*(ASI\d\d)\*\*/gm)].map((m) => m[1]);
    assert.deepEqual([...claimed].sort(), [...ALL].sort(), 'the table names a risk that is not in the ten, or omits one');
  });

  it('claims a risk is checked only where a measured row carries it', () => {
    const measured = new Set(MEASURED.filter((m) => m.asi).map((m) => m.asi));
    const notBuilt = new Set(NOT_MEASURED.filter((m) => m.asi).map((m) => m.asi));
    // Every risk is one or the other, and never both.
    for (const asi of ALL) {
      const isMeasured = measured.has(asi);
      const isNotBuilt = notBuilt.has(asi);
      assert.notEqual(isMeasured, isNotBuilt, `${asi} is ${isMeasured && isNotBuilt ? 'both measured and not built' : 'neither measured nor not built'} in confidence.ts`);

      const row = rowFor(asi);
      if (isNotBuilt) assert.match(row, /\*\*not built\*\*/, `${asi} is in NOT_MEASURED and the table does not say so`);
      else assert.doesNotMatch(row, /\*\*not built\*\*/, `${asi} has a measured row and the table calls it not built`);
    }
  });

  it('names, in each row, the checks that actually carry that risk', () => {
    for (const asi of ALL) {
      const checks = MEASURED.filter((m) => m.asi === asi).map((m) => m.check);
      if (checks.length === 0) continue;
      const row = rowFor(asi);
      for (const check of checks) {
        assert.ok(row.includes(`\`${check}\``), `${asi}'s row does not name \`${check}\`, which is measured against it`);
      }
    }
  });

  it('counts how many are checked, correctly', () => {
    const measured = new Set(MEASURED.filter((m) => m.asi).map((m) => m.asi)).size;
    const words: Record<number, string> = { 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'All ten' };
    const said = words[measured];
    assert.ok(said, `no word for ${measured} - add it above`);
    // The sentence above the table says the number. This is the claim most likely to drift: it was
    // "eight of the ten" when written, and the eleventh row to be measured will not update it.
    const intro = /\*\*(Seven|Eight|Nine|All ten) of the ten are checked/.exec(table);
    assert.ok(intro, 'the sentence above the table no longer says how many of the ten are checked');
    assert.equal(intro[1], said, `the README says ${intro[1]} of the ten are checked and confidence.ts measures ${measured}`);
  });
});
