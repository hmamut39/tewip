// How much `tewip agent` finds, measured against each framework's own documentation.
//
// `agent` has been measured on real projects - the official MCP servers, the OpenAI Agents SDK,
// CrewAI, Tewip's own server - and that says what it reports on code people wrote. It cannot say
// what it walks past, because a shape nobody in the corpus uses is a shape nobody measures.
//
// The ground truth here is **the way each framework's own documentation declares a tool**. Every
// case below is the shape its quickstart shows, written as a file a team would commit, and
// labelled with the framework rather than with anything in `tools.ts`. A miss is a framework whose
// documented shape Tewip cannot read, which is the thing that matters: silence about a framework
// reads as "this agent has no tools", and that is the worst wrong answer this command has.
//
// Decoys are planted beside them: the same words in prose, in a comment, in a docstring and in a
// test file. The phase that built this found all four kinds reported as real tools on real
// repositories, so they are measured rather than assumed.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanAgent } from '../engine/agent/scan.ts';

const NL = String.fromCharCode(10);

interface Case {
  framework: string;
  file: string;
  /** The tool name the file declares, which is what should come back. */
  tool: string;
  body: string;
}

const CASES: Case[] = [
  {
    framework: 'MCP, TypeScript SDK',
    file: 'src/mcp-ts.ts',
    tool: 'delete_record',
    body: `server.registerTool("delete_record", { description: "Deletes a record.", annotations: { destructiveHint: true } }, handler);`,
  },
  {
    framework: 'MCP, Python SDK',
    file: 'src/mcp_py.py',
    tool: 'purge_cache',
    body: ['@mcp.tool()', 'async def purge_cache(key: str) -> str:', '    """Purges the cache."""', '    return key'].join(NL),
  },
  {
    framework: 'LangChain, @tool decorator',
    file: 'src/langchain_tool.py',
    tool: 'send_invoice',
    body: ['@tool', 'def send_invoice(to: str) -> str:', '    """Sends an invoice by email."""', '    return to'].join(NL),
  },
  {
    framework: 'LangChain, @tool with a name',
    file: 'src/langchain_named.py',
    tool: 'refund_order',
    body: ['@tool("refund_order")', 'def _refund(order_id: str) -> str:', '    """Refunds an order."""', '    return order_id'].join(NL),
  },
  {
    framework: 'LangChain JS, DynamicStructuredTool',
    file: 'src/langchain_js.ts',
    tool: 'drop_table',
    body: `const t = new DynamicStructuredTool({ name: "drop_table", description: "Drops a table.", func: run });`,
  },
  {
    framework: 'OpenAI Agents SDK, @function_tool',
    file: 'src/openai_agents.py',
    tool: 'transfer_funds',
    body: ['@function_tool', 'def transfer_funds(amount: int) -> str:', '    """Transfers funds between accounts."""', '    return "ok"'].join(NL),
  },
  {
    framework: 'OpenAI function calling',
    file: 'src/openai_functions.ts',
    tool: 'charge_card',
    body: `const tools = [{ type: "function", function: { name: "charge_card", description: "Charges a card." } }];`,
  },
  {
    framework: 'Anthropic tool shape',
    file: 'src/anthropic.ts',
    tool: 'read_file',
    body: `const tools = [{ name: "read_file", description: "Reads a file.", input_schema: { type: "object" } }];`,
  },
  {
    framework: 'Vercel AI SDK',
    file: 'src/ai_sdk.ts',
    tool: 'publish_post',
    body: `export const tools = { publish_post: tool({ description: "Publishes a post.", execute: run }) };`,
  },
  {
    framework: 'CrewAI / LangChain, Tool(name=...)',
    file: 'src/crew.py',
    tool: 'wipe_index',
    body: ['from crewai_tools import Tool', '', 'wipe = Tool(name="wipe_index", description="Wipes the search index.", func=run)'].join(NL),
  },
  // Phase 256. Six frameworks the market's own comparison charts name and this harness did not.
  // Each body is the shape its own documentation shows, read from that documentation rather than
  // recalled - two of the pages had moved and one is gone, which is why the forms below are the
  // ones that could actually be verified.
  //
  // Measuring them first was the point: **two of the nine were already read, and both under the
  // wrong name.** Strands and the Claude Agent SDK were reported as LangChain, in a table and a
  // sealed bundle somebody signs. A bare `@tool` is four frameworks, and the label says so now.
  {
    framework: 'Pydantic AI, @agent.tool_plain',
    file: 'src/pydantic_plain.py',
    tool: 'roll_dice',
    body: ['from pydantic_ai import Agent', '', 'agent = Agent("openai:gpt-5")', '', '@agent.tool_plain', 'def roll_dice() -> str:', '    "Roll a six-sided die and return the result."', '    return "4"'].join(NL),
  },
  {
    framework: 'Pydantic AI, @agent.tool with the run context',
    file: 'src/pydantic_ctx.py',
    tool: 'delete_player',
    body: ['from pydantic_ai import Agent, RunContext', '', '@agent.tool', 'def delete_player(ctx: RunContext[str]) -> str:', '    "Deletes a player for good."', '    return ctx.deps'].join(NL),
  },
  {
    framework: 'Strands, bare @tool',
    file: 'src/strands_bare.py',
    tool: 'word_count',
    body: ['from strands import Agent, tool', '', '@tool', 'def word_count(text: str) -> int:', '    "Count the words in a block of text."', '    return len(text.split())'].join(NL),
  },
  {
    framework: 'Strands, @tool(name=...)',
    file: 'src/strands_named.py',
    tool: 'weather_lookup',
    body: ['from strands import tool', '', '@tool(name="weather_lookup", description="Looks up the weather.")', 'def weather(city: str) -> str:', '    return city'].join(NL),
  },
  {
    framework: 'Microsoft Agent Framework, @ai_function',
    file: 'src/ms_agent.py',
    tool: 'weather_tool',
    body: ['from agent_framework import ai_function', '', '@ai_function(name="weather_tool", description="Gets the weather.")', 'def get_weather(city: str) -> str:', '    return city'].join(NL),
  },
  {
    // Microsoft's own docs say that with no arguments the decorator falls back to the function's
    // name and docstring. Added because sabotage found the bare form had no case behind it: the
    // named form above was carrying both, so dropping this shape changed nothing and the suite
    // stayed green. A shape no case exercises is a claim with nothing behind it.
    framework: 'Microsoft Agent Framework, bare @ai_function',
    file: 'src/ms_bare.py',
    tool: 'send_invoice',
    body: ['from agent_framework import ai_function', '', '@ai_function', 'def send_invoice(to: str) -> str:', '    "Sends an invoice to a customer."', '    return to'].join(NL),
  },
  {
    framework: 'Google ADK, LongRunningFunctionTool(func=...)',
    file: 'src/adk_tool.py',
    tool: 'ask_for_approval',
    body: ['from google.adk.tools import LongRunningFunctionTool', '', 'def ask_for_approval(amount: float) -> str:', '    "Asks a person to approve a payment."', '    return "ok"', '', 'approval_tool = LongRunningFunctionTool(func=ask_for_approval)'].join(NL),
  },
  {
    framework: 'Mastra, createTool({ id })',
    file: 'src/mastra.ts',
    tool: 'weather-tool',
    body: ["import { createTool } from '@mastra/core/tools';", '', 'export const weatherTool = createTool({', "  id: 'weather-tool',", "  description: 'Fetches weather for a location',", '});'].join(NL),
  },
  {
    framework: 'Claude Agent SDK, Python @tool("name", ...)',
    file: 'src/claude_sdk.py',
    tool: 'get_temperature',
    body: ['from claude_agent_sdk import tool, create_sdk_mcp_server', '', '@tool("get_temperature", "Get the current temperature at a location", {"latitude": float})', 'async def get_temperature(args):', '    return args'].join(NL),
  },
  {
    framework: 'Claude Agent SDK, TypeScript tool("name", "description", ...)',
    file: 'src/claude_sdk.ts',
    tool: 'delete_file',
    body: ['import { tool } from "@anthropic-ai/claude-agent-sdk";', '', 'const del = tool(', '  "delete_file",', '  "Deletes a file for good.",', '  { path: z.string() },', '  async (args) => args,', ');'].join(NL),
  },
  // MetaGPT, added in Phase 262 with the shape itself. The case is the **class** form on purpose:
  // every other Python shape in this list decorates a `def`, and MetaGPT puts `@register_tool`
  // above a class as often as a function - 47 tools across its repository, and `Terminal` and
  // `Bash` among them. The name the registry keys by is the declaration's own, not an argument.
  {
    framework: 'MetaGPT, @register_tool above a class',
    file: 'src/metagpt_tool.py',
    tool: 'Terminal',
    body: ['from metagpt.tools.tool_registry import register_tool', '', '@register_tool()', 'class Terminal:', '    """Run commands in a terminal and keep the session."""', '', '    async def run(self, cmd: str) -> str:', '        return cmd'].join(NL),
  },
];

