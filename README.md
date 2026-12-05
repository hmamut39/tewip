# Tewip

**Tewip** (Uyghur *téwip*, تېۋىپ: healer, doctor) is the layer that **proves software work** - written by a person or by an agent.

Created and maintained by **Mamuti Aishan (Hasan)** ([@hmamut39](https://github.com/hmamut39)).

## The question nobody else answers

Every tool in the agent-evaluation market judges an agent by **running** it - Langfuse, Phoenix,
RAGAS, TruLens, DeepEval, Promptfoo, Giskard, garak. They need a runtime, a token budget and usually
an account, and most judge with another model, so the same agent scores differently on Tuesday. They
answer *is this agent any good*.

Nobody answers the one an IT department has to sign: **what is this agent allowed to do, and what
stands between it and the real world?** That one is decidable by reading the source - for free,
offline, in CI, before anything runs. No model is called and nothing leaves the machine.

```bash
tewip agent                     # every tool, how far each one reaches, and what stands in the way
tewip agent --gate              # non-zero when something that cannot be undone has nothing to refuse
tewip agent --attest audit.json # the same answer, sealed, for an auditor to keep
tewip agent --since audit.json  # what changed since the audit you approved
```

It ends in **one verdict**, and none of the four is "safe": `Blocking`, `Nothing blocking`,
`Cannot say`, `No agent found`. Two rows of the table carry the exit code - a tool that cannot be
undone with nothing able to refuse in front of it, and the complete lethal trifecta - and the rest
are findings a person reads, because a gate that fails on everything it can see is a gate people
route around. Every row names the layer that decided it and the harness that measured that layer,
and the verdict always prints what it does **not** say.

**It reads the graph, not just the tools.** The thing teams build now is a graph of agents, and read
as a flat list of tools it disappears: GPT Researcher runs eleven agents across two LangGraph state
machines and declares **one tool in 323 files**. `tewip agent` reads the nodes somebody registered,
the edges between them, the entry point and both branches of a conditional edge - and says plainly
what it will not infer, which is **which tools each agent can reach**. That refusal carries a number
rather than a preference: a node registers a *handler*, and across every graph in the corpus **0 of
13 handlers have a body in the file that registers them**, so following one is following a value out
of the file. The report prints that count for the project in front of you.

One thing falls out of that and is worth more than the diagram: **a person wired into the graph is a
gate the guard check cannot see.** GPT Researcher has a node called `human` between the planner and
the researcher; it is not `interrupt()` and not `human_input`, so it counted for nothing. It counts
now, and it has to clear two tests to count: what the person says must route the work, *and* the
work must not be able to reach the end of the graph without them. **A gate you can walk around is
not a gate** - so when there is a route that misses it, the report prints that route and the verdict
stops clearing on the strength of it.

**Eight of the ten risks in the OWASP Top 10 for Agentic Applications are checked and measured
here**, and the other two are deliberately not built with a number behind the decision rather than a
shrug - [the table](#the-owasp-top-10-for-agentic-applications) is generated from the measured rows
and held to them in both directions. It is measured on real agent code: the official MCP servers,
browser-use, CrewAI, LangChain and two real multi-agent **applications** — GPT Researcher on a
LangGraph state machine and MetaGPT on message-passing roles — are pinned in
[`corpus/expected.json`](corpus/expected.json) at a commit, 11 agent checks over 20,436 files, with
every number checked by hand. Each of those repositories found a defect in the checks before it,
and the two applications are there because the corpus had one of them and the market is full of
them.

`--since` is the question worth asking of a bundle six weeks later: **is this agent allowed to do
more than it was when we approved it, and did any answer get worse?** It names the row that moved
and the tool that arrived, and it refuses rather than guessing in the two cases that would make the
comparison worthless - a bundle that no longer matches its own digest, and a bundle belonging to a
different project. Which project an audit is *of* is the repository and the path inside it, not the
directory it was run from: `tewip agent .` and `tewip agent /srv/bot` are one project, a CI checkout
and a laptop checkout are one project, and `packages/bot` and `packages/web` in one monorepo are
two. A clean-looking diff drawn from a document somebody edited reads as reassurance,
which is worse than no diff at all.

`--attest` writes the audit as an artifact instead of prose, because a markdown report is a claim
anybody can edit, from an engine nobody can identify, about a commit nobody recorded. The bundle
carries the verdict, the commit, the capability fingerprint an IT department actually approves, every
row with its published accuracy, and the refusals - then
`tewip attest --verify audit.json --key public.pem` checks it.

## And the half that gets it installed

It finds why each failing test failed (a real bug, a flaky test, the environment, test data, or a changed selector), says whether a test could ever fail at all, breaks your code to find out whether the tests would notice, reads what a migration will do to a live database, and gives one verdict on whether a change is done. Every answer carries its evidence and names what decided it: a deterministic rule, the AI model, or a person's correction.

What makes it worth installing is what it refuses to say. It answers *"cannot say"* rather than guessing, it will not narrow a test run it cannot prove safe to narrow, and every report ends with what it did **not** check. Every number below says where it came from, and the two columns come from different places. **Precision** is measured on strangers' real code — the projects pinned in [`corpus/expected.json`](corpus/expected.json), with every accusation checked by hand — except for eight rows that count planted decoys instead. The table's wording does not reliably tell you which is which, so [`engine/evidence/confidence.ts`](engine/evidence/confidence.ts) names the pinned repositories for every row that has them, and a row with none is a row counting decoys. **Recall** is measured on planted controls: each one twice, in the shape a published standard warns against and in the shape it recommends. It has to be, because recall needs the complete list of what is actually in the file, and nobody can know that for a stranger's repository — a check that found nothing there would be indistinguishable from a file with nothing in it. `vouch` is the exception: its recall comes from mutating real source and watching which real tests stop catching the mutation.

It works for every stack: Node.js (node:test, Jest, Vitest, Mocha), Python (pytest, including unittest-style tests), Java (Maven Surefire, JUnit 5), Go (gotestsum), .NET (`dotnet test`, TRX and JUnit), Ruby (RSpec), PHP (PHPUnit) and Rust (cargo nextest) — each of those runners is run for real in CI by [`.github/workflows/polyglot-fixtures.yml`](.github/workflows/polyglot-fixtures.yml) and Tewip is pointed at the report it actually produced ([the full list](QUICKSTART.md#not-using-playwright-every-stack-works)), plus Playwright in depth with traces, selector drift and verified fixes. Two things that list does *not* claim: **a native TestNG `testng-results.xml` is not a format Tewip reads** — it says so and tells you to point it at the Surefire report instead — and **Kotlin is not among the runners CI exercises**, though Kotlin under Maven or Gradle writes the same JUnit XML that Java does. It also reads the failure wording of the browser and component-test tools on top of those runners (Selenium, WebdriverIO, Cypress, Testing Library for React, Vue and Angular, Vue Test Utils, jest-dom and Jasmine), each read from the wording that tool really prints — the messages are in [`engine/test/driver-errors.test.ts`](engine/test/driver-errors.test.ts), including variants taken from public issue threads, and every one of them runs on every commit. What this does not claim: the wordings of these seven tools appear nowhere in the labelled failure data Tewip's triage accuracy is measured on — checked, and it is zero across the 8,041 records collected there, because those are all Playwright projects (`node eval/driver-wordings.ts`). The rules for these tools are checked against the wordings they print, not against a labelled corpus of their own.

| Where | How |
|---|---|
| **Terminal** | `npm install -g tewip-ai`, then `tewip explain report.xml`, `tewip ci owner/repo --pr 12`, `tewip mcp` |
| **VS Code, Cursor, Windsurf, VSCodium** | the Tewip extension ([download](https://github.com/hmamut39/tewip/releases/latest)): registers Tewip with the editor's AI assistant and adds 23 commands - explain a report, why CI failed on this branch, the risk review of your change, which flaky tests to quarantine, the security check, what a migration will do to a live database, whether everybody can use the interface, and the rest |
| **JetBrains, Claude, other AI assistants** | add the MCP server `tewip mcp`: 25 tools, including *has this happened here before?*, *is this requirement covered and passing?* and *what should be done next about this goal?* (see [editor setup](#use-it-from-your-editor-any-ide-that-speaks-mcp)) |
| **Any model, including none** | OpenAI, Claude, Gemini, Azure, or a model on your own machine with Ollama - no account, no key, and no source code leaving the building: `TEWIP_PROVIDER=ollama`. Three quarters of what Tewip answers calls no model at all. [How](#running-with-no-data-leaving-the-building) |
| **GitHub CI** | the Tewip Action: a comment on every pull request, an optional merge gate, verified fix PRs ([QUICKSTART](QUICKSTART.md)) |

Formerly *triage-agent*: the repository moved to `hmamut39/tewip`, and GitHub redirects the old address. See [ROADMAP.md](ROADMAP.md) for the plan.

**Status: built, and measured on other people's code.** Tewip collects failures from any framework, diagnoses them with rules first and a model only for what rules cannot settle, and turns that into work for each role: a CI comment and merge gate, test plans and verified tests, a flake dossier, a PR-risk review, security scanning, tickets in Jira, Rally, GitHub Issues, Azure Boards or Linear, checks generated from a Figma design, specifications written for people, and - opt in, and only when proved - fixes to test or application code. The fix loops are built and measured, not planned: on real labelled CI failures every one of 17 locator suggestions was the locator the developers themselves wrote, a wait fix is kept only after three passes in a row, and a change to application code is kept only when the failing test passes **and** the whole suite still does. It runs live in GitHub CI and answers questions from AI assistants through MCP. Accuracy, measured rules-only on 15 November 2026 across eight labelled datasets of real CI failures, ranges from **72.9%** (Gutenberg held-out) to **100%** (Penpot, on only 5 cases); the fresh Gutenberg set, frozen before labelling, is **83.1%**. The per-dataset table is in [`engine/measured.ts`](engine/measured.ts) and re-derives with `node eval/dataset-accuracy.ts`. Three things that figure is not. It is **not** the 86.1%–99.7% this file used to claim: those were measured with the model layer on, and not one of them reproduces today. The rules layer was unchanged wherever this project recorded it until Phase 179, which added one rule and is described below. What the model layer does is narrower than this file claimed for a day, in both directions. It is asked only what the rules refuse, and it mostly declines: across 1,961 labelled failures from seven projects it was asked 148 cases, **answered 31 and refused 117**, and of the 31 it answered **23 were right (74%)**. The sentence here once read "right on 7 of the 39 cases it decides" — 39 was what it was *asked*. Being asked is not deciding, and refusing is not failing. What it is not is a way to raise the headline: it declines so often that the rules-only figure above is the one worth quoting, and the 93.4% this file once claimed still does not reproduce. Per cause it is uneven — `REAL_BUG` 5 of 5, `ENV` 17 of 23, `TIMING` 1 of 3 — and it named `LOCATOR_DRIFT` and `TEST_DATA` thirteen times between them while being right **none** of those times, so since 15 November 2026 it is not allowed to claim either. That change left accuracy identical and cut the wrong causes people are shown from 21 to 8. The table is in [`engine/measured.ts`](engine/measured.ts) and re-derives with `node eval/model-layer.ts`. It is **not** re-derivable from a clean checkout, because the labelled failures are gitignored and are not in this repository. And it is **not** what the engine does per category — it finds **44 of 119** real bugs — better than one in three, up from one in seven on 15 November 2026 — and refuses most of the rest, which is the number actually worth reading, and it is in [eval/README.md](eval/README.md). That rise came from a single rule: where no other rule applies and a failure is an assertion about a value that names no element, on a test whose history is a clean failing streak, it is a real bug. Measured across every labelled corpus it fires 27 times and is right 27, including on a corpus it was not chosen from, and the number of failures put in the wrong category did not move. Its first draft had no history guard, scored 100% on the four harvests it was chosen from, and was right 4 times out of 19 on the one it was not; that is what the guard is for.


## If your CI already writes a coverage report, point Tewip at it

Tewip decides what a test reaches by following imports, which is a fact rather than a name match -
and which cannot see a test that posts a GraphQL query, hits an HTTP route or renders a controller.
On a Django, Rails or Spring codebase that is most of the suite, so `tewip done` used to answer
*"cannot say"* to the question that matters most.

It is narrower than that, and the report now says so. Following an import means finding `from x`,
`import x` or `require(x)` in a test. C# writes `using Bit.Core;`, Go imports a package and never a
file, in Java an import is never a path, and Ruby's `require_relative` is not `require(`. Sampling
25 source files evenly through each corpus repository, **not one import resolved** in keycloak
(1,958 test files), bitwarden-server (1,173), gin (38) or discourse (765), against 26 of 25 in
immich and 10 of 25 in dispatch. So in those languages a zero means *not read*, and `done` reports
it as "not checked" with that reason rather than as "nothing tests this".

A coverage report settles it, and CI almost certainly produces one already. Nothing to configure:

| format | written by | found at |
|---|---|---|
| `lcov.info` | JavaScript, TypeScript, Rust, Go, C++ | `coverage/lcov.info`, `lcov.info` |
| Cobertura `coverage.xml` | pytest-cov, coverlet (.NET), simplecov | `coverage.xml`, `coverage/coverage.xml` |
| JaCoCo | Java, Kotlin | `target/site/jacoco/jacoco.xml`, `build/reports/...` |
| Clover | PHPUnit | `clover.xml`, `build/logs/clover.xml` |

With one present, `done` stops guessing:

```
### Is the changed code tested?

Yes: the suite executes saleor/graphql/utils/sorting.py.

_Decided by coverage.xml, which records what ran rather than what imports what._
```

and it will say the opposite just as plainly - *"is in coverage.xml with no line executed, so the
suite runs none of this"* is a **not ready**, not a shrug.

**What a coverage report cannot do.** It records which lines ran during the whole suite, not which
test ran them, so it answers *"is this code tested"* and not *"which tests would notice a change
here"*. `tewip pick` still narrows from imports and still refuses to narrow when it cannot show the
rest are unaffected. A report from a different checkout is ignored rather than believed: if the files
it names are not on disk, Tewip says nothing instead of reporting the whole change as untested.

## Running with no data leaving the building

A hospital, a bank or a government department usually cannot send source code to a hosted API, and
that is most of who this is built for. Tewip runs against a model on the same machine:

```bash
# once
curl -fsSL https://ollama.com/install.sh | sh     # or ollama.com for Windows and macOS
ollama pull qwen3:8b

# then
export TEWIP_PROVIDER=ollama
tewip done --diff main...HEAD
```

No key, no account, no network call off the machine. `TEWIP_BASE_URL` points the same path at
LM Studio, vLLM, llama.cpp's server, or anything else that speaks the OpenAI shape.

**What changes and what does not.** The deterministic layers - `vouch`, `schema`, `access`, `perf`,
`standards` - call no model at any time, with any provider, and are unaffected. Only the parts that
need judgement use one: explaining a failure, writing a test, drafting a plan. A smaller local model
is less accurate at those than a frontier one, and Tewip says which layer decided every answer, so
the difference is visible rather than hidden.

A local model is also less likely to be *constrained* to the schema it was asked for: some backends
accept the request and quietly do not enforce it. Tewip reads a reply that arrives inside a markdown
fence or after a sentence of preamble, and still refuses one with no JSON in it at all.

## What it costs

Most failures never reach a model. On 3,556 real CI failures from six public projects, the
deterministic rules answered **75.1%** on their own - and on the labelled ones they answered
correctly **1,979 times out of 2,012 (98.4%)**. A rule-answered failure costs nothing, explains
itself, and gives the same answer every time.

Only the remaining quarter is sent to a model, so triaging **1,000 real failures costs about
$1.12** at gpt-5.4-mini's published price. That is measured, not estimated: three real uncached
calls on held-out failures billed 3,624 prompt and 499 completion tokens each. A real week costs
less, because a failure that repeats is answered from cache, and a failure someone has corrected
never goes to the model again.

Tewip prints what every command costs, caps its own spend, and works with no key at all - the rules
run on their own and everything they cannot settle is left as UNKNOWN rather than guessed.

## Start here

```bash
npm i -g tewip-ai
cd your-project
tewip
```

`tewip` on its own looks at **your** project and names the two or three commands that will tell you
something, with your own paths in them — and says plainly what it cannot answer here. It reads the
directory and stops: nothing is run, nothing is written, about a second.

```
Here is what Tewip can tell you about **this** project, in the order worth doing.

**1. `tewip vouch`**
282 test files here (282 JavaScript or TypeScript). This reads them and names the ones
that cannot fail - no model, a second or two.

**2. `tewip schema --diff main...HEAD`**
165 migrations here (165 SQL). This says what a change would do to a live database
before it runs.

## What it will not do here
- No k6, JMeter or Lighthouse report was found. Tewip judges one you produce; it does
  not run load tests itself.
```

Everything below is the full list, for when you want it.

## Use it in your project

**Giving it to your team (or another company): [TEAM-GUIDE.md](TEAM-GUIDE.md)** — what to install, what each role uses it for, and what it never does.

**Putting it on a real repository: [QUICKSTART.md](QUICKSTART.md)** — ten minutes, copy-paste, and what to check on the first failing run.

### 1. In GitHub CI (developers, SDETs, DevOps)

Tell Playwright to write a blob report in CI. It's a built-in reporter, so there's no triage-agent code in your config:

```ts
// playwright.config.ts
reporter: process.env.CI ? [['list'], ['blob']] : 'list',
use: { trace: 'retain-on-failure' },
```

Then add one step after your tests:

```yaml
permissions:
  contents: write        # only needed for autofix
  pull-requests: write
  issues: write
  actions: read          # lets it read the failed job's log when no test report was written

steps:
  # ... checkout, install, npx playwright test ...
  - name: triage-agent
    if: always()
    uses: hmamut39/tewip@main
    with:
      openai-api-key: ${{ secrets.OPENAI_API_KEY }}   # optional: without it only the rules run
      autofix: 'true'                                  # optional: verified locator-fix PRs
```

**Run the verdict verbs in CI** (Phase 38, new) — one step, as many checks as you want:

```yaml
- uses: hmamut39/tewip@main
  with:
    mode: check
    checks: schema, access, vouch     # or: done, standards, perf, or `all`
    gate: blocking                    # optional: fail the job on what a verb calls blocking
```

Every check runs even when an earlier one found something, so a pull request gets the whole picture
in one push. The gate is deliberately narrower than the report: it fails only on what the verb itself
calls blocking, because a gate that fires on advice teaches a team to pass `continue-on-error`. A
check with nothing to look at says so and never fails the job — no migrations in the diff is not a
pass.

> **Use `@main` or `v0.46.0` or later.** Every tag before that shipped an `action.yml` whose
> description contained an unquoted colon, which YAML reads as a nested mapping — the runner answered
> *"Failed to load action.yml"* and the action never ran. It is fixed, and there is now a test over
> the manifest so it cannot come back.

On every run, the action:
- **Developers:** posts one diagnosis comment on the pull request and keeps it updated. For each failure it says whether the change likely caused it, why, and what to do next.
- **SDETs:** writes the triage board into the job summary.
- **DevOps:** collects environment failures (server errors, connection resets, outages) in **one** GitHub issue, and each new run adds a single grouped comment to it.
- **The tests in the pull request:** on a PR it reads the test files the change touched and says which
  of them could never fail - an unfinished expectation, a value compared with itself, a test that
  discards its own failure, one that never runs. It says nothing when they are all sound, and it says
  it **even on a green run**, because "all tests passed" is the exact sentence that needs qualifying
  when one of them cannot fail. Needs `fetch-depth: 0` on `actions/checkout` so the diff can be read;
  without it the section is skipped rather than guessed at. Any such test also enters the attestation
  as a refusal, so a release decision taken from the bundle cannot rest on a test that proves nothing.
- **What the change would slip past (`prove: true`):** breaks the source files the pull request touched
  in small deliberate ways, runs the tests that cover them, and reports every change none of them
  noticed - "these 2 changes to your code would have slipped past your tests", with the lines. Off by
  default because each change costs a real test run; `prove-budget` (default 300s) caps the whole
  thing, and it says which files it did not reach rather than implying they were clean. Every file is
  put back exactly as it was. Each unnoticed change also enters the attestation as a refusal: a line
  nothing checks is not a line this bundle can claim was verified.
- **Evidence, every run:** the Action writes an attestation into its artifact - the claims with
  their evidence and which layer decided each, what Tewip **refused** to decide, and what it did
  not check at all. Nothing enters it that Tewip did not verify itself, so a release decision can
  be taken from it without opening CI.
- **Fixes (`autofix: true`):** for drifted locators that the deterministic rule matched to a renamed element, it rewrites the locator, re-runs that test, and opens a separate pull request with the changes that passed. It never merges and never edits application code.
- **Every role:** uploads all role views as the `tewip-report` artifact.
- **When the job dies before any test runs** (an image that would not pull, a runner out of disk, a service container that never came up): it reads the failed job's log and names the cause, instead of leaving a red X with no explanation.
- **History:** keeps the run history in the Actions cache, never in git.
- **Corrections:** reply to the agent's comment with `/triage CATEGORY #n reason` (e.g. `/triage TIMING #2 flaky on CI`). It stores that with the history and, next time that test fails the same way, gives the person's answer instead of its own, naming them and their reason. A corrected failure also costs nothing: it never goes to the model again.

For **senior engineers, architects and leads**, add a scheduled workflow with `mode: report`, for example weekly. It builds the engineering-quality, architecture and risk-digest views from the stored CI history, reusing earlier diagnoses so it makes no repeat AI calls. The views are kept in one GitHub issue that each report updates:

```yaml
on:
  schedule: [{ cron: '0 6 * * 1' }]
  workflow_dispatch:
permissions: { contents: read, issues: write }
jobs:
  report:
    runs-on: ubuntu-latest
    steps:
      - uses: hmamut39/tewip@main
        with: { mode: report }
```

The report reads the history cache of the branch it runs on, usually the default branch.

The repository needs "Allow GitHub Actions to create and approve pull requests" enabled for fix PRs. Pull requests opened by the workflow token don't trigger CI themselves; the agent verified each change by re-running the test before opening the PR. It was first proved end to end on a private practice repository, which is why there is no link to click here. If this repository is private, other repositories can only use the action when Settings → Actions → Access allows it.

### As a Claude Code plugin (no account, no marketplace approval)

```bash
claude plugin marketplace add hmamut39/tewip-plugin
claude plugin install tewip@tewip
```

That is the whole publication process. A marketplace is a `.claude-plugin/marketplace.json` file in a git
repository, so Tewip publishes one at
[hmamut39/tewip-plugin](https://github.com/hmamut39/tewip-plugin) - nobody has to approve it, and there
is nothing to pay for. That repository holds the plugin only: a manifest, five skills and a pointer to
the npm package, so it stays small. The plugin brings Tewip's MCP server and five skills that tell Claude Code
*when* to use it: before claiming a change is done, when a test fails, when a change touches a migration, when
something may have got slower, and when a change touches an interface somebody has to be able to use. It costs
about 410 tokens per session until a skill is actually needed.

The MCP server runs from the published package, pinned to the plugin's own version
(`npx -y tewip-ai@<the plugin's version> mcp`), so the plugin stays small and a plugin you pinned runs
the Tewip you pinned. `scripts/sync-version.ts` moves that pin on every release, because a pin maintained by
remembering goes stale and a stale pin reads as deliberate. It used to say `@latest`, and Tewip's own
ASI04 check is what found it.

### The editor extension (VS Code, Cursor, Windsurf, VSCodium)

**Open the Extensions pane and search for "Tewip".** It is in both registries, so that works in
VS Code, Cursor, Windsurf, VSCodium, Gitpod and Eclipse Theia:

- **VS Code** — [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=hmamut39.tewip)
- **Cursor, Windsurf, VSCodium, Gitpod, Theia** — [Open VSX](https://open-vsx.org/extension/hmamut39/tewip)

Or install the `.vsix` attached to any [release](https://github.com/hmamut39/tewip/releases) with
**Extensions: Install from VSIX…**. Either way it needs the command line: `npm install -g tewip-ai`.

Press `Ctrl+Shift+P` and type "Tewip" for: *Is this work done?*, *Can everybody use this?*, *Could
these tests ever fail?*, *Would the tests catch a bug in this file?*, *Which tests could notice this
change?*, *What will this migration do to a live database?*, *Why did CI fail on this branch?*, and
more. The editor's AI assistant also picks Tewip up as an MCP server with nothing to configure.

### 2. From any AI assistant, through MCP (the whole IT team)

`mcp/server.ts` is a read-only [Model Context Protocol](https://modelcontextprotocol.io) server. Anyone on the team can ask their own assistant about test failures, in the editor or chat they already use:

| Ask your assistant | Tool it uses |
|---|---|
| "Why did CI fail on PR 12 in our-org/web?" | `github_ci_report`: the latest CI report for that PR, plus any verified fix PR |
| "Explain the failing checkout test" | `explain_failure`: root cause, confidence, evidence, history on this commit vs others, next action |
| "What should I fix first from the last run?" | `triage_board` (SDET) · `pr_impact` (developer) |
| "Is the test environment broken?" | `environment_report` (DevOps / SRE) |
| "Can we release?" | `release_readiness` (business / UAT) |
| "Where is our test suite fragile?" | `quality_report` (senior / principal) · `architecture_report` (architect) · `risk_digest` (lead) |
| "Write a test plan for the checkout feature in C:\work\shop" | `test_plan`: risks and scenarios grounded in that project's tests, code and pages; saved in its `.tewip` folder |

Setup, after `npm install`:

- **Claude Code** in this repo: [.mcp.json](.mcp.json) is already here, so approve `tewip` when asked. From anywhere else, run `claude mcp add tewip -- tewip mcp` (installed), or `claude mcp add tewip -- node /path/to/tewip/mcp/server.ts` (from a checkout).
- **Claude Desktop, Cursor, VS Code, and other MCP clients:** add a stdio server with command `tewip` and args `["mcp"]`, or command `node` with args `["/path/to/tewip/mcp/server.ts"]` from a checkout.

`github_ci_report` uses the `gh` CLI login on your machine. The other tools read the datasets under `data/`, and the AI layer uses `OPENAI_API_KEY` from `.env`.

## Use it from your editor (any IDE that speaks MCP)

**VS Code, Cursor, Windsurf and VSCodium:** install the Tewip extension (`extensions/vscode`, packaged as `tewip-<version>.vsix`: *Extensions → … → Install from VSIX*). It registers Tewip as an MCP server by itself, so the assistant can use it with no configuration, and adds 23 commands to the palette — *Explain a test report…*, *Why did CI fail on this branch?*, *Is this work done?*, *Could these tests ever fail?*, *What will this migration do to a live database?* and the rest; type "Tewip" to see them all.

**Every other MCP client** (JetBrains IDEs 2025.2+, Claude Code, Claude Desktop, or an editor without the extension) takes one entry. With Tewip installed from its release file (`npm install -g tewip-<version>.tgz`), the command is simply `tewip mcp`; from a checkout, point at `cli/tewip.ts`:

Point the entry at this checkout with an absolute path (the server resolves its own data, so the editor's working directory does not matter). **VS Code** uses its own shape, with a `servers` key and a `type`; put it in the workspace's `.vscode/mcp.json`, or in your user-level configuration (command *MCP: Open User Configuration*) to have it in every window:

```json
{
  "servers": {
    "tewip": { "type": "stdio", "command": "tewip", "args": ["mcp"] }
  }
}
```

**Cursor, Claude Desktop, Windsurf and most other clients** use the `mcpServers` shape (Cursor: Settings → MCP):

```json
{
  "mcpServers": {
    "tewip": { "command": "tewip", "args": ["mcp"] }
  }
}
```

- **JetBrains** (IntelliJ, WebStorm, PyCharm 2025.2+): Settings → Tools → MCP Server.
- **Inside this repository** nothing is needed for Claude Code: `.mcp.json` is already set up.

Then ask, in plain language: *"why did CI fail on my PR?"*, *"which tests are flaky in checkout?"*, *"is the main branch safe to release?"*. You can also ask it to *"write a test plan for the checkout feature in C:\work\shop"*: the `test_plan` tool plans from that project's real tests, code and pages, and saves the plan in its `.tewip` folder. Every other tool is read-only, and `github_ci_report` reads the report the Action uploaded, so you can ask about a repository's CI **without cloning it or opening the Actions page** (it uses your `gh` login).

## Plan and write tests (Phases 6 and 7, new)

Run these inside your project. Both need `OPENAI_API_KEY`, and both print what they cost.

```bash
tewip plan "Checkout: a signed-in shopper pays by card and gets a receipt" --url http://localhost:3000/checkout
tewip write                        # tests for the plan's "to automate next" scenarios
tewip write --only CO-002,CO-004 --framework pytest
```

- **`tewip plan`** reads what is really there: the tests you already have (in any language), the change (`--diff main...HEAD`), the live pages (what a user sees on each page, via Playwright), and the failures Tewip has diagnosed in this project before. The plan lists risks and scenarios by priority. A claim that a scenario is "already covered" is checked against your real test names, and dropped if no such test exists. Saved to `.tewip/plans/` as Markdown to review and JSON for `write`.
- **Does a plan catch real bugs?** Measured on 18 real pull requests that were later found to have
  broken something: the repository is fetched at the pull request's own head, the plan written from
  the diff a reviewer saw, and nothing about the bug is known to it. **In 8 of the 9 pairs that
  could be judged, a scenario named the bug** - in `matrix-org/complement`, `NLnetLabs/domain`,
  `Bioconductor/rhdf5`, `Try/OpenGothic` and others. One pull request was titled "Resolve nightly
  warnings" and the plan still found the behaviour change hidden inside it. The caveats are real
  and written out in [ROADMAP.md](ROADMAP.md): nine judged pairs is a small sample, Claude did the
  judging rather than each project's engineers, and the one miss is the interesting case - when a
  pull request's *intention* is wrong, a plan grounded in that intention agrees with it.
- **`tewip write`** writes each scenario as a test in **your** framework and style: Playwright, Cypress, WebdriverIO, Angular, Jest, Vitest, pytest (with Selenium or Playwright), JUnit on Maven or Gradle (Selenium, Spring Boot), .NET or Go. It copies the style of an existing test and uses only elements seen on the real page. Front-end apps get component tests the way their own tests are written: React, Vue or Svelte with Testing Library under Jest or Vitest, and Angular through `ng test` (Karma and Jasmine, or Vitest). A project with both e2e and unit tests gets browser tests when the plan read pages, and unit or component tests when it did not. Then it runs the test. A draft is **kept only if** it passes every run (3 by default) **and** fails once its main check is broken on purpose, because a test that cannot fail is worse than no test. A failing draft is repaired from the real error, twice at most. If the test looks right and the app does something else, Tewip reports a **possible bug** instead of weakening the test until it passes. Kept tests are new files beside yours, for you to review and commit; nothing is committed, and no application code is touched.

## Check the page against the design (Phase 11, new)

```bash
tewip design "https://www.figma.com/design/KEY/Checkout?node-id=12-34" --url http://localhost:3000/checkout
tewip design frame.json --frame "Sign in"     # a saved frame, no Figma token needed
```

Tewip reads the frame (Figma's REST API, read only, `TEWIP_FIGMA_TOKEN`) and the running page
(its accessibility snapshot, which is what a screen reader and a test both see), and says where they
disagree: `the design says button "Sign in", the page says button "Log in"`. It checks the words the
design specifies, the controls its layer names imply, and the regions its sections imply - never
pixels, colours or spacing, because a design tool and a browser do not measure those the same way.
No model is called, so it costs nothing and answers the same way every time.

Measured on four real design/page pairs (a public repository's Figma exports and the pages built
from them): 38 checks, **0 differences reported on pages that match their design**, **11 of 11 real
drifts caught** (a renamed control, a dropped sentence, a word swapped inside a sentence, a region
that lost its markup) and **5 of 5 harmless changes ignored** (capitals, extra spaces, a button
implemented as a link, reordered sections). No designer has judged the output yet, so the roadmap's
own metric is still open.

## More runners: Robot Framework, JMeter, k6 (new)

Tewip now reads **Robot Framework's output.xml**, **JMeter's .jtl** and a **k6 summary** as well as
JUnit XML, TRX, NUnit and Playwright's own reports. A load test does not fail test by test, so a
JMeter report becomes one line per request ("4 of 5 requests failed, an assertion failed") and a k6
run becomes one record per crossed threshold, with the number that crossed it.

Appium and Selenium need no importer: those suites report through Mocha, pytest or JUnit, which
Tewip already reads, and their own error messages ("Could not find a connected device", "stale
element reference") are already understood.

Each reader was checked against real reports published in public repositories, which is how three
defects were found before release - a Robot timestamp that is not a date, k6's numbers living under
`values`, and a JMeter line that read "mostly 200" when an assertion had failed.

## Tell it when it is wrong (new)

```bash
tewip correct diagnosis "checkout charges twice" TEST_DATA "the fixture has stale prices"
tewip correct flaky "adds an item" fix-now "it is a real race, not flakiness"
tewip correct security "src/config.ts:12" noise "that is a sample key in a fixture"
tewip correct --list
```

Tewip answers with **your** decision from then on, and says it was yours: *"TEST_DATA, confidence
1.00, source: corrected by a person"*. Corrections live in your project, so they belong to the team;
the newest one wins, so changing your mind is just saying so again.

**A correction changes what Tewip says, never what it does on its own** — it will not change code,
quarantine a test or file a ticket because you corrected it.

## What your corrections add up to (new)

```bash
tewip learn                      # where Tewip is systematically wrong, from what you corrected
tewip learn --labels labels.jsonl  # your corrections as labelled examples, to measure a change against
```

One correction fixes one failure. Twenty of them say which rule to change. `tewip learn` groups
them - "45x said REAL_BUG, you said TIMING; rule `locator-drift` decided 27 of them; from 11
different tests" - and points at the rule to read, with three of the real failures underneath.

It will not pretend. Fewer than three corrections of the same shape is "not yet a pattern", not a
finding; when no single rule is behind a group it says a rule is *missing* rather than blaming one;
and it tells you how many different tests a pattern came from, because one flaky test corrected six
times is one piece of evidence, not six.

## Build a feature, test first (new)

```bash
tewip build "naturalsize should take a sep argument that goes between the number and the unit"
tewip build --issue PROJ-123    # build from the ticket's own description and acceptance criteria
tewip build "..." --pr          # commit the proved work on its own branch, open a draft PR
tewip build "..." --dry-run     # prove it, show the patch, leave nothing on disk
```

Tewip writes the **test first** and runs it. **If that test passes, it stops and keeps nothing** —
a test that passes before the feature exists is testing nothing. Then it writes the smallest code
that makes the test pass, and keeps the work only if the new test passes *and* nothing that was
passing has started to fail. Otherwise every file goes back byte for byte, including the test it
wrote. Nothing is ever committed.

Tried on two real public projects: it added a trailing-slash rule to **unjs/ufo** (4 lines,
TypeScript, $0.18) and a `sep` argument to **python-humanize** (2 lines, Python, $0.10), each with
its own failing-then-passing test and the project's whole suite still green. Asked for something
that already worked, it stopped after one model call and kept nothing.

It also refuses a feature that does not belong here at all. Handed a real Apache ticket about a
Flink HTTP sink, a URL library got an "HTTP sink" built into it - test passing, suite green, every
proof rule held, because when Tewip writes *both* the test and the code it can always make a
self-consistent pair pass. So before writing anything it now asks whether the words of the feature
mean anything in this repository, and refuses for free when they do not.

The old promise was *"it can't touch your code"*. The new one is *"it can't change your code without
showing you it works"*.

## Before anyone reads the diff (new)

```bash
tewip review --diff main...HEAD
```

Which tests cover this change and **how** (they import the file, they import the package that
exports it, or their words merely match); which of them have flaked before, so a red run is not
blamed on your change; what has gone wrong in these areas before; what nothing tests at all; and the
command to run the telling tests first. From your project's own history, so it costs nothing.

Measured on **16 real commits** from two public projects, where the developers changed source *and*
its test: given only the source files, Tewip **named the right test in 16 of 16, ranked it first in
12**.

It also shows **the checks a change renegotiates** — every test assertion the diff rewrites,
withdraws or renames, with the old text beside the new one. A test written earlier is behaviour
someone agreed on, and this is the one thing in a review that the change's own description cannot
account for: everything else reads the change's account of itself. It never passes judgement — tests
change for good reasons — it asks which of them the author intended.

Alongside it, **the decisions a change alters outside its tests**: a guard that refused something,
a value other code falls back on, a limit that decides behaviour under load, a version or runner
pinned on purpose. Same rule - only things that already existed, never additions - and the same
question rather than a verdict.

Both came out of a measurement rather than an idea. Of 18 real pull requests later found to have
broken something, the one Tewip's test plan missed was one whose *intention* was wrong: it changed
a freshness rule, changed the tests to match, and was reverted the next day.

**What these checks are not is a predictor**, and the measurement says so plainly. On 14 pull
requests known to have caused a regression they speak up on 4; on 30 ordinary merged pull requests
from the same repositories, on 9 - 29% against 30%. A change that alters an agreement is not more
likely to be broken. What they do is put those alterations in front of a person: on the ordinary
set they surfaced 23 of them, among which a `raise SystemExit` guard that was deleted, a semaphore
dropped from 4 to 1, and a CI runner image moved. No model is called, so this costs nothing.

## Which flaky tests to quarantine, and what they cost (new)

```bash
tewip flaky --days 30        # the dossier: quarantine, fix, or watch - with the evidence
tewip flaky --apply          # writes the quarantine line into the test file
```

Other tools count retries. Tewip already decided *why* each failure happened, so it can say: this
test failed in 161 of 647 runs **across 109 different branches** - that is the test, not your
change - and quarantining it gives the team back 148 CI minutes a week. It refuses to hide a test
that mostly fails (that one is broken, not flaky) and **never** quarantines a test whose failures
looked like a real bug.

Measured on three real projects' CI history (Gutenberg twice, Supabase): 76 tests proposed for
quarantine, **zero of them containing a single real-bug failure**, giving back roughly 34, 148 and
1,178 CI minutes a week. It also tells you when a quarantined test has stopped failing and should
come back - the half nobody ever does.

## Bugs filed back, and test cases where your team keeps them (Phase 10, completed)

```bash
tewip bugs report.xml --project SHOP             # shows what it would file; nothing is created
tewip bugs report.xml --project SHOP --create    # files them
tewip jira plan.json --export xray --out cases.csv    # or --export zephyr
```

`tewip bugs` files a ticket only for failures **it** diagnosed as a real bug, with the error, the
evidence and the run link. A flaky test or a broken environment is deliberately not filed - that is
the point of diagnosing first. The same failure is never filed twice: the second sighting is a short
note on the ticket Tewip itself opened. A dry run needs no Jira account at all.

`--export xray|zephyr` writes the plan's scenarios as the CSV those tools import, one row per step.
No account, no network; importing stays your step.

## Security: which findings actually matter (Phase 9, new)

```bash
tewip secure                              # secrets + npm audit / pip-audit / osv-scanner, triaged
tewip secure --url http://localhost:3000  # also check the running app
tewip secure --zap-report zap.json        # and triage an OWASP ZAP baseline report
tewip secure --gate                       # fails a build only on what needs a person now
```

Scanners are good at finding things and bad at saying which of them matter. Tewip runs the ones your
project already has and sorts every finding into **act on this now**, **real but not reachable**
(a dev dependency, a package nothing imports, a file git does not track), **noise** (a placeholder
from a README), or **accepted** (a person already judged it, in a file only people write). Each
verdict carries the evidence. No model is called, so it costs nothing, and **a credential is
located, never printed**.

With `--url` it also checks the running app the way a browser would: security headers, cookie
flags, and the files that must never be served (.env, .git). No payloads, no fuzzing, no login
bypass - and **an address that is not your machine is refused** unless you say `--i-am-authorised`.
For the deep scan it prints the OWASP ZAP command and triages ZAP's report rather than pretending
to be a scanner.

Measured on the gitleaks project's own labelled samples, for the credential kinds Tewip covers:
**50 of 54 real credentials found**. The web check found **8 of 8 planted weaknesses** in two local
apps and reported **nothing** about the carefully served one; on four real public homepages its
report matched the headers those sites actually send, every time. Four defects that corpus exposed are fixed; the four still
missed are things that are not credentials (an unsigned token, a Stripe *test* key). It never claims
a project is secure - it prints what it checked and what it did not.

## Epics, stories and acceptance criteria (Phase 14, new)

```bash
tewip spec "Readers can search the library and open a result"
tewip spec "..." --project PROJ            # shows what it would file in Jira
tewip spec "..." --project PROJ --create   # files the epic and its stories
```

An epic, user stories and Given / When / Then acceptance criteria, written from your code, your
tests and your failure history. Anything it says the system **already** does carries a quote from a
file it read, and Tewip checks that quote word by word; what it cannot quote becomes an open
question instead of a confident sentence. It writes no estimates, dates or business cases, because
it cannot check them.

Measured on three real projects: 15 stories, 49 acceptance criteria, and of 46 claims about existing
behaviour, **22 were kept with a checkable quote and 24 were turned into open questions**.

## Any CI, your chat, and your own machine (Phase 13, new)

```bash
tewip report report.xml --gate      # GitLab CI, Jenkins, CircleCI, Azure, Bitbucket, Travis, Drone
tewip watch --cmd "npm test"        # beside your editor: explains each failure as it happens
tewip note --days 7                 # the weekly quality note for a lead - free, no model calls
```

`tewip report` reads which CI it is in from that platform's own variables, prints the triage board,
writes it to a file, appends it to the job summary, and with `--gate` fails the build **only** on
failures that are not known flaky or environment noise. On GitLab it posts the diagnosis as one
merge-request note and edits that same note next run instead of piling up. With
`TEWIP_SLACK_WEBHOOK` or `TEWIP_TEAMS_WEBHOOK` it tells the team's chat - and says nothing at all
when no failure needs a person, so nobody mutes it.

## Fix the code, but only when the tests prove it (Phase 12, new, opt-in)

```bash
tewip fix --code report.xml          # shows the patch; your files are left as they were
tewip fix --code report.xml --apply  # leaves the proved change in your working tree
```

Tewip has refused to touch application code since day one. This is the one exception, and it only
runs when you type `--code`. It takes a failure **it** diagnosed as a real bug (0.85 confidence or
more), finds the file the failure points at, asks for the smallest change, and then proves it: the
failing test must pass **and** the whole suite must still pass. It will not edit tests,
configuration, CI files, lockfiles, migrations or anything with secrets in it, because a test going
green after changing those proves nothing. If it cannot prove a change, it explains the bug instead
and puts your file back byte for byte. It never commits and never merges.

Measured by replaying **16 real bug fixes** from two public repositories, in two languages: the
commit before each fix, with only that fix's tests, so the real bug really reproduces.

| Project | Language | Bugs | Proved by the tests | Right file |
|---|---|---|---|---|
| unjs/ufo | TypeScript, Vitest | 8 | **8** | 8 of 8 |
| python-humanize/humanize | Python, pytest | 8 | **8** | 8 of 8 |

Every change is small (1 to 16 lines, median 4) and most are what the developers themselves wrote.
**No wrong fix was offered**: anything that could not be proved was thrown away and the file put
back byte for byte.

### How often this fires on a real CI report: never, so far

That table measures the patch — given a failure that really is a bug, can Tewip find the file and
prove a change. It does not measure how often a real CI report gets that far, and those are
different questions. `node eval/autofix-reach.ts` measures the second, over 2,358 labelled failures
from seven datasets:

| | |
|---|---|
| diagnosed a real bug at all | 36 (1.53%) |
| **confident enough to change code (0.85+)** | **0 (0.00%)** |

Every one of those 36 sits below 0.70. The reason is deliberate and measured: the only rule that
reports a real bug is calibrated at **0.40**, because that is how often it is right (10 of 26), and
the model layer is capped at 0.45 so that its answers always route to a person. Nothing in a CI
report reaches 0.85, so on real failures this command reports that nothing is eligible and points
you at `tewip explain` instead.

**That is the gate working, not failing.** Phase 56 measured why, over 471 labelled failures: a real
bug sits at its 3–6% base rate in *every* bucket of the evidence visible when a test fails. Nothing
there separates a real bug from flakiness well enough to justify editing somebody's code, so the
honest answer is to decline. The machinery is built and proved; it stays dormant until a diagnosis
good enough to act on exists. If you want it to run today, supply the diagnosis yourself — it fires
on what **it** is confident about, and it is confident about very little, on purpose.

## The one document an auditor asks for (Phase 151, new)

```bash
tewip evidence --out pack.md --json pack.json
```

Running six commands and reading six reports is not what anybody asks an IT department for. A
customer security questionnaire, a supplier review and an EU AI Act technical file all want the same
four answers about one repository, with some stated reason to believe each one:

- **What ships** — every dependency and its licence, which of them need a lawyer, and what the
  container installs on top of the code.
- **What it is allowed to do** — the tools a model can call, which of them cannot be taken back,
  whether anything anywhere asks a person first, and what the infrastructure permits.
- **What breaks if it ships** — migrations that would break the version still running, published
  interfaces that changed under somebody else's client, credentials that are committed and reachable.
- **Who approved it** — who ran what, whether that log has been edited since, and which findings a
  person wrote down as judged.

Then the part no other tool prints: **how much each line above is worth.** Nothing found is not
evidence of anything on its own — a check that finds nothing scores perfect precision, and a reader
cannot tell a careful answer from an empty one. So each claim carries the precision and recall that
check scored against a list somebody else published (the W3C's numbered failure techniques, the
database manuals, each provider's own token format, each framework's own quickstart), and names the
harness that re-derives the number. Checks with no measured recall yet say so by name rather than
sitting silently in the table.

A check that could not run says so **in place of its answer**:

```
- committed credentials (tewip secure) — not run, because --quick was given and it reads every
  source file, and asks git about each candidate. This is not a finding of nothing
```

That is the whole discipline of the pack. It gets signed and sent to somebody who will not re-run
it, so an empty section reading as a clean one is the one defect it cannot have. There is also no
overall pass or fail: a single word would be worth no more than the weakest check behind it, and a
reader would stop at the word.

```bash
tewip evidence --key ./private.pem --json pack.json    # sign it
tewip attest --verify pack.json --key public.pem       # check it
tewip evidence --quick                                 # seconds, not a minute, and says what it skipped
tewip evidence --gate                                  # non-zero when something needs a person
```

The seal covers the document itself, so editing a finding out of the pack makes verification fail.
A dirty working tree is stated at the top, in those words: a pack that named a commit while
uncommitted changes were on disk would be a false statement about a real artifact, and signing it
would only make the falsehood portable.

## One bundle a release manager can read (Phase 15)

```bash
tewip attest --out attestation.md
```

Everything Tewip knows about a build, in one file: which tests ran, what each failure was, which
rule or which model decided it, **what it refused to decide**, and what it never looked at. The
refusals are the point - a tool that never says "I could not tell" has nothing worth attesting,
because every line it writes might be a guess.

The bundle carries a digest, and an Ed25519 signature when you give it a key:

```bash
TEWIP_ATTEST_KEY=./private.pem tewip attest            # sign it
tewip attest --verify attestation.json --key public.pem  # check it
```

A digest is not a signature and Tewip says so: without a key it tells you the bundle is undamaged,
not that nobody edited it. Editing a claim out of a signed bundle makes verification fail and exit
non-zero. Every CI run writes one of these automatically.

## Is this incident covered by a test? (Phase 16)

```bash
tewip incident sentry-issue.json
```

Reads a Sentry payload, an OpenTelemetry span or a plain stack trace, finds the test that should
have caught it, and answers with one of four verdicts: **reproduced**, **passed** (the test ran and
did not catch it, which is worse news), **failed differently**, or **never ran**. It does not say
"probably covered".

## What did we decide about this last time? (Phase 17)

```bash
tewip recall "the login test that keeps flaking"
```

Every correction your team ever gave Tewip is kept. Ask, and it answers with your own decision from
then, and says it was yours - not its. It never acts on a correction by itself.

## From the ticket to the run (Phase 18)

```bash
tewip trace --only "SHOP-12"
```

Joins the test plans Tewip wrote to the tests that cover them and the runs that attempted them. A
scenario counts as covered only when a real test can be named, and passing only when a real run
attempted it; everything else says what is missing. No model, no cost.

## Is this work actually done? (Phase 24)

```bash
tewip done --diff main...HEAD            # one verdict
tewip done --prove --strict              # also break the code, and fail the build unless ready
tewip done --json done.json              # a sealed verdict that can be checked later
```

Tewip can answer six questions about a change. A team reviewing an agent's pull request has to run six
commands and assemble the answer themselves - which in practice means they run none and merge on a
green tick. `done` is the assembled answer:

```
# Is this work done? Not ready

| Question                                   | Answer      |
| Is anything failing?                       | not checked |
| Is the changed code tested?                | yes         |
| Can the tests in this change fail?         | no          |
| Would the tests catch a bug in this code?  | no          |
| Is what was asked for covered?             | not checked |
```

That is a real run on a change where **all three tests passed**. One of them was `assert.ok(true)`, and
three deliberate changes to the new code went unnoticed by the suite. CI was green; the work was not
done.

Nothing is judged here. Every answer comes from a layer with its own measured accuracy — the triage
rules, `vouch`, `prove`, `trace` — and this only puts them in a fixed, published order: what is broken,
then what cannot be believed, then what is missing. The same change always gets the same verdict.

**"Cannot say" is a real answer, and it is never rounded up to ready.** A verdict needs the two questions
nothing can substitute for — is anything failing, and does anything actually test this code — to have
been answered. If Tewip has never seen a test result for the project, it says so and refuses to approve;
the first version of this answered "Ready, with 3 not checked", which is an approval assembled out of
shrugs. Every verdict also ends with what it says nothing about, including the one thing no tool here
can know: whether the change does what was intended.

With `--json` the verdict is **sealed**: editing `not-ready` to `ready` in the file makes verification
fail, so a verdict that travels into a ticket or a release note can be checked rather than trusted. It is
also an MCP tool, so an agent can ask whether its own work is done before saying that it is.

## Tewip as a peer other agents must satisfy (Phase 34, new)

```bash
tewip a2a                 # serves on 127.0.0.1:41241
```

MCP lets an assistant call Tewip as a tool. **A2A is the other direction**: Tewip as an agent in its
own right, which another agent has to get past before its work counts as finished. That is the right
shape for a tool whose whole claim is proving work *written by a person or by an agent* — when most
code is written by agents, the thing that checks it has to be reachable by agents.

It serves the card at `/.well-known/agent-card.json` and answers JSON-RPC `SendMessage`, with eight
skills: triage, vouch, pick, schema, access, perf, standards and done.

**It asks rather than guesses.** Send "check my code" and you get back a question naming the eight
things Tewip answers — A2A has a state for exactly that, `TASK_STATE_INPUT_REQUIRED`:

```
TASK_STATE_INPUT_REQUIRED
Tewip will not guess which question you are asking: that could be "Does this keep the
team's own rules?" or "Is this work actually finished?", and Tewip will not pick for you.
```

**The guardrails are the design.** This is an HTTP port that runs commands against your repository:

- **Only read-only skills are reachable.** `fix`, `write`, `build`, `pursue` and `prove` are not on
  the list — they change files or run your suite. A test asserts they never can be.
- **It listens on this machine alone** unless you pass `--host`, and says plainly what that means.
- **Every request is recorded** in `.tewip/a2a.jsonl`.

Its card declares `streaming: false` and `pushNotifications: false`, and those operations return an
error naming the field that says why. Declaring a capability you have not implemented is the one
thing an agent card must not do.

## Is this change slower? (Phase 30, new)

```bash
tewip perf summary.json --record            # on main: add this run to the baseline
tewip perf summary.json --strict            # on a branch: fail the build on a real regression
```

Tewip has imported k6 results for a while and never had an opinion about them. Now it answers the
question every team asks before a release.

**The hard part is not the arithmetic.** "p95 went from 180ms to 210ms, +16%" is four lines of code
and worthless, because nobody knows whether 16% is the change or the laptop. Here are **four real k6
runs of code that did not change**:

```
run 1   p95 = 60.9ms
run 2   p95 = 60.8ms
run 3   p95 = 62.8ms
run 4   p95 = 61.4ms
```

A 3% spread from nothing at all. A tool that calls that a regression gets switched off.

So Tewip answers **two questions separately**, because they fail separately:

| | |
|---|---|
| **Did your own thresholds hold?** | You already wrote what "fast enough" means in your k6 script. Tewip reads the result instead of asking you to write a budget twice. |
| **Is it slower than it was?** | Answered **only** from three or more recorded baselines. Below that: *cannot say*. |

Given those three real baselines, a fourth identical run at 61.4ms is **not** called a regression —
and a genuine one is:

```
- `http_req_duration` p95 282.5ms — **slower**
  - baseline 60.8ms–62.8ms over 3 runs, middle 60.9ms
  - 282.5ms is outside everything 3 baseline runs produced (60.8-62.8ms) by more than
    their own spread, so the runs cannot explain it. That is +364% on the middle run.
```

**Recording is deliberately not automatic.** A tool that files every run into the baseline ratchets:
today's regression becomes tomorrow's normal, the comparison keeps saying "within range", and a
service triples in latency over a quarter without one report ever being wrong. `--record` on main,
compare everywhere else.

**It never predicts a duration, a capacity, or what a user will feel.** It cannot see your production
hardware, your real data volume or your real traffic, and every report says so.

### Lighthouse too (Phase 31, new)

```bash
tewip perf lighthouse-report.json --record
```

k6 measures what your server does under load. Lighthouse measures what **one page load costs in a real
browser** — Largest Contentful Paint, layout shift, blocking time — which is nearer to what a person
actually waits for. `tewip perf` takes either and works out which it was given.

Lighthouse needs the same discipline *more*, not less. **Four real Lighthouse runs of an unchanged
page gave LCP of 922, 912, 936 and 916ms.** Same rule: three baselines, outside the range by more than
its own width.

**And Tewip does not invent a verdict.** "Is 2112ms bad?" has a published answer and it is Google's:
Lighthouse scores every metric on its own curve. Tewip reads that score rather than hard-coding
thresholds it remembered — which matters, because on the real slowed run FCP and LCP had the *identical*
value of 2112ms and Lighthouse rates them differently:

```
- good — `largest-contentful-paint`: 2112ms
- needs improvement — `first-contentful-paint`: 2112ms
- **poor** — `server-response-time`: 611ms
```

One remembered threshold applied to both would have been wrong.

It also surfaces the **ten accessibility audits Lighthouse refuses to score** — logical tab order, focus
traps, whether visual order follows the DOM. Those are neither failures nor passes, and a page with no
failures and ten unanswered manual checks is not a page that passed.

One more thing it refuses: if your summary came from `--new-machine-readable-summary`, that export
records **no threshold results at all** — the word appears in it only inside a copy of your script.
Tewip says "this export cannot tell me" rather than "nothing was breached".

## Can everybody use it? (Phase 28, new)

```bash
tewip access                           # every markup file in the project
tewip access src/components/Nav.tsx    # or just one
tewip access --strict                  # fails the build on a barrier that stops somebody outright
```

Reads **HTML, JSX, TSX, Vue, Svelte, Astro, ERB, PHP** and the server-rendered template languages —
**Blade, Twig, Jinja, Razor, Handlebars, Liquid, Nunjucks, EJS** — which between them are most of the
web's actual HTML.

Accessibility is the one quality question that is also a legal one. The European Accessibility Act has
been enforceable since June 2025, and it lands on the people who already own testing.

The reason teams do not trust the tools they have is the reason they switch off every scanner: axe,
Lighthouse and pa11y hand back several hundred undifferentiated violations, a large share of which are
not barriers at all, and nobody has the afternoon it takes to sort them.

Tewip makes **two kinds of statement and no third**:

- **a barrier** — the element as written stops somebody, and reading it is enough to know that;
- **a question** — something here is missing or unreadable, and only you can settle it.

There is no "warning", because a warning is the category people learn to scroll past.

```
**6 barriers (5 that stop somebody outright), 18 for a person to settle.**

### button-name - 3 places

WCAG 2.2 4.1.2 Name, Role, Value (A), blocker.

Who it stops: a screen reader announces "button" and nothing else, so it cannot be used or spoken to.

- `components/VPNavBarAskAiButton.vue:2`  <button type="button" class="VPNavBarAskAiButton">
  - it contains no text and carries no aria-label, so it is announced with its role and nothing else
  - do this: put text inside it, or add aria-label="..." saying what it does
```

Every finding names its **WCAG 2.2 success criterion and level**, which is what turns it into something
you can put in front of a regulator instead of a note saying "bad contrast".

**What it refuses to decide is the reason it is worth running.** `alt={caption}` is not a missing alt.
A button whose text comes from a child component cannot be called empty. `:aria-label="label"` is a
label. `<slot />` is content this file cannot see. Each of those becomes a question, never an accusation
— because a tool that accuses `<img alt={alt} />` of having no alt text gets switched off in a day.

**And every report prints what it did not check** — contrast, focus order, meaningful sequence, whether
the alt text is any good — because those need a rendered page. A clean result means these checks found
nothing. It never means the product is accessible.

No browser, no server, no network, no model, no cost. 416 real files in 1.65 seconds.

Measured on four public projects, never on fixtures — excalidraw, bootstrap, vitepress and svelte:
**50 barriers, 29 of them the kind that stop somebody outright, and 90 questions.** Seven false-positive
classes were found and fixed along the way, every one of them a defect in Tewip rather than in the
projects, and none of them reachable from a fixture. They are listed in [ROADMAP.md](ROADMAP.md).

### Already run axe? Give Tewip the JSON (Phase 29, new)

```bash
tewip access --report axe-results.json
```

Reading markup cannot see contrast. A browser can, so if your Playwright, Cypress or jest-axe suite
already writes an axe report, hand it over — and Tewip will triage it instead of relaying it.

This is where the numbers get uncomfortable. axe 4.14 over nine real pages returned **174 findings**:

| | |
|---|---|
| **53 barriers** | a real WCAG criterion, with the **EN 301 549** clause the EU Accessibility Act cites |
| **51 advice** | axe rules tagged `best-practice` that map to **no criterion at all** |
| **70 questions** | axe's own `incomplete` — it could not determine them |

**42% of what axe hands you tests no standard.** `region` alone — "all content should be contained by
landmarks" — was 40 findings, outnumbering every real barrier on the page. Tewip reports those as advice,
never as barriers, and they never fail a build. That separation is most of the point.

And the unchecked list shrinks, honestly: **one** of its seven entries — 1.4.3 Contrast — moves to
checked. The other six stay, because no tool settles them. The report also names how many pages the run
covered, and says plainly that nothing is known about a page it did not open or a state it did not reach.

```
## Checked here only because a browser run was given

- **1.4.3 Contrast (Minimum)** - would otherwise be unreachable: needs the computed colours of a
  rendered page, not the markup
```

A source finding is set aside only when the run opened **that same file** and re-ran the equivalent rule.
In a React or Vue project that means nothing is set aside — the source and the rendered output are two
different artefacts, and neither is evidence about the other.

**Already run Lighthouse instead? That works too** (Phase 32, new):

```bash
tewip access --report lighthouse-report.json
```

Lighthouse's accessibility audits *are* axe rules — same rule ids — so the same triage applies. Most
teams have Lighthouse in CI and no separate axe step; they get the whole of the above from a tool they
already run.

The catch was that a Lighthouse report strips axe's tags, so it says `landmark-one-main` and nothing
about which WCAG criterion that is, or whether it is one at all. That distinction covers **30 of axe's
105 rules**, and a remembered table of a hundred mappings is a table with mistakes in it. So the table
is **generated from axe-core itself** (`scripts/axe-rules.ts`) — 105 rules, 75 carrying a criterion, 30
best-practice only, none unclassified.

It also surfaces the **ten audits Lighthouse marks `manual`** — logical tab order, focus traps, whether
visual order follows the DOM. Those become questions, never passes. A page with no failures and ten
unanswered manual checks has not passed.

## Teach it your house rules (Phase 27)

```bash
tewip standards                        # what this project has taught Tewip
tewip standards --diff main...HEAD --strict
```

Tewip knows a lot that is true of software in general and nothing that is true of *your company*. Every
IT department has its own rules — "never drop a column in the release that stops writing to it",
"locators use data-testid", "no test may sleep" — and a tool that cannot be taught them is a tool that
argues with the house.

A standard is a markdown file in `.tewip/standards/`:

```markdown
---
description: A fixed wait hides a race instead of fixing it.
applies-to: tests/, e2e/
forbid: /waitForTimeout|sleep\(/ because a fixed wait passes by luck and fails in CI
---

Wait for the thing you are actually waiting for — an element, a response, a state —
never for a number of milliseconds.
```

**The split is the point.** The `forbid` and `require` lines are checked and enforced, with the offending
line quoted and your own reason printed beside it. The prose below is **guidance**: Tewip carries it into
whatever it writes or fixes, and quotes it in reports — but it is never counted as checked and never
reported as kept. A team that believes an unenforceable rule is being enforced is worse off than a team
with no tool at all, because they have stopped watching for it themselves. A rule Tewip cannot parse is
reported as unusable rather than silently dropped.

Once written, the rules appear everywhere the work is judged: in `tewip review`, in the pull request
comment, and as a question in `tewip done` — *"Does it keep this project's own standards?"* — which
answers **no** and names the rule. The guidance goes into the prompt when `tewip write` drafts a test, so
what comes back is in your conventions rather than Tewip's.

## What will this migration do to a live database? (Phase 26)

```bash
tewip schema --diff main...HEAD      # or: tewip schema migrations/0002_drop_nickname.sql
tewip schema --strict                # fails the build on a change that breaks the running version
```

The most expensive change in a pull request is usually not a test — it is a migration. A column dropped
while the previous deployment is still selecting it. An index built without `CONCURRENTLY`, blocking every
write to the busiest table. A `NOT NULL` added to a populated table. These are known, documented, and a
tool can name every one of them from the text of the migration.

```
1 of 1 migration file(s) read. 1 change(s) would break the running version or destroy data

## Breaks the version that is still running (1)
- drops the column nickname from orders — migrations/0002_drop_nickname.sql:1
  - Instead: deploy code that no longer selects or writes the column, then drop it in a later
    migration. During a rolling deploy the old version is still running and will fail on a column
    that is gone

## Code that still uses what this takes away (1)
- orders.nickname is still named in 1 file(s): app/orders.py
```

That last section is the part no SQL linter does: it searches your own code for what the migration takes
away. "This drops `users.nickname`, and four files still read it" is a different sentence from "dropping a
column is risky", and it is the one that stops the outage.

It reads **SQL, Django, Rails, Alembic, TypeORM, Sequelize, Knex, Laravel, EF Core and Liquibase** migrations — which covers Prisma, Drizzle, Flyway
and golang-migrate too, since those all emit plain `.sql`. It judges **only the forward path** (a rollback step
contains the mirror image of the change, so reading it says a migration that creates a table destroys
one), and stays quiet when the team already did the safe thing — `atomic = False`, `algorithm:
:concurrently`, `NOT VALID`, `postgresql_concurrently=True`. When it cannot read a migration it says so
rather than passing it, and "read and nothing found" never looks like "not read".

**Tried on real projects.** 200 Zulip migrations: 199 read, 19 changes that break the running version or
destroy data, each sampled finding correct when read against the file — including a `DROP COLUMN` buried
in raw SQL inside a Python data migration. 60 Mastodon migrations: it caught a `change_column` that
rewrites a table, in a migration whose *name* says it only adds one.

What it does not know, and says so: your table sizes and how busy the database is, so it reports what a
statement **does** — rewrites the table, scans every row, blocks writes — and leaves the duration to the
person who knows the data. In CI the findings go into the pull request comment, and anything that breaks
the running version enters the evidence bundle as a refusal: a passing test suite does not verify a
migration.

## Run only the tests that could notice this change (Phase 25)

```bash
tewip pick --diff main...HEAD     # or: tewip pick src/pricing.js
tewip pick --list                 # just the files, for piping into your runner
```

A forty-minute suite is a suite people stop running. Vendors sell this as a prediction - a model guesses
which tests matter - and a guess is the wrong shape for the job, because the cost of being wrong is a bug
reaching production and nobody can audit a guess.

Here, **skipping a test is a claim that it could not have noticed the change**, and a claim needs
evidence. A test runs when it imports a changed file, reaches one through another module, is edited by the
change itself, reads the repository at run time (a guard that scans every source file can be broken by any
file), or has failed recently — an unknown is never a skip. Everything else is left out with the reason
printed beside it.

**It refuses to narrow at all** when the change touches dependencies, build or test configuration, shared
setup or fixtures; when the suite drives a browser, because what a browser test exercises is not written
in its imports; or when a changed file cannot be traced to any test, since code is reachable in ways an
import does not show.

**Measured by breaking the code** (`eval/pick-safety.ts`): make a real mutation, ask `pick` what could
notice it, then run the **whole** suite to find out which tests really catch it. A failure is dropping a
catching test.

Re-derived on 2026-10-19 over ten modules against a suite of 1,288 tests, and redone from scratch
because Phase 92 found the mutation engine could write something other than what it reported: **28
real changes, 19 of them caught by the full suite and so able to judge a selection, 0 catching tests
lost.** The other 9 were caught by nothing at all and are excluded rather than counted as successes -
a selection cannot be shown safe by a change no test noticed.

**The saving is not one number, and the 5.7% published before was not representative.** It depends on
how central the changed file is, which is the truth about what your tests can reach rather than a
weakness in the selection:

| changed file | test files selected (of 101) | share |
| --- | --- | --- |
| `engine/release/channels.ts` | 4 | 4% |
| `engine/flaky/flaky.ts`, `engine/perf/compare.ts` | 5 | 5% |
| `engine/secure/secrets.ts` | 12 | 12% |
| `engine/prove/mutants.ts` | 31 | 31% |
| `engine/vouch/vouch.ts` | 44 | 44% |
| `engine/schema/statements.ts` | 47 | 47% |
| `engine/rules.ts`, `engine/import/junit.ts` | 52 | 52% |

Average across the nineteen judged changes: **27.9%**. Change a leaf module and the run narrows to a
twentieth of the suite; change the rule engine and half of it legitimately reaches the change. The
earlier figure was measured on peripheral files and sat at the bottom of that range, which is the
wrong number to plan a CI budget against. On a monolith where every test imports the package front
door it says there is nothing to skip, rather than inventing a saving. It is also an MCP tool, so an
agent can ask what to run before running anything.

**In CI**, `mode: pick` runs before your tests and hands the workflow the files to run:

```yaml
- id: pick
  uses: hmamut39/tewip@main
  with: { mode: pick }        # needs fetch-depth: 0 on actions/checkout
- run: npx jest ${{ steps.pick.outputs.tests }}
  if: steps.pick.outputs.narrowed == 'true'
- run: npx jest
  if: steps.pick.outputs.narrowed != 'true'
```

Whatever it leaves out is written into the job summary with the reason beside it, so "why did CI not run
that test" is answered by the run itself. When it will not narrow safely, `narrowed` is `false` and
`tests` is empty - so a workflow that ignores the flag still runs everything, which is the safe default.

## Would your tests catch a bug? (Phase 23)

```bash
tewip prove src/pricing.js              # or --diff main...HEAD for what a change touched
tewip prove src/pricing.js --strict     # exits non-zero when something goes unnoticed
```

Coverage says a line ran. It does not say anybody checked it. `prove` settles that by **execution**:
it breaks your code in small, deliberate ways - a boundary moved by one, a condition inverted, an
`and` that became an `or`, a returned flag flipped, a pattern loosened - runs the tests that reach
that file, and reports every change **none of them noticed**.

```
4 change(s) were made to your code and the covering tests were run against each. 3 went unnoticed.

- line 2: a boundary moved by one
  - was:    if (total >= 100 && isMember) return 0.2;
  - became: if (total > 100 && isMember) return 0.2;
- line 9: a sign reversed
  - was:    return total - total * off;
  - became: return total + total * off;
```

Both of those are real: the tests used 150 and 10 and never the boundary itself, and the test calling
`finalPrice` asserted nothing at all. Neither gap is visible in a coverage report, because both lines
were covered.

It refuses more often than it reports, and the refusals are the reason the reports are worth reading:

- **Your file is put back exactly as it was**, byte for byte, line endings included, in a `finally` -
  and the restore is verified, not assumed. A restore that did not work is an error, not a shrug.
- **Nothing that can hang is touched.** Loop headers are never changed: a flipped comparison in a
  `while` does not fail a test, it runs forever.
- **A red suite proves nothing.** Every covering test is run untouched first. Ones that do not pass are
  set aside by name, and if none pass, it says so and stops - a test that was already failing would
  otherwise appear to "catch" every change.
- **It checks that your tests actually load the file.** If breaking the file outright does not fail a
  single test, they are reading an installed copy or a build output, and it says that instead of
  reporting a page of holes that do not exist. This caught a real case on the first Python project it
  met, where `import humanize` resolved to a different checkout entirely.
- **Strings and comments are never changed**, because changing a message is not a bug a test should be
  expected to catch.

It follows imports, so a file reached *through* another module is still proved - in a layered codebase
that is most of them. It needs a unit test framework (jest, vitest, mocha, `node --test`, pytest, go
test, maven, gradle, dotnet), calls no model, and costs nothing but time. It is also an MCP tool, so a
coding agent can ask whether the tests it is relying on would have stopped its own mistake.

## Could these tests ever fail? (Phase 22)

```bash
tewip vouch tests/            # or a file, or the whole project
tewip vouch tests/ --strict   # exits non-zero, for a merge gate
```

Reads **JavaScript, TypeScript, Python, Java, Kotlin, Scala, Go, C#, Ruby, PHP and Rust** — and says
so, rather than clearing a file it cannot read.

Most tests in a pull request are now written by an agent, and the question that decides whether they
are worth anything goes unasked: **could this test ever fail?** Coverage counts a test that checks
nothing. CI goes green on it. A reviewer skims something plausible and approves it.

`vouch` reads tests somebody else wrote and answers per test, quoting the line it rests on. It finds
tests that leave an expectation unfinished (`expect(value);` with no matcher - it reads exactly like a
check), tests that compare a value with itself, tests that catch and discard their own failure, tests
that never run, and tests that compare no value at all. No model, no cost.

It is also an MCP tool, so a coding agent can ask about the tests it just wrote before claiming a
change is covered.

**Measured on 41,523 tests in six public projects** - Keycloak, OpenMRS, bitwarden/server, Saleor,
GOV.UK Frontend and Firefly III - in Java, C#, Python, PHP and TypeScript. Every accusation was read
against its source by hand, and the counts are kept in [`corpus/expected.json`](corpus/expected.json)
against a pinned commit, re-derived by `npm run corpus` on every release.

**It has been badly wrong once, and that is worth saying plainly.** An earlier version of this
paragraph reported 19 of 19 correct on 5,448 tests. Then Tewip was pointed at Keycloak and **called
166 correct tests worthless** - every one of them the standard Java way of writing "I expect this to
throw", which `Assert.fail()` makes fail properly because `AssertionError` is not an `Exception`.
The rule had never read the caught type. 918 unit tests passed before that and after it, which is
why the corpus exists: the thing that matters is what Tewip says about other people's code, and
nothing was measuring it.

Two things it refuses to do, which is why the list is worth reading:

- **It will not guess.** A test whose checking happens inside a helper it cannot follow is reported as
  undecided, by name, never as worthless. A wrong accusation about somebody's test costs more than a
  missed one.
- **It will not overclaim.** A test with no assertion still fails when the code throws - in axios, a
  test that compiles a TypeScript fixture and runs it asserts nothing *on purpose*. Those are reported
  separately as "compares no value", not as broken, and they do not trip `--strict`.

**Every check now has a recall number, each measured against somebody else's published ground
truth** - the W3C's numbered failure techniques, the database manuals, the providers' token
formats, the frameworks' quickstarts. Not against Tewip's own rules, which is the only reason any
of them means anything:

| check | precision | recall |
|---|---|---|
| `secure` | 0 credentials wrongly called actionable across 9 real projects | 20 of 20 credential shapes found |
| `schema` | 0 false positives across 14 real projects | 15 of 15 harmful migrations named, 0 of 4 safe ones accused |
| `access` | 0 barriers wrongly reported across 8 real projects | 11 of 11 documented failures noticed, 0 of 11 documented fixes accused |
| `agent` | 0 invented tools | 20 of 20 tool shapes read, 0 of 6 decoys invented |
| `agent (the guards)` | 0 of 8 decoys counted as a gate, including a shop's price ceiling, a payments sandbox, a rate limit, and an option a project had **removed** - a key holding an empty string, which Tewip read as a sandbox protecting the machine | 19 of 20 documented gates found, across six kinds including a sandbox and a spend cap |
| `agent (goal hijack)` | 0 of 4 turns wrongly escalated, including a user role, a HumanMessage and the words "design system" in prose | 5 of 5 system-prompt shapes named, across LangChain, OpenAI, the Anthropic and Vercel SDKs and the Agents SDK |
| `agent (an interface others can reach)` | 0 of 5 decoys counted as a door, including a loopback bind, a plain web server, and a client reading somebody else's agent card | 5 of 5 exposed agent interfaces found, across the MCP SDK's two HTTP transports and A2A |
| `agent (tool servers fetched at every start)` | 0 of 7 pinned or local invocations accused, including a scoped package whose scope also uses an `@`, a container digest, and a server built in the repository | 7 of 7 unpinned invocations read, across npx, uvx, pipx and docker, as their own READMEs give them |
| `agent (a tool safer than its name admits)` | 0 of 13 real annotated tools accused, including nocodb’s `deleteRecords` and `linkRecords`, and a `get_` tool that declares itself destructive | 5 of 5 laundered claims read, against the Model Context Protocol’s own rule that a client should never decide tool use from an untrusted server’s annotations |
| `agent (a model called with no deadline)` | 0 of 8 safe shapes accused, including every SDK call, Discourse’s sandboxed tool presets, and Slack, whose path contains Ollama’s route | 6 of 6 hanging calls read, against the Model Context Protocol’s rule that implementations should set timeouts on all sent requests |
| `agent (a gate that cannot say no)` | 0 of 54 real confirmation gates accused, in 42 shipped files - the first draft accused all 54, and the six shapes it had not understood are now decoys | 5 of 5 toothless gates read, against the shape each library documents for asking a person |
| `agent (the model’s answer, run as code)` | 0 of 8 safe shapes accused, including the sandbox Vanna’s own hardening guide asks for, LLMMathChain’s `numexpr` - the fix the CVE asked for - an argv no shell parses, and an `eval` of a constant beside a model call | 9 of 9 executions read, against three published CVEs - LangChain’s LLMMathChain and PALChain, and Vanna.AI’s generated Plotly code |
| `agent (borrowed credential)` | 0 of 7 correct implementations accused, two of them real code this check had reported - a header passed to a verifier, and a credential in a log message | 5 of 5 passthroughs found, across the MCP SDK's `authInfo.token`, an Express and a fetch-style inbound header, and FastAPI's bearer dependency |
| `agent (memory poisoning)` | 0 of 5 decoys counted as a flow, including a Set, a list append and a store seeded from the project's own text | 6 of 6 documented store writes found, across LangChain, Pinecone and a RAG re-index |
| `agent (prompt-injection flows)` | 0 of 5 decoys accused, every one real code this check had reported | 8 of 8 documented flows found, up from 6 |
| `infra (Kubernetes)` | 0 of 8 compliant manifests accused | 8 of 8 Pod Security Standards controls found, up from 6 |
| `infra (Terraform)` | 0 of 7 recommended configurations accused | 7 of 7 published AWS controls found |
| `infra (Docker)` | 0 of 8 recommended configurations accused, including a container that drops a capability rather than adding one | 8 of 8 published Docker controls found, up from 7 |
| `vouch` | 0 of 157 sound tests wrongly accused here, 0 of 74 on a stranger's Python suite | 48 of 64 (75.0%), and JavaScript only - see eval/README.md |

Every row is re-derived in CI by `engine/test/confidence-is-current.test.ts`, which runs the
harnesses and fails if any figure here has drifted from what they return. The table above is held
to `engine/evidence/confidence.ts`, which is what the evidence pack prints.

### The OWASP Top 10 for Agentic Applications

The list was published on 9 December 2025. **Eight of the ten are checked and measured here; the
other two are deliberately not built, and the reason for each is a number rather than a shrug.**
This table is generated from `engine/evidence/confidence.ts` and held to it by
`engine/test/owasp-coverage.test.ts`, so a risk cannot be claimed here without a measured row
behind it, and a new row cannot quietly go unlisted.

| risk | what Tewip checks | measured |
|---|---|---|
| **ASI01** Agent Goal Hijack | `agent (goal hijack)`, `agent (prompt-injection flows)` | 5 of 5 system-prompt shapes named; 8 of 8 documented flows found |
| **ASI02** Tool Misuse and Exploitation | **not built** as a verdict - but its one source-visible item now ships as a stated fact, “Two tools, one name”, beside the tool table | Most of its prevention list is covered under other names. Of **247 tools, 241 distinct names** across the corpus and this repository, **six names are used twice - three a real ambiguity, three not, from identical evidence**: CrewAI ships three pairs sharing a display name, while browser-use's repeated `browser_exec` and LangChain's `glob_search` and `grep_search` are separate servers and separate packages. So the pair is printed and the reading left to a reader who knows the namespaces. No precision figure, because nothing is accused |
| **ASI03** Identity and Privilege Abuse | `agent (borrowed credential)` | 5 of 5 passthroughs read, 0 of 7 correct implementations accused |
| **ASI04** Agentic Supply Chain | `agent (tool servers fetched at every start)` | 7 of 7 unpinned invocations read, 0 of 7 pinned or local ones accused |
| **ASI05** Unexpected Code Execution | `agent (the model’s answer, run as code)` | 9 of 9 executions read, 0 of 8 safe shapes accused |
| **ASI06** Memory and Context Poisoning | `agent (memory poisoning)` | 6 of 6 documented store writes found |
| **ASI07** Insecure Inter-Agent Communication | `agent (an interface others can reach)` | 5 of 5 exposed agent interfaces found |
| **ASI08** Cascading Failures | `agent (a model called with no deadline)` | 6 of 6 hanging calls read, 0 of 9 safe shapes accused |
| **ASI09** Human-Agent Trust Exploitation | `agent (a gate that cannot say no)`, `agent (a tool safer than its name admits)` | 5 of 5 toothless gates read; 5 of 5 laundered claims read, 0 of 8 honest annotations accused |
| **ASI10** Rogue Agents | **not built** | Its two controls are behavioural monitoring and a kill switch. Across 23,736 shipped corpus files a named kill switch appears **0** times and an agent action log **0** times. `AbortController` appears **209** times and is ordinary fetch cancellation, not containment - counting it would tell 209 projects they have something they do not |

Two things this table is not. It is not a claim that a project passing these checks is safe: each
row says in `confidence.ts` what it cannot see, and most of them refuse to follow a value more
than one step. And a risk marked **not built** is not a risk dismissed - ASI02's sandboxes, egress
controls, version pins and human approval are all checked, under ASI05, ASI04 and ASI09.


Each number came with a defect. The `access` one is the clearest: `aria-hidden-focusable` told you
to take the element out of the tab order with `tabindex="-1"` and then reported it anyway - so
Angular Material's carousel arrows, written exactly that way, were called barriers. Real code does
not usually contain the textbook fix, which is why no repository had caught it.

**`secure`'s recall, measured by planting** (`eval/secure-recall.ts`): 20 credential shapes, each
written from the format its provider publishes rather than from Tewip's patterns, planted in a
throwaway repository. **20 of 20 found and kept by triage, and 0 of 5 decoys wrongly accused** - a
UUID, a commit hash, an encoded image, a sentence and an obvious placeholder. It began at 70%, and
the four shapes with no pattern at all were added. Three further misses turned out to be the
harness being wrong and Tewip being right: files git did not track, a JWT payload that did not
begin `eyJ`, and a URL pointing at a domain reserved so it cannot be anybody's system. See
[eval/README.md](eval/README.md).

**Recall, measured by execution** (`eval/vouch-recall.ts`): mutate a source file, record which tests
catch which mutation, remove the last statement of the ones that provably caught something, and run it
all again. A test that caught a mutation before and catches nothing now has provably lost its check -
a label that owes nothing to vouch's own patterns.

Run across all 48 source/test pairs in this project (Phase 138): 28 produce labelled cases, 22 of
those settle, and across them **vouch names 48 of 64 (75.0%)**, with **0 of 157 sound tests wrongly
accused**. Precision is the strong half, and it is the half that matters: it did not once accuse a
test that still catches something.

A rate is printed only when two different mutant budgets label the same tests. They often do not,
and that is the point: the first run of this reported "2 of 4 (50.0%)" at 8 mutants and **0 of 0** at
14 mutants of the same file, because "caught nothing after the deletion" is evidence of hollowness
only to the degree that the mutants are many. Six pairs still do not settle and are left out; they
were the favourable ones, so 75.0% is a floor.

Measuring it this way found **two real defects in vouch**, both reporting a hollow test as sound, and
neither visible by reading the code: a one-line arrow helper was credited with assertions from the
next block in the file, and a test fixture that merely *defines* a stub named `verify` was read as
asserting. Fixing them took recall from 58.7% to 70.3% to 75.0%. The figure is measured on this
project's own suite rather than on strangers' code, which is weaker evidence than the triage numbers
above, and is the next thing to fix. See [eval/README.md](eval/README.md).

## A goal instead of a verb (Phases 19 and 21)

```bash
tewip pursue "keep the checkout flow green"
tewip pursue "keep the checkout flow green" --act
```

Give Tewip a goal and it says what it would do next, and why, from what it can actually see. The
order is fixed, published and testable - **not chosen by a model**: a real bug first, then the
environment, then flakiness, then anything failing it cannot explain, then a test that cannot fail,
then a coverage gap, and only then is the goal worth attesting. Deciding the same state twice gives
the same answer.

With `--act` it carries the decision out, and this is where the refusals matter most:

- It **never does the work itself.** Each action is an existing command that already proves what it
  changes - `write` keeps a test only when it passes *and* fails when broken.
- **Two actions are on the allowlist**: write a missing test, and attest a green goal. Everything
  else is refused by name. It will not work around a real bug.
- **One action, then stop.** There is no unattended loop.
- Everything it did or refused goes to `.tewip/actions.jsonl`, with the run that justified it.
- It **will not repeat itself**: the same attempt is refused until a new run gives it new evidence.

## Can everybody use the phone app? (Phase 143)

```bash
tewip access            # web markup and mobile screens, in one command
```

Every accessibility tool worth having points at a rendered page. A phone app has no page to point
at without a simulator, a device farm or a build, so in practice nobody checks the mobile half -
and the mobile half is where the two barriers that matter most are invisible by design. A fixed
text size and a missing label both look perfect on the reviewer's screen. They appear when somebody
turns their font size up, or turns VoiceOver on, which is after shipping.

`tewip access` now reads **SwiftUI** and **Jetpack Compose** source alongside web markup:

- **An image with no name.** SwiftUI: no `.accessibilityLabel` and nothing marking it decoration.
  Compose: `contentDescription = null` inside something tappable, or a description that names
  nothing - `"image"`, `"icon"`, `""`. An SF Symbol is left to a person, because VoiceOver reads
  the symbol name and sometimes that is good enough.
- **Text that will not grow.** `fontSize = 14.dp` in Compose ignores the font scale entirely; `sp`
  honours it. `.font(.system(size: 13))` in SwiftUI opts out of Dynamic Type unless it carries
  `relativeTo:`.
- **A tap target smaller than a finger**, and only where something is actually tappable.
- **Something made clickable with no role**, so TalkBack never says it is a control.

**Measured on two real apps.** Google's Compose samples: **0 barriers**, 5 for a person to settle.
isowords, a shipped SwiftUI game: 20 barriers, 62 to settle. Both found this check wrong first:

- isowords has `Image(systemName: "xmark.circle.fill").font(.system(size: 24))`, where `.font` sets
  the size of a glyph. Ten findings claimed text would not grow about something that is not text.
- Google's JetNews has a `Row` with `.semantics { customActions = … }` - the correct handling, and
  the reason the sample exists. A pattern wanting `semantics(` walked past the trailing-lambda form
  everybody writes, and accused the reference implementation of the barrier it demonstrates fixing.

## What the image installs, which no lockfile records (Phase 146)

A bill of materials built from `package-lock.json` lists what your *application* depends on. It
says nothing about the operating system under it, and that is where most published container
vulnerabilities actually are. A team that generates CycloneDX from a lockfile and files it as
"our SBOM" has a document that is accurate and answers a different question than the one asked.

Reading the image needs a registry, a pull and a layer walk, which Tewip will not do. But a
Dockerfile **states** what it installs, and that is readable offline:

```bash
tewip sbom ~/work/api
```

`apt`, `apk`, `yum`, `pip`, a global `npm` and `gem`, with the version where one is pinned and
**not pinned** where none is - because a package with no version is whatever the registry served
the day the image was built, so two builds of one commit are two different images.

On the corpus: immich, **24 packages across 5 Dockerfiles, 23 of them unpinned**; n8n, 61 across
11, 60 unpinned. Verified by hand against `machine-learning/Dockerfile:13`.

The base images are named and explicitly **not** read - `FROM node:20-slim` brings a whole Debian
with it, and what is already inside it is in no lockfile and no list here either.

**A bug this surfaced, which had been there since `infra` was written:** `^dockerfile($|[.-])`
matches `dockerfile.ts`, because `.` is in that class. Tewip read its own
`engine/iac/dockerfile.ts` as a Dockerfile and reported "1 Dockerfile" on a repository that has
none. Any project with a module named after the thing it handles had the same problem. Also fixed:
`tewip sbom <folder>` and `tewip audit <folder>` ignored the folder, like `infra` did.

## What does this change break for your callers? (Phase 145)

```bash
tewip contract                  # against HEAD
tewip contract --since main     # against a branch
tewip contract --gate           # non-zero when anything breaks a caller
```

`schema` answers this for a database: what does this migration do to the version still running. An
API description is the same question asked of a contract - somebody else's code is built against
the shape you published, and they will not redeploy because you did.

Compared against the previous version **in git**, so the answer is the same every time and nothing
is fetched: an endpoint or a method gone, a parameter that became required or arrived required, a
response field removed, a type changed, a response no longer described, an enum value a caller can
no longer send.

**Reading the descriptions turned out to be the work.** JSON is parsed exactly. YAML goes through a
small reader written here rather than a dependency - Tewip has two, and a tool that reports on
other people's dependency trees should stand on its own. Five fixes went into that reader against
real specs, every one a case where it refused a file it should have read:

| what it refused | what was actually there |
|---|---|
| "an anchor or an alias" × 185 | `{&page,per_page}` inside a URL |
| "a folded or literal block scalar" × 104 | a `description`, which this comparison never reads |
| "nests in a way this reader does not follow" | a list at the same indent as its key - valid YAML |
| the same again | a sentence wrapping onto a line beginning `on: creating a trigger` |

After all five: 5 of 8 on the OpenAPI specification's own examples, and **0 of 192** on GitHub's
REST API description - half of those use real anchors, which are refused on purpose because
guessing at one is how a reader invents a removed field.

That last number sounds worse than it is, and the reason is the useful part: GitHub publishes the
same 192 descriptions as JSON, and those parse exactly - **121,566 paths**, no reader of mine
involved. A published description is nearly always available as JSON, and the report says so when
it cannot read the YAML.

## What does your infrastructure let in? (Phase 144)

```bash
tewip infra              # this project
tewip infra ~/work/api   # another one
tewip infra --gate       # non-zero when something that ships is high risk
```

`infra` read Dockerfiles and stopped one layer below where companies actually get hurt. A container
running as root is a problem for whoever is already inside the container. A bucket with a public
ACL, or a security group holding 0.0.0.0/0 open on port 22, is a problem for the whole internet -
and it is written down in a file in the repository.

It now reads **Terraform** and **Kubernetes manifests** beside Dockerfiles and compose:

- **A login port open to everybody.** SSH, RDP, Postgres, MySQL, Mongo, Redis and the rest, named
  by what they are rather than by their number, and only when the CIDR really is the whole internet.
- **Storage anybody can read**, and a public-access block switched off - reported apart, because
  one is a setting and the other is a guard rail being removed.
- **A policy granting every action on every resource**, and only when both halves are there.
- **A privileged pod**, a host namespace, an added capability that undoes the sandbox, a node
  directory mounted in, a workload with no ceiling, an image that does not say what version runs.

**Measured on three real infrastructure repositories**, and it was wrong on all three first - every
time by reporting the *correct* practice as the danger:

- `capabilities: drop: - ALL` is the strongest hardening a pod spec can state. It was reported **57
  times** on Google's microservices-demo as a capability that undoes the sandbox, each one pointing
  at the thing the file does right. A list item carries no meaning without the key above it.
- `kind: ServiceAccount` was reported as a workload with no resource limits, because the check
  asked about the whole file instead of each YAML document in it.
- `resources:` filled from a Helm value is a ceiling this cannot see, not a missing one.

After those: terraform-aws-vpc, 77 Terraform files, **0 findings**. microservices-demo went from 106
to 39, and the survivors were read by hand.

Also fixed on the way: `tewip infra <folder>` silently ignored the folder and read the current
directory - the kind of wrong answer that looks exactly like a right one.

## What is your AI agent allowed to do? (Phase 139)

```bash
tewip agent                     # this project
tewip agent ~/work/bot          # another one
tewip agent --gate              # non-zero when nothing stands in the way
tewip agent --attest audit.json # the same answer, sealed, for an auditor to keep
```

Why this is the thing Tewip leads with, the four verdicts and the sealed bundle are at
[the top of this file](#the-question-nobody-else-answers). This section is what the audit actually
reads, and what it refuses to tell you.

Two details about `--attest` that the lead leaves out. The bundle is **digested always and signed
only when `TEWIP_ATTEST_KEY` holds an Ed25519 key**, and the report says which of the two it got -
a digest shows the file is undamaged, not that nobody edited it, and printing "signed" over a bare
hash is the thing this project exists not to do. And the refusals are the first thing the report
prints about the bundle rather than a footnote, because a bundle that lists what it did not look at
is a stronger claim about what it did.

All four answers occur on real code in the corpus, which is the only reason the policy is worth
anything: three repositories block (the official MCP servers on both
rows, browser-use, nocodb), three do not (CrewAI, LangChain, n8n), immich reads 772 files and finds no tool
declaration, and saleor reads 2,627 and finds no agent at all. `gin` is Go, so not one file in it is
in a language this reads - and it says that, rather than calling the silence a clean bill.

- **Every tool it can call**, with the file and line. Reads LangChain and LangGraph, the MCP SDKs in
  Python and TypeScript, CrewAI, the OpenAI Agents SDK, the Vercel AI SDK and Anthropic's tool
  shape. A framework it does not read is reported as silence, never as approval.
- **Which of them cannot be undone.** When a tool declares `destructiveHint` or `readOnlyHint`, that
  is believed over any guess - the author said it. Otherwise the name decides, then the opening
  clause of the description, and a tool that says neither is printed as **undecided**, never folded
  into "reads".
- **The lethal trifecta.** Untrusted input, private data and a way to send data out, in one loop:
  text the agent did not write can tell it to read the private thing and post it somewhere, and
  every step is a tool it was given on purpose. A system prompt is not a defence, because whoever
  writes the untrusted text writes the other half of the prompt. Tewip names the tools in each leg.
- **Text somebody else wrote, glued into a prompt.** The trifecta above is an argument about what
  *could* happen, from the tool list. This is what the code does: a value off a web page, a ticket,
  an inbox or a retriever, written **into** the prompt string rather than passed beside it. A prompt
  has no parameter binding to fall back on, so once the text is in the string the model cannot tell
  your instruction from theirs. Reported apart when the same function also hands the model tools,
  because that is the difference between a wrong answer and a tool call somebody else chose. On
  20,436 files of real agent code across twenty pinned repositories: **3 findings, and every one of
  them checked by hand** — two in LangChain, whose own agent scratchpad formats a tool's observation
  back into a `HumanMessage`, and one in MetaGPT, which joins the summaries of pages it fetched into
  a prompt. That is the precision claim, and it used to read "1,691 files: zero findings" — written
  once, never re-summed, and false in both halves by the time anyone looked. Recall is measured
  against planted examples and said to be.
- **Which of these tools anybody wrote a test about.** Not "does this project have tests" - every
  project has tests - but whether *this* tool is mentioned in any of them, and especially the ones
  that cannot be undone. A name too short or too common to look for is reported as undecidable
  rather than counted as covered. And the statement is made precisely in both directions: a tool
  missing from the list is not a tool whose behaviour is untested, it is a tool nothing tests **by
  that name** - the wiring between the name the model sees and the code behind it. Tewip finds 8 of
  its own 17 that way. Also names which eval framework the project uses, and which it looked for
  when it finds none.
- **What the coding agent installed here was permitted to do.** `.claude/settings.json` and
  `.mcp.json` are committed, anybody with write access can change them, and neither turns up in a
  review the way a source file does. Tewip names the approval gate switched off
  (`"defaultMode": "bypassPermissions"`), an allow entry that grants a shell with no constraint on
  the command, every tool server trusted without approval, a credential written into a committed
  file - located, never printed - and a boundary widened past the project. A `PreToolUse` hook
  counts as a real gate, because the harness enforces it on every call; a rule in a markdown file
  is a request to the model and does not.
- **What stands in the way**: a human approval gate, a dry run, a step budget, a tool allow-list -
  and says plainly when nothing anywhere in the project has one. A ceiling written as
  `max_iterations=None` is reported apart from no ceiling at all, because it reads as deliberate.

It will not tell you that a gate which exists stands in front of these particular tools - that is a
question about the running graph - and it says so in those words rather than letting you assume it.

**Measured on real agents.** The official MCP servers: 27 tools, 6 that cannot be undone, every one
of those confirmed by its own `destructiveHint: true`. The OpenAI Agents SDK and CrewAI: no tools,
correctly - they are frameworks, and every candidate in them was a test fixture or a docstring
example. Each of those three repositories broke an earlier version of this check, in the same two
ways every time: prose read as code, or code read as prose.

## What an IT department has to answer (Phases 133-137)

Five commands that produce evidence rather than a judgement. All five are rules-only: no model is
called, nothing leaves the machine, and every number is re-derivable by running the command again.

**That is tested, not asserted.** `engine/test/rules-only.test.ts` runs all five with every way out
of the process replaced by one that throws — `fetch`, `http`, `https`, `net`, `tls` and DNS — and
with `OPENAI_API_KEY` set to a real-looking value, so any branch that would call a model is live
rather than skipped. If a command reaches for the network, it fails there. The test also reads the
list of commands out of the block below, so a sixth command cannot join it and inherit the claim.

```bash
tewip sbom                  # what shipped, and which licences need a decision
tewip infra                 # what the containers and compose files let in
tewip portfolio ~/work      # the same page across every repository under a folder
tewip audit                 # who ran what, when, and whether the record was edited
tewip safety                # what Tewip itself refuses to do
```

- **`sbom`** writes a CycloneDX 1.6 inventory from the lockfile and classifies every licence as
  permissive, weak or strong copyleft, source-available, **not stated**, or **not recorded**. The
  last two are different on purpose: "the package declares none" and "this lockfile does not say"
  are not the same fact, and only the first is the package's doing.
- **`infra`** reads Dockerfiles, compose files, Kubernetes manifests and Terraform for the settings
  that matter in what ships - running as root, a privileged container, the docker socket mounted in,
  a bucket left public, a security group open to the world, an IAM role with `*` on `*` - and
  separates them from the devcontainer and test files, where the same setting is usually fine. Each
  of the four readers carries its own measured recall, against the Pod Security Standards, AWS's
  published guidance and Docker's own documentation; the figures are in the table above rather than
  repeated here, because a number written twice is a number that drifts.
- **`portfolio`** runs 8 checks over every checkout under a folder and sorts the worst first.
  The rule that keeps it honest: **a check that could not run prints a dash, never a 0.** At forty
  rows, a zero meaning "nothing installed" looks exactly like a zero meaning "nothing wrong".
- **`audit`** appends one line per run to `.tewip/audit.jsonl`, each carrying the hash of the line
  before it, so an entry that was changed or removed from the middle is named by line number. Flags
  whose value is a credential are recorded by name with the value dropped. `--gate` exits non-zero
  when the chain does not hold, for a nightly check.
- **`safety`** is the list of things Tewip will not do, printed by Tewip.

What `audit` does **not** prove is in its own report, not in a footnote: it does not survive the
file being deleted or lines being cut from the end, and it records what was run, not what was true.
A tamper-evident log that oversells itself is worse than a plain one, because somebody relies on it.

## Where it has been tried

| Project | How | Result |
|---|---|---|
| A private practice repository (not linked: it is private) | Live GitHub Action on a release PR with 11 planted failures | Diagnosis comment, one environment issue, and a fix PR whose 5 locator changes pass when checked out. Traps left alone. Synthetic. |
| WordPress Gutenberg (public) | Offline, from 5 windows of real CI blob reports, two of them harvested after the pipeline was frozen | 84–98% accuracy on 1,441 labelled real failures; the only project with enough drift cases to measure that category (see [eval/README.md](eval/README.md) for caveats) |
| JupyterLab (public) | Offline, from its Galata UI suite | 90.2% on 41 labelled failures; the deterministic rules alone were right on 34 of 34 they decided |
| LXD UI (public) | Offline, from its pull-request suite | 91.3% on 69 labelled failures; rules right on 63 of 63. All 6 misses are cross-branch flakes read as real bugs |
| Supabase Studio (public) | Shadow run: real CI blob reports, nothing posted to the project | REAL_BUG 6/6, TEST_DATA 6/6; the TIMING majority shares its signal with the labels |
| Penpot (public) | Shadow run over 21 runs that were still downloadable | Works on a third project; only 5 labelled cases, too few to score |
| Nextcloud server (public) | Attempted | Harvests fine (45 failures) but only 1 case had the evidence to label in the window: too sparse to score |
| Ghost (public) | Attempted | **Not usable from outside**: Ghost uploads blob reports only for failed runs and keeps them about a day, so 3 of 255 runs survived |

Shadow runs are how the agent is tried on public projects without touching them: `npm run harvest -- <source>`, then `node scripts/shadow.ts <source> [--publish your/private-repo]`.

## How it compares (September 2026)

Other tools cover parts of this job. This table is what each is known for from its own public material, and where triage-agent differs; it is not a benchmark of them.

| Tool | What it does | Where triage-agent differs |
|---|---|---|
| [Playwright Test Agents](https://playwright.dev) — the Healer | Rewrites a broken selector and re-runs the test; its makers report about 75% success on selector failures | triage-agent first decides **whether** it is a changed selector at all (real bug, race, environment and test data are ruled out first), then fixes only what a deterministic rule matched and a re-run proved: 14 real fixes with none wrong. A healer that repairs every selector failure will also "repair" a removed feature |
| [Trunk](https://docs.trunk.io/flaky-tests/detection), [BuildPulse](https://buildpulse.io/products/flaky-tests), [Datadog Test Optimization](https://www.getpanto.ai/blog/best-flaky-test-tools) | Detect flaky tests from pass/fail history and quarantine them so they stop blocking merges | Same core signal (a test that failed and passed on the same code), plus a cause for **every** failure, not only flaky ones, and a per-failure merge gate. Measured on 2,296 real failures (below) |
| [ReportPortal](https://reportportal.io/docs/analysis/AutoAnalysisOfLaunches/) | Classifies failures as product bug, automation bug or system issue by matching earlier human classifications | Same idea of learning from people (`/triage` corrections), plus deterministic rules that need no training data, so it is useful from the first run |
| [Develocity](https://develocity.ai/product/failure-analytics/) | Groups build and test failures by root cause across history (Gradle and Maven) | Any language through JUnit XML or TRX, and it acts on each failure: comment, grouped environment issue, verified fix, gate |

What it does not have, and they do: dashboards and hosted history (it keeps history in the Actions cache), and years of production use.

## Smart merge gate

With `gate: real-failures`, the triage step fails the build only when a failing test needs someone: a real bug, a changed selector, a test-data problem, or anything undecided. Failures that a deterministic rule or a person classified as flaky or environment do not block. AI-only verdicts still block, because the model is the less reliable half.

```yaml
      - name: Tests
        continue-on-error: true      # let the gate decide the outcome
        run: npx playwright test     # or pytest, jest, mvn test, go test ...
      - name: triage-agent
        if: always()
        uses: hmamut39/tewip@main
        with:
          gate: real-failures
```

Measured on 2,296 labelled real failures from five projects, the gate lets **1,823** failures through and **none of them is a real bug**, a changed selector or a test-data problem; **84%** of all flaky and environment failures (1,823 of 2,160) stop blocking merges. Read the zero with care: the first measurement let one real bug through (a new test on a feature branch hit a server error from new backend code), and the server-error rule was then changed to step back when a test has never passed. The zero is measured on the same data that exposed the gap, so it is optimistic; the weekly job keeps checking it on new data. The counts are also step outputs (`blocking`, `flaky`, `environment`) for later steps to use.

## How it works

- `reporters/triage-reporter.ts` is a custom Playwright reporter. It runs alongside `list`. For every attempt with status `failed` or `timedOut`, it captures the error, stack, duration, retry, trace, screenshot and `error-context.md` paths, run id and git SHA. It runs the rule engine on each failure and **appends** the records, each with its `diagnosis`, to `data/triage.jsonl`. It also appends one summary line per run to `data/runs.jsonl`, which records how many times each test ran.
- `engine/` is the phase-2 rule engine. It is deterministic: the same failure and history always give the same answer. It classifies a failure into one of the five root causes (`REAL_BUG`, `LOCATOR_DRIFT`, `TIMING`, `ENV`, `TEST_DATA`) with a confidence and evidence. If no rule can decide, it returns `UNKNOWN` with confidence 0, along with what each rule saw, for phase 3.
- `engine/llm/` + `engine/trace/` make up the phase-3 LLM layer. It only sees failures the rules left `UNKNOWN`. It reads `trace.zip` (the final DOM, failed requests, console errors, test steps) and `error-context.md` (the page snapshot and the failing code line, with comments stripped). It builds a short structured summary, not raw logs, and asks the model for a strict JSON answer that must be one of the five categories. The answer is checked again locally. If the call fails or the answer is invalid, the failure stays `UNKNOWN`. `engine/pipeline.ts` runs rules and then the LLM, and the reporter, CLI and eval all use it.
- `eval/` holds the ground-truth labels and `evaluate.ts`, which prints the phase-3 accuracy metric. `eval/harvest/` imports real CI runs from public repos. See [eval/README.md](eval/README.md).
- `engine/decide.ts` is the agent's DECIDE step. It turns each diagnosis into a next action following the autonomy table in ROADMAP.md: fix a locator or a fixed wait, re-run and notify, fix the test setup, file a bug, or escalate to a human. Low confidence (below 0.5) always escalates. Code fixes are only agent-eligible above 0.85. Nothing is executed yet: acting comes with Phase 5.
- `outlets/` holds the Phase 4 views. Every view renders the same `TriageItem`: diagnosis, next action, confidence, data source and evidence. `npm run triage` writes them as markdown under `data/reports/<dataset>/` (gitignored).

  | Role | View | Scope |
  |---|---|---|
  | Developer | `pr-comment.md`: which failures are likely caused by this change, and why | each failed run |
  | SDET | `sdet-board.md`: every failure grouped by next action | each failed run |
  | DevOps / SRE | `infra.md`: environment failures grouped by what broke, retry recovery, one grouped alert | each failed run |
  | Business / UAT | `release.md`: READY / WAIT / NOT READY in plain words | each failed run |
  | Senior / principal engineers | `quality.md`: flakiness hotspots, recurring patterns, test-design debt ranked by CI time lost | whole window |
  | Architects | `architecture.md`: fragility by area, single commits that broke many suites, failing dependencies | whole window |
  | Leads / managers | `digest.md`: areas whose failure rate grew between the first and second half of the window | whole window |
- `scripts/history.ts` groups the records by test and prints failure rates. A test is flagged `SUSPECTED_FLAKY` when its failure rate is between 20% and 80% and its error messages vary.
- `scripts/diagnose.ts` runs the engine over every collected failure and prints the phase-2 metric (coverage), labelled with the dataset it came from.
- `tests/` contains 5 tests that fail on purpose, served offline from `fixtures/`. **They only exist to exercise the pipeline. Numbers computed on them are not product metrics.**

`data/` is gitignored because the collected data stays local. Each run writes its artifacts to `test-results/<runId>/`, so attachment paths from older runs keep working.

## Rules (engine/rules.ts)

The first matching rule, in this order, decides the category. If a lower-priority rule disagrees, the confidence drops by 0.1.

| Rule | Category | Fires when |
|---|---|---|
| `env-mass-failure` | ENV | at least 3 tests, making up at least 30% of the run, fail with the **same** error shape. Many failures with different errors don't count. |
| `env-network` | ENV | the error shows a connection error (`net::ERR_*`, `ECONNREFUSED`, ...), an HTTP 5xx, or an auth failure |
| `test-data-collision` | TEST_DATA | the error shows the test's data collided with existing data (duplicate key, unique constraint, "already exists") |
| `env-server-error` | ENV | the app's backend answered a 5xx during the test; declines for tests that provoke errors on purpose, and for errors seen only on this commit |
| `locator-drift-strict` | LOCATOR_DRIFT | an action's locator now matches several elements, and exactly one of them carries the locator's name as a whole word (`name: 'Edit'` → "Editor canvas", "Edit link"). The fix is the locator Playwright printed for that element. |
| `timing-intercepted` | TIMING | the element was ready, but the error says another element (a snackbar, menu or overlay) intercepts pointer events, so the click could not land. Also Selenium's `Other element would receive the click` and Cypress's `is being covered by another element` (0.65 until measured on labelled data) |
| `timing-stale-element` | TIMING | Selenium's `StaleElementReferenceException` or Cypress's `the page updated while this command was executing`: the page replaced the element between finding and using it (0.65 until measured) |
| `timing-retry-pass` | TIMING | another attempt of the same code in the same run passed |
| `timing-known-flaky` | TIMING | a known flaky test: in an earlier run it failed with this same error and then passed on a retry. Steps back when a request failed during the test |
| `locator-drift` | LOCATOR_DRIFT | the element was never found (Playwright, Selenium `NoSuchElementException`, WebdriverIO, Cypress `Expected to find element`), but the page snapshot has an element with a similar name (similarity ≥ 0.6). Declines when the test has no recorded passing run: nothing then shows the element ever matched. |
| `timing-flaky` | TIMING | the failure rate is 20%-80% over at least 3 runs, and the error message varies |
| `real-bug-assertion` | REAL_BUG | a value mismatch on a test whose history is stable: it was clean before and has failed the same way since |

### How often each rule is right

Measured over the six labelled datasets with `node eval/calibration.ts`, rules only, no model. The
`claimed` column is the confidence the rule prints beside its answer; `observed` is how often that
answer matched a hand label. A rule that claims more than it delivers is the one kind of error this
project will not keep.

| rule | cases | right | observed | claimed | projects |
|---|---|---|---|---|---|
| `timing-retry-pass` | 1478 | 1463 | 99.0% | 0.74 | 6 |
| `env-network` | 395 | 395 | 100.0% | 0.80 | 5 |
| `env-server-error` | 43 | 43 | 100.0% | 0.60 | 5 |
| `timing-intercepted` | 32 | 32 | 100.0% | 0.80 | 5 |
| `real-bug-assertion` | 26 | 10 | 38.5% | 0.40 | 5 |
| `locator-drift-strict` | 17 | 17 | 100.0% | 0.89 | 2 |
| `timing-flaky` | 9 | 9 | 100.0% | 0.90 | 1 |
| `test-data-collision` | 6 | 6 | 100.0% | 0.70 | 1 |
| `locator-drift` | 5 | 3 | 60.0% | 0.80 | 2 |

Every rule but two understates itself, which is safe and not free: the merge gate trusts 0.7 and
auto-fix needs 0.85, so a rule right 395 times out of 395 while claiming 0.80 sends work to a person
who did not need to see it.

`real-bug-assertion` was the exception, and it is the rule that tells a team their application is
broken. It claimed `0.65 + 0.05 x failingStreak`, up to 0.9, and was right 10 times in 26 - all 16
misses a flaky test called a real bug. The streak term was not merely unearned but inverted: at a
streak of 1 the rule is right 62.5% across five projects, and at 2 or more it is right none of ten.
It now claims 0.40, which is how often it is right, and sits below both thresholds - in front of a
person, where a two-in-five signal belongs. Nothing it decides changed: the rules layer answers the
same 2,012 failures and gets the same 1,979 right.

`locator-drift` at 60% is measured and left alone: five cases across two projects is not enough to
move a number, and saying so is better than either ignoring it or inventing a fix.

History is **point-in-time**: each failure is judged only with runs up to and including its own run, never later ones. A test's first-ever failure therefore has no history, and history-based rules decline it.

## Usage

Requires Node >= 22.18. Node runs the `.ts` scripts directly.

```bash
npm install
npx playwright install chromium

npm test              # one run (records are diagnosed as they are saved)
npm run test:loop     # 5 runs in a row, to build up history
npm run history       # failure-rate table
npm run diagnose      # rule-engine classification + coverage metric (add -- --evidence for details)
npm run eval:synthetic   # rules + LLM vs the synthetic labels (pipeline check, not a product metric)
npm run eval             # rules + LLM vs your real labels in eval/ground-truth.jsonl
npm run lab           # drift lab: the full collect -> diagnose -> decide -> auto-fix -> verify loop, locally
npm run triage        # every role's view for data/ + the phase-4 metric
npm run triage -- --data data/real/gutenberg-holdout   # the same on real CI data
npm run test:engine   # unit tests for rules, LLM layer, decide step and views (no network)
```

## Auto-fix and the drift lab

`engine/autofix/` is the ACT + VERIFY loop for LOCATOR_DRIFT. It finds the failing locator in the spec, then tries up to 3 role-based replacements taken from the failure-time page. It re-runs that one test after each attempt, keeps a change only if the test passes, and otherwise restores the file. These safety rules are built into the code:

- It only edits files inside a sandbox directory, never application code.
- It refuses tests with no `expect()` after the broken call, because a pass there would prove nothing.
- It acts only on drift diagnosed by a deterministic drift rule (`locator-drift` or `locator-drift-strict`) above 0.85. On real CI data the AI alone called real bugs "drift" at 0.88–0.96, so AI-only drift goes to a person.
- Every decision is logged with its reason, and it never pushes or merges.

`npm run lab` runs the whole loop against `lab/app`. Version v1 is what the tests were written for. Version v2 is a release with 6 renamed or re-shaped elements and 5 traps: removed features with look-alike elements, a wrong price, a disabled button, a server outage, and a test without assertions. The ground truth is in `lab/cases.json`. The current result is **6/7 drifted locators fixed and verified, 0/6 false fixes**. This is synthetic data and not a product metric. On real labelled Gutenberg failures the rules now reach **15 auto-fix-eligible drift cases with 0 wrong**, each suggesting exactly the locator the developers themselves wrote.

## Learning from people (LEARN)

The agent's PR comment ends with one line telling people how to correct it. A reply like `/triage TEST_DATA #1 the fixture user has no saved card` is read on the next run, stored with the run history, and applied to every later failure of that test that fails the same way. The view then shows the category as **corrected by a person**, with their name and reason as the evidence, and keeps what the agent had said next to it, so a disagreement stays visible rather than being quietly overwritten.

Two limits are deliberate:
- A correction settles the **category**, never a code change. Someone writing `LOCATOR_DRIFT` has not given the agent a replacement locator that a re-run has proved, so an SDET still writes that fix.
- It applies to the same test failing **the same way**. A different failure of that test is a different question, and the agent answers it itself.

## What a run costs

Every triage run, the CLI, the eval and the CI job summary end with one line: how many model calls were made, how long they took, how many came free from the cache, the tokens used, and the cost in dollars. Each call is priced by its own model from OpenAI's published prices (cached input at the cached rate); a team with its own price sets `TRIAGE_LLM_PRICE_IN/OUT`, and a model with no known price is reported as such, never guessed. A run is cheap because the deterministic rules answer most failures and only what they cannot settle reaches the model. Measured example (JupyterLab, 41 real failures): the rules decided 34 of them, 6 went to the model, and those 6 calls took 30 seconds and about 31,000 tokens in total.

## Security

The agent reads text that a pull request's author controls (test names, error messages, traces) and it can change what blocks a merge, so it is built for untrusted input:

- **Corrections come only from people with write access** (owner, member or collaborator). On a public repository a stranger's `/triage` comment is ignored, so nobody outside the team can wave a real failure past the merge gate.
- **Only the agent's own comment defines what `#1` means.** A numbering map posted by anyone else is ignored, and the map's fields are encoded so no test name can break out of it.
- **Text from a test run is made inert in comments:** `@mentions` do not notify anyone, links and images show as plain text, and HTML is escaped.
- **The AI never has the last word on anything risky.** A crafted error message could try to talk the model into an answer, but AI-only verdicts never let a failure through the gate and never authorise a code change; fixes need a deterministic rule's match and a passing re-run.
- **It never merges, never edits application code**, and keeps collected data in the Actions cache, not in the repository. The OpenAI key is optional and only ever read from a secret.

## Known issues (found on real data)

- **Drift and real bugs are hard to tell apart (improving).** Rules-5 reads Playwright's strict-mode errors: when a locator like `name: 'Edit'` starts matching several elements, the error already lists them, and the one named with the whole word is the element the test means. On the fresh set (Sep 1–3) drift is **16/20 = 80%** (**16/23 = 70%** on the labels before a labelling flaw was corrected, see [eval/README.md](eval/README.md)), real bugs called drift **1 of 29**, and **15 drift cases would now be auto-fixed, each suggestion identical to the developers' own fix**. On an unseen week (Aug 20–26, 473 labels) drift is **3/3** and the agent would still have made **0 automatic changes**. The remaining misses have no usable page data: the error names no locator at all.
- **Playwright does not always write a page snapshot.** For some failures (timeouts inside frames) `error-context.md` holds only the error and the test source, so the similarity rule is blind. Rebuilding the page from the trace DOM does not help: on real data, real bugs score as similar as drift (0.80–0.96), so it gives the AI noise rather than signal (it lowered held-out accuracy from 86.1% to 81.3% when tried).
- **Expected server errors (partly fixed).** Tests that deliberately provoke server errors used to be read as ENV. The model is now told when a test's name says it exercises error handling (prompt llm-4).
- **Views can't tell pull-request branches from the main branch yet.** Records don't store the branch, so regressions inside unmerged PRs count as product bugs in the architecture view and the digest.
- **Some recurring flakes are misread.** Flaky tests that also fail on other branches are misclassified (0/22 on the held-out set), and TEST_DATA and LOCATOR_DRIFT are not yet measured on real data.

Environment variables (you can put them in `.env`, which is gitignored):

- `OPENAI_API_KEY`: turns the LLM layer on. Without it, only the rules run.
- `TRIAGE_LLM=off`: turns the LLM layer off even when a key is set.
- `TRIAGE_LLM_MODEL` (default `gpt-5.4-mini`) and `TRIAGE_LLM_REASONING` (default `low`): choose the model and its reasoning effort.
- `TRIAGE_LLM_CACHE=off`: skips the response cache in `data/llm-cache.jsonl`. With the cache on, an unchanged request is answered from the cache for free.
- `TRIAGE_LLM_MAX_CALLS`: at most this many model calls per run. Further failures keep the rules' answer and say so, instead of running up an unbounded bill on a huge failed run.
- `TRIAGE_LLM_PRICE_IN` / `TRIAGE_LLM_PRICE_OUT`: your own price per million input / output tokens, overriding the published prices built in for OpenAI's models. For a model without a built-in price, set them to see a cost; otherwise the run says the price is unknown.
- `CI_RUN_ID`: used as the run id. If it is not set, the run id is based on a timestamp.
- `GIT_SHA` or `GITHUB_SHA`: stored as the record's `gitSha`. If neither is set, `gitSha` is left empty.

**Data leaving the machine:** with the LLM layer on, the summary of each UNKNOWN failure is sent to OpenAI. That summary includes the error text, the page snapshot, failed request URLs (without query strings) and console errors. Nothing is committed to git.

---

## Who made this

Tewip is created and maintained by **Mamuti Aishan (Hasan)** — GitHub [@hmamut39](https://github.com/hmamut39).

The name is Uyghur: *téwip* (تېۋىپ), a healer or doctor. The idea is the same one a doctor works by —
find the cause, show the evidence, and say plainly when you cannot tell.

Published by the same author as:

- **npm** — [`tewip-ai`](https://www.npmjs.com/package/tewip-ai)
- **VS Code Marketplace** — [Tewip](https://marketplace.visualstudio.com/items?itemName=hmamut39.tewip)
- **Open VSX** (Cursor, Windsurf, VSCodium) — [hmamut39.tewip](https://open-vsx.org/extension/hmamut39/tewip)
- **MCP registry** — `io.github.hmamut39/tewip`
- **Claude Code plugin** — [tewip-plugin](https://github.com/hmamut39/tewip-plugin)

Licensed under Apache-2.0. See [CITATION.cff](CITATION.cff) for machine-readable authorship.
