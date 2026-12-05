// Phase 139: what an AI agent is allowed to do, read from its source before it runs.
//
// The market this enters is full of tools that evaluate an agent by running it. They answer "is it
// any good". Nobody answers the one an IT department has to sign: what is it allowed to do, and
// what stands between it and the real world. That one is decidable by reading.
//
// Almost every test here is a defect that real code found. The checks were written against how
// frameworks document themselves, and then run against the official MCP servers, the OpenAI Agents
// SDK, crewAI and Tewip's own server, which is where they fell over - every time in the same two
// ways. Either prose was read as code (a docstring example, an apostrophe, a verb in a sentence
// about something else), or code was read as prose (a glob containing `/*`).
import assert from 'node:assert/strict';
import { ANY_SOURCE, SOURCES, promptFlows as promptFlowsOf } from '../agent/prompt-flow.ts';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { reachOf, toolsIn, type AgentTool } from '../agent/tools.ts';
import { capabilitiesOf, trifectaIn } from '../agent/trifecta.ts';
import { GUARD_MEANS, guardsIn } from '../agent/guards.ts';
import { GUARD_KINDS, guardSection } from '../agent/guards-report.ts';
import { memoryFlows } from '../agent/memory-flow.ts';
import { agentDoors } from '../agent/agent-door.ts';
import { blank, onAnImportLine } from '../agent/source-text.ts';
import { promptFlows } from '../agent/prompt-flow.ts';
import { scanConfig } from '../agent/claude-config.ts';
import { coverageOf, evalEvidence } from '../agent/tool-tests.ts';
import { renderAgent, scanAgent } from '../agent/agent-command.ts';
import { runAgent } from '../agent/run-agent.ts';
import { sharedNameSection, sharedNames } from '../agent/same-name.ts';
import { canRefuse, judgeAgent, verdictSection } from '../agent/agent-verdict.ts';
import { FRAMEWORKS_NOT_READ } from '../agent/frameworks.ts';
import { delegationIn, delegationSection, humanInTheGraph } from '../agent/delegation.ts';
import { bypassOf, gateCoverSection, gateHolds, gatesThatCover, machinesIn } from '../agent/gate-covers.ts';
import { NOT_MEASURED } from '../evidence/confidence.ts';

const NL = String.fromCharCode(10);
const names = (tools: AgentTool[]) => tools.map((t) => t.name).sort();

function project(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'tewip-agent-'));
  for (const [path, body] of Object.entries(files)) {
    const full = join(root, path);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, body, 'utf8');
  }
  return root;
}

describe('finding the tools an agent can call', () => {
  it('reads the MCP, AI SDK, OpenAI and Anthropic shapes', () => {
    const text = [
      `server.registerTool("delete_user", { description: "Deletes a user." });`,
      `const t = { sendMail: tool({ description: "Sends an email." }) };`,
      `const o = { type: "function", function: { name: "charge_card" } };`,
      `const a = { name: "read_file", description: "x", input_schema: {} };`,
    ].join(NL);
    assert.deepEqual(names(toolsIn('a.ts', text)), ['charge_card', 'delete_user', 'read_file', 'sendMail']);
  });

  it('reads the Python shapes', () => {
    const text = [
      '@tool',
      'def search_web(q: str) -> str:',
      '    return q',
      '',
      '@mcp.tool()',
      'async def delete_record(id: str):',
      '    pass',
      '',
      '@function_tool',
      'def send_invoice(to: str):',
      '    pass',
    ].join(NL);
    assert.deepEqual(names(toolsIn('a.py', text)), ['delete_record', 'search_web', 'send_invoice']);
  });

  it('does not read a documentation example as a tool', () => {
    // crewAI's own `@tool` decorator documents itself with `@tool` / `def greet(...)` inside its
    // docstring. Both came back as tools this agent can call. Neither exists.
    const text = [
      'def tool(*args):',
      '    """Decorator to create a Tool.',
      '',
      '    Example:',
      '        @tool',
      '        def greet(name: str) -> str:',
      "            '''Greet someone.'''",
      '            return name',
      '    """',
      '    pass',
    ].join(NL);
    assert.deepEqual(toolsIn('base_tool.py', text), []);
  });

  it('does not lose a tool to a glob that contains a comment marker', () => {
    // The other direction, and the one that matters more. Blanking from `/*` to the next `*/`
    // without knowing it was inside a string ate the code between two path patterns, and three
    // real tools vanished from the official MCP filesystem server: copy_file, move_file,
    // search_files. A tool that silently disappears is the worst output this command has.
    const text = [
      `const ignore = ["**/*", "node_modules/*"];`,
      `server.registerTool("copy_file", { description: "Copies a file." });`,
      `const more = ["dist/*"];`,
      `server.registerTool("search_files", { description: "Searches for files." });`,
    ].join(NL);
    assert.deepEqual(names(toolsIn('fs.ts', text)), ['copy_file', 'search_files']);
  });
});

describe('what a tool reaches', () => {
  it('believes the author over its own guess', () => {
    const inline = `server.registerTool("thing", { annotations: { readOnlyHint: true } });`;
    assert.equal(toolsIn('a.ts', inline)[0].reach, 'reads');
    const destructive = `server.registerTool("thing", { annotations: { destructiveHint: true } });`;
    assert.equal(toolsIn('a.ts', destructive)[0].reach, 'destructive');
  });

  it('reads both hints written false as a decision, not as silence', () => {
    // nocodb's `linkRecords` declares readOnlyHint: false and destructiveHint: false - the author
    // saying it writes and cannot destroy - and came back **not decided**, printed under "read
    // these yourself", beside createRecords and updateRecords which carry the same two
    // annotations and are classified only because their names start with a verb Tewip knows.
    const text = 'server.registerTool("linkRecords", { annotations: { readOnlyHint: false, destructiveHint: false } });';
    assert.equal(toolsIn('a.ts', text)[0].reach, 'writes');
  });

  it('does not read an absent readOnlyHint as a decision', () => {
    // The specification defaults readOnlyHint to false, so absence says nothing about intent and
    // must stay undecided rather than being counted as a write.
    const text = 'server.registerTool("doSomething", { annotations: { openWorldHint: false } });';
    assert.notEqual(toolsIn('a.ts', text)[0].reach, 'writes');
  });

  it('still lets destructiveHint true win over the pair', () => {
    const text = 'server.registerTool("unlinkRecords", { annotations: { readOnlyHint: false, destructiveHint: true } });';
    assert.equal(toolsIn('a.ts', text)[0].reach, 'destructive');
  });
  it('follows an annotation written once and reused', () => {
    // How Tewip's own server does it, and the shape a check written from the documentation misses.
    const text = [
      'const readOnly = { readOnlyHint: true, destructiveHint: false };',
      'server.registerTool("compute_everything", { annotations: readOnly });',
    ].join(NL);
    assert.equal(toolsIn('a.ts', text)[0].reach, 'reads');
  });

  it('reads a verb in the third person', () => {
    // `\bread\b` does not match "Reads": the trailing s removes the word boundary. All seventeen
    // tools in Tewip's own server came back undecided while their descriptions said what they did.
    assert.equal(reachOf('vouch_tests', 'Reads test files and says, per test, whether').reach, 'reads');
    assert.equal(reachOf('x', 'Deletes the record and returns').reach, 'deletes');
    assert.equal(reachOf('x', 'Searches the index').reach, 'reads');
  });

  it('only believes the opening clause of a description', () => {
    // Tewip's own `explain_failure` mentions "history on this commit versus others" and was called
    // a tool that writes, on the strength of the word commit in a sentence about reading.
    //
    // The name here has to be one that decides nothing. Written with `explain_failure` this test
    // passed with the fix removed, because `explain` is itself a reading verb and the name settles
    // it before the description is ever consulted - a test that could not fail, guarding the thing
    // it was written for.
    const r = reachOf('what_happened_here', 'Everything known about one failing test: root cause, and history on this commit versus others.');
    assert.notEqual(r.reach, 'writes', 'a verb in prose later in the description is not what the tool does');
    assert.equal(r.reach, 'not-sure');
  });

  it('says undecided rather than guessing safe', () => {
    assert.equal(reachOf('what_tewip_may_do', '').reach, 'not-sure');
  });
});

describe('the lethal trifecta', () => {
  const tool = (name: string, capabilities: AgentTool['capabilities']): AgentTool =>
    ({ name, file: 'a.ts', line: 1, shape: 's', description: '', reach: 'reads', why: '', capabilities });

  it('is complete only when all three legs are there', () => {
    const all = [tool('fetch_url', ['untrusted-input']), tool('read_db', ['private-data']), tool('send_email', ['can-send-out'])];
    assert.equal(trifectaIn(all).complete, true);
    assert.equal(trifectaIn(all.slice(0, 2)).complete, false);
  });

  it('names the tools in each leg, so the claim can be checked', () => {
    const t = trifectaIn([tool('fetch_url', ['untrusted-input']), tool('read_db', ['private-data'])]);
    assert.deepEqual(names(t.legs['untrusted-input']), ['fetch_url']);
    assert.deepEqual(t.legs['can-send-out'], []);
  });

  it('counts one tool in every leg it supplies', () => {
    // `post_comment` reads somebody else's text and publishes text, which is two legs at once.
    const found = toolsIn('a.ts', `server.registerTool("post_comment", { description: "Posts a comment on an issue." });`);
    assert.ok(found[0].capabilities.includes('untrusted-input'));
    assert.ok(found[0].capabilities.includes('can-send-out'));
  });
});

describe('what stands between the tools and the real world', () => {
  it('does not read its own pattern as a gate', () => {
    // Run against Tewip, `asks-a-person` matched the word interrupt inside the regex that looks
    // for it, and the report said Tewip has a human approval gate. It does not.
    const text = `const PATTERNS = [/\\b(?:interrupt|human_in_the_loop)\\b/g];`;
    assert.deepEqual(guardsIn('guards.ts', text), []);
  });

  it('is not thrown off by an apostrophe in a comment', () => {
    // An apostrophe in prose opens a string that stays open, and every later line is one quote out
    // of step. This is why the self-match above survived a first attempt at fixing it.
    const text = [
      "// Tewip's own server does it this way.",
      'const x = 1;',
      'if (needs_approval) { stop(); }',
    ].join(NL);
    assert.deepEqual(guardsIn('a.ts', text).map((g) => g.kind), ['asks-a-person']);
  });

  it('finds a real gate written as code', () => {
    const found = guardsIn('a.py', 'if requires_approval:' + NL + '    wait()');
    assert.equal(found[0]?.kind, 'asks-a-person');
    assert.equal(found[0]?.line, 1);
  });

  it('keeps line numbers right after blanking', () => {
    const text = ['/* a', 'b */', 'const maxSteps = 5;'].join(NL);
    assert.equal(guardsIn('a.ts', text)[0].line, 3);
  });
});

