// Every shape a tool is declared in, across the frameworks this project claims to read.
//
// Split from tools.ts when it crossed the 300-line rule, and they belong apart: each entry is a
// framework's own quickstart written as a pattern, each is measured by eval/agent-recall.ts, and
// three of them were added only because a real agent repository joined the corpus and Tewip read
// none of its tools.
/**
 * How a tool is declared, per framework.
 *
 * Listed by framework rather than guessed at, for the same reason the assertion vocabulary is: a
 * shape that is missing produces silence, and silence here reads as "this agent has no tools",
 * which is the worst possible wrong answer. So the report names which frameworks were looked for
 * and says plainly that anything else was not seen.
 */
export interface Shape {
  framework: string;
  /** Group 1 must be the tool name. */
  re: RegExp;
  /**
   * Group 1 is an identifier rather than the name: resolve it against a `const` in the same file,
   * and group 2 names the config object the description and annotations live in.
   *
   * One named value in one file, which is the discipline every flow check here already uses. The
   * alternative was reading 27 of the official MCP servers' 53 tools and calling it a limitation.
   */
  resolve?: boolean;
}

export const PYTHON_SHAPES: Shape[] = [
  // LangChain / LangGraph: @tool("name") or a bare @tool above the function that names it.
  { framework: 'LangChain @tool', re: /@tool\s*\(\s*["']([\w.-]+)["']/g },
  { framework: 'LangChain @tool', re: /@tool(?:\s*\(\s*\))?\s*\n\s*(?:async\s+)?def\s+(\w+)/g },
  // MCP Python SDK, and FastMCP.
  { framework: 'MCP @tool', re: /@(?:mcp|server|app)\.tool\s*\(\s*(?:\)\s*)?\n\s*(?:async\s+)?def\s+(\w+)/g },
  { framework: 'MCP @tool', re: /@(?:mcp|server|app)\.tool\s*\(\s*name\s*=\s*["']([\w.-]+)["']/g },
  // The same decorator with the name held in an enum member, which is how the official git MCP
  // server names all sixteen of its tools: `@server.tool(name=GitTools.STATUS.value, ...)`.
  { framework: 'MCP @tool(name=Enum)', re: /@(?:mcp|server|app)\.tool\s*\(\s*name\s*=\s*([A-Za-z_]\w*(?:\.\w+){1,2})/g, resolve: true },
  // OpenAI Agents SDK.
  { framework: 'OpenAI @function_tool', re: /@function_tool(?:\s*\([^)]*\))?\s*\n\s*(?:async\s+)?def\s+(\w+)/g },
  // A class that subclasses a tool base and declares its name as a field. This is how CrewAI's
  // eighty tools are written, and how a LangChain `BaseTool` subclass is written, and Tewip read
  // none of them until Phase 241 - the largest single recall gap any corpus repository has found.
  //
  // The **base** has to mention Tool, not the class. `class E2BPythonTool(E2BBaseTool)` is a tool;
  // `class E2BPythonToolSchema(BaseModel)` sitting immediately above it is the argument schema,
  // and keying on the class name would have read every one of those as a tool too.
  //
  // `(?!\nclass )` keeps the search inside the class it started in: without it, a tool base with
  // no `name` field would borrow the name of whatever class came next.
  //
  // The character bound is not what stops it crossing into the next class - the lookahead does
  // that. It exists only so the search does not run to the end of the file past the *last* class,
  // where a module-level `name: str = ...` would be read as a tool. So it wants to be generous,
  // and at 2,000 it was not: a Python docstring is blanked to whitespace by `blank()` but still
  // occupies its own length, and LangChain's `ExaSearchResults` keeps 4,477 characters of
  // docstring between its class line and its name - only 33 of which are not whitespace.
  //
  // 8,000 because that is where the population saturates, measured across the nine corpus
  // repositories that declare tools rather than chosen: 4,000 finds two more real CrewAI tools
  // (`FileReadTool` and `URLReadTool`, both behind long docstrings), 8,000 finds LangChain's, and
  // 20,000 finds nothing further. Nothing is lost at any of them and nothing false appears, which
  // is the part worth saying out loud - the bound was costing recall and buying no precision.
  {
    framework: 'BaseTool subclass',
    re: /class\s+\w+\s*\([^)]*Tool[^)]*\)\s*:(?:(?!\nclass )[\s\S]){0,8000}?\bname\s*:\s*str\s*=\s*["']([^"'\n]{1,60})["']/g,
  },
  // Explicit construction, LangChain and CrewAI alike.
  { framework: 'Tool(name=...)', re: /\b(?:Structured)?Tool\s*\(\s*name\s*=\s*["']([\w.\s-]+)["']/g },
];

export const JS_SHAPES: Shape[] = [
  // MCP TypeScript SDK.
  { framework: 'MCP server.tool()', re: /\b(?:server|mcp|app)\s*\.\s*(?:tool|registerTool)\s*\(\s*["']([\w.-]+)["']/g },
  // The same SDK, with the name and the config held in constants beside the registration - which
  // is how the official MCP servers are written, every tool in `src/everything` among them. Group
  // 1 is the identifier holding the name, group 2 the one holding the config.
  { framework: 'MCP registerTool(name, config)', re: /\b(?:server|mcp|app)\s*\.\s*(?:tool|registerTool)\s*\(\s*([A-Za-z_$][\w$]*)\s*,\s*([A-Za-z_$][\w$]*)/g, resolve: true },
  // Vercel AI SDK: tools: { theName: tool({ ... }) }
  { framework: 'AI SDK tool()', re: /\b([\w.-]+)\s*:\s*tool\s*\(\s*\{/g },
  // Anthropic's own tool shape, and anything else that writes a JSON schema by hand.
  { framework: 'name + input_schema', re: /name\s*:\s*["']([\w.-]+)["'][^}]{0,400}?input_schema\s*:/g },
  // OpenAI function calling.
  { framework: 'OpenAI function', re: /type\s*:\s*["']function["'][^}]{0,200}?name\s*:\s*["']([\w.-]+)["']/g },
  // LangChain JS.
  { framework: 'DynamicStructuredTool', re: /new\s+Dynamic(?:Structured)?Tool\s*\(\s*\{[^}]{0,200}?name\s*:\s*["']([\w.-]+)["']/g },
];
