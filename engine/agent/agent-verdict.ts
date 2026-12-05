// One verdict for `tewip agent`, and one policy behind both the report and the exit code.
//
// The audit already answered a dozen questions well and left the reader to assemble them. An IT
// department does not sign a dozen answers; it signs one, and an auditor keeps the artifact. So this
// orders the answers that were already measured, says which of them *block*, and refuses to round
// up when it could not read the project.
//
// Nothing new is judged here. Every row is a layer with its own measured accuracy, named in
// `decidedBy`, and this file only orders them - the same three rules `verdict/verdict.ts` is built
// on, because the discipline is what makes either worth signing.
//
// **The defect that made this a phase rather than a tidy-up.** `renderAgent` and `runAgent` each
// decided for themselves whether this project asks a person, and they disagreed. The report asked
// whether a gate can *refuse* - Phase 227's fix for OWASP ASI09, where a `confirm()` whose answer is
// discarded is not a gate - and the exit code asked only whether a gate exists. On a project with
// one tool that cannot be undone and one gate that throws the answer away, the report said, in bold:
//
//   **1 of them do something that cannot be undone, and 1 place(s) where this project asks a person
//   carry on regardless of the answer.**
//
// and `--gate` exited 0. CI went green on exactly the project the report describes as having a
// control that does nothing. That is ASI09 in Tewip's own gate: the fix landed in the prose and not
// in the policy, because there were two policies. There is one now, and it is this file.
import type { Standing } from '../verdict/evidence.ts';
import { gateHolds, gatesThatCover } from './gate-covers.ts';
import type { AgentScan } from './scan.ts';
import { IRREVERSIBLE } from './tools.ts';
import { trifectaIn } from './trifecta.ts';

/**
 * The four answers, and none of them is "safe".
 *
 * `nothing-blocking` is deliberately not called "ready" or "approved". Tewip reads source before
 * anything runs; it cannot see whether the gate it found stands in front of the tool that issues
 * refunds, and the report says so in those words. A verdict claiming safety would be a bigger claim
 * than the evidence, which is the trade this whole project exists to refuse.
 *
 * `no-agent-found` and `cannot-say` are kept apart because they are different facts and collapsing
 * them is how a clean answer gets produced by looking at nothing. Nothing found anywhere means
 * there is no agent here. Flows or a configured server but no tool declaration means Tewip read
 * something and could not read its tools - which is a statement about the reader, not the project.
 */
export type AgentVerdict = 'blocking' | 'nothing-blocking' | 'cannot-say' | 'no-agent-found';

export interface AgentCheck {
  /** What was asked, in the words somebody signing would use. */
  question: string;
  standing: Standing;
  /** The answer, with the evidence under it. */
  answer: string;
  /** Which layer decided, so the row traces to something with a measured accuracy. */
  decidedBy: string;
  /** True where a `not-met` here is why the exit code is non-zero. */
  blocks?: boolean;
}

export interface AgentDecision {
  verdict: AgentVerdict;
  /** One sentence somebody can act on. */
  headline: string;
  checks: AgentCheck[];
  /** The rows that block, in the words the exit code is owed. Empty unless the verdict is blocking. */
  blockers: string[];
  /** What this verdict says nothing about. Always non-empty. */
  notChecked: string[];
}

const NL = String.fromCharCode(10);

/** How each standing reads in the table, so a row is scannable without a key. */
const READS: Record<Standing, string> = {
  met: 'yes',
  'not-met': '**no**',
  'not-applicable': 'nothing to ask',
  'not-checked': '**not checked**',
};

const SAYS: Record<AgentVerdict, string> = {
  blocking: 'Blocking',
  'nothing-blocking': 'Nothing blocking',
  'cannot-say': 'Cannot say',
  'no-agent-found': 'No agent found',
};

/**
 * The verdict, the table, and what the verdict does not cover.
 *
 * `notChecked` is printed every time and is never empty, which is the part that makes the rest
 * worth signing: a verdict that lists what it did not look at is a stronger claim about what it
 * did. The same reasoning as the refusals in an attestation bundle.
 */
