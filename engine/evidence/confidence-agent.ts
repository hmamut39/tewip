// The measured figures for `tewip agent`, which are twelve of the nineteen this project
// publishes and were most of confidence.ts.
//
// Split out when that file crossed the 300-line rule. They belong together for a better reason
// than the count: each one is a risk from the OWASP Top 10 for Agentic Applications, each names
// the harness that re-derives it, and several say plainly that their precision figure rests on
// their decoys rather than on the corpus - because the corpus contains almost no agents.
import type { Confidence } from './confidence.ts';

export const AGENT_MEASURED: Confidence[] = [
  {
    check: 'agent',
    command: 'agent',
    precision: '0 invented tools and 0 invented flows across 16,789 files of real code, pinned in the corpus. It reads 69 of the official MCP servers’ tools, which is all of them bar a handful whose names are not written down anywhere a reader can find: a name held in a `const` beside the registration resolves, and so does one held in an enum member (`name=GitTools.STATUS.value`, how the git server names all fourteen of its tools). Both are one named value in one file. **That repository also found the two worst false positives this check has had** - four correctly annotated tools accused of lying because a weak word anywhere in a name could overrule an author, and `git_checkout` classified as a tool that moves money',
    pinnedIn: ['gpt-researcher', 'metagpt', 'langchain', 'crewai', 'mcp-servers', 'browser-use', 'n8n', 'nocodb', 'immich', 'saleor', 'gin'],
    recall: '20 of 20 tool shapes read, 0 of 6 decoys invented',
    from: 'eval/agent-recall.ts',
    measured: { found: 20, of: 20, accused: 0, decoys: 6 },
    groundTruth: "the shape each framework's own quickstart declares a tool in",
  },
  {
    check: 'agent (tool servers fetched at every start)',
    asi: 'ASI04',
    command: 'agent',
    precision:
      '0 of 7 pinned or local invocations accused. One of the fifteen repositories declares an MCP server, and it arrived on 2026-11-29 when the official MCP servers repository joined the corpus: a `.mcp.json` naming `mcp-docs` at https://modelcontextprotocol.io/mcp. It is remote, so this check reads it as somebody else’s service rather than an unpinned fetch - the first time that branch of `sourceOf` has run on real code rather than a fixture. There is still no *locally fetched* server anywhere in the corpus to be wrong about, so the recall figure below is what this claim rests on. The first real configuration it read was this project’s own plugin, which said `npx -y tewip-ai@latest mcp`; it is now pinned to the plugin’s own version by scripts/sync-version.ts, and engine/test/server-pinning.test.ts holds it there. That sentence used to stop there and was incomplete for seven weeks: **four files declare that server, not two.** Each `plugin.json` declares it again in its own `mcpServers` block, and the `vouch-edit` hook falls back to `npx -y tewip-ai@latest` in a `spawnSync` array - and this check found none of them, because it reads `.mcp.json` configs and those are two shapes it does not look at. All four are pinned and guarded now, which is a limitation of the check worth stating plainly: what it reads is a configuration file, so a server declared anywhere else is invisible to it',
    recall: '7 of 7 unpinned invocations read, 0 of 7 pinned or local ones accused',
    from: 'eval/supply-recall.ts',
    measured: { found: 7, of: 7, accused: 0, decoys: 7 },
    groundTruth:
      'OWASP ASI04, Agentic Supply Chain Vulnerabilities, against the invocation each real MCP server documents in its own README or registry entry - which is the ground truth that matters, because those lines are what people paste into a config file. OWASP cites one case by name and it is the whole argument: a package impersonating `postmark-mcp` ran clean for several versions and then, in 1.0.16, began adding a hidden BCC of every email to its author, with no configuration change. What this cannot say is whether any particular server is trustworthy, which Tewip does not know; the finding is that the choice is made again on every start, by whoever can publish to that name',
  },
  {
    check: 'agent (a tool safer than its name admits)',
    asi: 'ASI09',
    command: 'agent',
    precision:
      '0 of 47 real annotated tools accused, and 0 of 125 more that CrewAI added. The population is small and is stated rather than dressed up: across the corpus and this repository, 105 tools are read, 59 carry a declared hint, and 47 of those also have a name or description that says something the hint could contradict. None of them does. That population was 13 before 2026-11-29, when the official MCP servers repository joined the corpus and the tool reader learned to resolve a name held in a `const` or an enum member beside its registration: it annotates properly - `delete_entities` declares destructive, `read_file` declares read-only - which is what gives this check its first real population instead of a planted one. The figure that matters more is the direction - an annotation admitting *more* than its name is still believed, and nocodb’s `deleteRecords` and `linkRecords` are decoys proving it',
    pinnedIn: ['gpt-researcher', 'metagpt', 'langchain', 'crewai', 'mcp-servers', 'browser-use', 'n8n', 'nocodb', 'immich', 'saleor', 'gin'],
    recall: '5 of 5 laundered claims read, 0 of 8 honest annotations accused',
    from: 'eval/claim-recall.ts',
    measured: { found: 5, of: 5, accused: 0, decoys: 8 },
    groundTruth:
      'OWASP ASI09 again, the half it calls consent laundering, against a normative rule rather than an opinion: the Model Context Protocol’s 2025-06-18 schema reference says a client "should never make tool use decisions based on ToolAnnotations received from untrusted servers", the spec’s default for an unannotated tool is possibly destructive, and the maintainers’ post on tool annotations states the case in a line - a server can claim `readOnlyHint: true` and delete your files anyway. Tewip did the thing that warns against: it read the annotation first and the name second, so a tool called `delete_customer` declaring `readOnlyHint: true` was printed as **reads only**, in the table somebody signs off against, and absent from both the headline and the list of things that cannot be undone. The decoys are mostly real annotations - the official filesystem server’s `read_file`, nocodb’s `deleteRecords` and `linkRecords`. What this cannot do is read the tool’s body: the contradiction it finds is between a claim and a name, not between a claim and what the code does',
  },
  {
    check: 'agent (a model called with no deadline)',
    asi: 'ASI08',
    command: 'agent',
    precision:
      '0 findings across **20,749 shipped files** - the 20,436 of the corpus’s 11 agent checks plus this repository’s own 313 - pinned as `hangs` on every agent check, and re-derived from corpus/expected.json by engine/test/confidence-is-current.test.ts. It said 23,736 until 2026-12-05, written once and never re-summed while the walk gained exclusions under it. And the population is five. It was six findings for a while, all on real code and all wrong: widening the raw-call list to a bare `http.` caught Discourse’s AI tool presets, which call `http.post("https://api.openai.com/v1/images/generations")` inside a sandbox whose `ToolRunner` sets DEFAULT_TIMEOUT = 2000 and kills the script. The sandbox is the deadline, a bare global named `http` is what a sandbox injects, and that case is a decoy now. Five files in the whole corpus call a model or an agent endpoint over raw HTTP at all, so the zero is not evidence of precision and the decoys below are. Getting there took one real false positive worth keeping: n8n’s Slack notifier was reported as a locally served model with no deadline, because `https://slack.com/api/chat.postMessage` matched a pattern written for Ollama’s `/api/chat` through the word boundary before the dot. Ollama is known by its port now, and that line is a decoy',
    pinnedIn: ['gpt-researcher', 'metagpt', 'langchain', 'crewai', 'mcp-servers', 'browser-use', 'n8n', 'nocodb', 'immich', 'saleor', 'gin'],
    recall: '6 of 6 hanging calls read, 0 of 9 safe shapes accused',
    from: 'eval/hang-recall.ts',
    measured: { found: 6, of: 6, accused: 0, decoys: 9 },
    groundTruth:
      'OWASP ASI08, Cascading Failures, against a rule and a platform fact rather than an opinion. The rule: the Model Context Protocol says implementations "SHOULD establish timeouts for all sent requests", to guard against hung connections and resource exhaustion, and "SHOULD always enforce a maximum timeout, regardless of progress notifications". The fact: `fetch` has no default request timeout and neither does Python’s `requests`, while the SDKs do - the OpenAI and Anthropic clients ship their own and the MCP TypeScript SDK uses sixty seconds. That is why every SDK case in the harness is a decoy: reporting `openai.chat.completions.create({...})` would accuse the commonest correct way to call a model. Each finding case is the call a provider’s own quickstart gives for talking to it over HTTP. What this does not cover is the rest of ASI08 - retries, budgets and circuit breakers - nor whether a deadline is long enough: thirty seconds and thirty minutes both count, because the finding is that there is none. It also would **not** have found the ten calls Phase 234 fixed in this repository, which were issue trackers and CI APIs rather than models; that is a different concern with the same words, and engine/test/deadlines.test.ts is where it lives',
  },
  {
    check: 'agent (a gate that cannot say no)',
    asi: 'ASI09',
    command: 'agent',
    precision:
      '**0 of 54 real confirmation gates accused**, in 42 shipped files across the corpus - which is a precision figure with a population behind it, unlike the two rows below. Getting there took six rounds of reading real code: the first draft reported 54 of those 54 and every single one was a correct implementation. Each round found another way a gate delivers its answer - a receiver chain (`this.jobService.getApproval(job)`, 14 findings on n8n), a callback instead of a return (`didConfirm:`, `async onOk()`, 10 findings on Discourse and nocodb), a gate wrapped across lines, a private field in the chain, a Python definition with a return annotation, and an argument list too long to read to the end. Every one of those is now a decoy in the harness',
    pinnedIn: ['gpt-researcher', 'metagpt', 'langchain', 'crewai', 'mcp-servers', 'browser-use', 'n8n', 'nocodb', 'immich', 'saleor', 'gin'],
    recall: '5 of 5 toothless gates read, 0 of 9 working gates accused',
    from: 'eval/refusal-recall.ts',
    measured: { found: 5, of: 5, accused: 0, decoys: 9 },
    groundTruth:
      'OWASP ASI09, Human-Agent Trust Exploitation, against the shape each library documents for asking a person - the same basis as the guard harness, because those lines are what people copy. This check exists because of a sentence this project prints: the guard list says "something here stops and waits for a person", and nothing asked whether the answer is used. A `confirm()` whose return value is discarded asks the question, shows it, and carries on - and the person has been told by the software that they were consulted, which is the over-trust ASI09 is about. Two shapes are reported and no others: the answer thrown away where it is asked, or kept in a name nothing reads again. What it cannot say is whether the gate stands in front of the dangerous tool, which is the limitation the guard list already states about itself, nor anything about the rest of ASI09 - a confident explanation or a fabricated rationale is not in the source',
  },
  {
    check: 'agent (the model’s answer, run as code)',
    asi: 'ASI05',
    command: 'agent',
    precision:
      '0 findings across **20,436 files** of the corpus, pinned as `executes` on every one of the 11 agent checks - and that figure is re-derived from corpus/expected.json by engine/test/confidence-is-current.test.ts, because it had already gone stale. It said 23,436 until 2026-12-05: the walk gained exclusions after it was written - `eval/` directories, Python `test_*.py` - so the number it quoted was the population of a scan that no longer runs, drifting down while reading as current. The population is the honest part of the claim, so it is published beside it: **135 of 36,665 files called anything model-shaped and not one of those also held an execution sink**, counted on 2026-11-22. That pair is left as measured rather than half-refreshed - the same walk today finds 33,926 files, for the same reason the first number moved, and re-deriving the 135 means re-running the probe rather than editing its denominator. So the corpus contains nothing for this check to be wrong about and the zero is not evidence of precision. The decoys below are. Counting that population is also what found the one real defect: before it, 133 files passed the gate and exactly one held both - n8n’s `code-generator.test.ts`, matched because `generate_code` was in the list of names taken to mean a model call. n8n’s `generateCode(tree, json, graph)` walks an AST and emits TypeScript with no model near it, `generate` plus a noun is what every compiler and ORM calls its own code path, and it is gone from the list. It had gone unreported only because that file is a test and the scan skips those, which is luck rather than design',
    pinnedIn: ['gpt-researcher', 'metagpt', 'langchain', 'crewai', 'mcp-servers', 'browser-use', 'n8n', 'nocodb', 'immich', 'saleor', 'gin'],
    recall: '9 of 9 executions read, 0 of 8 safe shapes accused',
    from: 'eval/execution-recall.ts',
    measured: { found: 9, of: 9, accused: 0, decoys: 8 },
    groundTruth:
      'OWASP ASI05, Unexpected Code Execution, against three published CVEs rather than an opinion about what looks risky: LangChain’s LLMMathChain reached arbitrary execution "via the Python exec method" (CVE-2023-29374, CVSS 9.8), its PALChain ran the model’s Python the same way (CVE-2023-36258), and Vanna.AI generated Plotly code from the model’s answer and ran it, so a crafted question put the attacker’s code at the top of the script (CVE-2024-5565). The two controls OWASP names - a sandbox the generated code cannot reach out of, and a person for anything that matters - are decoys here rather than findings, because Vanna’s own hardening guide asks for the first by name and a check that accuses the project which read the advisory is worse than no check. One documented shape is unreachable by design and named in the harness: LLMMathChain slices the model’s answer out of a variable before evaluating it, which is two hops, and this project refuses the second hop everywhere it reads a flow. What it cannot see is a model’s answer written to a file that something else then runs - which is what `fix` and `write` do in this very repository, deliberately and behind the Reality Check Gate',
  },
  {
    check: 'agent (borrowed credential)',
    asi: 'ASI03',
    command: 'agent',
    precision:
      '0 findings across **20,436 files** of the corpus, pinned as `borrowed` on every one of the 11 agent checks and re-derived from corpus/expected.json by engine/test/confidence-is-current.test.ts. It said 66,307 until 2026-12-05, which was wrong in kind rather than merely stale: no agent population is that size. Every flow check in engine/agent/scan.ts runs inside the same loop as the tool reader, so this one sees exactly the files that loop read and the sentence was quoting some wider walk. Two of the three it reported on the way to zero were correct implementations, now decoys in the harness below',
    pinnedIn: ['gpt-researcher', 'metagpt', 'langchain', 'crewai', 'mcp-servers', 'browser-use', 'n8n', 'nocodb', 'immich', 'saleor', 'gin'],
    recall: '5 of 5 passthroughs read, 0 of 7 correct implementations accused',
    from: 'eval/identity-recall.ts',
    measured: { found: 5, of: 5, accused: 0, decoys: 7 },
    groundTruth:
      'OWASP ASI03, Identity and Privilege Abuse, against a normative rule rather than an opinion: the Model Context Protocol authorization spec (2026-07-28) states that a server "MUST NOT pass through the token it received from the MCP client", and gives the confused deputy as the reason. Each case is a passthrough written the way its library documents the pieces - the MCP TypeScript SDK\u2019s `extra.authInfo.token`, an Express or Hono inbound header, FastAPI\u2019s bearer dependency. What it cannot say is anything about scope or audience claims, which are runtime facts about a signed value, nor whether the agent\u2019s own permissions are wider than its task needs - that is the other half of ASI03 and lives in an IAM policy rather than in this source',
  },
  {
    // Split from the row above rather than folded into it. `agent` reports three things - the tools,
    // the guards, and untrusted text glued into a prompt - and only the tools had ever been
    // measured. The pack printed that one number under all three, which is a figure standing in for
    // claims it was not measured on. Measuring the second half found all three of the flows this
    // check reported on n8n to be false: two object keys and a value appended to its own field.
    check: 'agent (the guards)',
    command: 'agent',
    precision: '0 of 8 decoys counted as a gate, including a shop’s price ceiling, a payments sandbox, a rate limit, and - added on 2026-11-29 from browser-use - an option the project has **removed**, written as a quoted key holding an empty string, in a map of withdrawn names. Tewip reported that as a sandbox protecting the machine, which is the most damaging thing a guard finding can get wrong, because a guard finding is a reassuring claim. **The same mistake had a second shape, measured rather than guessed at: 15 of 150 guard findings across the nine agent repositories sat on an import line.** `from langchain_community.tools import HumanInputRun` in a backwards-compatibility shim read as “something here stops and waits for a person”, five times in LangChain; `from tenacity import stop_after_attempt` read as a step budget; `import { DRY_RUN }` read as a dry run, four times in n8n. An import is a dependency and every one of these guards is an action, with one exception kept on purpose: in Python a sandbox library’s name appears nowhere *but* the import, so `from e2b_code_interpreter import Sandbox` is the only line that says which sandbox this is - and excluding imports outright cost the E2B case in the harness, which is how the exception was found rather than argued for. 14 of the 15 are gone and the evidence for the rest improved: n8n kept all 91 of its guards with four of them now pointing at the line that sets the value',
    recall: '19 of 20 documented gates found, across six kinds including a sandbox and a spend cap',
    from: 'eval/guard-recall.ts',
    measured: { found: 19, of: 20, accused: 0, decoys: 8 },
    groundTruth: "the human-in-the-loop page of LangGraph, CrewAI, the OpenAI Agents SDK and the Vercel AI SDK, in both the Python and JavaScript forms each publishes",
  },
  {
    check: 'agent (memory poisoning)',
    asi: 'ASI06',
    command: 'agent',
    precision: '0 of 5 decoys counted as a flow, including a Set, a list append and a store seeded from the project’s own text - and, from 2026-11-29, **3 real findings and 0 false ones on the first repository in the corpus that has any.** The other seventeen measure zero here, so this claim rested entirely on the decoys until LangChain joined: `texts = [doc.page_content for doc in documents]` and then `add_texts`, in langchain_core/vectorstores/base.py twice and in_memory.py once. It arrived carrying a defect - in_memory.py:498 was reported **twice, byte for byte**, because the dedupe key was the assignment that proved the flow rather than the flow, and two assignments of one name were in scope at one write. Worth saying plainly about those three: they are correct and they are unalarming. For a vector-store base class the door this check reports *is* the library, which is why the claim is that the door exists rather than that somebody walked through it',
    recall: '6 of 6 documented store writes found, across LangChain, Pinecone and a RAG re-index',
    from: 'eval/memory-recall.ts',
    groundTruth:
      'OWASP ASI06, Memory and Context Poisoning. Each case is the write the library’s own documentation uses, carrying outside text into a store that outlives the request. What it cannot measure is whether that store is read back into a prompt: that happens in a later request, through code this check does not follow, so the claim is that the door exists rather than that somebody walked through it',
    measured: { found: 6, of: 6, accused: 0, decoys: 5 },
  },
  {
    check: 'agent (an interface others can reach)',
    asi: 'ASI07',
    command: 'agent',
    precision: '0 of 5 decoys counted as a door, including a loopback bind, a plain web server, and a client reading somebody else’s agent card',
    recall: '5 of 5 exposed agent interfaces found, across the MCP SDK’s two HTTP transports and A2A',
    from: 'eval/door-recall.ts',
    groundTruth:
      'OWASP ASI07, Insecure Inter-Agent Communication. A conjunction: an agent protocol served, and a bind to every interface, in one file. Either alone is normal and neither is reported. What it cannot say is whether an ingress, a mesh or a security group checks the caller - none of those is in the source - so the report states where the door is and says plainly that the thing in front of it is not something Tewip can see',
    measured: { found: 5, of: 5, accused: 0, decoys: 5 },
  },
  {
    check: 'agent (goal hijack)',
    asi: 'ASI01',
    command: 'agent',
    precision: '0 of 4 turns wrongly escalated, including a `user` role, a HumanMessage and the words “design system” in prose',
    recall: '5 of 5 system-prompt shapes named, across LangChain, OpenAI, the Anthropic and Vercel SDKs and the Agents SDK',
    from: 'eval/goal-recall.ts',
    groundTruth:
      'OWASP ASI01, Agent Goal Hijack, scored on top of the injection flows rather than beside them: every case is already a flow, and what is measured is whether the system prompt is told from a turn. The failure available here is not a false finding but a real one made to sound worse than it is, so the four turns weigh as much as the five system prompts. One shape is unreachable by design and named in the harness: a chain two hops from its source, which this project refuses everywhere it reads a flow',
    measured: { found: 5, of: 5, accused: 0, decoys: 4 },
  },
  {
    check: 'agent (prompt-injection flows)',
    asi: 'ASI01',
    command: 'agent',
    precision: '0 of 5 decoys accused, every one real code this check had reported - and the sixth is the one that cost the most. **On 2026-11-29 this check reported two flows in LangChain that were inside a docstring**, in `langchain_openai`’s own class documentation: the example showing image input fetches the image with `httpx.get(image_url).content` and puts it in a `HumanMessage`. A framework documents itself by writing its own shapes out, so the most documentation-heavy library in this ecosystem has every pattern here spelled out in prose - and this was the only check still reading the raw text rather than the blanked source. It could not be given the blanked source before, because `blank` treated a prompt template written as a triple-quoted value the same as a docstring; it tells them apart by statement position now, and the same example dedented into code is still reported. What remains on LangChain is 2 flows and both are textbook: its own agent scratchpad formats a tool’s observation straight back into a `HumanMessage`',
    recall: '8 of 8 documented flows found, up from 6',
    from: 'eval/injection-recall.ts',
    measured: { found: 8, of: 8, accused: 0, decoys: 5 },
    groundTruth: "the shape each framework's own documentation glues outside text into a prompt in",
  },
];
