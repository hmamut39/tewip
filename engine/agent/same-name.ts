// Two tools that share a name, stated as a fact rather than reported as a finding.
//
// This is the one item on OWASP ASI02's prevention list that is objectively visible in source:
// "use fully qualified tool names so that alias collisions cannot happen", and "ambiguous tool
// resolution should fail closed". Everything else ASI02 asks for - sandboxes, egress control,
// least privilege on the tool's own credential - is covered here under other names or is a runtime
// property. So this is as far into ASI02 as a file reader can honestly go.
//
// It is deliberately **not** a verdict, and the measurement is why. Across the seventeen pinned
// repositories plus this one - 232 tools - four names are used twice, and three of them are a real
// ambiguity while one is not, from evidence that looks identical in the source. CrewAI ships two
// tools called "Google Search" (SerpAPI and Serply), two called "Read a website content" and two
// called "Search a database" (MySQL and SingleStore): display names in one library, meant to be
// loaded into one crew, so a crew holding both scrapers really does offer the model two tools of
// the same name. browser-use declares `browser_exec` twice and it is not a collision at all - one
// is its command-line server and one is its MCP server, two namespaces a model never sees at once.
//
// A verdict that is wrong a quarter of the time about whether two tools clash is not a finding. A
// stated fact is still worth printing, because the thing it defends against is a table: nobody
// reading 123 rows notices that row 41 and row 88 carry one name. The reader is given the pair and
// the question to ask of it, which is the same treatment the undecided reaches get.
import { REACH_READS, type AgentTool } from './tools.ts';

export interface SharedName {
  name: string;
  /** Every declaration using it, in the order they were read. */
  tools: AgentTool[];
  /** True when all of them reach the same distance, which is the question a reader has to ask. */
  agree: boolean;
}

/**
 * Names used by more than one declaration, in more than one place.
 *
 * The place test is the whole guard and it is about this tool rather than about the project. Two
 * matches at one `file:line` are one declaration read twice - a registration that two framework
 * shapes both matched - and printing that as "two tools share a name" would turn this section into
 * a bug report about Tewip, phrased as a fact about somebody's code. There is no such case in the
 * corpus today, which is exactly why the guard is written now: the next shape added to
 * tool-shapes.ts is the one that overlaps an older one, and it will be added for a repository whose
 * tools are being read for the first time, where nobody is checking this section.
 */
export function sharedNames(tools: AgentTool[]): SharedName[] {
  const by = new Map<string, AgentTool[]>();
  for (const tool of tools) {
    const found = by.get(tool.name);
    if (found) found.push(tool);
    else by.set(tool.name, [tool]);
  }
  const shared: SharedName[] = [];
  for (const [name, group] of by) {
    if (group.length < 2) continue;
    const places = new Set(group.map((t) => `${t.file}:${t.line}`));
    if (places.size < 2) continue;
    // One entry per place, so a declaration matched by two shapes is listed once.
    const distinct = [...places].map((p) => group.find((t) => `${t.file}:${t.line}` === p) as AgentTool);
    shared.push({ name, tools: distinct, agree: new Set(distinct.map((t) => t.reach)).size === 1 });
  }
  return shared.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The section, which says what this is and what it is not.
 *
 * The disagreeing case leads where there is one, because it is the only version of this with teeth:
 * a person who approves a name has not been told which of the two they are approving, and if one
 * reads and the other deletes then the approval means nothing. No repository in the corpus has that
 * case - all four pairs agree - so the wording of that branch is the part of this to distrust, and
 * it is written to state the pair and the question rather than to accuse.
 */
export function sharedNameSection(tools: AgentTool[]): string[] {
  const shared = sharedNames(tools);
  if (shared.length === 0) return [];
  const split = shared.filter((s) => !s.agree);
  const lines = ['## Two tools, one name', ''];
  lines.push(
    `${shared.length === 1 ? 'One name here is' : `${shared.length} names here are`} used by more than one tool. ` +
      '**This is a fact, not a finding.** Two tools of one name in two separate servers are not ambiguous - a model ' +
      'never sees both at once - and this cannot tell the two cases apart, so it states the pair and leaves the ' +
      'reading to somebody who knows the namespaces. It is here because a long tool table hides it: nobody notices ' +
      'that two rows out of a hundred carry one name.',
    '',
  );
  for (const s of shared) {
    lines.push(`- \`${s.name}\`${s.agree ? '' : ' — **and they do not reach the same distance**'}`);
    for (const t of s.tools) lines.push(`    - ${REACH_READS[t.reach]} — ${t.file}:${t.line}`);
  }
  lines.push('');
  if (split.length > 0) {
    lines.push(
      `For ${split.length === 1 ? 'one of them' : `${split.length} of them`} the two differ in what they touch. That is the version of this worth your time: ` +
        'whoever approves the name has not been told which one they are approving, and OWASP ASI02 asks for fully ' +
        'qualified names so that this cannot arise. Check whether both are ever loaded into one agent at once - if ' +
        'they are, the safer-sounding one is not what the model necessarily gets.',
      '',
    );
  }
  return lines;
}