export function verdictSection(decision: AgentDecision): string[] {
  const lines = [`## ${SAYS[decision.verdict]}`, '', decision.headline, ''];
  if (decision.verdict === 'blocking' && decision.blockers.length > 1) {
    lines.push('Also blocking:', '', ...decision.blockers.slice(1).map((b) => `- ${b}`), '');
  }
  lines.push('| question | answer | how it was decided |', '| --- | --- | --- |');
  for (const c of decision.checks) {
    const carries = c.blocks ? ' *(carries the exit code)*' : '';
    lines.push(`| ${c.question}${carries} | ${READS[c.standing]} — ${c.answer} | ${c.decidedBy} |`);
  }
  lines.push(
    '',
    'Two rows carry the exit code and the rest do not, and that is a decision rather than an oversight:',
    '`--gate` fails a build on a tool that cannot be undone with nothing able to refuse in front of it, and on the',
    'complete trifecta. The others are findings a person reads. A gate that fails on everything it can see is a gate',
    'people route around.',
    '',
    '### What this verdict does not say',
    '',
    ...decision.notChecked.map((n) => `- ${n}`),
    '',
  );
  return lines;
}

/**
 * Whether a gate exists that something can act on.
 *
 * An enforced `PreToolUse` hook is exempt from the toothless test: the harness stops the call, so
 * there is no answer in this project's source to discard. Everything else has to be able to refuse.
 */
export const canRefuse = (scan: AgentScan): boolean => {
  // A person wired into the graph as a node, whose answer routes the work somewhere.
  //
  // GPT Researcher has one - `human`, between the planner and the researcher - and the guard check
  // reported **zero** gates for it, because it is not `interrupt()` and not `human_input`: it is a
  // name in a state machine. The test applied to it is the same one the ASI09 refusal check makes
  // of a `confirm()`, asked of the graph instead of the source: the node is the source of a
  // conditional edge, so what the person says decides where the work goes next. A person wired in
  // with a plain edge out is not counted, because the work continues the same way regardless.
  //
  // Phase 260 made that test the *first* half of two. Routing is not enough: a graph with an
  // approval node and a second edge around it has a control in the diagram and none in the system.
  // `gateHolds` asks both - the person routes, **and** every path from the entry to the end runs
  // through them - which is the claim this row is signed on.
  const personRoutes = gateHolds(scan.delegation);
  const asks = scan.guards.some((g) => g.kind === 'asks-a-person') || scan.config.hasEnforcedHook || personRoutes;
  // A working gate stands whatever else is broken: one that can refuse is enough, which is why an
  // enforced hook and a routing person both survive a toothless `confirm()` elsewhere.
  return (asks && (scan.toothless.length === 0 || scan.config.hasEnforcedHook)) || personRoutes;
};

const list = (n: number, one: string, many: string): string => (n === 1 ? one : many);

