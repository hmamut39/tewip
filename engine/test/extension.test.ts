// Phase 61: the editor extension, which until now had no test of any kind.
//
// It is a thin shell - it runs whatever `tewip` is on the PATH - so every phase of engine work
// reaches its users without a new build of it. That design is right, and it has one cost: the shell
// looks identical whether the engine behind it is current or fifty versions old. The guard written
// for that was a hand-typed constant, `NEEDS_ENGINE = 54`, and by the time the engine reached 0.69
// the guard against a stale engine had itself gone fifteen versions stale. Nobody sitting on 0.54
// was told anything, through six phases of work.
//
// So what is pinned here is the part that can rot silently: that the comparison is right, that the
// fallback floor has not drifted far from the engine, that every command the extension offers in a
// menu has a handler behind it, and that the published .vsix matches the version in package.json.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { PROJECT_ROOT } from '../../reporters/store.ts';
import { FLOOR, isBehind, parts } from '../../extensions/vscode/version-compare.js';
import { lf } from '../lines.ts';

const DIR = join(PROJECT_ROOT, 'extensions', 'vscode');
const manifest = JSON.parse(readFileSync(join(DIR, 'package.json'), 'utf8')) as {
  version: string;
  contributes: { commands: Array<{ command: string; title: string }>; configuration: { properties: Record<string, { default?: unknown }> } };
};
const source = readFileSync(join(DIR, 'extension.js'), 'utf8');
const engineVersion = (JSON.parse(readFileSync(join(PROJECT_ROOT, 'package.json'), 'utf8')) as { version: string }).version;