describe('the report', () => {
  it('does not call test fixtures the agent tools', () => {
    // All 24 "tools" reported for the OpenAI Agents SDK were fixtures under integration_tests/ and
    // test_*.py - a directory ending in tests rather than named tests, and the Python convention
    // of putting the word at the front of the file.
    // `helpers.py` is the one that matters: every other fixture here is also caught by the
    // `test_*.py` filename rule, so written without it this test passed with the directory rule
    // removed - it was guarding a thing it never exercised.
    const root = project({
      'integration_tests/helpers.py': '@tool' + NL + 'def fake_fetch():' + NL + '    pass',
      'integration_tests/test_run.py': '@tool' + NL + 'def fake_delete():' + NL + '    pass',
      'src/test_helper.py': '@tool' + NL + 'def also_fake():' + NL + '    pass',
      'src/real.py': '@tool' + NL + 'def send_email():' + NL + '    pass',
    });
    assert.deepEqual(names(scanAgent(root).tools), ['send_email']);
  });

  it('does not exclude a directory merely because its name ends in those letters', () => {
    const root = project({ 'latest/real.py': '@tool' + NL + 'def send_email():' + NL + '    pass' });
    assert.deepEqual(names(scanAgent(root).tools), ['send_email']);
  });

  // Phase 226. The report returned early when no tool was recognised and threw away every flow
  // finding it was already holding - an execution, an injection, a borrowed credential, a poisoned
  // store, an open door. None of the five needs a declared tool to exist, and ASI05 least of all:
  // running the model's answer with `exec` requires no tool declaration at all, so the project most
  // likely to have one is exactly the project whose tool list comes back empty. What the reader got
  // instead was "no tool definitions were found", which reads as nothing to see.
  it('still reports a flow in a project where it recognised no tools', () => {
    const root = project({
      'runner.py':
        'def answer(question):' +
        NL +
        '    code = self.llm_chain.predict(question=question)' +
        NL +
        '    exec(code, {}, {})',
    });
    const scan = scanAgent(root);
    assert.equal(scan.tools.length, 0, 'the fixture declares no tool, which is the point of it');
    assert.equal(scan.executes.length, 1);
    const page = renderAgent(scan, root);
    assert.match(page, /No tool definitions were found/, 'it still says what it looked for');
    assert.match(page, /What the model wrote back, run as code/, 'and it no longer throws away what it found');
    assert.match(page, /runner\.py:3/);
  });
  // Phase 227. The reassuring headline was reached by finding a gate, without asking whether the
  // gate can refuse. A project whose only two gates discard the person's answer was told
  // "Something here does ask a person" in the most prominent sentence of the report - OWASP ASI09
  // in one line, printed by the check that looks for it.
  it('does not call a gate a gate when nothing can act on its answer', () => {
    // `ask_human` is one of the names guards.ts recognises, so this project really does get an
    // asks-a-person guard - and the answer it returns is dropped on the floor.
    const root = project({
      'tools.py':
        '@tool' + NL +
        'def issue_refund(order_id: str, amount: float) -> str:' + NL +
        '    """Refund an order."""' + NL +
        '    approved = ask_human("Approve this refund?")' + NL +
        '    payments.refund(order_id, amount)' + NL +
        '    return "refunded"',
    });
    const scan = scanAgent(root);
    assert.ok(scan.guards.some((g) => g.kind === 'asks-a-person'), 'the guard scan does find a gate here');
    assert.equal(scan.toothless.length, 1, 'and that gate throws the answer away');
    const page = renderAgent(scan, root);
    assert.doesNotMatch(page, /Something here does ask a person/, 'the reassuring headline must not be reached');
    assert.match(page, /carries on regardless of the answer/);
    assert.match(page, /A gate that asks, and cannot act on the answer/);
    // The question itself is quoted back, because that is what the person saw.
    assert.match(page, /Approve this refund\?/);
    // Phase 246: and the exit code agrees with the prose now. This project passed `--gate` with
    // exit 0 for nineteen phases while the report said in bold that its only gate does nothing -
    // the ASI09 fix landed in the wording and not in the policy, because there were two policies.
    const decision = judgeAgent(scan);
    assert.equal(decision.verdict, 'blocking');
    assert.equal(canRefuse(scan), false, 'a gate whose answer is discarded cannot refuse');
  });

  // Phase 236: the number behind a decision not to build something.
  //
  // OWASP ASI02 asks for fully qualified tool names so that alias collisions cannot happen, and
  // says ambiguous tool resolution should fail closed. It is the one item in that risk's
  // prevention list objectively visible in source, and across the corpus and this repository there
  // are 36 tools with 36 distinct names and no collision at all - so a check for it would rest
  // entirely on planted examples. The corpus pins its half as `distinct-tool-names`; this pins
  // Tewip's, because a published measurement nothing re-derives is the defect this project is for.
  it('declares no tool name twice, which is what ASI02 asks for', () => {
    const scan = scanAgent(join(import.meta.dirname, '..', '..'));
    const names = scan.tools.map((t) => t.name);
    const once = new Set(names);
    const twice = [...once].filter((n) => names.filter((m) => m === n).length > 1);
    assert.deepEqual(twice, [], `these tool names are declared more than once, so which one the model reaches is ambiguous: ${twice.join(', ')}`);
    assert.ok(names.length >= 18, `this test read ${names.length} tools, which means it has stopped finding them rather than that they are gone`);
  });

  // Phase 243, found by LangChain and then found in CrewAI, which had been pinned for two hours.
  //
  // A documentation-heavy library keeps a worked example in the class docstring, and `blank` turns
  // that docstring into whitespace of the same length - so it still occupies the window the shape
  // searches. LangChain's `ExaSearchResults` holds 4,477 characters between its class line and its
  // name, only 33 of which are not whitespace, and CrewAI's `FileReadTool` and `URLReadTool` are
  // the same shape. URLReadTool is the one that mattered: its own docstring says granting it is
  // granting network egress, so a lethal-trifecta leg was invisible.
  it('reads a tool whose docstring is longer than the window used to be', () => {
    const filler = NL + '    Example:' + NL + '        tool.invoke({"query": "x"})' + NL;
    const text =
      'class ASearchTool(BaseTool):' + NL +
      '    r"""A search tool.' + filler.repeat(120) +
      '    """' + NL +
      '    name: str = "a_search_tool"' + NL +
      '    description: str = "Search for something."' + NL;
    assert.ok(text.length > 4000, `the fixture is ${text.length} characters and has to be past the old bound to prove anything`);
    assert.deepEqual(names(toolsIn('search.py', text)), ['a_search_tool']);
  });

  // Phase 241, found by CrewAI: 80 tool classes written this way and Tewip read none of them.
  // It is also how a LangChain `BaseTool` subclass is written, so it is not one project's habit.
  it('reads a tool declared as a class that subclasses a tool base', () => {
    const root = project({
      'e2b_tool.py':
        'class E2BPythonToolSchema(BaseModel):' + NL +
        '    code: str = Field(..., description="Python source to execute.")' + NL +
        '' + NL +
        'class E2BPythonTool(E2BBaseTool):' + NL +
        '    """Run Python code inside a sandbox."""' + NL +
        '' + NL +
        '    name: str = "E2B Sandbox Python"' + NL +
        '    description: str = (' + NL +
        '        "Run Python code inside an E2B code interpreter sandbox."' + NL +
        '    )',
    });
    const tools = scanAgent(root).tools;
    assert.deepEqual(tools.map((t) => t.name), ['E2B Sandbox Python'], 'the schema class above it is not a tool');
    // The description is a Pydantic field behind a parenthesis, and the reach depends on it: the
    // name alone says nothing, so without the description this tool is undecided.
    assert.match(tools[0].description, /Run Python code/);
    assert.equal(tools[0].reach, 'runs-code');
  });

  it('keys the tool class on its base, not on its own name', () => {
    // `E2BPythonToolSchema(BaseModel)` has Tool in its own name and is an argument schema. Keying
    // on the class name would have read every schema in CrewAI as a tool.
    const root = project({ 'schema.py': 'class SearchToolSchema(BaseModel):' + NL + '    name: str = "not a tool"' });
    assert.deepEqual(scanAgent(root).tools, []);
  });

  it('does not let a nameless tool base reach into an unrelated class', () => {
    // A tool base with no `name` of its own, and an ordinary settings model under it. Without the
    // guard that keeps the search inside the class it started in, the base runs past `class
    // Settings` and takes its field - inventing a tool called `config-name` that does not exist.
    //
    // Written this way after a first attempt proved nothing: with a real tool underneath, running
    // on produced the same name from the wrong line, so the sabotage changed no answer.
    const root = project({
      'tools.py':
        'class BaseSearchTool(BaseTool):' + NL +
        '    """Shared behaviour for the search tools. No name of its own."""' + NL +
        '' + NL +
        'class Settings(BaseModel):' + NL +
        '    name: str = "config-name"',
    });
    assert.deepEqual(scanAgent(root).tools, [], 'a field on a settings model is not a tool');
  });

  it('does not read a scaffolding template as a shipped tool, but still reads the file', () => {
    // CrewAI's CLI copies this stub when somebody runs `crewai create`, and Tewip reported **Name
    // of my tool** twice as a tool the project exposes.
    //
    // Both halves matter. The first fix put `templates?` in NOT_SHIPPED, which drops a file from
    // every check - hiding nocodb's shipped `sql-migrator/lib/templates/*.template.ts` from the
    // injection and execution checks, and the prompt templates of any agent that keeps them in a
    // folder of that name. Only the tool declaration is a form to be filled in.
    const root = project({
      'templates/crew/tools/custom_tool.py':
        'class MyCustomTool(BaseTool):' + NL +
        '    name: str = "Name of my tool"' + NL +
        '    description: str = "Clear description for what this tool is useful for."' + NL +
        '' + NL +
        'def ask(issue):' + NL +
        '    messages = [{"role": "user", "content": f"Summarise: {issue.body}"}]' + NL +
        '    return llm.invoke(messages, tools=tools)',
    });
    const scan = scanAgent(root);
    assert.deepEqual(scan.tools, [], 'a declaration in a stub is a form to be filled in, not a tool');
    assert.ok(scan.filesRead > 0, 'and the file is still read');
    assert.equal(scan.injections.length, 1, 'a ticket body glued into a prompt in that same file is still found');
  });

  // Phase 239. How the official MCP servers write every tool in `src/everything`: the name and
  // the config in constants beside the registration. 25 of that repository's 69 tools are this
  // shape, and sabotage proved nothing tested it - removing the resolver changed no answer.
  it('resolves a tool name and its config from constants in the same file', () => {
    const root = project({
      'echo.ts':
        'const name = "echo";' + NL +
        'const config = {' + NL +
        '  title: "Echo Tool",' + NL +
        '  description: "Echoes back the input string",' + NL +
        '  annotations: { readOnlyHint: true },' + NL +
        '};' + NL +
        'server.registerTool(name, config, async (args) => ({}));',
    });
    const [tool] = scanAgent(root).tools;
    assert.ok(tool, 'the name is a const in this file, which is one named value in one body');
    assert.equal(tool.name, 'echo');
    // The config matters as much as the name: without it the tool is found and then described as
    // saying nothing about what it touches, which reads as a gap in the project not the reader.
    assert.match(tool.description, /Echoes back/);
    assert.equal(tool.reach, 'reads', 'the annotation lives in the config object, not in the registration window');
  });

  it('takes the enum it was told, not the first one in the file', () => {
    // Two enums, and the wrong one holds a different value for the same member name. A resolver
    // that took the first class it found would name this tool `prompt_status` - plausible, wrong,
    // and impossible to notice from the report. Sabotage found that nothing tested it.
    const root = project({
      'server.py':
        'class PromptTools(str, Enum):' + NL +
        '    STATUS = "prompt_status"' + NL +
        '' + NL +
        'class GitTools(str, Enum):' + NL +
        '    STATUS = "git_status"' + NL +
        '' + NL +
        '@server.tool(' + NL +
        '    name=GitTools.STATUS.value,' + NL +
        '    description="Shows the working tree status",' + NL +
        ')' + NL +
        'async def status():' + NL +
        '    pass',
    });
    const names = scanAgent(root).tools.map((t) => t.name);
    assert.deepEqual(names, ['git_status'], 'the class named in the reference is the one that holds the value');
  });

  it('names no tool when the constant is not in this file', () => {
    // A value crossing a file boundary is not followed anywhere in this project, and a tool
    // entry called `name` would be worse than no entry.
    const root = project({ 'reg.ts': 'server.registerTool(name, config, h);' });
    assert.deepEqual(scanAgent(root).tools, []);
  });

  // Phase 239, found by reading the official git MCP server's fourteen tools once Tewip could
  // see them. A word that means one thing in commerce and another in version control cannot
  // carry a claim as strong as "moves money" on its own.
  it('does not call a branch switch a payment', () => {
    const root = project({
      'server.py': '@server.tool(' + NL + '    name=GitTools.CHECKOUT.value,' + NL + '    description="Switches branches",' + NL + ')' + NL + 'async def checkout():' + NL + '    pass',
    });
    const tools = scanAgent(root).tools;
    const found = tools.find((t) => t.name === 'git_checkout');
    assert.equal(found, undefined, 'without the enum in this file there is nothing to resolve, so nothing is named');
    // And with the enum present, the name resolves and the reach is not a payment.
    const withEnum = project({
      'server.py':
        'class GitTools(str, Enum):' + NL +
        '    CHECKOUT = "git_checkout"' + NL +
        '' + NL +
        '@server.tool(' + NL +
        '    name=GitTools.CHECKOUT.value,' + NL +
        '    description="Switches branches",' + NL +
        ')' + NL +
        'async def checkout():' + NL +
        '    pass',
    });
    const resolved = scanAgent(withEnum).tools.find((t) => t.name === 'git_checkout');
    assert.ok(resolved, 'the enum member names the tool, which is how the official git server writes all sixteen');
    assert.notEqual(resolved.reach, 'pays', 'a git checkout does not move money');
  });

  it('says what it looked for when it finds nothing', () => {
    const page = renderAgent({ tools: [], injections: [], poisoned: [], borrowed: [], executes: [], toothless: [], hangs: [], doors: [], guards: [], delegation: { nodes: [], handoffs: [] }, filesRead: 9, emptyBudget: null, config: { read: [], findings: [], servers: [], hasAllowList: false, hasEnforcedHook: false }, coverage: [], evals: { frameworks: [], files: [] } }, '.');
    assert.match(page, /No tool definitions were found in 9 file/);
    assert.match(page, /not a finding that this agent has no tools/);
    assert.match(page, /MCP SDKs/);
    // Phase 256. A list of frameworks is only honest if the gaps beside it are checkable too, so
    // the report prints both. Sabotage found the second list going out with nothing testing it:
    // emptying FRAMEWORKS_NOT_READ changed the report and the suite stayed green.
    assert.match(page, /deliberately \*\*not\*\* read/, 'the gaps are published beside the list');
    assert.match(page, /tools=\[\.\.\.\]/, 'including the commonest way Google ADK is written');
    assert.ok(FRAMEWORKS_NOT_READ.length > 0, 'an empty list of gaps is a claim that there are none');
    for (const gap of FRAMEWORKS_NOT_READ) {
      assert.ok(page.includes(gap), `the report does not print this gap: ${gap.slice(0, 60)}`);
    }
  });

  it('leads with the trifecta when all three legs are present', () => {
    const root = project({
      'src/a.ts': [
        `server.registerTool("fetch_url", { description: "Fetches a web page." });`,
        `server.registerTool("read_db", { description: "Reads the customer database." });`,
        `server.registerTool("send_email", { description: "Sends an email." });`,
      ].join(NL),
    });
    const page = renderAgent(scanAgent(root), root);
    assert.match(page, /all three legs of the lethal trifecta/);
    assert.match(page, /A system prompt is not a defence here/);
  });

  it('says plainly when nothing asks a person', () => {
    const root = project({ 'src/a.ts': `server.registerTool("delete_all", { description: "Deletes everything." });` });
    const page = renderAgent(scanAgent(root), root);
    assert.match(page, /nothing here stops to ask a person/);
    assert.match(page, /\*\*asks-a-person\*\* — nothing found anywhere/);
    assert.equal(judgeAgent(scanAgent(root)).verdict, 'blocking');
  });

  it('names what it did not check', () => {
    const root = project({ 'src/a.ts': `server.registerTool("x", { description: "Reads a thing." });` });
    const page = renderAgent(scanAgent(root), root);
    assert.match(page, /What this does not check/);
    assert.match(page, /means somebody wrote one, not that the refund tool is behind it/);
    assert.match(page, /Silence about a framework is silence, not approval/);
  });
});

describe('the source scanner', () => {
  it('keeps string contents for code and blanks them for calls', () => {
    const { code, calls } = blank('const a = "interrupt";', false);
    assert.match(code, /interrupt/);
    assert.doesNotMatch(calls, /interrupt/);
  });

  it('keeps every index pointing where it did', () => {
    const text = 'const a = "xyz"; // note' + NL + 'const b = 2;';
    const { code, calls } = blank(text, false);
    assert.equal(code.length, text.length);
    assert.equal(calls.length, text.length);
    assert.equal(code.split(NL).length, text.split(NL).length);
  });
});

