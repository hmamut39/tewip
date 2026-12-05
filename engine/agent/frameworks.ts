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
  'A multi-agent system wired as a graph. GPT Researcher orchestrates eight agents over LangGraph - browser, planner, human, researcher, writer, fact_checker, visualizer, publisher - and declares one tool, so this reads one tool. The nodes, the edges between them, and a human-in-the-loop step that is a node called `human` are all invisible to it.',
  'A plain function dropped into `tools=[...]`, which is how Google ADK is most often written: a `def` is not a tool declaration, and reading one as a tool because a list elsewhere names it means following a value across the file.',
  'A tool list assembled at run time, from a registry, a plugin folder or a configuration file.',
  'Low-code builders whose agents are not source at all - n8n, Dify, Langflow, Copilot Studio, Agentforce. There is no declaration in a repository to read.',
];
