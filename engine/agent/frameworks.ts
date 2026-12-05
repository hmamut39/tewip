// What `tewip agent` reads a tool declaration from, and what it does not.
//
// Split from tools.ts when it crossed this project's 300-line rule, and the seam is right: these
// two lists are a *statement to a reader*, printed in the report, and nothing here reads anything.
//
// They are published together on purpose. A list of frameworks is only honest if the gaps beside
// it are checkable too, because the sentence a reader takes from silence is "this agent has no
// tools" - the worst wrong answer this command has.

/** The frameworks this knows how to read, named in the report so the silence is not mistaken. */
export const FRAMEWORKS_READ = [
  'LangChain and LangGraph (`@tool`, `Tool(name=...)`, `DynamicStructuredTool`)',
  'the MCP SDKs, Python and TypeScript (`@mcp.tool`, `server.tool(...)`)',
  'the OpenAI Agents SDK (`@function_tool`) and OpenAI function calling',
  'the Vercel AI SDK (`tool({ ... })`)',
  "Anthropic's tool shape (`name` beside `input_schema`)",
  'the Claude Agent SDK (`tool("name", "description", schema)`, Python and TypeScript)',
  'CrewAI and any `BaseTool` subclass that sets `name` as a field',
  'Pydantic AI (`@agent.tool`, `@agent.tool_plain`)',
  'Strands (`@tool`, `@tool(name=...)`)',
  'the Microsoft Agent Framework (`@ai_function`, `@tool(name=...)`)',
  'Google ADK (`FunctionTool(func=...)`, `LongRunningFunctionTool(func=...)`)',
  'Mastra (`createTool({ id, description })`)',
  'MetaGPT (`@register_tool(...)`, above a class as often as a function - the name is the declaration’s own, which is what its registry keys by)',
  'a LangGraph state machine as a *graph*: the nodes somebody registered, the edges between them, the branches of a conditional edge, and a human-in-the-loop step that is a node rather than an `interrupt()`',
];

/**
 * Shapes that are documented, common, and deliberately **not** read - named so the silence can be
 * read for what it is.
 *
 * A list of frameworks a reader can check is only honest if the gaps beside it are checkable too.
 * Each of these would need a value followed across a file or between files, which is the refusal
 * this project makes everywhere it reads a flow, and guessing here would put a tool in a table
 * somebody signs on the strength of a name mentioned somewhere else.
 */
export const FRAMEWORKS_NOT_READ = [
  'Which tools each agent in a graph can reach. The graph itself is read now, and this is the half of it that is not: a node registers a *handler*, and across every graph in the corpus **0 of 13 handlers have a body in the file that registers them** - 11 are of the form `agents["research"].run_initial_research`, one is a bare name defined elsewhere, one is a wrapped callable. So the tool table is the whole project and never per agent, and the lethal trifecta is counted over the project’s tools and never along a handoff path.',
  // Phase 260 said these were unread because a list names its members as values, "which is a value
  // followed across a file". Phase 261 measured it and that reason was wrong: across every
  // `Crew(agents=[...])` and `Crew(tasks=[...])` in the corpus there are ten bare names, and nine
  // of them are assigned to an `Agent(`- or `Task(`-shaped call in the same file. Decidability was
  // never the obstacle. There is simply nothing to read.
  'A crew, a swarm or a handoff list as a graph. Only LangGraph’s `add_node`/`add_edge`/`add_conditional_edges` are read, and the measured reason is scarcity rather than difficulty: across 20 repositories every `Crew(agents=[...])` is a docstring, an `examples/` file, `agents=[self]`, or a comprehension over a YAML project, and `handoffs=[...]` - the OpenAI Agents SDK’s own documented shape - occurs **nowhere at all**. CrewAI’s real wiring is a `@CrewBase` class of `@agent`-decorated methods, and that appears 5 times across these 20 repositories - every one inside CrewAI’s own `crewai create` scaffold, so a reader built for it would be measured against stubs. `@task` alone is worse than useless: the three in `immich` are Locust load tests.',
  'A role that declares what it consumes rather than who it hands to. MetaGPT wires its roles by message type - `set_actions([WriteDesign])` beside `_watch({WritePRD})`, so the Architect follows the Product Manager without either naming the other - across eighteen classes that subclass `Role`, 27 `set_actions` and 14 `_watch` declarations. None of it is a node or an edge, and its 47 tools are declared with its own `@register_tool` - read since Phase 262, the graph still not. Pinned in the corpus for exactly that reason.',
  'A plain function dropped into `tools=[...]`, which is how Google ADK is most often written: a `def` is not a tool declaration, and reading one as a tool because a list elsewhere names it means following a value across the file.',
  'A tool list assembled at run time, from a registry, a plugin folder or a configuration file.',
  'Low-code builders whose agents are not source at all - n8n, Dify, Langflow, Copilot Studio, Agentforce. There is no declaration in a repository to read.',
];