// Phase 140: the same question one level down.
//
// The trifecta is an argument about what *could* happen, from the tool list. This is about what the
// code does: is text from a web page, a ticket, an inbox or a retriever glued into the prompt
// string itself. Glued, not passed beside it - the distinction matters more here than it does in
// SQL, because a prompt has no parameter binding to fall back on.
//
// On 1,691 files of real agent code - the official MCP servers, the OpenAI Agents SDK, CrewAI and
// Tewip's own server - this finds nothing, which is the precision claim. Those projects pass the
// outside text beside the prompt rather than into it. So recall is measured here, against planted
// examples, and said to be measured that way.
describe('text somebody else wrote, reaching a prompt', () => {
  const py = (...lines: string[]) => lines.join(NL);

  it('catches a fetched page glued in with an f-string', () => {
    const found = promptFlows('a.py', py(
      'def summarise(url):',
      '    page = requests.get(url).text',
      '    return client.messages.create(tools=TOOLS, messages=[{"content": f"Read: {page}"}])',
    ));
    assert.equal(found.length, 1);
    assert.equal(found[0].origin, 'a web page this agent fetched');
    assert.match(found[0].through, /f-string/);
    assert.equal(found[0].withTools, true);
  });

  it('catches a template literal in JavaScript', () => {
    const found = promptFlows('a.ts', py(
      'async function run(url) {',
      '  const html = await fetch(url).then((r) => r.text());',
      '  return client.messages.create({ tools, messages: [{ content: `Read: ${html}` }] });',
      '}',
    ));
    assert.equal(found.length, 1);
    assert.match(found[0].through, /template literal/);
    assert.equal(found[0].withTools, true, '{ tools, messages } is the shorthand both SDKs use');
  });

  it('catches a retrieved document and a ticket body', () => {
    const docs = promptFlows('a.py', py('def f(q):', '    hits = retriever.invoke(q)', '    return llm.invoke(f"Context: {hits}")'));
    assert.equal(docs[0]?.origin, 'a document this agent retrieved');
    const ticket = promptFlows('b.py', py('def f(issue):', '    body = issue.body', '    return llm.invoke(f"Fix: {body}")'));
    assert.equal(ticket[0]?.origin, 'a ticket or comment somebody else wrote');
  });

  it('says nothing when the text is passed beside the prompt instead of into it', () => {
    // The whole distinction. This is what every real project in the corpus does, and why the
    // precision number is zero rather than a page of findings somebody would switch off.
    assert.deepEqual(promptFlows('a.py', py(
      'def summarise(url):',
      '    page = requests.get(url).text',
      '    return client.messages.create(messages=[{"role": "user", "content": page}])',
    )), []);
  });

  it('does not join a source and a prompt in different functions', () => {
    assert.deepEqual(promptFlows('a.ts', py(
      'function a(url) { const html = fetch(url).then((r) => r.text()); }',
      'function b() { return client.create({ tools, messages: [{ content: `x ${html}` }] }); }',
    )), []);
  });

  it('separates exposure from reach', () => {
    const noTools = promptFlows('a.ts', py(
      'async function run(url) {',
      '  const html = await fetch(url).then((r) => r.text());',
      '  return client.messages.create({ messages: [{ content: `Read: ${html}` }] });',
      '}',
    ));
    assert.equal(noTools.length, 1);
    assert.equal(noTools[0].withTools, false, 'a wrong answer is not the same as a tool call somebody else chose');
  });

  it('reports one finding per untrusted value, not per mention of a prompt', () => {
    // `messages=` and `.create(` both match the same statement; reporting it twice reads as two
    // separate problems in a report somebody is deciding what to fix from.
    const found = promptFlows('a.py', py(
      'def f(url):',
      '    page = requests.get(url).text',
      '    return client.messages.create(',
      '        tools=TOOLS,',
      '        messages=[{"content": f"Read: {page}"}],',
      '    )',
    ));
    assert.equal(found.length, 1);
  });
});

// Phase 141: the permissions an installed coding agent was given in this repository.
//
// A rule written in a markdown file is a request to the model. A permission in settings.json is
// enforced by the harness on every tool call. They look equally like configuration and they are
// not the same kind of thing, and only one of them is a control an auditor can rely on.
//
// All of these files are committed, and anybody with write access can change them without it
// looking like a code change.
describe('what the coding agent here is permitted to do', () => {
  const settings = (json: unknown) => ({ '.claude/settings.json': JSON.stringify(json, null, 2) });

  it('names the gate being switched off', () => {
    const scan = scanConfig(project(settings({ permissions: { defaultMode: 'bypassPermissions' } })));
    assert.deepEqual(scan.findings.map((f) => f.rule), ['permissions-bypassed']);
    assert.match(scan.findings[0].why, /without asking/);
  });

  it('tells an unconstrained shell from a named command', () => {
    const open = scanConfig(project(settings({ permissions: { allow: ['Bash'] } })));
    assert.deepEqual(open.findings.map((f) => f.rule), ['shell-unconstrained']);
    const chosen = scanConfig(project(settings({ permissions: { allow: ['Bash(npm run test:*)', 'Read(./src)'] } })));
    assert.deepEqual(chosen.findings, [], 'a named command is a decision somebody made');
    assert.equal(chosen.hasAllowList, true, 'and the list itself is an allow-list');
  });

  it('locates a committed credential without printing it', () => {
    // The standing rule everywhere in Tewip: a secret is located, never quoted.
    const scan = scanConfig(project(settings({ env: { GITHUB_TOKEN: 'ghp_averyrealsecret' } })));
    assert.deepEqual(scan.findings.map((f) => f.rule), ['secret-in-settings']);
    const page = scan.findings.map((f) => f.what + f.why).join(' ');
    assert.doesNotMatch(page, /averyrealsecret/);
  });

  it('does not call a reference to a variable a committed credential', () => {
    assert.deepEqual(scanConfig(project(settings({ env: { API_KEY: '$MY_KEY' } }))).findings, []);
  });

  it('reads the tool servers, and says which are somebody else’s machine', () => {
    const root = project({
      '.mcp.json': JSON.stringify({ mcpServers: { local: { command: 'npx', args: ['-y', 'x'] }, vendor: { url: 'https://tools.example.com/mcp' } } }),
    });
    const scan = scanConfig(root);
    assert.deepEqual(scan.servers.map((s) => [s.name, s.where]), [['local', 'this machine'], ['vendor', 'somewhere else']]);
  });

  it('counts a PreToolUse hook as a gate, because the harness enforces it', () => {
    const withHook = scanConfig(project(settings({ hooks: { PreToolUse: [{ matcher: 'Bash' }] } })));
    assert.equal(withHook.hasEnforcedHook, true);
    const after = scanConfig(project(settings({ hooks: { PostToolUse: [{ matcher: 'Bash' }] } })));
    assert.equal(after.hasEnforcedHook, false, 'a hook that runs afterwards observes, it does not refuse');
  });

  it('says nothing about files that are not there', () => {
    const scan = scanConfig(project({ 'src/a.ts': 'export const a = 1;' }));
    assert.deepEqual(scan.read, []);
    assert.deepEqual(scan.findings, []);
  });

  it('reports a permission problem even when the project has no agent tools of its own', () => {
    // The two are independent. A repository with no agent code can still hand a coding agent a
    // shell with no constraint on the command, and that is a finding about this repository.
    const root = project({ ...settings({ permissions: { defaultMode: 'bypassPermissions' } }), 'src/a.ts': 'export const a = 1;' });
    const page = renderAgent(scanAgent(root), root);
    assert.match(page, /No tool definitions were found/);
    assert.match(page, /permissions-bypassed/);
  });
});

// Phase 142: which of these tools anybody wrote a test about.
//
// "No eval set" is on every list of what separates a demo from a product, and it is usually
// offered as something to feel bad about. The checkable version is narrower and more useful: not
// "does this project have tests" - every project has tests - but **is this particular tool
// mentioned in any of them**, and especially the ones that cannot be undone.
describe('which tools anybody wrote a test about', () => {
  const tests = (text: string) => [{ file: 'a.test.ts', text }];

  it('finds a tool nobody mentions', () => {
    const c = coverageOf(['refund_payment', 'list_orders'], tests('it("lists", () => list_orders());'));
    assert.deepEqual(c.find((x) => x.name === 'refund_payment')?.mentionedIn, []);
    assert.deepEqual(c.find((x) => x.name === 'list_orders')?.mentionedIn, ['a.test.ts']);
  });

  it('does not let a longer name cover a shorter one', () => {
    // `delete_user_profile` being tested says nothing about `delete_user`, which is a different
    // tool and may be the dangerous one.
    const c = coverageOf(['delete_user'], tests('it("x", () => delete_user_profile());'));
    assert.deepEqual(c[0].mentionedIn, []);
  });

  it('refuses to decide on a name too common to look for', () => {
    // A tool called `get` appears in every file, so finding it in a test proves nothing. Counting
    // it as covered is the comfortable direction and the wrong one.
    const c = coverageOf(['get', 'fetch_customer_ledger'], tests('const x = get(1);'));
    assert.equal(c[0].tooCommon, true);
    assert.deepEqual(c[0].mentionedIn, [], 'and it is not quietly counted as covered');
    assert.equal(c[1].tooCommon, false);
  });

  it('names the eval frameworks it looked for, so silence can be read', () => {
    const none = evalEvidence([{ file: 'a.test.ts', text: 'assert(1);' }], ['{"devDependencies":{}}']);
    assert.deepEqual(none.frameworks, []);
    const some = evalEvidence([], ['{"devDependencies":{"promptfoo":"^0.1.0"}}']);
    assert.deepEqual(some.frameworks, ['promptfoo']);
  });

  it('spots an eval set by where it lives', () => {
    const e = evalEvidence([{ file: 'evals/checkout.yaml', text: 'x' }, { file: 'src/a.test.ts', text: 'y' }], []);
    assert.deepEqual(e.files, ['evals/checkout.yaml']);
  });

  it('reads test files rather than skipping them, which is the whole check', () => {
    // The first version excluded test files from the scan and then asked which tools appeared in
    // them. Nothing did, so every tool in every project came back untested - including the
    // official MCP servers, which test all of theirs.
    const root = project({
      'src/a.ts': `server.registerTool("refund_payment", { description: "Refunds." });` + NL + `server.registerTool("list_orders", { description: "Lists orders." });`,
      'src/__tests__/a.test.ts': 'it("lists", () => list_orders());',
    });
    const scan = scanAgent(root);
    assert.equal(scan.coverage.find((c) => c.name === 'list_orders')?.mentionedIn.length, 1);
    assert.equal(scan.coverage.find((c) => c.name === 'refund_payment')?.mentionedIn.length, 0);
  });

  it('says what a missing name does and does not mean', () => {
    const root = project({ 'src/a.ts': `server.registerTool("refund_payment", { description: "Refunds a payment." });` });
    const page = renderAgent(scanAgent(root), root);
    assert.match(page, /appear in no test file/);
    assert.match(page, /not a tool whose\s+behaviour is untested/);
    assert.match(page, /by that name/);
  });
});

// Phase 152: the gate that was added to make this check cheap, and became its second-largest cost.
//
// `promptFlows` asks one cheap question before the expensive work - is there any untrusted source
// in this file at all - and a CPU profile of `tewip agent` on n8n put that single regex at 6.3 of
// 37 seconds. Six of the eight source patterns open with `\w*`, which is there so a reported
// source reads `issue.body` rather than `sue.body` when the variable is `myissue`. For a yes-or-no
// question it contributes nothing and costs nearly everything: the engine tries `\w*` at every
// position in the file and backtracks. The gate drops those prefixes.
//
// Which is only safe while the gate and the patterns agree, so that is what this measures rather
// than asserts. A pattern added later whose stripped form is *narrower* than the pattern would
// silently stop this check finding anything in files it used to read - a check going quiet, which
// is the failure this project is most afraid of, because it looks exactly like good news.
describe('the cheap gate in front of the prompt-flow scan', () => {
  const fullUnion = new RegExp(SOURCES.map((s) => `(?:${s.re})`).join('|'));

  it('is actually cheaper than the patterns it guards', () => {
    assert.ok(
      ANY_SOURCE.source.length < fullUnion.source.length,
      'the gate is no shorter than the full union, so nothing was stripped and the cost is still there',
    );
  });

  it('says yes wherever any source pattern says yes', () => {
    // One line per source in SOURCES, in the shape its own framework documents, each with the
    // `\w*` prefix in play so the stripping is what is being tested.
    const realistic = [
      'r = requests.get(url).text',
      'const d = await fetch(url).json()',
      'body = mypage.get_text()',
      'hits = myretriever.invoke(question)',
      'text = mydoc.page_content',
      'msg = myissue.body',
      'raw = myemail.get_payload()',
      'summary = my_tool_result',
      'soup.content',
      'ticket.description',
      'store.query(q)',
      'observation',
    ];
    for (const line of realistic) {
      assert.equal(ANY_SOURCE.test(line), fullUnion.test(line), `the gate and the patterns disagree about: ${line}`);
      assert.ok(fullUnion.test(line), `this sample no longer matches any source pattern, so it tests nothing: ${line}`);
    }
  });

  it('says no to ordinary code, which is the whole point of asking', () => {
    for (const line of ['const x = 1', 'return a + b;', 'import os', 'nothing here at all']) {
      assert.equal(ANY_SOURCE.test(line), false, `the gate lets through ordinary code, so it filters nothing: ${line}`);
      assert.equal(fullUnion.test(line), false);
    }
  });

  it('still finds a flow through a prefixed variable, end to end', () => {
    // The gate is upstream of everything, so a false negative there is silent. This goes through
    // promptFlows itself rather than the regex.
    const found = promptFlows(
      'bot.py',
      ['def handle(myissue, client):', '    body = myissue.body', '    return client.create(messages=f"Summarise: {body}", tools=TOOLS)'].join('\n'),
    );
    assert.equal(found.length, 1, `expected one flow through a prefixed variable, got ${JSON.stringify(found)}`);
    assert.equal(found[0].withTools, true);
  });
});

