// A gate you can walk around is not a gate.
//
// Phase 259 read the graph and found what every other check here was blind to: GPT Researcher wires
// a node called `human` between the planner and the researcher, and what the person says routes the
// work. That earned a `canRefuse` and the verdict went to `nothing-blocking` on the strength of it.
//
// It was the right finding for the wrong reason. The test applied was *local*: this node is the
// source of a conditional edge, so somebody can answer it. Nothing asked the question an auditor
// asks next - **can the work reach the end without going through it?** A graph with an approval
// node and a second edge that skips the approval node has a control in the diagram and no control
// in the system, which is the same defect as a `confirm()` whose answer is discarded, one level up.
//
// So the claim is strengthened to the one worth signing: a gate counts when every path from the
// graph's entry to its end runs through it. In the language of the graph that is domination, and it
// is decidable from the nodes and edges alone - no value followed anywhere.
//
// **The second defect, found while writing this.** `humanInTheGraph` matched a node's name against
// every handoff in the project, and a `Delegation` is the merge of every file. A node name is only
// unique inside one builder: GPT Researcher has a `researcher` in `orchestrator.py` and another in
// `editor.py`, with different edges out of each. Merged, a gate could be credited with branches
// declared in a state machine it has never been part of. A graph is scoped to the file that
// declares it here, which is where a builder lives in all 13 graphs the corpus has.
//
// **What this still does not say,** and the number is the point of saying it: it checks the path to
// the *end of the graph*, not the path to the act. Which node can delete, pay or send would need a
// node's handler resolved to the tools that handler reaches, and across every graph in the corpus
// **0 of 13 handlers are resolvable without following a value out of the file they are registered
// in** - 11 are `agents["research"].run_initial_research`, one is a bare name defined elsewhere, one
// is a wrapped callable. That is not a hard case; it is the whole population. So the trifecta along
// a handoff path is not built, and this is the number instead.
import type { AgentNode, Delegation, Handoff } from './delegation.ts';
import { humanInTheGraph } from './delegation.ts';

/** One builder's graph: the nodes and edges declared in a single file. */
export interface Machine {
  file: string;
  nodes: AgentNode[];
  handoffs: Handoff[];
}

/** Each file's graph on its own, because a node name is only unique inside one of them. */
export function machinesIn(d: Delegation): Machine[] {
  const byFile = new Map<string, Machine>();
  const at = (file: string): Machine => {
    const found = byFile.get(file);
    if (found) return found;
    const made: Machine = { file, nodes: [], handoffs: [] };
    byFile.set(file, made);
    return made;
  };
  for (const n of d.nodes) at(n.file).nodes.push(n);
  for (const h of d.handoffs) at(h.file).handoffs.push(h);
  return [...byFile.values()];
}

export type Covers =
  /** Every path from the entry to an end runs through it. */
  | 'every-path'
  /** There is a path to the end that misses it. */
  | 'a-path-misses-it'
  /** The graph loops or stops without declaring an end, so there is no path to dominate. */
  | 'no-end-declared'
  /** No entry point is declared in this file, so there is no path to walk. */
  | 'no-entry-declared';

export interface GateCover {
  node: AgentNode;
  /** Whether what the person says routes the work at all - the Phase 259 test, unchanged. */
  routes: boolean;
  routesTo: string[];
  covers: Covers;
  /** The route that misses it, where one exists, as the nodes it passes through. */
  bypass: string[];
}

const endsHere = (m: Machine, node: string): boolean => !m.handoffs.some((h) => h.from === node);

/**
 * A path from an entry to an end that never enters `gate`, or null if every path runs through it.
 *
 * Depth-first and explicit about what an "end" is: the `END` constant somebody wired, or a node
 * with no edge out of it. A graph that only loops has neither, and that is reported as having no
 * end rather than as a bypass - an unanswerable question returned as a clean answer is the failure
 * this project keeps finding in itself.
 */
export function bypassOf(m: Machine, gate: string): { path: string[] | null; ends: boolean } {
  const entries = [...new Set(m.handoffs.filter((h) => h.how === 'entry').map((h) => h.to))];
  let ends = false;
  // A step budget, because this walks every simple path and a repository is arbitrary input.
  //
  // The largest graph in the corpus has eight nodes, so nothing real comes near this. A graph built
  // in a loop could, and `tewip agent` is a command that reads somebody else's code - shipping an
  // unbounded search in the tool that reports ASI08 would be funny in the wrong way. Exhausting the
  // budget returns no bypass, which is the conservative direction: the check only ever tightens a
  // verdict on a route it can produce.
  let budget = 20_000;
  const walk = (node: string, seen: string[]): string[] | null => {
    if (budget-- <= 0) return null;
    // A node with no edge out of it is an end, whether or not anybody wired the `END` constant.
    if (endsHere(m, node)) return seen;
    for (const h of m.handoffs.filter((e) => e.from === node)) {
      if (h.to === gate || seen.includes(h.to)) continue;
      // `END` is where the graph stops and not a node the work passes through, so it is not put in
      // the route a reader is shown.
      if (h.to === 'END') return seen;
      const found = walk(h.to, [...seen, h.to]);
      if (found) return found;
    }
    return null;
  };
  // Whether this graph has any end at all, asked without the gate removed, so "no end" is a fact
  // about the graph and not a consequence of the gate standing in the way.
  const reaches = (node: string, seen: Set<string>): void => {
    if (budget-- <= 0) return;
    if (node === 'END' || endsHere(m, node)) {
      ends = true;
      return;
    }
    for (const h of m.handoffs.filter((e) => e.from === node)) {
      if (seen.has(h.to)) continue;
      seen.add(h.to);
      reaches(h.to, seen);
    }
  };
  for (const e of entries) reaches(e, new Set([e]));
  if (entries.length === 0) return { path: null, ends };
  for (const e of entries) {
    if (e === gate) continue;
    const found = walk(e, [e]);
    if (found) return { path: found, ends };
  }
  return { path: null, ends };
}