describe('is the engine behind the extension', () => {
  it('reads a version the way a version is written', () => {
    assert.deepEqual(parts('0.69.1'), [0, 69]);
    assert.deepEqual(parts(' 1.0.0 '), [1, 0]);
    assert.equal(parts('not a version'), null);
    assert.equal(parts(''), null);
  });

  it('calls an older minor behind, which is the case that went unreported for six phases', () => {
    assert.equal(isBehind('0.54.0', '0.69.1'), true);
    assert.equal(isBehind('0.4.0', '0.69.1'), true);
    assert.equal(isBehind('0.69.0', '0.70.0'), true);
  });

  it('does not nag about a patch release, which changes nothing the extension can ask for', () => {
    assert.equal(isBehind('0.69.0', '0.69.1'), false);
    assert.equal(isBehind('0.69.5', '0.69.1'), false);
  });

  it('never calls the current one behind, or guesses from something unreadable', () => {
    assert.equal(isBehind('0.69.1', '0.69.1'), false);
    assert.equal(isBehind('0.70.0', '0.69.1'), false, 'a newer engine is not stale');
    assert.equal(isBehind('', '0.69.1'), false, 'silence beats a warning drawn from nothing');
    assert.equal(isBehind('0.69.1', 'unknown'), false);
  });

  // The whole point of this phase. The floor is now only a fallback - the live check asks npm - but a
  // fallback that is fifteen versions out is the bug this file exists to stop coming back.
  it('keeps the fallback floor within sight of the engine it ships beside', () => {
    const engineMinor = Number(parts(engineVersion)?.[1] ?? NaN);
    assert.ok(Number.isFinite(engineMinor), `could not read the engine version: ${engineVersion}`);
    assert.ok(
      engineMinor - FLOOR <= 10,
      `extensions/vscode floor is 0.${FLOOR} and the engine is ${engineVersion}: ${engineMinor - FLOOR} minor versions apart. ` +
        'Raise FLOOR in extensions/vscode/version-compare.js and bump the extension, or someone with an old command line is told nothing.',
    );
    assert.ok(FLOOR <= engineMinor, `floor 0.${FLOOR} is ahead of the engine ${engineVersion}, which would warn everyone forever`);
  });

  it('lets a person turn the npm lookup off, because it reaches the network', () => {
    const setting = manifest.contributes.configuration.properties['tewip.checkForUpdates'];
    assert.ok(setting, 'a check that reaches the network has to be refusable');
    assert.equal(setting.default, true, 'and on by default, because an old engine gives old answers silently');
  });

  it('asks only after a command is run, never on startup', () => {
    // `onStartupFinished` activation plus a check in activate() meant asking the registry on behalf
    // of somebody who had not asked Tewip for anything.
    assert.doesNotMatch(source, /function activate\([^)]*\)\s*\{\s*(\/\/[^\n]*\n\s*)*void checkEngineVersion/, 'the check must not run from activate');
    assert.match(source, /registerCommand\(id, \(\.\.\.args\) => \{\s*\n\s*void checkEngineVersion\(context\);/, 'it runs on the first command instead');
  });
});

describe('what the extension offers and what it can actually do', () => {
  it('has a handler for every command it puts in a menu', () => {
    const declared = manifest.contributes.commands.map((c) => c.command);
    assert.ok(declared.length >= 18, `only ${declared.length} commands declared`);
    const missing = declared.filter((id) => !source.includes(`'${id}'`));
    assert.deepEqual(missing, [], 'a command in the palette with nothing behind it is worse than no command');
  });

  it('registers nothing it has not declared, which would be unreachable', () => {
    const declared = new Set(manifest.contributes.commands.map((c) => c.command));
    const registered = [...source.matchAll(/command\('(tewip\.[A-Za-z]+)'/g)].map((m) => m[1]);
    assert.ok(registered.length > 0, 'the registration block was not found, so this test proves nothing');
    assert.deepEqual(
      registered.filter((id) => !declared.has(id)),
      [],
      'a registered command that is not contributed cannot be reached from the palette',
    );
  });

  it('has a built .vsix for the version in its manifest, where builds are kept at all', () => {
    // The .vsix is what reaches the VS Code Marketplace, and it is also the fallback: the workflow
    // publishes there with trusted publishing now, and attaches this file either way so a hand
    // upload is always possible. A release whose
    // .vsix was never built is a release that could only ever have reached Open VSX.
    //
    // `.vsix` is gitignored, so a fresh clone and every CI runner has none - and a test that
    // demands one there would fail for a reason that has nothing to do with the code. It checks the
    // pairing only where builds are being kept: if earlier versions are sitting beside
    // package.json, this version's should be too.
    const built = readdirSync(DIR).filter((f) => f.endsWith('.vsix'));
    if (built.length === 0) return; // a clean checkout: nothing to be inconsistent with
    assert.ok(built.includes(`tewip-${manifest.version}.vsix`), `${built.length} .vsix file(s) here but none for ${manifest.version}: ${built.join(', ')}. Run vsce package before publishing.`);
  });

  it('keeps the publisher the Open VSX namespace expects', () => {
    const { publisher } = JSON.parse(readFileSync(join(DIR, 'package.json'), 'utf8')) as { publisher: string };
    assert.equal(publisher, 'hmamut39', 'a mismatch here fails the publish with an obscure error');
  });

  it('has the files it says it has', () => {
    // factories.js and correct.js were added in 0.14.0. There is no .vscodeignore and no `files`
    // field, so vsce takes whatever is in the folder - which means a packaging change could drop
    // one of these and the extension would fail at `require` time, in the editor, on a user's
    // machine, with nothing here having complained.
    for (const file of ['extension.js', 'factories.js', 'correct.js', 'run.js', 'engine-version.js', 'version-compare.js', 'README.md', 'icon.png']) {
      assert.ok(existsSync(join(DIR, file)), `extensions/vscode/${file} is missing`);
    }
  });
});

// Phase 121: what the published extension actually contains.
//
// vsce warned on every publish that the project had neither a .vscodeignore nor a `files`
// property, so it packaged whatever happened to be in the folder. Phase 119 wrote that risk down
// - "a packaging change could silently drop one" - and checked only that the files exist on disk,
// which is a different thing from being in the .vsix a user installs.
//
// Now there is a .vscodeignore, and an ignore file is a new way to lose a file: one careless
// pattern and `require('./correct.js')` throws in the editor, on a user's machine, with every
// test here still green. So this reads the real package. A .vsix is a zip, and the central
// directory at its end lists every entry by name - about twenty lines to parse, and worth it,
// because nothing else here looks at what is actually shipped.
describe('the packaged extension', () => {
  /** Entry names from a zip's central directory. No dependency, and it reads the real artifact. */
  function zipEntries(path: string): string[] {
    const buf = readFileSync(path);
    const END = 0x06054b50;
    const CENTRAL = 0x02014b50;
    let end = buf.length - 22;
    while (end >= 0 && buf.readUInt32LE(end) !== END) end -= 1;
    assert.ok(end >= 0, `${path} has no zip end-of-central-directory record`);
    let at = buf.readUInt32LE(end + 16);
    const count = buf.readUInt16LE(end + 10);
    const names: string[] = [];
    for (let i = 0; i < count; i++) {
      assert.equal(buf.readUInt32LE(at), CENTRAL, 'central directory entry expected');
      const nameLen = buf.readUInt16LE(at + 28);
      const extraLen = buf.readUInt16LE(at + 30);
      const commentLen = buf.readUInt16LE(at + 32);
      names.push(buf.toString('utf8', at + 46, at + 46 + nameLen));
      at += 46 + nameLen + extraLen + commentLen;
    }
    return names;
  }

  it('ships every file the extension needs to run', () => {
    const vsix = join(DIR, `tewip-${manifest.version}.vsix`);
    if (!existsSync(vsix)) return; // a clean checkout has no build; the pairing test covers that
    const inside = zipEntries(vsix).map((n) => n.replace(/^extension\//, ''));
    assert.ok(inside.length > 5, `only ${inside.length} entries read from the .vsix; the reader is wrong`);
    for (const needed of ['extension.js', 'factories.js', 'correct.js', 'run.js', 'engine-version.js', 'version-compare.js', 'package.json', 'icon.png']) {
      assert.ok(inside.includes(needed), `${needed} is missing from tewip-${manifest.version}.vsix: ${inside.join(', ')}`);
    }
    // The readme is the marketplace listing page, and vsce lowercases its name.
    assert.ok(
      inside.some((n) => n.toLowerCase() === 'readme.md'),
      `no readme in the package: ${inside.join(', ')}`,
    );
  });

  it('does not ship an earlier build inside this one', () => {
    const vsix = join(DIR, `tewip-${manifest.version}.vsix`);
    if (!existsSync(vsix)) return;
    assert.deepEqual(zipEntries(vsix).filter((n) => n.endsWith('.vsix')), [], 'a .vsix inside the .vsix doubles the download for nothing');
  });
});

// Phase 163: the README's count of the extension's commands, held to the extension.
//
// It said "adds six commands" and the extension contributes 23. True when somebody wrote it, never
// re-derived, and understating the thing by four times - the same shape as `tewip start` telling
// every new user there were "all eleven commands" while the command line dispatched 41. A count in
// prose is a claim, and a claim needs something that re-derives it or it rots in place.
describe("the README's count of what the extension adds", () => {
  it('matches the number of commands the extension actually contributes', () => {
    const manifest = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'extensions', 'vscode', 'package.json'), 'utf8')) as {
      contributes?: { commands?: unknown[] };
    };
    const contributed = manifest.contributes?.commands?.length ?? 0;
    assert.ok(contributed > 0, 'the extension contributes no commands at all');
    const readme = lf(readFileSync(join(import.meta.dirname, '..', '..', 'README.md'), 'utf8'));
    // Every occurrence, not the first. Phase 166: this guard matched `exec`, so it held the count in
    // the front table and never saw the install section forty lines later, which said the extension
    // "adds two commands" and named two of the 23. A guard that checks one of two copies of a fact
    // leaves the other free to rot, and reads in CI exactly like a guard that checks both.
    const claims = [...readme.matchAll(/adds (\d+) commands/g)];
    assert.ok(claims.length > 0, 'the README no longer states how many commands the extension adds');
    for (const claim of claims) {
      assert.equal(
        Number(claim[1]),
        contributed,
        `the README says ${claim[1]} commands and the extension contributes ${contributed}. One of them has moved; a count nobody re-derives is a claim that rots.`,
      );
    }
  });

  it('states that count as a numeral everywhere, so nothing can hide from the guard above', () => {
    // The stale copy escaped by being spelled out: "adds two commands" is not `adds (\d+) commands`
    // to any regex. Numbers in words cannot be re-derived, so this file refuses them for this claim.
    const readme = lf(readFileSync(join(import.meta.dirname, '..', '..', 'README.md'), 'utf8'));
    const spelled = [...readme.matchAll(/adds (two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)[ -]?\w* commands/gi)];
    assert.deepEqual(
      spelled.map((m) => m[0]),
      [],
      'a command count written as a word cannot be held to the extension; write it as a numeral',
    );
  });

  it('points at a release link that cannot go stale', () => {
    // It pointed at `releases/tag/vscode-0.5.0`, published 23 September, while the extension was at
    // 0.14.2 - nine minor versions and seven weeks behind, for anybody who clicked it.
    const readme = lf(readFileSync(join(import.meta.dirname, '..', '..', 'README.md'), 'utf8'));
    assert.doesNotMatch(readme, /releases\/tag\/vscode-[\d.]+/, 'a pinned release link in the README will be wrong by the next release');
  });
});