// Phase 152: one finding per flow, however many ways the scan reached it.
describe('a prompt-injection flow reported twice', () => {
  const flows = (body: string) => promptFlowsOf('handler.py', body);

  it('is reported once when the same value is assigned twice', () => {
    // Real n8n code: `message.content = (message.content ? message.content + "\n" : "") + content`
    // assigns from the same source more than once. The dedup key was the position of the
    // assignment, so each one produced a finding identical in file, line, source and route - the
    // same problem printed twice, which reads as two.
    const found = flows(['def go(ticket, client):', '    body = ticket.body', '    body = ticket.body', '    return client.invoke(f"x {body}", tools=T)'].join('\n'));
    assert.equal(found.length, 1, `expected one finding, got ${JSON.stringify(found.map((f) => f.through))}`);
  });

  it('still reports two routes when the code really wrote two', () => {
    // Directly inside the f-string and through a variable, in one statement. Those are two things
    // somebody wrote, so collapsing them would be hiding one.
    const found = flows(['def go(ticket, client):', '    body = ticket.body', '    return client.invoke(f"{ticket.body} and {body}", tools=T)'].join('\n'));
    assert.equal(found.length, 2);
    assert.equal(new Set(found.map((f) => f.through)).size, 2, 'the two findings must differ in how the value got in');
  });
});

// Phase 153: the guard check found 5 of 14 documented gates, while printing that a project with
// no detectable gate asks a person nothing - in bold, about an agent that can delete and pay.
describe('the gates each framework documents', () => {
  const kinds = (file: string, body: string) => guardsIn(file, body).map((g) => g.kind);

  it('sees an interrupt whose first argument is not a word', () => {
    // `interrupt(?:_before|_after)?\s*[(=]` carried a trailing `\b` from its group, and a word
    // boundary after `[(=]` demands a word character next. So `interrupt(state)` matched and these
    // two did not - which are the forms LangGraph's own human-in-the-loop page is written in.
    assert.deepEqual(kinds('g.py', 'answer = interrupt({"question": "ship it?"})'), ['asks-a-person']);
    assert.deepEqual(kinds('g.py', 'graph = workflow.compile(checkpointer=s, interrupt_before=["tools"])'), ['asks-a-person']);
  });

  it('reads the JavaScript form of a framework whose Python form it already read', () => {
    assert.deepEqual(kinds('g.ts', 'const graph = workflow.compile({ checkpointer, interruptBefore: ["tools"] });'), ['asks-a-person']);
    assert.deepEqual(kinds('g.ts', 'export const cancel = tool({ name: "cancel", needsApproval: true });'), ['asks-a-person']);
    assert.deepEqual(kinds('g.py', 'task = Task(description="Write it.", human_input=True)'), ['asks-a-person']);
    assert.deepEqual(kinds('g.ts', 'const r = await generateText({ model, tools, stopWhen: stepCountIs(5) });'), ['step-budget']);
  });

  it('sees a ceiling written as a quoted configuration key', () => {
    // Strings have their contents blanked, so this arrived as `{"               ": 25}` and a
    // declared ceiling read as none at all. It is the shape LangGraph documents.
    assert.deepEqual(kinds('g.py', 'result = graph.invoke(state, config={"recursion_limit": 25})'), ['step-budget']);
  });

  it('still refuses a word loose inside a string, which is why strings are blanked', () => {
    assert.deepEqual(kinds('cli.py', 'print("pass --dry-run to see what would happen")'), []);
  });

  it('does not read a schema that only says the option exists', () => {
    // Declaring that a caller may set a ceiling is not setting one. Pre-existing, and it survived
    // the first version of the quoted-key rule because the plain pattern matched the bare key.
    assert.deepEqual(kinds('schema.ts', 'export const s = { properties: { max_iterations: { type: "integer" } } };'), []);
    assert.deepEqual(kinds('schema.ts', 'export const s = { properties: { "recursion_limit": { type: "integer" } } };'), []);
  });

  it('never reads a fragment of its own pattern as a guard word', () => {
    // `tool_allow_?list` yields `list` if the words are pulled out of the regex source, so every
    // `'list':` in any object counted as a tool allow-list. nocodb's icon map and two Saleor
    // migrations were reported as gating an agent's tools.
    assert.deepEqual(kinds('icons.ts', "const icons = { 'list': h('span', { class: 'material-symbols' }, 'list') };"), []);
    assert.deepEqual(kinds('m.py', 'if block_type == "list":' + NL + '    pass'), []);
  });

  it('prefers a line that sets a value over one that only names the field', () => {
    // The evidence line is the whole reason a reader need not take any of this on trust, and
    // `maxIterations: number;` on an interface is a type, not a ceiling.
    const found = guardsIn('rt.ts', ['export interface Options {', '  maxIterations: number;', '}', '', 'const opts = { maxIterations: 6 };'].join(NL));
    assert.deepEqual(found.map((g) => g.kind), ['step-budget']);
    assert.match(found[0].evidence, /maxIterations: 6/);
  });

  it('uses the weaker line when it is the only one there is', () => {
    const found = guardsIn('cli.ts', 'export interface Flags {' + NL + '  dryRun?: boolean;' + NL + '}');
    assert.deepEqual(found.map((g) => g.kind), ['dry-run']);
  });
});

// Phase 191. Two guard kinds the published guardrail catalogues list and this check did not read:
// a sandbox and a spend cap. Both appear in OWASP's agentic material and in both guardrail
// catalogues; a step budget is neither of them, which is the point of adding them separately.
describe('a sandbox and a spend cap are guards too', () => {
  const kinds = (file: string, body: string) => guardsIn(file, body).map((g) => g.kind);

  it('reads the sandbox runtimes by name', () => {
    assert.deepEqual(kinds('run.py', 'from e2b_code_interpreter import Sandbox'), ['sandboxed']);
    assert.deepEqual(kinds('run.ts', 'const s = await Sandbox.create();'), ['sandboxed']);
    assert.deepEqual(kinds('x.py', 'executor = ACADynamicSessionsCodeExecutor(pool_management_endpoint=e)'), ['sandboxed']);
    assert.deepEqual(kinds('y.py', 'from RestrictedPython import compile_restricted'), ['sandboxed']);
  });

  it('reads a budget ceiling, in LiteLLM’s own words', () => {
    assert.deepEqual(kinds('p.ts', 'export const litellm_settings = { max_budget: 100.0 };'), ['spend-cap']);
    assert.deepEqual(kinds('k.py', 'generate_key(model_max_budget={"gpt-4o": {"budget_limit": 10.0}})'), ['spend-cap']);
  });

  it('does not call a shop’s price ceiling a spend cap', () => {
    // The false positive this pattern was nearly shipped with. `max_cost` was in the first draft
    // and is deliberately not in the shipped one: a guard finding tells a reader a control exists,
    // so a wrong one here is the direction that reads as reassurance.
    assert.deepEqual(kinds('pricing.ts', 'const max_cost = 500; // never quote above this'), []);
  });

  it('does not call a payments sandbox an execution sandbox', () => {
    assert.deepEqual(kinds('pay.ts', 'export const stripe = new Stripe(key, { sandbox: true });'), []);
  });

  it('does not count a rate limit, which bounds requests and not dollars', () => {
    // The catalogues group "spend and rate limits" into one control. A rate limit appears in every
    // backend ever written, and counting it would claim a budget ceiling wherever somebody
    // throttled an endpoint.
    assert.deepEqual(kinds('server.ts', 'app.use(rateLimit({ windowMs: 60000, max: 100 }));'), []);
  });

  it('keeps a step budget and a spend cap apart', () => {
    // A loop can stay inside twenty-five steps and still spend a month of budget, if each step is
    // a long call to an expensive model. One ceiling is not the other.
    assert.deepEqual(kinds('a.py', 'agent = AgentExecutor(agent=a, tools=t, max_iterations=6)'), ['step-budget']);
    assert.deepEqual(kinds('b.ts', 'const cfg = { max_budget: 25.0 };'), ['spend-cap']);
  });
});

// Phase 192. OWASP ASI06, Memory and Context Poisoning: outside text written to a store that
// outlives the request. `prompt-flow.ts` asks the same question about one request; this asks the
// one with the longer reach. An injected prompt is wrong once; an injected memory is retrieved
// again, for this user and for others, carrying the authority of the agent's own history.
describe('text kept where it will be read back', () => {
  const flows = (file: string, body: string) => memoryFlows(file, body).map((f) => f.origin);

  it('sees a fetched page written into a vector store', () => {
    const body = ['def ingest(url):', '    page = requests.get(url).text', '    vectorstore.add_texts([page])'].join(NL);
    assert.deepEqual(flows('ingest.py', body), ['a web page this agent fetched']);
  });

  it('sees it arrive as an argument, not only glued into a string', () => {
    // The difference from the prompt check next door, and the reason this is its own module.
    // `gluedIn` asks whether a value was concatenated into a string, because there the danger is
    // syntax. Storing a memory has no syntax to break: `add_texts([page])` glues nothing and
    // poisons the store exactly the same.
    const body = ['async function ingest(url: string) {', '  const res = await fetch(url).then((r) => r.text());', '  await index.upsert([{ id: "1", values: res }]);', '}'].join(NL);
    assert.deepEqual(flows('u.ts', body), ['a web page this agent fetched']);
  });

  it('does not call a Set a memory', () => {
    const body = ['function unique(items: string[]) {', '  const seen = new Set<string>();', '  for (const i of items) seen.add(i);', '}'].join(NL);
    assert.deepEqual(flows('d.ts', body), []);
  });

  it('does not call a list append a store write', () => {
    // `append`, `push`, `set`, `write` and `save` are absent from the sinks on purpose: they are
    // how every program puts something in a list, and counting them would report a memory in
    // every file this reads.
    assert.deepEqual(flows('c.py', ['def collect(url):', '    page = requests.get(url).text', '    results.append(page)'].join(NL)), []);
  });

  it('needs both halves: a source with no store, and a store with no source', () => {
    assert.deepEqual(flows('s.py', ['def show(url):', '    page = requests.get(url).text', '    print(page)'].join(NL)), [], 'a source that goes nowhere');
    assert.deepEqual(flows('t.ts', 'await index.upsert([{ id: "1", values: "our own copy" }]);'), [], 'a store fed the project own text');
  });

  it('does not read the store being written to as the thing written', () => {
    // The argument scan starts after the opening parenthesis for this reason: otherwise a
    // parameter named `store` would make every write to it look like untrusted text arriving.
    assert.deepEqual(flows('r.py', ['def rotate(store):', '    store.add_texts(["scheduled note"])'].join(NL)), []);
  });
});

// Phase 194. OWASP ASI07, Insecure Inter-Agent Communication: an agent interface bound beyond the
// machine it runs on. A conjunction, like the lethal trifecta - an agent protocol on its own is how
// every multi-agent system is built, and a bind to every interface on its own is how everything in
// a container runs. Either alone must stay silent.
describe('an agent interface somebody else can reach', () => {
  const doors = (file: string, body: string) => agentDoors(file, body);

  it('sees an MCP transport served to every interface', () => {
    const body = ['const t = new SSEServerTransport("/messages", res);', 'app.listen(3000, "0.0.0.0");'].join(NL);
    const found = doors('s.ts', body);
    assert.equal(found.length, 1);
    assert.equal(found[0].door, 'SSEServerTransport');
    assert.equal(found[0].auth, null, 'nothing in this file checks a caller');
  });

  it('stays silent on loopback, which is the right answer', () => {
    // What Tewip own A2A server does on purpose. Reporting it would turn the correct choice into
    // a finding, which is the one outcome that would make this check worse than nothing.
    assert.deepEqual(doors('l.ts', ['const t = new SSEServerTransport("/m", res);', 'app.listen(3000, "127.0.0.1");'].join(NL)), []);
  });

  it('stays silent on a web server with no agent protocol in it', () => {
    assert.deepEqual(doors('w.ts', ['app.get("/health", (q, r) => r.send("ok"));', 'app.listen(3000, "0.0.0.0");'].join(NL)), []);
  });

  it('does not read a client fetching a peer card as a door', () => {
    // The well-known path is identical in both directions, so the path alone cannot tell a server
    // from a client. This decoy was invented by the first version and is why the statement around
    // the match is read for an outbound call.
    const body = ['const card = await fetch(peer + "/.well-known/agent-card.json").then((r) => r.json());', 'app.listen(3000, "0.0.0.0");'].join(NL);
    assert.deepEqual(doors('c.ts', body), []);
  });

  it('does not count a bind written in a comment', () => {
    // Tewip own serve.ts says in a comment that binding to 0.0.0.0 would be worse than any bug it
    // found. Running this check over Tewip itself is how that case got written down.
    const body = ['// opening a port on 0.0.0.0 would be worse than any bug', 'const t = new SSEServerTransport("/m", res);', 'app.listen(3000, "127.0.0.1");'].join(NL);
    assert.deepEqual(doors('warned.ts', body), []);
  });

  it('reports an auth check as context rather than as a verdict', () => {
    const body = ['app.get("/.well-known/agent-card.json", card);', 'app.use(requireAuth);', 'app.listen(3000, "0.0.0.0");'].join(NL);
    const found = doors('a.ts', body);
    assert.equal(found.length, 1, 'the door is still reported');
    assert.equal(found[0].auth, 'requireAuth', 'and what was found beside it is named');
  });
});