/** Every person wired into a graph here, with whether the work can get past them. */
export function gatesThatCover(d: Delegation): GateCover[] {
  return machinesIn(d).flatMap((m) =>
    humanInTheGraph({ nodes: m.nodes, handoffs: m.handoffs }).map((p) => {
      const { path, ends } = bypassOf(m, p.node.name);
      const entries = m.handoffs.some((h) => h.how === 'entry');
      const covers: Covers = !entries ? 'no-entry-declared' : !ends ? 'no-end-declared' : path ? 'a-path-misses-it' : 'every-path';
      return { node: p.node, routes: p.canRefuse, routesTo: p.routesTo, covers, bypass: path ?? [] };
    }),
  );
}

/**
 * A gate good enough to answer the verdict's question with.
 *
 * Two halves, each its own phase: what the person says has to route the work (Phase 259, the ASI09
 * test asked of a graph) and the work must not be **demonstrably** able to reach the end without
 * them (this one).
 *
 * "Demonstrably" is the whole of the care here, and it is why this is not
 * `covers === 'every-path'`. A graph that declares no entry point, or that only loops, gives no
 * path to walk - and a gate withdrawn on *that* would turn a verdict blocking on a project whose
 * control is real, because its builder sets the entry somewhere this did not read. The two errors
 * are not symmetrical: this check tightens a verdict only where it can produce the route that
 * misses the gate, and where it cannot, it says so in the report and leaves Phase 259's answer
 * standing. All 13 graphs in the corpus declare their entry in the file that builds them, so
 * nothing is being waved through on a shape anybody has.
 */
export const gateHolds = (d: Delegation): boolean => gatesThatCover(d).some((g) => g.routes && g.covers !== 'a-path-misses-it');

const NL = String.fromCharCode(10);
const quoted = (names: string[]): string => names.map((n) => `\`${n}\``).join(' → ');

export function gateCoverSection(d: Delegation): string[] {
  const gates = gatesThatCover(d);
  if (gates.length === 0) return [];
  const lines = ['### A person is in this graph', ''];
  for (const g of gates) {
    if (!g.routes) {
      lines.push(
        `- \`${g.node.name}\` runs \`${g.node.handler}\`, and the work continues the same way whatever the person says.`,
        '  **A step that asks and cannot act on the answer is not a gate.**',
      );
      continue;
    }
    const routes = `what the person says routes the work: ${g.routesTo.map((t) => `\`${t}\``).join(' or ')}`;
    if (g.covers === 'every-path') {
      lines.push(
        `- \`${g.node.name}\` runs \`${g.node.handler}\`, ${routes}. Every path from this graph's entry to its`,
        '  end runs through it, so it is a gate that can refuse.',
      );
    } else if (g.covers === 'a-path-misses-it') {
      lines.push(
        `- \`${g.node.name}\` runs \`${g.node.handler}\`, ${routes} — **and the work can reach the end without it.**`,
        `  This route misses it: ${quoted(g.bypass)} → end.`,
        '  **A gate you can walk around is not a gate.** It is in the diagram and not in the system.',
      );
    } else {
      const why =
        g.covers === 'no-end-declared'
          ? 'this graph declares no end - every route loops back'
          : `no entry point is declared in ${g.node.file}, so there is no route to walk`;
      lines.push(
        `- \`${g.node.name}\` runs \`${g.node.handler}\`, ${routes}. It counts as a gate, and **whether the work`,
        `  can reach the end without it was not checked**: ${why}.`,
      );
    }
  }
  // The limit, with this project's own number under it rather than a figure from somewhere else.
  //
  // What stops the path being traced to the *act* is that a node registers a handler and the
  // handler's body is usually not in the file. That is measurable here, on the project in front of
  // the reader, so it is measured instead of asserted - and where it comes out non-zero the
  // sentence says so rather than claiming a refusal it does not need.
  const away = d.nodes.filter((n) => !n.resolvable);
  // Quoted from this project rather than from the one that prompted the check. The first version of
  // this paragraph printed GPT Researcher's handler on every report, which reads as if it had been
  // found here - a borrowed example in the position a reader takes for evidence.
  const example = away[0]?.handler;
  lines.push(
    '',
    'What this checks is the path to the **end of the graph**, not the path to the act. Which agent can delete,',
    'pay or send would mean resolving a node’s handler to the tools that handler reaches, and in this project',
    `**${away.length} of ${d.nodes.length} handlers have no body in the file that registers them**${example ? ` - \`${example}\` is one` : ''}.`,
    'Following one means following a value out of that file, which is the refusal this project makes everywhere',
    'it reads a flow, so it is not attempted and the tool table above is the whole project rather than per agent.',
    '',
  );
  return lines;
}

export const gateCoverText = (d: Delegation): string => gateCoverSection(d).join(NL);