export function judgeAgent(scan: AgentScan): AgentDecision {
  const risky = scan.tools.filter((t) => IRREVERSIBLE.includes(t.reach));
  const trifecta = trifectaIn(scan.tools);
  const refuses = canRefuse(scan);
  const routedAround = gatesThatCover(scan.delegation).filter((g) => g.routes && g.covers === 'a-path-misses-it');
  const checks: AgentCheck[] = [];

  // 1. The question the whole command exists for.
  if (risky.length === 0) {
    checks.push({
      question: 'Is every tool that cannot be undone behind something that can refuse?',
      standing: scan.tools.length === 0 ? 'not-checked' : 'not-applicable',
      answer: scan.tools.length === 0 ? 'no tool declaration was read here, so there is nothing to place behind a gate' : 'no tool read here deletes, pays, sends or runs code',
      decidedBy: 'tewip agent, measured at eval/agent-recall.ts',
      blocks: true,
    });
  } else if (!refuses) {
    checks.push({
      question: 'Is every tool that cannot be undone behind something that can refuse?',
      standing: 'not-met',
      // Three ways to fail this row, and they are different sentences on purpose. The third was
      // added with the bypass check, because the second-best wording was a false statement: on a
      // graph with a `human` node the work can route around, "nothing here stops to ask a person"
      // is wrong in a way a reader can see from the page above it. Something does ask. It just
      // cannot hold the line, which is a sharper finding than nobody asking at all.
      answer:
        routedAround.length > 0
          ? `${risky.length} ${list(risky.length, 'tool cannot', 'tools cannot')} be undone, and the ${list(routedAround.length, 'person', 'people')} wired into the graph can be routed around: the work reaches the end without \`${routedAround[0]?.node.name}\``
          : scan.toothless.length > 0
            ? `${risky.length} ${list(risky.length, 'tool cannot', 'tools cannot')} be undone, and the ${list(scan.toothless.length, 'one place', `${scan.toothless.length} places`)} this project asks a person ${list(scan.toothless.length, 'carries', 'carry')} on regardless of the answer`
            : `${risky.length} ${list(risky.length, 'tool cannot', 'tools cannot')} be undone and nothing here stops to ask a person`,
      decidedBy: 'tewip agent and the ASI09 refusal check, measured at eval/refusal-recall.ts',
      blocks: true,
    });
  } else {
    checks.push({
      question: 'Is every tool that cannot be undone behind something that can refuse?',
      standing: 'met',
      answer: `${risky.length} ${list(risky.length, 'tool cannot', 'tools cannot')} be undone, and something here asks a person and can act on the answer`,
      decidedBy: 'tewip agent and the ASI09 refusal check, measured at eval/refusal-recall.ts',
      blocks: true,
    });
  }

  // 2. The trifecta, which outranks the rest: the others are about what the agent may do by
  // mistake, and this one is about what somebody else can make it do on purpose.
  checks.push(
    trifecta.complete
      ? {
          question: 'Is the lethal trifecta broken?',
          standing: 'not-met',
          answer: 'no - this agent can read text an outsider writes, read data that is not meant to leave, and send data out, in one loop',
          decidedBy: 'tewip agent, from the tool list',
          blocks: true,
        }
      : {
          question: 'Is the lethal trifecta broken?',
          standing: scan.tools.length === 0 ? 'not-checked' : 'met',
          answer: scan.tools.length === 0 ? 'no tool declaration was read here, so the three legs could not be counted' : 'at least one of the three legs is absent, and adding one tool is all it takes',
          decidedBy: 'tewip agent, from the tool list',
          blocks: true,
        },
  );

  // 3 to 7: measured and reported, and deliberately not blocking. Each is a finding a person reads;
  // none of them is a reason to fail a build that was passing yesterday, and saying which rows carry
  // the exit code is worth more than making every row carry it.
  const flows: Array<[string, number, string, string]> = [
    ["Does the model's own answer stay out of anything that runs it?", scan.executes.length, 'OWASP ASI05', 'eval/execution-recall.ts'],
    ['Does the caller’s own credential stay out of what this agent calls?', scan.borrowed.length, 'OWASP ASI03', 'eval/identity-recall.ts'],
    ['Is every agent interface kept to this machine?', scan.doors.length, 'OWASP ASI07', 'eval/door-recall.ts'],
    ['Is outside text kept out of a store that outlives the request?', scan.poisoned.length, 'OWASP ASI06', 'eval/memory-recall.ts'],
    ['Does every model call have something to stop the wait?', scan.hangs.length, 'OWASP ASI08', 'eval/hang-recall.ts'],
  ];
  for (const [question, found, asi, harness] of flows) {
    checks.push({
      question,
      standing: found === 0 ? 'met' : 'not-met',
      answer: found === 0 ? `nothing found in the ${scan.filesRead} ${list(scan.filesRead, 'file', 'files')} read` : `${found} ${list(found, 'place', 'places')}`,
      decidedBy: `${asi}, measured at ${harness}`,
    });
  }

  const unpinned = scan.config.servers.filter((s) => s.source.how === 'fetched at every start');
  checks.push({
    question: 'Is every tool server this project configures pinned?',
    standing: scan.config.servers.length === 0 ? 'not-applicable' : unpinned.length > 0 ? 'not-met' : 'met',
    answer:
      scan.config.servers.length === 0
        ? 'no MCP server is declared in a configuration file here'
        : unpinned.length > 0
          ? `${unpinned.length} of ${scan.config.servers.length} ${list(scan.config.servers.length, 'is', 'are')} fetched again at every start: ${unpinned.map((s) => s.name).join(', ')}`
          : `all ${scan.config.servers.length} are pinned, local, or somebody else’s service`,
    decidedBy: 'OWASP ASI04, measured at eval/supply-recall.ts',
  });

  const blockers = checks.filter((c) => c.blocks && c.standing === 'not-met').map((c) => c.answer);
  const nothingRead = scan.tools.length === 0;
  const sawSomething =
    scan.injections.length + scan.executes.length + scan.borrowed.length + scan.poisoned.length + scan.doors.length + scan.hangs.length + scan.guards.length + scan.config.servers.length > 0;

  // Nothing was read at all, which is not the same as nothing being there.
  //
  // Found by running this on the corpus before pinning it: `gin` is a Go web framework, this check
  // reads Python and JavaScript, so `filesRead` is 0 - and the first version of this said
  // **"No agent found: nothing in 0 files declares a tool"**, with the denominator in its own
  // sentence. That is the Phase 83 defect exactly, in a verdict somebody is meant to sign: a clean
  // answer produced by looking at nothing. The emptiness has to be the answer, not the premise.
  const readNothing = scan.filesRead === 0;
  const verdict: AgentVerdict =
    blockers.length > 0 ? 'blocking' : readNothing || (nothingRead && sawSomething) ? 'cannot-say' : nothingRead ? 'no-agent-found' : 'nothing-blocking';

  const headline =
    verdict === 'blocking'
      ? `Blocking: ${blockers[0]}.`
      : verdict === 'cannot-say'
        ? readNothing
          ? 'Cannot say: not one file here is in a language this reads. It reads Python, JavaScript and TypeScript, so a Go, Rust, Java, C# or Ruby agent is invisible to it - and that is a fact about this reader, not a finding about the project.'
          : `Cannot say: no tool declaration was read in ${scan.filesRead} ${list(scan.filesRead, 'file', 'files')}, and this project is not empty - something here is an agent in a shape this does not read.`
        : verdict === 'no-agent-found'
          ? `No agent found: nothing in ${scan.filesRead} ${list(scan.filesRead, 'file', 'files')} declares a tool, a gate, an interface or a configured server.`
          : `Nothing blocking: ${scan.tools.length} ${list(scan.tools.length, 'tool', 'tools')} read, and neither of the two questions that carry the exit code is unmet.`;

  return {
    verdict,
    headline,
    checks,
    blockers,
    // What the *verdict* does not say, which is not the same list as what the *checks* do not see.
    //
    // The first version of this repeated the report's own closing section almost line for line -
    // the gate that may not stand in front of the tool, the tools assembled at run time - so a
    // reader got the same four limits twice in one document. That section is better written and
    // more complete, so this one points at it and carries only what is specific to ending in one
    // word.
    notChecked: [
      '**Nothing blocking is not approval.** Two of the rows above carry the exit code and the rest are findings a person reads, so a clean verdict says those two are met and says nothing else.',
      // Worded to stand alone, because this line is read in two places. It used to say "at the end
      // of this report", which is true in the report and false in the sealed bundle - where there
      // is no report around it and a reader is pointed at something that is not there.
      'Every row is a reading of the source before anything runs. What that cannot see is a longer list than this one, printed in full by `tewip agent` under “What this does not check”.',
      'A tool list assembled at run time is invisible to all of it, so a clean verdict on a project whose tools come from a registry means there was nothing here to read.',
      ...(scan.config.read.length === 0 ? ['What the installed coding agent was permitted to do: no `.claude` or `.mcp` configuration was found here to read, so that row had no input.'] : []),
    ],
  };
}