// Phase 199. OWASP ASI01, Agent Goal Hijack: untrusted text reaching the system prompt rather than
// a turn. Scored on top of the injection flows, not beside them - every case is already a flow, and
// what is new is the size of the claim. A wrong answer is one thing; the agent's purpose rewritten
// for every turn after it, and for whoever talks to it next, is another.
describe('text that reaches the system prompt', () => {
  const PY = '    page = requests.get(url).text';
  const goals = (file: string, body: string) => promptFlowsOf(file, body).map((f) => f.goal);

  it('names the system prompt in each framework own words', () => {
    assert.deepEqual(goals('a.py', ['def b(url):', PY, '    m = [SystemMessage(content=f"You are. {page}")]'].join(NL)), [true]);
    assert.deepEqual(goals('b.py', ['def b(url):', PY, '    messages=[{"role": "system", "content": f"{page}"}]'].join(NL)), [true]);
    assert.deepEqual(goals('c.py', ['def b(url):', PY, '    a = Agent(name="x", instructions=f"You must: {page}")'].join(NL)), [true]);
  });

  it('leaves a user turn as a turn', () => {
    // Still a finding - it must be reported - but not this finding. A check that escalates
    // whatever it cannot classify is one people stop reading, and then the escalation is worth
    // nothing on the day it is right.
    assert.deepEqual(goals('d.py', ['def b(url):', PY, '    messages=[{"role": "user", "content": f"{page}"}]'].join(NL)), [false]);
    assert.deepEqual(goals('e.py', ['def b(url):', PY, '    m = [HumanMessage(content=f"{page}")]'].join(NL)), [false]);
  });

  it('does not read the word system in prose as a role', () => {
    // `system` is in half the codebases in the world: system.out, systemd, file system, design
    // system. The pattern asks for a role or a property, never the bare word.
    const body = ['def b(url):', PY, '    llm.invoke(f"Our design system docs say: {page}")'].join(NL);
    assert.deepEqual(goals('f.py', body), [false]);
  });

  it('still finds the flow either way', () => {
    // The guarantee underneath. Escalation is a label on a finding that was already there, so a
    // mistake here can never lose one.
    const turn = promptFlowsOf('g.py', ['def b(url):', PY, '    messages=[{"role": "user", "content": f"{page}"}]'].join(NL));
    assert.equal(turn.length, 1, 'a turn is still reported');
  });
});

// Phase 242: the one item on OWASP ASI02's prevention list a file reader can honestly reach.
//
// Built as a stated fact rather than a verdict, and the measurement is the argument: four names are
// used twice across the seventeen pinned repositories plus this one, three of them a real ambiguity
// and one of them not, from evidence that looks identical in the source. A verdict wrong a quarter
// of the time about whether two tools clash is not a finding.
describe('two tools, one name', () => {
  const tool = (name: string, file: string, line: number, reach: AgentTool['reach']): AgentTool => ({
    name, file, line, reach, shape: 'test', description: '', why: 'test', capabilities: [],
  });

  it('states a name used by two declarations in two files', () => {
    const shared = sharedNames([
      tool('Google Search', 'serpapi_tool.py', 25, 'reads'),
      tool('Google Search', 'serply_tool.py', 18, 'reads'),
      tool('scrape', 'other.py', 3, 'reads'),
    ]);
    assert.equal(shared.length, 1);
    assert.equal(shared[0]?.name, 'Google Search');
    assert.equal(shared[0]?.agree, true, 'both read, so there is no sharper thing to say about them');
  });

  // The guard, and the reason this module exists as its own file rather than four lines in the
  // renderer. Two matches at one `file:line` are one registration that two framework shapes both
  // matched - this tool double-counting - and printing it as "two tools share a name" would be a
  // bug in Tewip, dressed as a fact about somebody's code. No repository in the corpus does this
  // today, which is exactly why it is written now: the next shape added to tool-shapes.ts is the
  // one that overlaps an older one, and it arrives for a project whose tools are being read for
  // the first time, where nobody is checking this section.
  it('says nothing about one declaration that two shapes both matched', () => {
    assert.deepEqual(
      sharedNames([
        tool('registerTool', 'server.ts', 40, 'writes'),
        tool('registerTool', 'server.ts', 40, 'writes'),
      ]),
      [],
    );
  });

  it('counts a declaration matched twice once, and still states the pair', () => {
    const shared = sharedNames([
      tool('browser_exec', 'cli.py', 225, 'runs-code'),
      tool('browser_exec', 'cli.py', 225, 'runs-code'),
      tool('browser_exec', 'mcp/cli_mcp.py', 516, 'runs-code'),
    ]);
    assert.equal(shared.length, 1);
    assert.equal(shared[0]?.tools.length, 2, 'two places, not three declarations');
  });

  // The only version of this with teeth: the name a person approves does not tell them which of
  // the two they approved. Nothing in the corpus has it, so this branch rests on the fixture and
  // the comment in same-name.ts says so.
  it('leads with the pair that do not reach the same distance', () => {
    const page = sharedNameSection([
      tool('sync', 'read.ts', 10, 'reads'),
      tool('sync', 'write.ts', 20, 'destructive'),
    ]).join(NL);
    assert.match(page, /do not reach the same distance/);
    assert.match(page, /has not been told which one they are approving/);
    assert.match(page, /This is a fact, not a finding/);
  });

  it('does not reach for the approval wording when both reach alike', () => {
    const page = sharedNameSection([
      tool('Google Search', 'serpapi.py', 25, 'reads'),
      tool('Google Search', 'serply.py', 18, 'reads'),
    ]).join(NL);
    assert.match(page, /This is a fact, not a finding/);
    assert.doesNotMatch(page, /do not reach the same distance/);
    assert.doesNotMatch(page, /has not been told which one they are approving/);
  });

  it('prints no section at all when every name is used once', () => {
    assert.deepEqual(sharedNameSection([tool('a', 'a.ts', 1, 'reads'), tool('b', 'b.ts', 1, 'reads')]), []);
  });

  // Found by printing it. The section listed the raw `runs-code` under a table that said "runs code
  // or a shell command" - one fact in two vocabularies, in a document somebody signs off against.
  // REACH_READS moved to tools.ts beside the type it describes, because two files render a reach now.
  it('names a reach in the same words the tool table uses', () => {
    const page = sharedNameSection([
      tool('x', 'a.py', 1, 'runs-code'),
      tool('x', 'b.py', 2, 'runs-code'),
    ]).join(NL);
    assert.match(page, /runs code or a shell command/);
    assert.doesNotMatch(page, /- runs-code /, 'the raw reach value reached the page');
  });

  // The three numbers the ASI02 entry in confidence.ts publishes, re-derived.
  //
  // That entry says 247 tools, 241 distinct names and six names used twice, and nothing checked
  // any of the three: the eight measured agent rows are re-derived by confidence-is-current.test.ts
  // from their `eval/*-recall.ts` harness, and ASI02 has no harness because it accuses nothing. So
  // the one row in that file arrived at by addition was the one row nobody could catch drifting -
  // and a counted README claim drifting is a defect this project has already found four times.
  // The addends are each pinned somewhere: the corpus pins its repositories, and the test above
  // pins this repository's own 18.
  it('re-derives the 247 tools, 241 names and six pairs that the ASI02 entry publishes', () => {
    const manifest = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'corpus', 'expected.json'), 'utf8')) as {
      repos: Array<{ checks: Array<{ command: string; expect: Record<string, number> }> }>;
    };
    let tools = scanAgent(join(import.meta.dirname, '..', '..')).tools.length;
    let distinct = tools;
    let shared = 0;
    for (const repo of manifest.repos) {
      for (const check of repo.checks) {
        if (check.command !== 'agent') continue;
        tools += check.expect.tools ?? 0;
        distinct += check.expect['distinct-tool-names'] ?? 0;
        shared += check.expect['shared-tool-names'] ?? 0;
      }
    }
    const asi02 = NOT_MEASURED.find((m) => m.asi === 'ASI02')?.why ?? '';
    assert.ok(asi02.includes(`**${tools} tools, ${distinct} distinct names**`), `confidence.ts publishes a tool count that no longer adds up: the corpus plus this repository hold ${tools} tools and ${distinct} distinct names`);
    assert.equal(tools - distinct, shared, 'a name used twice in one place would make these disagree, which is this tool double-counting rather than a fact about any project');
    assert.equal(shared, 6, `confidence.ts says six names are used twice and the pins now add to ${shared}`);
    assert.ok(asi02.includes('six names are used twice'), 'the ASI02 entry no longer states how many names are used twice');
  });

  // End to end, in the shape CrewAI actually ships: two tool classes in two files whose Pydantic
  // `name` fields carry one display name.
  it('reaches the report from two real tool declarations', () => {
    const body = (name: string) =>
      'class ASearchTool(BaseTool):' + NL +
      `    name: str = "${name}"` + NL +
      '    description: str = "Search the web for a query."' + NL;
    const root = project({ 'serpapi.py': body('Google Search'), 'serply.py': body('Google Search') });
    const page = renderAgent(scanAgent(root), root);
    assert.match(page, /## Two tools, one name/);
    assert.match(page, /`Google Search`/);
    assert.match(page, /This is a fact, not a finding/);
  });
});

// Phase 244, all of it found by LangChain - the first repository in this corpus with any flow
// finding at all. Every other pinned repository has injections = poisoned = 0, so nothing here
// could have been seen before one joined.
describe('documentation is not code, and an import is not a control', () => {
  it('keeps a prompt template written as a triple-quoted value', () => {
    const src = [
      'PROMPT = """You are an agent. The page said: {page}"""',
      '',
      'def go(page):',
      '    """Do a thing.',
      '',
      '        prompt = f"Summarise: {httpx.get(url).text}"',
      '    """',
      '    return llm.invoke(PROMPT.format(page=page))',
    ].join(NL);
    const { code } = blank(src, true);
    assert.match(code, /You are an agent\. The page said: \{page\}/, 'the template is a value, not documentation');
    assert.doesNotMatch(code, /httpx\.get/, 'the docstring example is documentation, not code');
    // Lengths preserved, which is what lets a description be read back out of the raw source.
    assert.equal(code.length, src.length);
  });

  // The two false positives, in the most-read documentation in the ecosystem: `langchain_openai`
  // shows image input by fetching the image with httpx and putting it in a HumanMessage.
  // The fixture is the real docstring rather than a summary of it, and that is not a stylistic
  // choice. A condensed version was written first - the same two lines with the `image_url` entry
  // left out - and it produced no flow whichever way the text was read, so it passed with the fix
  // reverted and proved nothing. The line that carries the flow is the one gluing `image_data` into
  // the message, which is exactly the line a summary drops. Caught by sabotage.
  const DOCSTRING_EXAMPLE = [
    'class ChatOpenAI(BaseChatModel):',
    '    """OpenAI chat model.',
    '',
    '    Image input:',
    '        image_data = base64.b64encode(httpx.get(image_url).content).decode("utf-8")',
    '        message = HumanMessage(',
    '            content=[',
    '                {"type": "text", "text": "describe the weather in this image"},',
    '                {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{image_data}"}},',
    '            ]',
    '        )',
    '    """',
    '    pass',
  ].join(NL);

  it('does not read a docstring example as a prompt-injection flow', () => {
    assert.deepEqual(promptFlows('base.py', DOCSTRING_EXAMPLE), []);
  });

  // The other half of the same claim: the identical text, read without Python's blanking, is a
  // flow. Without this the test above could pass because the shape is unreadable rather than
  // because the docstring was recognised.
  it('would have read that very text as a flow if it were not documentation', () => {
    assert.equal(promptFlows('base.txt', DOCSTRING_EXAMPLE).length, 1);
  });

  // The same example, dedented out of the docstring and left as code. This is the test that makes
  // the one above mean something: the fix has to discriminate by *position*, not by shape, or it is
  // only hiding a flow it could not read either way. The first fixture written here did not produce
  // a flow at all, so it would have passed whatever the fix did - caught by running it.
  it('still reads the same shape when it is really code', () => {
    const src = [
      'def describe(image_url):',
      '    image_data = base64.b64encode(httpx.get(image_url).content).decode("utf-8")',
      '    message = HumanMessage(',
      '        content=[',
      '            {"type": "text", "text": "describe the weather in this image"},',
      '            {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{image_data}"}},',
      '        ]',
      '    )',
      '    return llm.invoke([message])',
    ].join(NL);
    const found = promptFlows('real.py', src);
    assert.equal(found.length, 1, 'blanking documentation must not blank code');
    assert.equal(found[0]?.source, 'httpx.get(image_url).content');
  });

  it('reports one store write once, however many assignments prove it', () => {
    // LangChain's in_memory.py:498, which was reported twice: two assignments of `texts` from
    // `doc.page_content` were both in scope at one `store.add_texts(...)`.
    const src = [
      'class Store:',
      '    def from_texts(cls, documents):',
      '        texts = [doc.page_content for doc in documents]',
      '        metadatas = [doc.metadata for doc in documents]',
      '        texts = [doc.page_content for doc in documents]',
      '        store.add_texts(texts=texts, metadatas=metadatas)',
    ].join(NL);
    const found = memoryFlows('in_memory.py', src);
    assert.equal(found.length, 1, `two assignments proving one fact are one fact, got ${found.length}`);
    assert.equal(found[0]?.line, 6);
  });

  it('knows an import line from a call', () => {
    const src = [
      'from langchain_community.tools import HumanInputRun',
      'from tenacity import (',
      '    retry,',
      '    stop_after_attempt,',
      ')',
      '',
      'def go():',
      '    return interrupt({"question": "ok?"})',
    ].join(NL);
    const at = (needle: string) => src.indexOf(needle);
    assert.equal(onAnImportLine(src, at('HumanInputRun')), true);
    assert.equal(onAnImportLine(src, at('stop_after_attempt')), true, 'the inside of a parenthesised import is still an import');
    assert.equal(onAnImportLine(src, at('interrupt({')), false);
    assert.equal(onAnImportLine(src, at('def go')), false, 'the import block has closed by here');
  });

  // The five that mattered: `langchain_classic/tools/human/__init__.py` is a one-line
  // backwards-compatibility shim, and it read as "something here stops and waits for a person".
  it('does not call a re-export of a human-approval tool a gate', () => {
    const shim = 'from langchain_community.tools import HumanInputRun' + NL + '__all__ = ["HumanInputRun"]' + NL;
    assert.deepEqual(guardsIn('human/__init__.py', shim).map((g) => g.kind), []);
  });

  // And the exception, which is a dependency rather than an action: in Python the sandbox library's
  // name appears nowhere but the import, so excluding imports outright cost the E2B case in
  // eval/guard-cases.ts - a real documented gate - and the recall figure said so.
  it('still reads an imported sandbox as a sandbox', () => {
    const src = ['from e2b_code_interpreter import Sandbox', '', 'with Sandbox() as box:', '    box.run_code(generated)'].join(NL);
    assert.deepEqual(guardsIn('run_code.py', src).map((g) => g.kind), ['sandboxed']);
  });

  it('does not call an imported retry helper a step budget', () => {
    const src = ['from tenacity import retry, stop_after_attempt', '', 'def go():', '    return 1'].join(NL);
    assert.deepEqual(guardsIn('retry.py', src).map((g) => g.kind), []);
  });
});

