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
  // A bare `@tool`, which is **four frameworks** and not one.
  //
  // This said "LangChain @tool" until Phase 256, and that label is printed in the tool table and
  // sealed into the attestation bundle. Measuring the six frameworks named in the market's own
  // comparison charts found two of them already read by this entry: Strands writes `@tool` above a
  // function, and the Claude Agent SDK's Python form is `@tool("name", "description", schema)`.
  // Both were reported as LangChain, to a reader signing an audit of a project that does not use
  // LangChain at all. The shape genuinely is shared, so the label says so rather than picking the
  // most famous of the four.
  { framework: '@tool("name") — LangChain, Claude Agent SDK, Strands', re: /@tool\s*\(\s*["']([\w.-]+)["']/g },
  { framework: '@tool decorator — LangChain, Strands, Microsoft Agent Framework', re: /@tool(?:\s*\(\s*\))?\s*\n\s*(?:async\s+)?def\s+(\w+)/g },
  // MCP Python SDK, and FastMCP.
  { framework: 'MCP @tool', re: /@(?:mcp|server|app)\.tool\s*\(\s*(?:\)\s*)?\n\s*(?:async\s+)?def\s+(\w+)/g },
  { framework: 'MCP @tool', re: /@(?:mcp|server|app)\.tool\s*\(\s*name\s*=\s*["']([\w.-]+)["']/g },
  // The same decorator with the name held in an enum member, which is how the official git MCP
  // server names all sixteen of its tools: `@server.tool(name=GitTools.STATUS.value, ...)`.
  { framework: 'MCP @tool(name=Enum)', re: /@(?:mcp|server|app)\.tool\s*\(\s*name\s*=\s*([A-Za-z_]\w*(?:\.\w+){1,2})/g, resolve: true },
  // OpenAI Agents SDK.
  { framework: 'OpenAI @function_tool', re: /@function_tool(?:\s*\([^)]*\))?\s*\n\s*(?:async\s+)?def\s+(\w+)/g },
  // Pydantic AI: `@agent.tool` when the function wants the run context, `@agent.tool_plain` when it
  // does not. The receiver is whatever the user called their `Agent`, so it is not pinned to a name
  // - and that is also why this sits *below* the MCP entries, which pin `mcp`, `server` and `app`:
  // one declaration matched by two shapes keeps the first, so MCP keeps its own label.
  { framework: 'Pydantic AI @agent.tool', re: /@\w+\.tool(?:_plain)?(?:\s*\(\s*\))?\s*\n\s*(?:async\s+)?def\s+(\w+)/g },
  // Strands (AWS) and the Microsoft Agent Framework both let the decorator carry the name, which
  // then overrides the function's own. Both documented as `@tool(name=...)` and
  // `@ai_function(name=...)`.
  { framework: '@tool(name=...) — Strands, Microsoft Agent Framework', re: /@(?:tool|ai_function)\s*\(\s*name\s*=\s*["']([\w.-]+)["']/g },
  // The Microsoft Agent Framework's older decorator with no arguments, where the name is the
  // function's. Its current documentation uses a bare `@tool`, which the entry at the top already
  // reads; the two names appear in different pages of Microsoft's own docs, so both are here.
  { framework: 'Microsoft Agent Framework @ai_function', re: /@ai_function(?:\s*\(\s*\))?\s*\n\s*(?:async\s+)?def\s+(\w+)/g },
  // Google ADK wraps a plain function. The tool's name is the wrapped function's name.
  //
  // ADK's commoner form is a bare function dropped into `tools=[...]`, and that is **not** read:
  // a plain `def` is not a tool declaration, and treating one as a tool because a list somewhere
  // else mentions it would mean following a value across the file. FRAMEWORKS_READ says so rather
  // than leaving the gap silent.
  { framework: 'Google ADK FunctionTool', re: /(?:LongRunning)?FunctionTool\s*\(\s*func\s*=\s*(\w+)/g },
  // MetaGPT, whose decorator sits above a **class** as often as a function.
  //
  // Added because pinning MetaGPT in Phase 261 produced the worst answer this command has: 0 tools
  // in 528 files, on a 71.5k-star framework that declares 47 of them. The name is the declaration's
  // own - `tool_name=cls.__name__` at metagpt/tools/tool_registry.py:108, so group 1 is right
  // rather than convenient.
  //
  // `class|def` and not just `def`, which no other entry here needs: `@register_tool` above
  // `class Browser` with `include_functions=["click", "goto", ...]` registers the class as one
  // tool with named methods.
  //
  // The window is 400 because the argument lists were measured rather than guessed at. All 50
  // decorators with arguments were spanned by matching brackets: the longest is **359 characters**
  // (metagpt/tools/libs/editor.py, fourteen function names), the next **246** (browser.py, ten),
  // and nothing else exceeds 136. So the 200 this started at really did fail on the two biggest,
  // and 400 clears the measured maximum with room while staying the size of its neighbours above.
  // It was 8,000 for part of Phase 262, written from a guess at those lists - eleven names and
  // nine, both wrong - and a bound four orders of magnitude over the population it bounds is not
  // a bound. Counting first is the rule this file keeps breaking and this is the fourth time.
  { framework: 'MetaGPT @register_tool', re: /@register_tool\s*(?:\([^)]{0,400}\))?\s*\n(?:\s*@[\w.]+(?:\([^)]{0,400}\))?\s*\n)*\s*(?:async\s+)?(?:class|def)\s+(\w+)/g },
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
  // Mastra: `createTool({ id, description, inputSchema, execute })`, assigned to an exported const.
  //
  // The `id` is the name recorded here, and Mastra's own documentation adds a wrinkle worth
  // stating: what the model sees can instead be the key this tool is given in the agent's `tools`
  // record, so `tools: { weatherTool }` presents it as `weatherTool` while `id` says
  // `weather-tool`. The `id` is what the declaration itself says, and following the other would
  // mean following a value into a different file.
  { framework: 'Mastra createTool()', re: /createTool\s*\(\s*\{[^}]{0,300}?\bid\s*:\s*["']([\w.-]+)["']/g },
  // The Claude Agent SDK, TypeScript: `tool("name", "description", schema, handler)`. Positional,
  // which is what separates it from the Vercel AI SDK's `tool({ ... })` above - a name string
  // followed by a description string. The Python form of the same SDK is `@tool("name", ...)`, and
  // the bare decorator entry in PYTHON_SHAPES already reads it.
  { framework: 'Claude Agent SDK tool()', re: /\btool\s*\(\s*["']([\w.-]+)["']\s*,\s*["']/g },
];
