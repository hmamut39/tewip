// The Claude Code plugin marketplace, judged.
//
// Split from channels.ts when it crossed this project's 300-line rule, and it belongs apart for a
// better reason than that: every mistake this one channel has produced was in the few lines after
// its three network calls, and none could be sabotaged into a failing test while they sat behind
// them. The pin compared against the wrong version, the clock measured from the wrong release, and
// a fault reported in the field that means something else - three phases, three fixes, no test
// able to reach any of them. Everything here is pure for that reason.
import { sourceOf } from '../agent/server-pinning.ts';
import type { ChannelReading } from './channels.ts';
/**
 * What is wrong with the published plugin regardless of which version it is on.
 *
 * Separated from the fetching so it can be tested, which is not a tidiness point: the pin
 * comparison was wrong once in a way that mattered, and sabotaging it back changed no test,
 * because the only code path to it went through two network calls.
 *
 * The distinction this encodes is the whole of it. A defect here **strips the channel's patience**,
 * so it must be something that is wrong at any version - an unpinned server, a missing skill. The
 * version gap is not one of those: a plugin published at 0.88.0 and pinning 0.88.0 is internally
 * consistent and correct for what it is, and reporting that as content drift one minute after a
 * 0.89.0 tag counted one problem twice and let the second copy do the damage.
 *
 * `publishedSkills` is null when the listing could not be read, which is not the same as a plugin
 * with no skills missing and must not be reported as one.
 */
export function pluginDefects(
  servers: Record<string, { command?: string; args?: string[] }> | undefined,
  publishedVersion: string | null,
  ourSkills: string[],
  publishedSkills: string[] | null,
): string[] {
  const wrong: string[] = [];
  for (const [name, spec] of Object.entries(servers ?? {})) {
    const got = sourceOf(name, spec.command ?? '', (spec.args ?? []).join(' '), '');
    if (got.how === 'fetched at every start') wrong.push(`.mcp.json ships \`${got.what}\`, which is not pinned`);
    else if (got.pin && publishedVersion && got.pin !== publishedVersion) wrong.push(`.mcp.json pins ${got.pin} and its own manifest says ${publishedVersion}`);
  }
  if (publishedSkills) {
    const missing = ourSkills.filter((s) => !publishedSkills.includes(s));
    if (missing.length > 0) wrong.push(`skills/ is missing ${missing.join(', ')}`);
  }
  return wrong;
}

/**
 * The plugin marketplace's reading, built from what was fetched rather than fetching it.
 *
 * Pure for one reason: every mistake this channel has produced was in the few lines *after* the
 * requests, and none of them could be sabotaged into a failing test while they sat behind three
 * network calls. The pin compared against the wrong version, the clock measured from the wrong
 * release, and a fault reported in the field that means something else - three phases, three
 * fixes, no test able to reach any of them.
 */
export function pluginReading(input: {
  ourVersion: string;
  ageHours: number | null;
  publishedVersion: string | null;
  manifestProblem?: string;
  servers: Record<string, { command?: string; args?: string[] }> | undefined;
  mcpProblem?: string;
  ourSkills: string[];
  publishedSkills: string[] | null;
  skillsProblem?: string;
}): ChannelReading {
  const faults = pluginDefects(input.servers, input.publishedVersion, input.ourSkills, input.publishedSkills);
  // A content answer nobody could read is not a clean one. Both halves are named, so a reader
  // knows which question went unanswered rather than assuming neither did.
  const unread = [input.mcpProblem ? `.mcp.json: ${input.mcpProblem}` : '', input.skillsProblem ? `skills/: ${input.skillsProblem}` : ''].filter(Boolean).join('; ');
  return {
    name: 'Claude Code plugin marketplace',
    expected: input.ourVersion,
    ageHours: input.ageHours,
    actual: input.publishedVersion,
    problem: input.publishedVersion ? undefined : input.manifestProblem ?? 'the manifest had no version',
    asked: 'GET raw.githubusercontent.com/hmamut39/tewip-plugin/main/.claude-plugin/plugin.json -> version, and /.mcp.json -> the pin',
    // `defects`, not `changedSince`: these are faults in what is published, true at any version.
    defects: faults.length > 0 ? faults : undefined,
    contentProblem: unread || undefined,
  };
}
