// Which agent can hand work to which.
//
// Everything else in this directory reads one agent: its tools, its guards, the flows through it.
// That was the whole market when it was written and it is not any more. The thing teams build now
// is a *graph* of agents - a supervisor and workers, a crew, a state machine - and read as a flat
// list of tools it disappears.
//
// GPT Researcher is the measurement that made this a phase rather than an opinion. Eight agents
// over a LangGraph state machine, pinned in the corpus at Phase 258, and `tewip agent` read **one
// tool in 323 files** and said nothing blocking about a system that reads the open web and
// publishes a report. The agents are not tools; they are nodes, joined by edges, and none of that
// is a tool declaration.
//
// Two things are read here and nothing else is guessed at:
//
//   - the **nodes**: an agent, with the handler it runs.
//   - the **handoffs**: an edge from one node to another, including the branches of a conditional
//     edge, because that is where a decision routes.
//
// What is deliberately not inferred is what each agent may *do*. Mapping a node's handler back to
// the tools that handler reaches means following a value across files, which is the refusal this
// project makes everywhere it reads a flow. The graph is read; the tools stay where they are.
import type { Blanked } from './source-text.ts';

const LF = String.fromCharCode(10);
const lineOf = (text: string, index: number): number => text.slice(0, index).split(LF).length;

export interface AgentNode {
  /** The name the graph knows it by, which is what an edge names. */
  name: string;
  /** What it runs, as written - `agents["research"].run_initial_research`. */
  handler: string;
  /**
   * Whether that handler's body can be read in this file, which decides what may ever be said
   * about what the agent *does*.
   *
   * True only for a handler whose code is here: a bare name with a `def` or `function` in this
   * file, or an inline lambda. Everything else - `agents["research"].run_initial_research`, an
   * imported name, a wrapped callable - would need a value followed out of the file, the refusal
   * this project makes everywhere it reads a flow.
   *
   * Carried on the row rather than worked out by a reader because it is the published number
   * underneath "the tool table is the whole project and never per agent": across the corpus's
   * graphs this is false for every node, so that refusal is the whole population and not a hard
   * case. `local-handlers` in corpus/expected.json pins it, so the sentence cannot go stale.
   */
  resolvable: boolean;
  file: string;
  line: number;
}

export interface Handoff {
  from: string;
  to: string;
  /** A plain edge, a branch of a conditional edge, or the entry point. */
  how: 'edge' | 'branch' | 'entry';
  file: string;
  line: number;
}

export interface Delegation {
  nodes: AgentNode[];
  handoffs: Handoff[];
}

