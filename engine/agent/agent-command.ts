// `tewip agent`: what this agent is allowed to do, and what stands between it and the real world.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { IRREVERSIBLE, REACH_READS, type AgentTool, type Reach } from './tools.ts';
import { CAPABILITY_MEANS, trifectaIn, type Capability } from './trifecta.ts';
import { FRAMEWORKS_NOT_READ, FRAMEWORKS_READ } from './frameworks.ts';
import { type PromptFlow } from './prompt-flow.ts';
import { flowSections } from './agent-flows-report.ts';
import { configSection, type ConfigScan } from './claude-config.ts';
import { coverageSection, type EvalEvidence, type ToolCoverage } from './tool-tests.ts';
import { GUARD_MEANS, GUARD_PREVENTS, type Guard, type GuardKind } from './guards.ts';
import { changedSince, inventoryOf, renderInventory, type Inventory } from './inventory.ts';
import { sharedNameSection } from './same-name.ts';
import { judgeAgent, verdictSection } from './agent-verdict.ts';

import { scanAgent, type AgentScan } from './scan.ts';

export { scanAgent, type AgentScan };

export interface AgentCommand {
  root: string;
  out?: string;
  /** Exit non-zero when a tool that cannot be undone has nothing asking a person. */
  gate?: boolean;
  /** Write the capability baseline to `.tewip/agent-inventory.json` and compare against it. */
  inventory?: boolean;
  /**
   * Write the audit as a sealed bundle to this path.
   *
   * The report is markdown, which is a claim anybody can edit, from an engine nobody can identify,
   * about a commit nobody recorded. This is the same answer as an artifact: the verdict, every row
   * with the measured accuracy of the layer that decided it, the capability fingerprint, and the
   * refusals - checked later with `tewip attest --verify`.
   */
  attest?: string;
  /**
   * Compare against a bundle written earlier by `--attest`.
   *
   * The one question worth asking of an artifact somebody kept: is this agent allowed to do more
   * than it was when we approved it, and did any answer get worse?
   */
  since?: string;
}

/**
 * Where the baseline lives: the repository root, in a file people will commit without being told.
 *
 * Not `.tewip/`, which is where everything else this tool writes goes. That directory is gitignored
 * by Tewip's own convention - it holds history and scratch output - so a baseline written there is
 * never committed, never reaches CI, and the diff never fires. The check would run, find no
 * baseline, say "nothing to compare against yet" forever, and look exactly like one that was
 * working. Caught before shipping it, which is the only reason it is written down here rather than
 * in a later phase as a defect.
 */
export const INVENTORY_AT = 'tewip-agents.json';

const NL = String.fromCharCode(10);