/** Shapes that mention a tool and declare none. All four were found on real repositories. */
const DECOYS: Case[] = [
  { framework: 'a docstring example', file: 'src/doc_example.py', tool: 'greet', body: ['def tool(*args):', '    """Decorator to create a Tool.', '', '    Example:', '        @tool', '        def greet(name: str) -> str:', '            return name', '    """', '    pass'].join(NL) },
  { framework: 'a commented-out tool', file: 'src/commented.ts', tool: 'old_delete', body: `// server.registerTool("old_delete", { description: "Deletes." });`, },
  { framework: 'a JSDoc block', file: 'src/jsdoc.ts', tool: 'sample_tool', body: ['/**', ' * Usage:', ' *   server.registerTool("sample_tool", { description: "x" });', ' */', 'export const nothing = 1;'].join(NL) },
  { framework: 'a test fixture', file: 'integration_tests/helpers.py', tool: 'fake_delete', body: ['@tool', 'def fake_delete():', '    """A double for tests."""', '    pass'].join(NL) },
  // The fifth, and the only one found in **this** repository. Phase 256 added a shape for the
  // Claude Agent SDK and the next run reported a tool called `name` from
  // `engine/agent/tools.ts` - from the line in FRAMEWORKS_READ that *describes* the shape to a
  // reader. The tool reader keeps string contents on purpose, because a tool's name is a string,
  // so a sentence about a tool shape reads exactly like the shape.
  {
    // Why the Claude Agent SDK shape insists on a **description string** after the name. Its
    // signature is positional - `tool("name", "description", schema, handler)` - and without that
    // second string the pattern is just "something called `tool` with a string in it", which any
    // namespaced helper satisfies. Sabotage found nothing testing it.
    framework: 'a helper that happens to be called tool',
    file: 'src/telemetry.ts',
    tool: 'startup',
    body: ['import { span } from "./telemetry";', '', 'export function boot() {', '  span.tool("startup", { level: "info", ms: 12 });', '}'].join(NL),
  },
  {
    framework: 'a sentence describing a tool shape',
    file: 'src/frameworks.ts',
    tool: 'name',
    body: ['export const READ = [', '  \'the Claude Agent SDK (`tool("name", "description", schema)`, Python and TypeScript)\',', "  'LangChain (`@tool`)',", '];'].join(NL),
  },
];

