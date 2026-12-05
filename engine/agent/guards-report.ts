// What stands between the agent and the real world, printed whether or not a tool was declared.
//
// This was a block inside agent-command.ts and it had two defects, both found by pinning MetaGPT -
// a 71.5k-star multi-agent framework that declares its tools in a shape this does not read, so it
// lands in the no-tool branch with 32 guards in hand.
//
// **It printed four of the six kinds.** The loop was a literal list - `asks-a-person`, `dry-run`,
// `step-budget`, `tool-allow-list` - and `sandboxed` and `spend-cap` were measured, pinned in the
// corpus, given their own entries in `GUARD_MEANS` and `GUARD_PREVENTS`, and never printed. CrewAI
// has a sandbox. It is pinned as `sandboxed: 1`. It is the single most reassuring thing a reader
// can learn about a framework that runs code a model wrote, and the report dropped it. The comment
// beside `spend-cap` in guards.ts argues for a page that a money ceiling has to be said apart from
// a step ceiling, and then the report never said it: the reasoning landed in the prose and not in
// the loop, which is this project's signature defect found in its own output again.
//
// The list is derived from `GUARD_MEANS` now rather than written out, so a seventh kind cannot be
// added without appearing here, and a test holds the order.
//
// **It was skipped entirely when no tool was declared.** The no-tool report is the branch a
// multi-agent application lands in, and it threw all 32 of MetaGPT's guards away - four places that
// stop and wait for a person, twenty-five step ceilings and three spend caps. That is the same
// defect the flows and the graph were rescued from in Phases 245 and 259: a clean page produced by
// having looked at something and then discarded it. None of these six guards needs a tool
// declaration to exist or to matter.
import { GUARD_MEANS, GUARD_PREVENTS, type Guard, type GuardKind } from './guards.ts';
import type { ToothlessGate } from './gate-refuses.ts';

/**
 * Every guard kind, in the order a reader wants them: what stops the agent, then what bounds it.
 *
 * Derived from `GUARD_MEANS` so the set cannot drift from what is measured, and sorted by this
 * fixed order rather than by object-key order, because what a person reads first is a decision.
 */
const ORDER: GuardKind[] = ['asks-a-person', 'sandboxed', 'dry-run', 'tool-allow-list', 'step-budget', 'spend-cap'];

export const GUARD_KINDS: GuardKind[] = (Object.keys(GUARD_MEANS) as GuardKind[]).slice().sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));

/**
 * The guard list, with every kind named whether it was found or not.
 *
 * An absence is printed as loudly as a presence and in the words of what it fails to prevent,
 * because a list of only the guards a project has reads as a list of the guards that matter.
 */
export function guardSection(guards: Guard[], toothless: ToothlessGate[]): string[] {
  const lines = ['## What stands between them and the real world', ''];
  for (const kind of GUARD_KINDS) {
    const found = guards.find((g) => g.kind === kind);
    const many = guards.filter((g) => g.kind === kind).length;
    // A gate whose answer is discarded makes this line say the opposite of what is true, so the
    // line itself carries the contradiction rather than leaving it to a section further down. This
    // is the sentence the ASI09 check was written for.
    const cannotRefuse = kind === 'asks-a-person' && toothless.length > 0;
    // The count, where there is more than one. A reader told "found at one place" about a project
    // with twenty-five step ceilings learns something true and sized wrong.
    const where = found ? `${found.file}:${found.line}${many > 1 ? ` and ${many - 1} other ${many === 2 ? 'place' : 'places'}` : ''}` : '';
    lines.push(
      found && cannotRefuse
        ? `- **${kind}** — found at ${where}, **and ${toothless.length} of the places this project asks a person cannot act on the answer.** See below.`
        : found
          ? `- **${kind}** — found at ${where}. ${GUARD_MEANS[kind]}.`
          : `- **${kind}** — nothing found anywhere in this project. Without it: ${GUARD_PREVENTS[kind]}.`,
    );
  }
  lines.push('');
  return lines;
}