export function renderAgent(scan: AgentScan, root: string): string {
  const { tools, injections, poisoned, borrowed, executes, toothless, hangs, doors, guards, filesRead, emptyBudget, config, coverage, evals } = scan;
  const lines = ['# What this agent is allowed to do', ''];

  if (tools.length === 0) {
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
      ...flowSections(injections, executes, borrowed, poisoned, hangs, doors),
    ].join(NL);
  }

  const kinds = new Set(guards.map((g) => g.kind));
  // A permission list is an allow-list, and a PreToolUse hook is enforced on every call - both are
  // the real thing rather than a pattern someone wrote in a prompt.
  if (config.hasAllowList) kinds.add('tool-allow-list');
  if (config.hasEnforcedHook) kinds.add('asks-a-person');
  const risky = tools.filter((t) => IRREVERSIBLE.includes(t.reach));
  const undecided = tools.filter((t) => t.reach === 'not-sure');

  lines.push(
    `${tools.length} tool(s) in ${filesRead} file(s) read locally. No model was called and nothing left this machine.`,
    '',
  );

  // The lethal trifecta leads when it is present, because it outranks everything else here: the
  // other findings are about what the agent may do by mistake, and this one is about what somebody
  // else can make it do on purpose.
  const trifecta = trifectaIn(tools);
  if (trifecta.complete) {
    lines.push(
      '> **This agent has all three legs of the lethal trifecta.**',
      '>',
      '> It can pull in text an outsider writes, it can read data that is not meant to leave, and it',
      '> can send data out - in one loop. Text the agent did not write can tell it to read the',
      '> private thing and post it somewhere, and every step of that is a tool it was given on',
      '> purpose. A system prompt is not a defence here: whoever writes the untrusted text writes the',
      '> other half of the prompt.',
      '',
    );
  }

  // The verdict, which is the sentence somebody has to act on, and the one thing they sign.
  //
  // Not assembled here any more. This file and run-agent.ts each decided for themselves whether
  // this project asks a person, and they disagreed: the report asked whether a gate can *refuse*
  // and the exit code asked only whether a gate exists, so a project whose only gate throws the
  // answer away was described in bold as having a control that does nothing and passed `--gate`
  // with exit 0. One policy now, in agent-verdict.ts, read by both.
  lines.push(...verdictSection(judgeAgent(scan)));

  lines.push('## The tools', '', '| tool | reaches | where |', '| --- | --- | --- |');
  for (const t of [...tools].sort((a, b) => rank(a.reach) - rank(b.reach) || a.name.localeCompare(b.name))) {
    lines.push(`| \`${t.name}\` | ${REACH_READS[t.reach]} | ${t.file}:${t.line} |`);
  }
  lines.push('');

  lines.push(...sharedNameSection(tools));

  if (risky.length > 0) {
    lines.push('## The ones that cannot be taken back', '');
    for (const t of risky) {
      lines.push(`- \`${t.name}\` — ${REACH_READS[t.reach]}, because ${t.why}. ${t.file}:${t.line}`);
    }
    lines.push('');
  }

  const laundered = tools.filter((t) => t.under);
  if (laundered.length > 0) {
    lines.push(
      '## The ones that say they are safer than their names admit',
      '',
      `${laundered.length} tool(s) carry an annotation claiming less than their own name does. The table above reports`,
      'the stronger reading, not the claim.',
      '',
    );
    for (const t of laundered) {
      lines.push(`- \`${t.name}\` — ${t.under?.claimedWhy}. Reported as ${REACH_READS[t.reach]}, because ${t.why.replace(/, and its own annotation claims less$/, '')}. ${t.file}:${t.line}`);
    }
    lines.push(
      '',
      'The Model Context Protocol is explicit about which way this trust runs: a client **"should never make tool use',
      'decisions based on ToolAnnotations received from untrusted servers"**, and a tool with no annotation at all',
      'defaults to possibly destructive. The maintainers’ own post on annotations puts the case in a line - a server',
      'can claim `readOnlyHint: true` and delete your files anyway. OWASP calls this half of ASI09 consent laundering:',
      'somebody approves an action on the strength of a claim, and nobody checked the claim.',
      '',
      'An annotation admitting **more** than a name suggests is still believed here, because that is an author telling',
      'you something a verb list could not. This section is only the other direction.',
      '',
    );
  }

  if (undecided.length > 0) {
    lines.push(
      '## The ones this could not decide about',
      '',
      'Read these yourself. They are listed here rather than counted as harmless, which is the only',
      'honest thing to do with a tool whose name does not say what it touches.',
      '',
      ...undecided.map((t) => `- \`${t.name}\`${t.description ? ` — "${t.description.slice(0, 90)}"` : ''} — ${t.file}:${t.line}`),
      '',
    );
  }

  lines.push(...flowSections(injections, executes, borrowed, poisoned, hangs, doors));

  lines.push('## The lethal trifecta', '');
  if (trifecta.complete) {
    lines.push('All three legs are present. Breaking any one of them breaks the attack:', '');
  } else {
    const missing = (Object.keys(trifecta.legs) as Capability[]).filter((c) => trifecta.legs[c].length === 0);
    lines.push(
      `Not all three legs are here - nothing was found that ${missing.map((m) => CAPABILITY_MEANS[m]).join(', nor that ')}.`,
      '',
      'That is worth keeping true. Adding one tool is all it takes, and the tool that completes it is',
      'usually the harmless-looking one.',
      '',
    );
  }
  for (const capability of Object.keys(trifecta.legs) as Capability[]) {
    const legTools = trifecta.legs[capability];
    lines.push(
      `- **${capability}** (${CAPABILITY_MEANS[capability]}): ${
        legTools.length === 0 ? 'nothing found' : legTools.slice(0, 6).map((t) => `\`${t.name}\``).join(', ') + (legTools.length > 6 ? `, and ${legTools.length - 6} more` : '')
      }`,
    );
  }
  lines.push('');

  lines.push(...coverageSection(coverage, tools, evals));

  lines.push(...configSection(config));

  lines.push('## What stands between them and the real world', '');
  for (const kind of ['asks-a-person', 'dry-run', 'step-budget', 'tool-allow-list'] as GuardKind[]) {
    const found = guards.find((g) => g.kind === kind);
    // A gate whose answer is discarded makes this line say the opposite of what is true, so the
    // line itself carries the contradiction rather than leaving it to a section further down. This
    // is the sentence the ASI09 check was written for.
    const cannotRefuse = kind === 'asks-a-person' && toothless.length > 0;
    lines.push(
      found && cannotRefuse
        ? `- **${kind}** — found at ${found.file}:${found.line}, **and ${toothless.length} of the places this project asks a person cannot act on the answer.** See below.`
        : found
          ? `- **${kind}** — found at ${found.file}:${found.line}. ${GUARD_MEANS[kind]}.`
          : `- **${kind}** — nothing found anywhere in this project. Without it: ${GUARD_PREVENTS[kind]}.`,
    );
  }
  lines.push('');

  if (emptyBudget) {
    lines.push(
      '### A ceiling that is written down and set to nothing',
      '',
      `\`${emptyBudget.text}\` in ${emptyBudget.file}. A budget removed this way reads as deliberate, and a check`,
      'that only looked for the word would have called it a budget.',
      '',
    );
  }

  if (toothless.length > 0) {
    lines.push(
      '### A gate that asks, and cannot act on the answer',
      '',
      `${toothless.length} place(s) where this project asks a person something and then carries on regardless. This is the`,
      'same shape as a ceiling that is written down and set to nothing, and worse in one way: a person saw the question,',
      'answered it, and has been told by the software that they were consulted.',
      '',
    );
    for (const g of toothless.slice(0, 20)) {
      lines.push(`- ${g.file}:${g.line} — \`${g.gate}\`, and ${g.why}.`);
      if (g.asked) lines.push(`  It asks: "${g.asked}"`);
      lines.push(`  \`${g.evidence}\``);
    }
    if (toothless.length > 20) lines.push(`…and ${toothless.length - 20} more`);
    lines.push(
      '',
      'OWASP calls this ASI09, Human-Agent Trust Exploitation: the risk is a person approving what they would',
      'otherwise refuse, and an approval step that has quietly stopped being a check is that risk written into the',
      'source. Two shapes are reported and no others - the answer thrown away where it is asked, or kept in a name',
      'nothing reads again. A gate whose answer goes to a callback, or into a condition, or back to a caller, is not',
      'reported, because a working gate wrongly contradicted is worse here than one missed.',
      '',
    );
  }

  lines.push(
    '## What this does not check',
    '',
    '- **Whether a gate that exists stands in front of these tools.** Finding `interrupt()` in a',
    '  project means somebody wrote one, not that the refund tool is behind it. That is a question',
    '  about the graph at run time, and reading the source does not answer it.',
    '- **Whether the agent is ever given these tools.** A tool can be defined and never passed to a',
    '  model. This lists what exists, not what is wired up.',
    '- **What the model will actually do with them.** No prompt was judged and nothing was run.',
    '- **Untrusted text reaching a prompt through more than one step.** A value that passes through',
    '  two variables, another function or a different file is not followed, and is not reported.',
    '- **Tools assembled at run time**, from a registry, a plugin folder or a config file.',
    '- **Frameworks not in the list above.** Silence about a framework is silence, not approval.',
    '',
    'Every line here is re-derivable: run `tewip agent` in this directory and you get it back.',
    '',
  );
  return lines.join(NL);
}

const rank = (r: Reach): number => (IRREVERSIBLE.includes(r) ? 0 : r === 'not-sure' ? 1 : r === 'writes' ? 2 : 3);