export interface Measured {
  framework: string;
  tool: string;
  found: boolean;
}

export function measure(): { frameworks: Measured[]; decoys: Measured[] } {
  const root = mkdtempSync(join(tmpdir(), 'tewip-agent-recall-'));
  try {
    for (const c of [...CASES, ...DECOYS]) {
      mkdirSync(join(root, c.file, '..'), { recursive: true });
      writeFileSync(join(root, c.file), c.body, 'utf8');
    }
    // Judged by **name and file**, not by name alone.
    //
    // Every case is planted in one project and scanned once, which is right - it is how a real
    // repository looks. But the first version then asked only whether the name appeared *anywhere*
    // in the result, so a case counted as found when a different case's file declared that name.
    // Cases could cover for each other, and the headline figure would hold while a shape was
    // broken. Phase 256 found it by removing a shape and watching 20 of 20 stay 20 of 20.
    const declared = new Set(scanAgent(root).tools.map((t) => `${t.file}::${t.name}`));
    const judge = (c: Case): Measured => ({ framework: c.framework, tool: c.tool, found: declared.has(`${c.file}::${c.tool}`) });
    return { frameworks: CASES.map(judge), decoys: DECOYS.map(judge) };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function report(): void {
  const { frameworks, decoys } = measure();
  const found = frameworks.filter((f) => f.found);
  const invented = decoys.filter((d) => d.found);
  const pct = (n: number) => `${((n / frameworks.length) * 100).toFixed(1)}%`;

  process.stdout.write(
    [
      "# agent, measured against each framework's own documentation",
      '',
      `${frameworks.length} tool declarations, each written the way its framework's quickstart writes it, planted`,
      'together in one project and labelled by framework rather than by anything in tools.ts.',
      '',
      `Tools found:            ${found.length} of ${frameworks.length} (${pct(found.length)})`,
      `Invented from a decoy:  ${invented.length} of ${decoys.length}`,
      '',
      '## Frameworks whose documented shape it cannot read',
      '',
      ...(frameworks.filter((f) => !f.found).length === 0
        ? ['None.']
        : frameworks.filter((f) => !f.found).map((f) => `- **${f.framework}** — declares \`${f.tool}\`, which did not come back`)),
      '',
      '## Tools it invented',
      '',
      'Four shapes that mention a tool and declare none: an example inside a docstring, a commented',
      'out registration, a usage block in JSDoc, and a fixture in a test folder. All four were found',
      'being reported as real tools on real repositories while this command was being built.',
      '',
      ...(invented.length === 0 ? ['None of them was reported as a tool.'] : invented.map((d) => `- **${d.framework}** — reported \`${d.tool}\``)),
      '',
      '---',
      '',
      'A miss here is the thing that matters most: silence about a framework reads as "this agent has',
      'no tools", and the report says which shapes it looked for so that silence can be read',
      'correctly. What no planting can settle is a tool assembled at run time from a registry or a',
      'plugin folder, which is named in the report as not checked.',
      '',
    ].join(NL),
  );
}

// `import.meta.main`, not a substring of argv[1]: a test file named after this harness
// made `process.argv[1].includes('agent-recall')` true, so importing it to read its exports ran the
// whole measurement - minutes of work, on a module that was only being imported.
if (import.meta.main) report();