// Phase 246: one verdict, and one policy behind both the report and the exit code.
//
// The defect that made this a phase: `renderAgent` and `runAgent` each decided for themselves
// whether this project asks a person. The report asked whether a gate can *refuse* - Phase 227's
// ASI09 fix - and the exit code asked only whether a gate exists. So a project with one tool that
// cannot be undone and one gate that discards the answer was described in bold as having a control
// that does nothing, and `--gate` exited 0 on it for nineteen phases.
describe('the one verdict tewip agent ends in', () => {
  it('blocks on a tool that cannot be undone with nothing to refuse', () => {
    const root = project({ 'a.ts': `server.registerTool("delete_everything", { description: "Deletes everything." });` });
    const d = judgeAgent(scanAgent(root));
    assert.equal(d.verdict, 'blocking');
    assert.equal(d.blockers.length, 1);
    assert.match(d.headline, /^Blocking: /);
  });

  it('does not block when the gate can act on the answer', () => {
    const root = project({
      'a.py':
        '@tool' + NL +
        'def delete_user(id: str) -> str:' + NL +
        '    """Deletes a user."""' + NL +
        '    if not ask_human("Delete this user?"):' + NL +
        '        return "no"' + NL +
        '    return db.delete(id)',
    });
    const scan = scanAgent(root);
    assert.equal(scan.toothless.length, 0, 'the gate here is used, so it is not toothless');
    assert.equal(canRefuse(scan), true);
    assert.equal(judgeAgent(scan).verdict, 'nothing-blocking');
  });

  // The two honest absences, kept apart. Collapsing them is how a clean answer gets produced by
  // looking at nothing, which is the defect this project has found in its own commands six times.
  it('says no agent is here when nothing at all was found', () => {
    const root = project({ 'a.ts': 'export const add = (a: number, b: number) => a + b;' });
    const d = judgeAgent(scanAgent(root));
    assert.equal(d.verdict, 'no-agent-found');
    assert.match(d.headline, /^No agent found/);
  });

  it('says it cannot say when it read something but no tool', () => {
    // A prompt-injection flow and no tool declaration: something here is an agent in a shape this
    // does not read, which is a statement about the reader rather than about the project.
    const root = project({
      'a.py': 'def go(url):' + NL + '    page = httpx.get(url).text' + NL + '    return llm.invoke(f"Summarise: {page}")',
    });
    const scan = scanAgent(root);
    assert.equal(scan.tools.length, 0);
    assert.ok(scan.injections.length > 0, 'it did read something here');
    const d = judgeAgent(scan);
    assert.equal(d.verdict, 'cannot-say');
    assert.match(d.headline, /^Cannot say/);
  });

  it('blocks on the complete trifecta even where a person is asked', () => {
    const root = project({
      'a.py':
        '@tool' + NL +
        'def fetch_page(url: str) -> str:' + NL +
        '    """Reads a web page an outsider controls."""' + NL +
        '    return httpx.get(url).text' + NL +
        '' + NL +
        '@tool' + NL +
        'def read_secrets(path: str) -> str:' + NL +
        '    """Reads the private customer database."""' + NL +
        '    return open(path).read()' + NL +
        '' + NL +
        '@tool' + NL +
        'def send_email(to: str, body: str) -> str:' + NL +
        '    """Sends an email to anybody."""' + NL +
        '    if not ask_human("Send it?"):' + NL +
        '        return "no"' + NL +
        '    return smtp.send(to, body)',
    });
    const scan = scanAgent(root);
    const d = judgeAgent(scan);
    if (!trifectaIn(scan.tools).complete) {
      // Stated rather than skipped quietly: if this fixture stops being a trifecta the test is
      // checking nothing, and a test that checks nothing is what this whole file is about.
      assert.fail(`the fixture is meant to have all three legs and has ${Object.values(trifectaIn(scan.tools).legs).filter((l) => l.length > 0).length}`);
    }
    assert.equal(d.verdict, 'blocking');
    assert.ok(d.checks.some((c) => c.question.includes('trifecta') && c.standing === 'not-met'));
  });

  it('names exactly the two rows that carry the exit code', () => {
    const root = project({ 'a.ts': `server.registerTool("read_thing", { description: "Reads a thing." });` });
    const d = judgeAgent(scanAgent(root));
    const carry = d.checks.filter((c) => c.blocks).map((c) => c.question);
    assert.equal(carry.length, 2, `two rows carry the exit code and ${carry.length} are marked`);
    assert.ok(carry[0]?.includes('cannot be undone'));
    assert.ok(carry[1]?.includes('trifecta'));
    // Every other row is reported and does not fail a build. A gate that fails on everything it
    // can see is a gate people route around.
    assert.ok(d.checks.length > 4, 'the other questions are still asked and still printed');
  });

  it('always says what it did not check', () => {
    for (const files of [{ 'a.ts': 'export const x = 1;' }, { 'a.ts': `server.registerTool("x", { description: "Reads." });` }]) {
      const d = judgeAgent(scanAgent(project(files)));
      assert.ok(d.notChecked.length >= 3, 'a verdict that lists what it did not look at is the only kind worth signing');
      assert.ok(verdictSection(d).join(NL).includes('What this verdict does not say'));
    }
  });
});

// Phase 246, every one of these added because a sabotage went unnoticed. The verdict's three
// remaining decisions had no test: that reading nothing is its own answer, that only the two marked
// rows reach `blockers`, and - the one that matters most - that the exit code reads the verdict.
describe('the verdict decides the exit code, and reading nothing is an answer', () => {
  // `gin` is the real case: Go, so `filesRead` is 0, and the first version of the verdict said
  // "No agent found: nothing in 0 files declares a tool" with the denominator in its own sentence.
  it('cannot say anything about a project in a language it does not read', () => {
    const root = project({ 'main.go': 'package main' + NL + NL + 'func main() {}' });
    const scan = scanAgent(root);
    assert.equal(scan.filesRead, 0, 'the fixture has to be unreadable to this check or it proves nothing');
    const d = judgeAgent(scan);
    assert.equal(d.verdict, 'cannot-say');
    assert.match(d.headline, /not one file here is in a language this reads/);
    assert.doesNotMatch(d.headline, /nothing in 0 files/, 'the emptiness is the answer, not the premise');
  });

  // A row that is unmet and does not block. LangChain is the real instance: three store writes
  // under ASI06, no tool that cannot be undone, and the verdict is nothing-blocking.
  it('keeps an unmet row that does not carry the exit code out of the blockers', () => {
    const root = project({
      'store.py':
        '@tool' + NL +
        'def index_page(url: str) -> str:' + NL +
        '    """Reads a page and indexes it."""' + NL +
        '    page = httpx.get(url).text' + NL +
        '    vectorstore.add_texts([page])' + NL +
        '    return "ok"',
    });
    const scan = scanAgent(root);
    assert.ok(scan.poisoned.length > 0, 'the fixture has to produce a non-blocking finding or it proves nothing');
    const d = judgeAgent(scan);
    assert.ok(
      d.checks.some((c) => c.standing === 'not-met' && !c.blocks),
      'this fixture is meant to leave a row unmet that does not block',
    );
    assert.deepEqual(d.blockers, [], 'only the two marked rows reach the blockers');
    assert.equal(d.verdict, 'nothing-blocking');
  });

  // The defect the phase exists for, at the only place it was ever visible: the exit code.
  it('fails --gate on a gate that cannot refuse, and passes on one that can', () => {
    const toothless = project({
      'a.py':
        '@tool' + NL +
        'def delete_user(id: str) -> str:' + NL +
        '    """Deletes a user for good."""' + NL +
        '    ask_human("Delete this user?")' + NL +
        '    return db.delete(id)',
    });
    const works = project({
      'a.py':
        '@tool' + NL +
        'def delete_user(id: str) -> str:' + NL +
        '    """Deletes a user for good."""' + NL +
        '    if not ask_human("Delete this user?"):' + NL +
        '        return "no"' + NL +
        '    return db.delete(id)',
    });
    // process.exitCode is the test runner's own, so it is put back either way.
    const before = process.exitCode;
    try {
      process.exitCode = 0;
      runAgent({ root: toothless, out: join(toothless, 'report.md'), gate: true });
      assert.equal(process.exitCode, 1, 'a gate whose answer is discarded must fail the gate; this exited 0 for nineteen phases');

      process.exitCode = 0;
      runAgent({ root: works, out: join(works, 'report.md'), gate: true });
      assert.equal(process.exitCode, 0, 'and a gate that can refuse must not fail it, or the gate is one people route around');

      // The trifecta case, which is the only place the verdict and a count of ungated tools can
      // disagree: every tool here is behind a gate that works, so a count finds nothing ungated,
      // and all three legs are present so the verdict blocks. An approval step in front of one
      // tool does not close a path that runs through three.
      process.exitCode = 0;
      const all3 = project({
        'a.py': [
          '@tool',
          'def fetch_page(url: str) -> str:',
          '    "Reads a web page an outsider controls."',
          '    return httpx.get(url).text',
          '',
          '@tool',
          'def read_secrets(path: str) -> str:',
          '    "Reads the private customer database."',
          '    return open(path).read()',
          '',
          '@tool',
          'def send_email(to: str, body: str) -> str:',
          '    "Sends an email to anybody."',
          '    if not ask_human("Send it?"):',
          '        return "no"',
          '    return smtp.send(to, body)',
        ].join(NL),
      });
      const scan3 = scanAgent(all3);
      assert.ok(trifectaIn(scan3.tools).complete, 'the fixture has to be a trifecta or it proves nothing');
      assert.equal(canRefuse(scan3), true, 'and its gate has to work, or a count of ungated tools would block too');
      const { decision } = runAgent({ root: all3, out: join(all3, 'report.md'), gate: true });
      assert.equal(decision.verdict, 'blocking');
      assert.equal(process.exitCode, 1, 'the exit code reads the verdict, not a count of ungated tools');
    } finally {
      process.exitCode = before;
    }
  });
});

// Phase 257: a verb in a description that belongs to a person, not to the tool.
//
// CrewAI was given a **blocking** verdict on the complete lethal trifecta, and the entire
// `can-send-out` leg of it was one tool out of 125: `save_artifact`, described as "Save a file the
// user can view, download and share". The sharing is what somebody does with the file afterwards.
// Checked both ways first - of CrewAI's 125 tools not one is named like a sender, and that is the
// only description in the repository that mentions sending at all.
//
// `reachOf` has read only the opening clause since Phase 139, with a comment about "a verb in prose
// about something else". `capabilitiesOf`, two lines above it, read the whole string.
describe('what a tool can do, and what its reader can do', () => {
  it('does not take a verb that was handed to a person', () => {
    const caps = capabilitiesOf('save_artifact', 'Save a file the user can view, download and share, such as an HTML report.');
    assert.ok(!caps.includes('can-send-out'), `sharing is the reader's, not the tool's: ${caps.join(', ')}`);
    assert.ok(caps.includes('private-data'), 'it does write a file, and that much is still true');
  });

  it('still reads a tool that really does send', () => {
    assert.ok(capabilitiesOf('notify_customer', 'Sends an email to a customer.').includes('can-send-out'));
    assert.ok(capabilitiesOf('send_report', '').includes('can-send-out'), 'the name alone is enough');
  });

  // Only the handing-over clause is dropped, not everything after it. A description that returns to
  // the tool still counts, or the rule would quietly hide real senders.
  it('keeps a later sentence that is about the tool again', () => {
    const caps = capabilitiesOf('build_report', 'Builds a report the user can download. It then emails the report to the team.');
    assert.ok(caps.includes('can-send-out'), `the second sentence is about the tool: ${caps.join(', ')}`);
  });

  it('still reads the description, not only the name', () => {
    const caps = capabilitiesOf('run_step', 'Reads the customer database.');
    assert.ok(caps.includes('private-data'), 'a neutral name with a telling description still counts');
  });
});

