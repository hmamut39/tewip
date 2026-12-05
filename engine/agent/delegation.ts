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

export function delegationIn(file: string, text: string, blanked?: Blanked): Delegation {
  // Matched on the blanked source so a graph drawn in a docstring is documentation, not a graph.
  const source = blanked?.code ?? text;
  const nodes: AgentNode[] = [];
  const handoffs: Handoff[] = [];

  for (const m of source.matchAll(NODE)) {
    const name = m[1]?.trim();
    if (!name) continue;
    nodes.push({ name, handler: (m[2] ?? '').trim(), file, line: lineOf(source, m.index ?? 0) });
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
 */
export function humanInTheGraph(d: Delegation): Array<{ node: AgentNode; canRefuse: boolean; routesTo: string[] }> {
  return d.nodes
    .filter((n) => A_PERSON.test(n.name) || A_PERSON.test(n.handler))
    .map((node) => {
      const branches = d.handoffs.filter((h) => h.from === node.name && h.how === 'branch');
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

  const people = humanInTheGraph(d);
  if (people.length > 0) {
    lines.push('A person is in this graph:', '');
    for (const p of people) {
      lines.push(
        p.canRefuse
          ? `- \`${p.node.name}\` runs \`${p.node.handler}\`, and what the person says routes the work: ${p.routesTo.map((t) => `\`${t}\``).join(' or ')}. That is a gate that can refuse.`
          : `- \`${p.node.name}\` runs \`${p.node.handler}\`, and the work continues the same way whatever the person says. **A step that asks and cannot act on the answer is not a gate.**`,
      );
    }
    lines.push('');
  }

  lines.push(
    'What this does **not** say: which tools each of these agents can reach. A node names a handler, and',
    'following that handler to the tools it uses means following a value across files - the one thing this',
    'refuses everywhere else it reads a flow. The tool table above is the whole project, not per agent.',
    '',
  );
  return lines;
}

export const delegationText = (d: Delegation): string => delegationSection(d).join(NL);
