// The report when no tool declaration was found, which is a statement about what was looked for.
//
// Split from agent-command.ts when it crossed this project's 300-line rule, and it earns a file:
// this is the branch where the wrong word does the most damage. "No tool definitions were found"
// reads as "this agent has no tools" unless the page says, immediately and plainly, what was
// looked for and what was not - and a multi-agent application lands here, because a graph of
// agents declares almost nothing a tool reader can see.
import { configSection } from './claude-config.ts';
import { delegationSection } from './delegation.ts';
import { gateCoverSection } from './gate-covers.ts';
import { guardSection } from './guards-report.ts';
import { flowSections } from './agent-flows-report.ts';
import { FRAMEWORKS_NOT_READ, FRAMEWORKS_READ } from './frameworks.ts';
import { judgeAgent, verdictSection } from './agent-verdict.ts';
import type { AgentScan } from './scan.ts';

const NL = String.fromCharCode(10);

export function nothingFoundReport(scan: AgentScan): string {
  const { injections, executes, borrowed, poisoned, hangs, doors, config, filesRead } = scan;
  return [
      '# What this agent is allowed to do',
      '',
      // The branch where a verdict matters most. "No tool definitions were found" is a statement
      // about what was looked for, and a reader skims past that into the framework list; the
      // verdict puts the distinction in one word, and keeps "no agent here" apart from "something
      // here is an agent in a shape this does not read".
      ...verdictSection(judgeAgent(scan)),
      ...configSection(config),
      `No tool definitions were found in ${filesRead} file(s).`,
      '',
      'That is a fact about what was looked for, not a finding that this agent has no tools. These',
      'are the shapes read here:',
      '',
      ...FRAMEWORKS_READ.map((f) => `- ${f}`),
      '',
      '',
      'And these are deliberately **not** read, so this silence can be checked rather than trusted:',
      '',
      ...FRAMEWORKS_NOT_READ.map((f) => `- ${f}`),
      '',
      'An agent built in any other way is invisible to this and is not reported as safe. Nothing here',
      'was sent anywhere; no model was called.',
      '',
      // Every flow finding used to be thrown away here, which is the defect this project keeps
      // finding in itself: a clean answer produced by having looked at nothing. The report said "no
      // tool definitions were found" and stopped, while holding an execution flow, a prompt
      // injection, a borrowed credential, a poisoned store and an open door that it had already
      // read. None of those five needs a declared tool to exist. ASI05 is the clearest case -
      // running the model's answer with `exec` requires no tool declaration at all, so the project
      // most likely to have it is exactly the one whose tool list comes back empty.
      // And the graph, which is the whole point of this branch now. A multi-agent application
      // declares almost no tools - GPT Researcher runs eight agents and declares one - so the
      // project most likely to land here is exactly the one with the most to show.
      ...delegationSection(scan.delegation),
      ...gateCoverSection(scan.delegation),
      // And the guards, which this branch threw away entirely until Phase 261. MetaGPT lands here
      // - 528 files, no tool declaration this reads - holding **32** of them: four places that
      // stop and wait for a person, twenty-five step ceilings and three spend caps. Every one was
      // discarded, so a reader was told nothing about the controls a project does have, in the one
      // branch where they are the only thing there is to say. Not one of the six kinds needs a tool
      // declaration to exist.
      ...guardSection(scan.guards, scan.toothless),
      ...flowSections(injections, executes, borrowed, poisoned, hangs, doors),
  ].join(NL);
}