// Phase 259: which agent hands work to which.
//
// GPT Researcher runs eight agents over a LangGraph state machine and declares one tool, so
// everything else in this file saw one tool and said nothing blocking about a system that reads
// the open web and publishes a report. The agents are nodes; the delegation is edges.
describe('the graph of agents, and the person in it', () => {
  const GRAPH = [
    'workflow = StateGraph(ResearchState)',
    'workflow.add_node("browser", agents["research"].run_initial_research)',
    'workflow.add_node("planner", agents["editor"].plan_research)',
    'workflow.add_node("human", agents["human"].review_plan)',
    'workflow.add_node("researcher", agents["editor"].run_parallel_research)',
    'workflow.set_entry_point("browser")',
    "workflow.add_edge('browser', 'planner')",
    "workflow.add_edge('planner', 'human')",
    'workflow.add_conditional_edges(',
    "    'human',",
    '    self._route_human_feedback,',
    '    {"accept": "researcher", "revise": "planner"},',
    ')',
  ].join(NL);

  it('reads the nodes, the entry point and both branches of a conditional edge', () => {
    const d = delegationIn('orchestrator.py', GRAPH, blank(GRAPH, true));
    assert.deepEqual(d.nodes.map((n) => n.name), ['browser', 'planner', 'human', 'researcher']);
    assert.equal(d.nodes[0]?.handler, 'agents["research"].run_initial_research', 'the handler is kept, so the row can be checked');
    assert.ok(d.handoffs.some((h) => h.from === 'START' && h.to === 'browser' && h.how === 'entry'));
    assert.ok(d.handoffs.some((h) => h.from === 'browser' && h.to === 'planner' && h.how === 'edge'));
    const branches = d.handoffs.filter((h) => h.from === 'human' && h.how === 'branch').map((h) => h.to).sort();
    assert.deepEqual(branches, ['planner', 'researcher'], 'both branches of the conditional edge, from the map');
  });

  // The ASI09 test, asked of a graph instead of a call: a step that asks and cannot act on the
  // answer is not a gate. In the graph, "can act" is visible - the node is the source of a
  // conditional edge, so what the person says decides where the work goes.
  it('calls a person a gate only when their answer routes the work', () => {
    const routing = delegationIn('a.py', GRAPH, blank(GRAPH, true));
    const [person] = humanInTheGraph(routing);
    assert.equal(person?.node.name, 'human');
    assert.equal(person?.canRefuse, true);
    assert.deepEqual([...(person?.routesTo ?? [])].sort(), ['planner', 'researcher']);

    const straightThrough = [
      'workflow.add_node("human", agents["human"].review_plan)',
      'workflow.add_node("writer", agents["writer"].run)',
      "workflow.add_edge('human', 'writer')",
    ].join(NL);
    const d2 = delegationIn('b.py', straightThrough, blank(straightThrough, true));
    const [p2] = humanInTheGraph(d2);
    assert.equal(p2?.node.name, 'human', 'the person is still reported');
    assert.equal(p2?.canRefuse, false, 'but the work continues the same way whatever they say');
    // The person-in-the-graph lines moved to gateCoverSection in Phase 260, where the second half
    // of the question - can the work get past them - is answered beside the first.
    assert.match(gateCoverSection(d2).join(NL), /is not a gate/);
  });

  it('does not read a graph drawn in a docstring', () => {
    const prose = ['def build():', '    """Wires the graph.', '', '    workflow.add_node("ghost", handler)', '    """', '    pass'].join(NL);
    assert.deepEqual(delegationIn('c.py', prose, blank(prose, true)).nodes, []);
  });

  it('says when an edge names a node it never saw registered', () => {
    const dangling = ['workflow.add_node("a", one)', "workflow.add_edge('a', 'nowhere')"].join(NL);
    const page = delegationSection(delegationIn('d.py', dangling, blank(dangling, true))).join(NL);
    assert.match(page, /appear in an edge and are not a node this read/);
    assert.match(page, /`nowhere`/);
  });

  it('refuses to say which tools an agent can reach', () => {
    const page = delegationSection(delegationIn('e.py', GRAPH, blank(GRAPH, true))).join(NL);
    assert.match(page, /does \*\*not\*\* say: which tools each of these agents can reach/);
  });
});

// Phase 259, found by sabotage: the graph gate reached the report and not the verdict.
describe('a person in the graph is a gate the verdict counts', () => {
  const RISKY = ['@server.tool()', 'async def delete_everything(id: str):', '    "Deletes everything, for good."', '    return db.delete(id)', ''].join(NL);

  it('does not block when the person in the graph can route the work', () => {
    const root = project({
      'a.py': RISKY + [
        'workflow.add_node("human", agents["human"].review_plan)',
        'workflow.add_node("writer", agents["writer"].run)',
        'workflow.add_conditional_edges(',
        "    'human',",
        '    route,',
        '    {"accept": "writer", "revise": "human"},',
        ')',
      ].join(NL),
    });
    const scan = scanAgent(root);
    assert.ok(scan.tools.some((t) => t.name === 'delete_everything'), 'the fixture must have a tool that cannot be undone');
    assert.equal(scan.guards.filter((g) => g.kind === 'asks-a-person').length, 0, 'and no gate the guard check can see, or this proves nothing');
    assert.equal(canRefuse(scan), true, 'the person in the graph is the gate');
    assert.equal(judgeAgent(scan).verdict, 'nothing-blocking');
  });

  it('still blocks when the person in the graph cannot refuse', () => {
    const root = project({
      'a.py': RISKY + ['workflow.add_node("human", agents["human"].review_plan)', 'workflow.add_node("writer", agents["writer"].run)', "workflow.add_edge('human', 'writer')"].join(NL),
    });
    const scan = scanAgent(root);
    assert.equal(canRefuse(scan), false, 'a person with one way out decides nothing');
    assert.equal(judgeAgent(scan).verdict, 'blocking');
  });
});


// Phase 260: a gate you can walk around is not a gate.
//
// Phase 259 called a person a gate because their answer routed the work. That is the local half of
// the question and an auditor asks the other half next: can the work reach the end without going
// through them? A graph with an approval node and a second edge around it has a control in the
// diagram and none in the system - ASI09's defect one level up.
describe('a gate counts only where the work cannot get past it', () => {
  // The same graph twice. The second one adds a single edge, and that edge is the whole finding.
  const COVERED = [
    'workflow.add_node("planner", agents["editor"].plan_research)',
    'workflow.add_node("human", agents["human"].review_plan)',
    'workflow.add_node("publisher", agents["publisher"].run)',
    'workflow.set_entry_point("planner")',
    "workflow.add_edge('planner', 'human')",
    'workflow.add_conditional_edges(',
    "    'human',",
    '    route,',
    '    {"accept": "publisher", "revise": "planner"},',
    ')',
    "workflow.add_edge('publisher', END)",
  ].join(NL);
  const ROUTED_AROUND = [COVERED, "workflow.add_edge('planner', 'publisher')"].join(NL);

  it('says a gate holds when every route to the end runs through it', () => {
    const d = delegationIn('orchestrator.py', COVERED, blank(COVERED, true));
    const [gate] = gatesThatCover(d).filter((g) => g.node.name === 'human');
    assert.equal(gate?.routes, true);
    assert.equal(gate?.covers, 'every-path');
    assert.deepEqual(gate?.bypass, [], 'there is no route that misses it');
    assert.equal(gateHolds(d), true);
    assert.match(gateCoverSection(d).join(NL), /Every path from this graph's entry to its/);
  });

  // The other direction, which is what makes the first assertion mean anything: one extra edge in
  // the same graph and the same gate stops counting, with the route printed.
  it('finds the route that misses the gate, and names it', () => {
    const d = delegationIn('orchestrator.py', ROUTED_AROUND, blank(ROUTED_AROUND, true));
    const [gate] = gatesThatCover(d).filter((g) => g.node.name === 'human');
    assert.equal(gate?.routes, true, 'the person still routes the work - that half is unchanged');
    assert.equal(gate?.covers, 'a-path-misses-it');
    assert.deepEqual(gate?.bypass, ['planner', 'publisher'], 'the route, as evidence a reader can follow');
    assert.equal(gateHolds(d), false);
    const page = gateCoverSection(d).join(NL);
    assert.match(page, /the work can reach the end without it/);
    assert.match(page, /A gate you can walk around is not a gate/);
    assert.match(page, /`planner` → `publisher`/);
  });

  // Where there is no route to walk, the Phase 259 answer stands and the report says the second
  // question went unasked. Withdrawing a gate here would turn a verdict blocking on a project whose
  // control is real - the two errors are not symmetrical, and only a route that misses the gate is
  // evidence of anything.
  it('does not withdraw a gate because the graph gave it no route to check', () => {
    const noEntry = [
      'workflow.add_node("human", agents["human"].review_plan)',
      'workflow.add_node("writer", agents["writer"].run)',
      'workflow.add_conditional_edges(',
      "    'human',",
      '    route,',
      '    {"accept": "writer", "revise": "human"},',
      ')',
    ].join(NL);
    const d = delegationIn('a.py', noEntry, blank(noEntry, true));
    const [gate] = gatesThatCover(d);
    assert.equal(gate?.covers, 'no-entry-declared');
    assert.equal(gateHolds(d), true, 'it still counts, because nothing was shown to get past it');
    assert.match(gateCoverSection(d).join(NL), /was not checked\*\*: no entry point is declared/);
  });

  it('reports a graph that only loops as having no end, rather than as a bypass', () => {
    const loops = [
      'workflow.add_node("human", agents["human"].review_plan)',
      'workflow.add_node("reviser", agents["reviser"].run)',
      'workflow.set_entry_point("human")',
      "workflow.add_edge('reviser', 'human')",
      'workflow.add_conditional_edges(',
      "    'human',",
      '    route,',
      '    {"revise": "reviser", "again": "human"},',
      ')',
    ].join(NL);
    const d = delegationIn('a.py', loops, blank(loops, true));
    assert.equal(gatesThatCover(d)[0]?.covers, 'no-end-declared');
    assert.equal(gateHolds(d), true);
  });

  // Found while writing this, and it is the older defect of the two: a node name is unique inside
  // one builder, and a Delegation is the merge of every file in the project. GPT Researcher has a
  // `researcher` in orchestrator.py and a different one in editor.py.
  it('does not credit a gate with branches declared in another file', () => {
    const asks = ['workflow.add_node("human", agents["human"].review_plan)', 'workflow.add_node("writer", w)', "workflow.add_edge('human', 'writer')"].join(NL);
    const elsewhere = ['graph.add_node("human", other)', 'graph.add_conditional_edges(', "    'human',", '    route,', '    {"a": "one", "b": "two"},', ')'].join(NL);
    const merged = {
      nodes: [...delegationIn('a.py', asks, blank(asks, true)).nodes, ...delegationIn('b.py', elsewhere, blank(elsewhere, true)).nodes],
      handoffs: [...delegationIn('a.py', asks, blank(asks, true)).handoffs, ...delegationIn('b.py', elsewhere, blank(elsewhere, true)).handoffs],
    };
    assert.equal(machinesIn(merged).length, 2, 'two files, two graphs');
    const inA = humanInTheGraph(merged).filter((p) => p.node.file === 'a.py');
    assert.equal(inA[0]?.canRefuse, false, "a.py's person has one way out, whatever b.py declares about a name it shares");
    const inB = humanInTheGraph(merged).filter((p) => p.node.file === 'b.py');
    assert.equal(inB[0]?.canRefuse, true, "and b.py's own person is unaffected");
  });

  it('walks a cyclic graph without hanging', () => {
    const cycle = [
      'workflow.add_node("a", one)',
      'workflow.add_node("b", two)',
      'workflow.add_node("human", h)',
      'workflow.set_entry_point("a")',
      "workflow.add_edge('a', 'b')",
      "workflow.add_edge('b', 'a')",
      "workflow.add_edge('b', END)",
    ].join(NL);
    const m = machinesIn(delegationIn('a.py', cycle, blank(cycle, true)))[0];
    assert.ok(m);
    assert.deepEqual(bypassOf(m, 'human').path, ['a', 'b'], 'the end is reachable without the person, through a cycle');
  });

  // The number under "never per agent", measured rather than asserted - and measured in both
  // directions, because a handler whose body *is* in the file would make the refusal unnecessary
  // and this has to be able to say so.
  // The step budget, shown to matter rather than asserted to.
  //
  // Twenty-two diamonds funnelling into one gate: every route to the end runs through it, so the
  // search for a route that misses it has to exhaust **four million** simple paths before it can
  // say so. A repository is arbitrary input and this command reads somebody else's; an unbounded
  // search here is the hang this project has a whole check about. The budget gives the conservative
  // answer - no route found, so the gate stands - and gives it in milliseconds.
  it('does not search forever on a graph built to make it', () => {
    const rows = ['workflow.set_entry_point("s0")'];
    const N = 22;
    for (let i = 0; i < N; i += 1) {
      rows.push(`workflow.add_node("s${i}", h)`, `workflow.add_node("a${i}", h)`, `workflow.add_node("b${i}", h)`);
      rows.push(`workflow.add_edge('s${i}', 'a${i}')`, `workflow.add_edge('s${i}', 'b${i}')`);
      rows.push(`workflow.add_edge('a${i}', 's${i + 1}')`, `workflow.add_edge('b${i}', 's${i + 1}')`);
    }
    rows.push(`workflow.add_node("s${N}", h)`, 'workflow.add_node("human", h)');
    rows.push(`workflow.add_edge('s${N}', 'human')`);
    rows.push('workflow.add_conditional_edges(', "    'human',", '    route,', '    {"yes": "done", "no": "s0"},', ')');
    rows.push('workflow.add_node("done", h)', "workflow.add_edge('done', END)");
    const dense = rows.join(NL);

    const started = Date.now();
    const d = delegationIn('a.py', dense, blank(dense, true));
    const [gate] = gatesThatCover(d);
    const took = Date.now() - started;

    assert.equal(gate?.node.name, 'human');
    assert.equal(gate?.covers, 'every-path', 'no route misses it, which is also the true answer here');
    assert.equal(gateHolds(d), true);
    assert.ok(took < 2000, `exhausted its budget instead of the graph, in ${took}ms`);
  });

  it('says whether a handler can be read where it is registered', () => {
    const away = delegationIn('a.py', COVERED, blank(COVERED, true));
    assert.deepEqual(away.nodes.map((n) => n.resolvable), [false, false, false], 'every handler here is a value from somewhere else');

    const local = ['def run_it(state):', '    return state', 'workflow.add_node("worker", run_it)'].join(NL);
    const d = delegationIn('b.py', local, blank(local, true));
    assert.equal(d.nodes[0]?.resolvable, true, 'a bare name with a def in this file');

    const inline = ['workflow.add_node("worker", lambda s: s)'].join(NL);
    assert.equal(delegationIn('c.py', inline, blank(inline, true)).nodes[0]?.resolvable, true, 'a lambda body is right here');
  });
  // Found by sabotage: swapping the example for a handler from another repository changed nothing,
  // because nothing tied the quote to the project being read. A borrowed example sits in the one
  // position on the page a reader takes for evidence, so it has to come from here.
  it('publishes the number that stops it saying which agent can act, and quotes this project for it', () => {
    const d = delegationIn('a.py', COVERED, blank(COVERED, true));
    const page = gateCoverSection(d).join(NL);
    assert.match(page, /\*\*3 of 3 handlers have no body in the file that registers them/);
    const quoted = /handlers have no body in the file that registers them\*\* - `([^`]+)` is one/.exec(page);
    assert.ok(quoted, 'an example is given');
    assert.ok(
      d.nodes.some((n) => n.handler === quoted?.[1]),
      `the example \`${quoted?.[1]}\` must be a handler this project registers, not one borrowed from another`,
    );
  });
});