/** `workflow.add_node("browser", agents["research"].run_initial_research)` */
const NODE = /\.\s*add_node\s*\(\s*["']([\w.\- ]{1,60})["']\s*,\s*([^),\n]{1,80})/g;
/** `workflow.add_edge('browser', 'planner')`, and the END constant on the right. */
const EDGE = /\.\s*add_edge\s*\(\s*["']([\w.\- ]{1,60})["']\s*,\s*(?:["']([\w.\- ]{1,60})["']|(END|START))/g;
/** `workflow.set_entry_point("browser")`, and `add_edge(START, "browser")`. */
const ENTRY = /\.\s*set_entry_point\s*\(\s*["']([\w.\- ]{1,60})["']|\.\s*add_edge\s*\(\s*START\s*,\s*["']([\w.\- ]{1,60})["']/g;
/**
 * `add_conditional_edges('human', router, {"accept": "researcher", "revise": "planner"})`.
 *
 * The branch targets are the values of the map. Read from the map rather than from the router
 * function, because the router is code and the map is the declaration - the same reason a tool's
 * name is read from its registration and not from whatever builds it.
 */
const CONDITIONAL = /\.\s*add_conditional_edges\s*\(\s*["']([\w.\- ]{1,60})["']([\s\S]{0,400}?)\)/g;
const BRANCH_TARGET = /["'][\w.\- ]{1,60}["']\s*:\s*["']([\w.\- ]{1,60})["']/g;

/**
 * A node that is a person rather than a model.
 *
 * Matched on the node's own name and on the handler it runs, both of which the author chose. A
 * graph with a node called `human` wired between the planner and the researcher is a
 * human-in-the-loop step, and it is one the guard check cannot see: it is not `interrupt()` and
 * not `human_input`, it is a name in a state machine.
 */
const A_PERSON = /\b(?:human|person|reviewer|approval|approver|manual)\b/i;

/** An inline function, whose body is by definition right here. */
const INLINE = /^(?:lambda\b|async\s*(?:\(|function)|\(|function\b)/;

/** Whether a handler's body is readable in the file that registers it. */
export function handlerIsHere(handler: string, code: string): boolean {
  if (INLINE.test(handler)) return true;
  if (!/^[A-Za-z_]\w*$/.test(handler)) return false;
  return new RegExp(`(?:^|${LF})\\s*(?:async\\s+)?(?:def|function|const|let|var|class)\\s+${handler}\\b`).test(code);
}

export function delegationIn(file: string, text: string, blanked?: Blanked): Delegation {
  // Matched on the blanked source so a graph drawn in a docstring is documentation, not a graph.
  const source = blanked?.code ?? text;
  const nodes: AgentNode[] = [];
  const handoffs: Handoff[] = [];

  for (const m of source.matchAll(NODE)) {
    const name = m[1]?.trim();
    if (!name) continue;
    const handler = (m[2] ?? '').trim();
    nodes.push({ name, handler, resolvable: handlerIsHere(handler, source), file, line: lineOf(source, m.index ?? 0) });
  }
  for (const m of source.matchAll(EDGE)) {
    const from = m[1]?.trim();
    const to = (m[2] ?? m[3] ?? '').trim();
    if (!from || !to) continue;
    handoffs.push({ from, to, how: 'edge', file, line: lineOf(source, m.index ?? 0) });
  }
  for (const m of source.matchAll(ENTRY)) {
    const to = (m[1] ?? m[2] ?? '').trim();
    if (!to) continue;
    handoffs.push({ from: 'START', to, how: 'entry', file, line: lineOf(source, m.index ?? 0) });
  }
  for (const m of source.matchAll(CONDITIONAL)) {
    const from = m[1]?.trim();
    if (!from) continue;
    const line = lineOf(source, m.index ?? 0);
    for (const b of (m[2] ?? '').matchAll(BRANCH_TARGET)) {
      const to = b[1]?.trim();
      if (to) handoffs.push({ from, to, how: 'branch', file, line });
    }
  }
  return { nodes, handoffs };
}

/**
 * A node that asks a person **and whose answer routes somewhere**.
 *
 * The same test the ASI09 refusal check makes of a `confirm()`, asked of a graph: a step that asks
 * and cannot act on the answer is not a gate. Here "can act" is visible in the graph itself - the
 * node is the source of a conditional edge, so what it returns decides where the work goes next.
 * GPT Researcher's `human` node routes to `researcher` on accept and back to `planner` on revise.
 *
 * A human node with only a plain edge out of it is reported as a person in the graph and **not**
 * as a gate, because the work continues the same way whatever the person says.
 *
 * Routing is **not** the whole test, and this function is not the whole answer: a gate the work can
 * reach the end without is still not a gate. That is `gateHolds` in gate-covers.ts, which asks this
 * first and then asks whether the graph can get past it.
 *
 * Branches are matched within the gate's **own file**. A node name is unique inside one builder and
 * a `Delegation` is the merge of every file in the project, so matching across it credited a gate
 * with edges declared in a state machine it was never part of - GPT Researcher has a `researcher` in
 * `orchestrator.py` and a different one in `editor.py`.
 */
export function humanInTheGraph(d: Delegation): Array<{ node: AgentNode; canRefuse: boolean; routesTo: string[] }> {
  return d.nodes
    .filter((n) => A_PERSON.test(n.name) || A_PERSON.test(n.handler))
    .map((node) => {
      const branches = d.handoffs.filter((h) => h.from === node.name && h.how === 'branch' && h.file === node.file);
      return { node, canRefuse: branches.length > 1, routesTo: [...new Set(branches.map((b) => b.to))] };
    });
}

const NL = String.fromCharCode(10);

export function delegationSection(d: Delegation): string[] {
  if (d.nodes.length === 0) return [];
  const lines = [
    '## The agents, and who hands work to whom',
    '',
    `${d.nodes.length} agent(s) wired into a graph, with ${d.handoffs.length} handoff(s) between them. This is read from the`,
    'graph itself - the nodes somebody registered and the edges between them - and not inferred from what the',
    'agents are called.',
    '',
    '| agent | runs | where |',
    '| --- | --- | --- |',
  ];
  for (const n of d.nodes.slice(0, 40)) lines.push(`| \`${n.name}\` | \`${n.handler}\` | ${n.file}:${n.line} |`);
  if (d.nodes.length > 40) lines.push(`| …and ${d.nodes.length - 40} more | | |`);
  lines.push('');

  const named = new Set(d.nodes.map((n) => n.name));
  const out = new Map<string, string[]>();
  for (const h of d.handoffs) {
    if (!out.has(h.from)) out.set(h.from, []);
    out.get(h.from)?.push(h.how === 'branch' ? `${h.to} (one branch)` : h.to);
  }
  lines.push('Handoffs:', '');
  for (const [from, tos] of out) lines.push(`- \`${from}\` → ${[...new Set(tos)].map((t) => `\`${t}\``).join(', ')}`);
  lines.push('');

  // An edge naming a node nobody registered is worth saying out loud rather than dropping: it is
  // either a node declared somewhere this did not read, or a typo that sends work nowhere.
  const dangling = [...new Set(d.handoffs.flatMap((h) => [h.from, h.to]))].filter(
    (n) => !named.has(n) && n !== 'START' && n !== 'END',
  );
  if (dangling.length > 0) {
    lines.push(
      `${dangling.length} name(s) appear in an edge and are not a node this read: ${dangling.map((n) => `\`${n}\``).join(', ')}.`,
      'Either they are registered somewhere this did not reach, or the edge goes nowhere.',
      '',
    );
  }

  // The person in the graph, and whether the work can get past them, is printed by
  // `gateCoverSection` in gate-covers.ts, which both reports call straight after this one. It is
  // there and not here because answering it needs reachability over one builder's graph, and
  // because what this file used to say was the weaker half of the question: it called a routing
  // person a gate without asking whether the work could reach the end without them.
  lines.push(
    'What this does **not** say: which tools each of these agents can reach. A node names a handler, and',
    'following that handler to the tools it uses means following a value across files - the one thing this',
    'refuses everywhere else it reads a flow. The tool table above is the whole project, not per agent.',
    '',
  );
  return lines;
}

export const delegationText = (d: Delegation): string => delegationSection(d).join(NL);