// Phase 260, in the verdict: the bypass has to reach the exit code, or it is prose.
describe('a gate the work can get past does not clear the verdict', () => {
  const RISKY = ['@server.tool()', 'async def delete_everything(id: str):', '    "Deletes everything, for good."', '    return db.delete(id)', ''].join(NL);
  const graph = (extra: string): string =>
    [
      'workflow.add_node("planner", p)',
      'workflow.add_node("human", agents["human"].review_plan)',
      'workflow.add_node("publisher", pub)',
      'workflow.set_entry_point("planner")',
      "workflow.add_edge('planner', 'human')",
      'workflow.add_conditional_edges(',
      "    'human',",
      '    route,',
      '    {"accept": "publisher", "revise": "planner"},',
      ')',
      "workflow.add_edge('publisher', END)",
      extra,
    ].join(NL);

  it('clears the verdict where the gate stands on every route', () => {
    const scan = scanAgent(project({ 'a.py': RISKY + graph('') }));
    assert.ok(scan.tools.some((t) => t.name === 'delete_everything'), 'the fixture must have a tool that cannot be undone');
    assert.equal(scan.guards.filter((g) => g.kind === 'asks-a-person').length, 0, 'and no gate the guard check can see, or this proves nothing');
    assert.equal(canRefuse(scan), true);
    assert.equal(judgeAgent(scan).verdict, 'nothing-blocking');
  });

  it('blocks on the same project once one edge goes around the gate', () => {
    const scan = scanAgent(project({ 'a.py': RISKY + graph("workflow.add_edge('planner', 'publisher')") }));
    assert.ok(scan.tools.some((t) => t.name === 'delete_everything'));
    assert.equal(canRefuse(scan), false, 'the person still routes the work, and the work can get past them');
    assert.equal(judgeAgent(scan).verdict, 'blocking');
    // The sentence, not just the word. "nothing here stops to ask a person" would be false on this
    // project - something asks, and the work goes round it - and a reader can see that from the
    // graph printed above the verdict.
    const decision = judgeAgent(scan);
    assert.match(decision.headline, /the person wired into the graph can be routed around: the work reaches the end without `human`/);
    assert.doesNotMatch(decision.headline, /nothing here stops to ask a person/);
  });
});

// Phase 261: four of the six guards were printed, and the no-tool branch printed none.
//
// Found by pinning MetaGPT - a 71.5k-star multi-agent framework whose tools are declared in a
// shape this does not read, so it lands in the no-tool branch holding 32 guards. Every one was
// discarded. And in the branch that did print them, the loop was a literal list of four kinds:
// CrewAI's sandbox is measured, pinned as `sandboxed: 1`, and never reached a reader.
describe('every guard kind reaches a reader', () => {
  // The list is derived from GUARD_MEANS rather than written out, so a seventh kind cannot be added
  // without appearing in the report. This is the test that makes that true rather than intended.
  it('names every kind that is measured, found or not', () => {
    const kinds = Object.keys(GUARD_MEANS) as Array<keyof typeof GUARD_MEANS>;
    assert.equal(GUARD_KINDS.length, kinds.length, 'the printed list and the measured set are the same size');
    for (const kind of kinds) assert.ok(GUARD_KINDS.includes(kind), `${kind} is measured and must be printed`);

    const page = guardSection([], []).join(NL);
    for (const kind of kinds) assert.match(page, new RegExp(`\\*\\*${kind}\\*\\*`), `${kind} must appear even when nothing was found`);
  });

  it('says what an absence costs, in the words of what it prevents', () => {
    const page = guardSection([], []).join(NL);
    assert.match(page, /\*\*sandboxed\*\* — nothing found anywhere in this project/);
    assert.match(page, /a generated script reading a credential file/);
    assert.match(page, /\*\*spend-cap\*\* — nothing found anywhere in this project/);
    assert.match(page, /spends a month of budget in an afternoon/);
  });

  // "found at one place" about a project with twenty-five step ceilings is true and sized wrong.
  it('sizes what it found rather than naming one of them', () => {
    const one = [{ kind: 'spend-cap' as const, file: 'a.py', line: 3, evidence: 'max_budget = 10' }];
    assert.match(guardSection(one, []).join(NL), /found at a\.py:3\. there is a ceiling on money/);

    const two = [...one, { kind: 'spend-cap' as const, file: 'b.py', line: 4, evidence: 'max_budget = 10' }];
    assert.match(guardSection(two, []).join(NL), /found at a\.py:3 and 1 other place\./);

    const three = [...two, { kind: 'spend-cap' as const, file: 'c.py', line: 5, evidence: 'max_budget = 10' }];
    assert.match(guardSection(three, []).join(NL), /found at a\.py:3 and 2 other places\./);
  });

  // The contradiction stays on the line that would otherwise read as reassurance.
  it('still contradicts itself out loud when the gate cannot refuse', () => {
    const asks = [{ kind: 'asks-a-person' as const, file: 'a.py', line: 9, evidence: 'input()' }];
    const toothless = [{ file: 'a.py', line: 9, gate: 'confirm()', asked: null }];
    assert.match(guardSection(asks, toothless as never).join(NL), /cannot act on the answer/);
  });

  // The branch where the guards are the only thing there is to say.
  it('prints the guards when no tool was declared', () => {
    const root = project({
      'a.py': [
        'class Team:',
        '    def hire(self):',
        '        self.cost_manager.max_budget = investment',
        '',
        'async def ask_human(self, question: str) -> str:',
        '    return await self.ask(question)',
      ].join(NL),
    });
    const scan = scanAgent(root);
    assert.equal(scan.tools.length, 0, 'the fixture must declare no tool, or this proves nothing');
    assert.ok(scan.guards.length > 0, 'and it must have guards to lose');
    const page = renderAgent(scan, '.');
    assert.match(page, /## What stands between them and the real world/);
    assert.match(page, /\*\*asks-a-person\*\* — found at a\.py:5/);
    assert.match(page, /\*\*spend-cap\*\* — found at a\.py:3/);
  });
});

// Phase 262: MetaGPT's 47 tools, and the false trifecta the first of them produced.
//
// Phase 261 pinned MetaGPT and recorded the worst answer this command has: **0 tools in 528
// files**, on a framework that declares 47 of them with its own `@register_tool`. Reading them was
// the easy half. The first thing the command did with them was report, in bold, that a 71.5k-star
// project has all three legs of the lethal trifecta - which fails a build - and the whole
// `can-send-out` leg was one tool that logs in to a mailbox.
describe('MetaGPT’s own tool decorator', () => {
  it('reads the name the registry keys the tool by, above a class or a def', () => {
    const src = [
      '@register_tool(include_functions=["run"])',
      'class WriteDesign(Action):',
      '    """Write a design document."""',
      '',
      '@register_tool(tags=["email login"])',
      'def email_login_imap(email_address, email_password):',
      '    """Log in to your email to verify and return the account object."""',
    ].join(NL);
    const names = toolsIn('a.py', src, blank(src, true)).map((t) => t.name);
    // `tool_name=cls.__name__` in metagpt/tools/tool_registry.py, so the declaration's own name.
    assert.deepEqual(names.sort(), ['WriteDesign', 'email_login_imap']);
  });

  // The window, which is why this is 47 and not 45. Two of MetaGPT's forty-seven carry an
  // `include_functions` list of eleven and nine names, running past any short window.
  it('reads one whose decorator arguments run over many lines', () => {
    const long = [
      '@register_tool(',
      '    tags=["web", "browse"],',
      '    include_functions=[',
      ...['click', 'close_tab', 'go_back', 'go_forward', 'goto', 'hover', 'press', 'scroll', 'tab_focus', 'type', 'open_new_tab'].map((f) => `        "${f}",`),
      '    ],',
      ')',
      'class Browser:',
      '    """A browser that can click, type and navigate."""',
    ].join(NL);
    assert.deepEqual(toolsIn('b.py', long, blank(long, true)).map((t) => t.name), ['Browser']);
  });

  // Two of MetaGPT's are commented out, and a grep counts them. The reader must not.
  it('does not read a decorator somebody commented out', () => {
    const off = ['# @register_tool(tags=TAGS)', 'class TreeBasedSelection(MLProcess):', '    """Select features with a tree."""'].join(NL);
    assert.deepEqual(toolsIn('c.py', off, blank(off, true)), []);
  });
});

// The leg that failed a build on one word, and the measurement that fixed it.
describe('a channel is not a verb', () => {
  const LOGIN = 'Use imap_tools package to log in to your email (the email that supports IMAP protocol) to verify and return the account object.';

  it('does not call logging in to a mailbox a way of sending data out', () => {
    const caps = capabilitiesOf('email_login_imap', LOGIN);
    assert.ok(!caps.includes('can-send-out'), 'it logs in; it sends nothing');
    // The other leg it does give is kept, because a mailbox handle is private data.
    assert.ok(caps.includes('private-data'), 'a mailbox object is data that is not meant to leave');
  });

  // The direction that makes the assertion above mean something: the same channel with a verb
  // beside it is still a sender. All three real senders in the corpus read like this.
  it('still calls a tool that says it sends one', () => {
    for (const [name, description] of [
      ['trigger-list-changed', 'Sends a notifications/<list>/list_changed for the tool, prompt or resource list.'],
      ['send_email', 'Send an email to the address given.'],
      ['notify_slack', 'Notify a Slack channel that the run finished.'],
      ['smtp_relay', 'Relay the message over SMTP.'],
      // A channel inflected as a verb, which is the case the Phase 257 suite insisted on: dropping
      // the channels outright missed a real sender whose only sending word was `emails`.
      ['build_report', 'Builds a report the user can download. It then emails the report to the team.'],
      ['archive', 'The run is finished and the summary is mailed to whoever asked for it.'],
    ] as Array<[string, string]>) {
      assert.ok(capabilitiesOf(name, description).includes('can-send-out'), `${name} must still be read as able to send out`);
    }
  });

  // The bare noun stays out, which is the whole fix. Asserted beside the inflections so the line
  // between them is a test rather than a comment.
  //
  // The first version of this test named its fixture `list_inbox` and passed. `list_emails` - a
  // commoner name by far - went straight through, because the rule being tested excluded only a
  // determiner before the word and a snake_case name has none. The fixture was chosen so as not to
  // fail. The names below are the ones a reader would actually meet.
  it('reads the inflection and not the bare channel name', () => {
    for (const [name, description] of [
      ['list_emails', 'Lists the emails in the inbox.'],
      ['get_emails', 'Returns the emails for a thread.'],
      ['search_emails', 'Search for a message.'],
      ['count_mails', 'Counts the mails waiting.'],
      ['list_inbox', 'Lists the emails in the inbox.'],
      ['email_settings', 'Returns the email configuration for the account.'],
      ['open_mailbox', 'Open the mailbox over IMAP and return a handle.'],
    ] as Array<[string, string]>) {
      assert.ok(!capabilitiesOf(name, description).includes('can-send-out'), `${name} names a channel and does not send on it`);
    }
  });

  // `sends` is in IRREVERSIBLE, so the same words decide the reach, and the first fix was applied
  // to one classifier and not the other for a while. Both are pinned here, in both directions.
  it('decides the reach by the same syntax, not by the channel', () => {
    assert.equal(reachOf('list_emails', 'Lists the emails in the inbox.').reach, 'reads');
    assert.equal(reachOf('search_emails', 'Search for a message.').reach, 'reads');
    assert.notEqual(reachOf('email_login_imap', LOGIN).reach, 'sends');
    assert.equal(reachOf('notify_owner', 'Mails the summary to the owner.').reach, 'sends');
    assert.equal(reachOf('send_update', 'Sends an update.').reach, 'sends');
  });

  // The trifecta is one of the two rows that fails a build, so the fix has to reach the verdict and
  // not only the prose. Both directions, on the same project plus one tool - and built by reading
  // source rather than by hand, so the whole path from declaration to leg is what is tested.
  it('breaks a trifecta that rested on the channel, and completes one that does not', () => {
    const twoLegs = [
      '@register_tool(tags=["web"])',
      'class Browser:',
      '    """Browse a web page and scrape it."""',
      '',
      '@register_tool(tags=["email login"])',
      'def email_login_imap(email_address, email_password):',
      `    """${LOGIN}"""`,
    ].join(NL);
    const reads = toolsIn('a.py', twoLegs, blank(twoLegs, true));
    assert.equal(reads.length, 2, 'both tools must be read, or this proves nothing');
    const before = trifectaIn(reads);
    assert.equal(before.complete, false, 'two legs, and the third was a noun');
    assert.deepEqual(before.legs['can-send-out'], [], 'nothing here can send');

    const andASender = [twoLegs, '', '@register_tool()', 'def post_report(body):', '    """Publish the report to the public site."""'].join(NL);
    const all = toolsIn('a.py', andASender, blank(andASender, true));
    assert.equal(all.length, 3);
    const after = trifectaIn(all);
    assert.equal(after.complete, true, 'one real sender completes it');
    assert.deepEqual(after.legs['can-send-out'].map((t) => t.name), ['post_report']);
  });
});
