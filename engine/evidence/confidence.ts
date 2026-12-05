// How much each line of the evidence pack is worth, recorded rather than asserted.
//
// "No credentials found" is not evidence of anything on its own. A check that finds nothing scores
// perfect precision, and the reader has no way to tell a careful answer from an empty one. The
// sentence that is worth putting in front of an auditor is the pair: nothing was found, **and this
// check finds 100% of twenty credential formats their own providers publish, with none of five
// decoys wrongly accused**.
//
// So every number here was measured, and every one was measured against something somebody else
// published - the W3C's numbered failure techniques, the database manuals, the providers' token
// formats, the frameworks' quickstarts. Never against Tewip's own rules, because a check marking
// its own homework produces a number that means nothing and reads exactly like one that does.
//
// This file is a record, in the same spirit as corpus/expected.json: each figure names the harness
// that produces it, so a reader who does not believe it can run that harness and get it back.
import { AGENT_MEASURED } from './confidence-agent.ts';

export interface Confidence {
  /** The row's label, which can name one half of a command. */
  check: string;
  /**
   * The verb this number belongs to.
   *
   * Separate from `check` because one command can make claims of different kinds with different
   * numbers behind them: `agent` reports tools and prompt-injection flows, measured by two
   * harnesses against two published lists. Folding them into one row printed the tools figure
   * underneath a claim it was never measured on.
   */
  command: string;
  /**
   * What it got wrong on real code, and how much real code.
   *
   * Prose, and unlike `measured` nothing re-derives it. `recall` is held to its harness by
   * engine/test/confidence-is-current.test.ts; a precision sentence is only as current as the last
   * person who ran the thing. Where the figure comes from the corpus, `pinnedIn` names the repos it
   * was read on, and `npm run corpus` re-derives it - which is the only form of this claim worth
   * putting in a signed document.
   */
  precision: string;
  /** The corpus repositories this precision figure is pinned on, where it is pinned at all. */
  pinnedIn?: string[];
  /** What it found of a published list, and how long that list was. */
  recall: string;
  /** The harness that re-derives the recall figure. */
  from: string;
  /** Where the list came from, which is the whole argument. */
  groundTruth: string;
  /**
   * The counts behind `recall`, so the prose cannot outlive the thing it describes.
   *
   * `recall` is a sentence, and a sentence keeps reading true after it stops being true. Nothing
   * in CI re-derived any of these: change a rule and the evidence pack would go on publishing
   * "20 of 20" out of this file while the harness returned eighteen - a stated measurement that
   * had quietly stopped holding, signed and sent to somebody who cannot check it. The test beside
   * this runs each harness and holds both these numbers and the sentence to what it returns.
   */
  measured: { found: number; of: number; accused: number; decoys: number };
  /**
   * The risk in the OWASP Top 10 for Agentic Applications this row is about, where it is about one.
   *
   * A field rather than prose, because "which of the ten do you cover?" is the question an IT
   * department asks first and a paragraph is not an answer to it. The README prints a table from
   * this, and a guard holds the table to these values - so a risk cannot be claimed in the README
   * without a measured row behind it, and a new row cannot quietly go unlisted.
   *
   * Absent on the rows that are not about one risk: the tool inventory, and the guard list, which
   * is cross-cutting.
   */
  asi?: 'ASI01' | 'ASI02' | 'ASI03' | 'ASI04' | 'ASI05' | 'ASI06' | 'ASI07' | 'ASI08' | 'ASI09' | 'ASI10';
}

export const MEASURED: Confidence[] = [
  {
    check: 'secure',
    command: 'secure',
    precision: '0 credentials wrongly called actionable across 9 real projects, pinned in the corpus',
    pinnedIn: ['keycloak', 'bitwarden-server', 'saleor', 'govuk-frontend', 'firefly-iii', 'ripgrep', 'nocodb', 'immich', 'n8n'],
    recall: '25 of 25 credential shapes found and kept by triage, 0 of 7 decoys wrongly accused',
    from: 'eval/secure-recall.ts',
    measured: { found: 25, of: 25, accused: 0, decoys: 7 },
    groundTruth: "each provider's own published token format - AWS, GitHub, Stripe, Shopify and the rest",
  },
  {
    check: 'schema',
    command: 'schema',
    precision: '0 false positives across 14 real projects, pinned in the corpus',
    pinnedIn: ['keycloak', 'openmrs-core', 'bitwarden-server', 'saleor', 'govuk-frontend', 'firefly-iii', 'discourse', 'ripgrep', 'angular-components', 'nocodb', 'immich', 'gin', 'dispatch', 'n8n'],
    recall: '15 of 15 harmful migrations named, 0 of 4 safe ones accused',
    from: 'eval/schema-recall.ts',
    measured: { found: 15, of: 15, accused: 0, decoys: 4 },
    groundTruth: 'the PostgreSQL and MySQL manuals, and each framework’s own documentation',
  },
  {
    check: 'access',
    command: 'access',
    precision: '0 barriers wrongly reported across 8 real projects, pinned in the corpus',
    pinnedIn: ['keycloak', 'bitwarden-server', 'govuk-frontend', 'angular-components', 'nocodb', 'immich', 'gin', 'n8n'],
    recall: '11 of 11 documented failures noticed, 0 of 11 documented fixes accused',
    from: 'eval/access-recall.ts',
    measured: { found: 11, of: 11, accused: 0, decoys: 11 },
    groundTruth: "the W3C's numbered failure techniques - F65, F68, F54, F44, H64, H91, H57",
  },
  {
    check: 'infra (Kubernetes)',
    command: 'infra',
    precision: '0 of 8 compliant manifests accused, and 0 findings invented across 4 real repositories in the corpus',
    pinnedIn: ['bitwarden-server', 'keycloak', 'immich', 'gin'],
    recall: '8 of 8 Pod Security Standards controls found, up from 6',
    from: 'eval/infra-recall.ts',
    measured: { found: 8, of: 8, accused: 0, decoys: 8 },
    groundTruth:
      "the Kubernetes project's own Pod Security Standards, which names the field and the allowed value for every control - each planted twice, once as the manifest the standard forbids and once as the one it allows",
  },
  {
    check: 'infra (Terraform)',
    command: 'infra',
    precision: '0 of 7 recommended configurations accused',
    recall: '7 of 7 published AWS controls found',
    from: 'eval/terraform-recall.ts',
    measured: { found: 7, of: 7, accused: 0, decoys: 7 },
    groundTruth:
      "AWS's own guidance, named rather than numbered - blocking public access to S3, security group rules, least privilege in IAM, encryption at rest, CloudTrail logging - each planted twice, in the shape AWS warns against and the shape it recommends. CIS AWS Foundations numbers were checked and refused: the security-group control alone is 4.1 in v1.2.0, 5.02 in v1.4.0 and v2.0, and 6.03 in v6.0",
  },
  {
    check: 'infra (Docker)',
    command: 'infra',
    precision: '0 of 8 recommended configurations accused, including a container that drops a capability rather than adding one',
    recall: '8 of 8 published Docker controls found, up from 7',
    from: 'eval/container-recall.ts',
    measured: { found: 8, of: 8, accused: 0, decoys: 8 },
    groundTruth:
      "Docker's own documentation, named rather than numbered - USER rather than root, a pinned base image, COPY rather than ADD from a URL, no script piped into a shell, no privileged container, no daemon socket mounted in, no host network, no capability that undoes the sandbox - each planted twice, in the shape Docker warns against and the shape it recommends. Measuring it found the capability rule reading only the block list, so `cap_add: [\"SYS_ADMIN\"]`, the form Compose's own reference uses, was missed",
  },
  {
    check: 'vouch',
    command: 'vouch',
    precision: '0 of 157 sound tests wrongly accused here, and 0 of 74 on a stranger’s Python suite; pinned across 10 real projects in the corpus',
    pinnedIn: ['keycloak', 'openmrs-core', 'bitwarden-server', 'saleor', 'govuk-frontend', 'firefly-iii', 'discourse', 'ripgrep', 'angular-components', 'gin'],
    recall: '48 of 64 (75.0%) tests that provably lost their check were named',
    from: 'eval/vouch-recall.ts',
    measured: { found: 48, of: 64, accused: 0, decoys: 157 },
    groundTruth:
      'execution - a test that caught a mutation before and catches none now. The recall figure is measured on this project’s own suite in JavaScript, and on no other language: until Phase 162 the harness ran only Mocha and node:test and parsed every test file as JavaScript whatever its extension. A pytest runner now exists and extends the *precision* figure to Python, but not the recall one - the seeding rule drops a test’s last statement, and pytest’s commonest shape is a parametrised function whose body is a single assertion, which it cannot hollow out',
  },
  // The twelve agent rows live in confidence-agent.ts, which is where they went when this file
  // crossed the 300-line rule. Spread rather than re-exported so `MEASURED` stays the one list
  // every guard reads.
  ...AGENT_MEASURED,
];

/**
 * Checks that carry no measured recall yet, named rather than left out of the table.
 *
 * Being in this list is the point. A check in neither list renders no line at all, and a missing
 * honesty line looks exactly like a passing one - which is the failure this whole file exists to
 * prevent, arriving through the file itself. `audit` was in neither for the eleven phases it has
 * been part of the evidence pack; `engine/test/confidence.test.ts` now fails when any check the
 * pack runs is unaccounted for.
 */
export const NOT_MEASURED: Array<{ check: string; why: string; asi?: Confidence['asi'] }> = [
  { check: 'sbom', why: 'it reads a lockfile rather than deciding anything, so there is nothing to be right or wrong about - what it cannot read is listed in its own report' },
  { check: 'contract', why: 'the comparison is exact once both versions parse; what is unmeasured is how many real descriptions the YAML reader can read, and the report says when it cannot read one' },
  {
    check: 'audit',
    why:
      'the chain either verifies or it does not, so there is no rate to measure: an edited or removed entry breaks every hash after it and the report names the line. ' +
      'What it cannot detect is the whole log being deleted, or lines removed from the end, and it says so in its own report rather than leaving it to be discovered',
  },
  {
    check: 'agent (the one verdict)',
    why:
      'it judges nothing new, so there is no accuracy of its own to publish - and saying that is more honest than inventing a figure for it. ' +
      'Every row it prints is a layer measured elsewhere and named in the row, and this only orders them and says which two carry the exit code. ' +
      'The three rules are the ones `verdict/verdict.ts` is built on: nothing new is judged, the order is fixed and published so a person can predict the answer, and **"cannot say" is a real answer that is not approval**. ' +
      'What can be checked about it is whether the policy is exercised at all, and it is: all four answers occur in the corpus on real code. Three repositories block (the official MCP servers on both rows, browser-use, nocodb), three do not (crewai, langchain, n8n), immich reads 772 files and finds no tool declaration, and saleor reads 2,627 and finds no agent at all. `gin` is the fourth: it is Go, so not one file is in a language this reads, and that is a fact about the reader rather than a finding. Pinned as `blockers`, `verdict-cannot-say` and `verdict-no-agent-found` on all nine. ' +
      'The defect it was built for is worth keeping written down, because it is the reason a composed verdict is not merely tidier. `renderAgent` and `runAgent` each decided for themselves whether a project asks a person: the report asked whether a gate can **refuse** - the ASI09 fix - and the exit code asked only whether a gate exists. So a project with one tool that cannot be undone and one gate that discards the answer was told in bold that its only gate carries on regardless, and `--gate` exited 0 on it. The fix had landed in the prose and not in the policy, because there were two policies',
  },
  {
    check: 'agent (OWASP ASI02, tool misuse)',
    asi: 'ASI02',
    why:
      'not built, and the reason is a measurement rather than a shrug. Eight of the ten risks in the OWASP Top 10 for Agentic Applications now carry a number here; ASI02 is one of the two that do not, and reading its own prevention list is why. ' +
      'Most of what it asks for is already checked under another name: execution sandboxes and egress controls are ASI05 and the `sandboxed` guard, version pins on tool servers are ASI04, human approval before a destructive action is ASI09 and the `asks-a-person` guard, and least privilege expressed as an IAM or authorization policy is what `infra` reads. ' +
      'One item is genuinely new and objectively visible in source - ASI02 asks for fully qualified tool names so that alias collisions cannot happen, and says ambiguous tool resolution should fail closed. **That one now ships, as a stated fact rather than a verdict**, in the section called “Two tools, one name” beside the tool table - the way the undecided reaches are stated. The reason it is a fact and not a finding is the measurement. Across the twenty pinned repositories plus this one - **294 tools, 288 distinct names** (crewai 125, mcp-servers 69, metagpt 47, nocodb 13, langchain 12, n8n 5, browser-use 4, gpt-researcher 1, Tewip 18) - **six names are used twice, three of them a real ambiguity and three of them not, from evidence that looks identical in the source.** `crewai_tools` ships two tools called **Google Search** (SerpAPI and Serply), two called **Read a website content** (an element scraper and a Selenium one) and two called **Search a database** (MySQL and SingleStore): display names in one library, meant to be loaded into one crew, so a crew holding both scrapers really does offer the model two tools of the same name. browser-use declares `browser_exec` twice and it is **not** a collision - one is its command-line server and one is its MCP server, two namespaces a model never sees at once. LangChain is the same answer twice more: `glob_search` and `grep_search` are declared once in `langchain_v1`’s middleware and once in `langchain_anthropic`’s, two packages. So the split is three and three, which is worse than the quarter it was. Tewip can see that a name appears twice; it cannot see whether the two are in one namespace, and a verdict wrong half the time about whether two tools clash is not a finding. So the pair is printed and the reading is left to somebody who knows the namespaces. Two things about that section are worth distrusting and are written into it. The first is its sharpest branch - two tools of one name that do **not** reach the same distance, where whoever approves the name has not been told which one they approved - and **no repository in the corpus has that case**: all six pairs agree on reach, so that wording rests on a fixture. The second is the guard that makes the fact printable at all: a pair is only reported from two declarations in two *places*, because two matches at one `file:line` are one registration that two framework shapes both matched, and printing that would be a bug in Tewip dressed as a fact about somebody’s code. Nothing in the corpus does that today - all six pairs are cross-file, zero are same-place - which is why `shared-tool-names` is pinned beside `distinct-tool-names` rather than derived from it: the two differ exactly where this tool is at fault rather than the project, and the next shape added to tool-shapes.ts is the one that overlaps an older one. What is still **not** built is a verdict, which is why this risk is counted as not built rather than as checked: there is no precision or recall figure here, because there is no accusation to be right or wrong about. ' +
      'What is left of ASI02 is the part its name describes: whether a tool is being used for something other than its purpose. That needs the call, the arguments and the intent behind them, none of which are in the file - so it is a runtime property, and saying so is more honest than shipping a check that reads a name and guesses',
  },
  {
    check: 'agent (OWASP ASI10, rogue agents)',
    asi: 'ASI10',
    why:
      'not built, and for a sharper reason than ASI02. The two controls ASI10 names are behavioural monitoring and a kill switch, and both were measured in the corpus before anything was written - 23,736 shipped files, on 2026-11-29. ' +
      'A named kill switch appears **zero** times: not `kill_switch`, `agent_enabled`, `emergency_stop` or any spelling of them. An action log the agent writes appears **zero** times. A framework callback that sees every step appears four times, all in one repository. ' +
      'What does appear is `AbortController` and `abortSignal`, **209 times** - 190 of them in n8n, the rest across Angular components, Keycloak, immich and the MCP servers repository. That is how every modern web application cancels a fetch, and it is not an agent kill switch. Counting it as one would tell 209 projects they have rogue-agent containment when what they have is ordinary request cancellation, and a guard finding is a *reassuring* claim: being wrong in that direction is the one this project refuses. ' +
      'So the controls ASI10 asks for leave no identifiable trace in source, and the only shape that matches at scale means something else. The rest of the risk - an agent acting outside its mandate while appearing legitimate - is behaviour over time, which is what behavioural monitoring means and why OWASP names it. A file cannot show it. ' +
      'That measurement is not re-derived by anything, unlike every figure in the table above, and the reason is the finding itself: there is no check to pin it to. If one is ever built, the number becomes a published figure and gets a harness like the rest',
  },
];

export const confidenceFor = (command: string): Confidence | undefined => MEASURED.find((m) => m.command === command);

/** The table, and the sentence that says why it is here. */
export function confidenceSection(used: string[]): string[] {
  const rows = MEASURED.filter((m) => used.includes(m.command));
  const missing = NOT_MEASURED.filter((m) => used.includes(m.check));
  if (rows.length === 0 && missing.length === 0) return [];
  const lines = [
    '## How much each line above is worth',
    '',
    'Nothing found is not evidence of anything on its own: a check that finds nothing scores perfect',
    'precision, and a reader cannot tell a careful answer from an empty one. Each figure below was',
    'measured against a list somebody else published, never against Tewip’s own rules, and each names',
    'the harness that re-derives it.',
    '',
  ];
  if (rows.length > 0) {
    lines.push('| check | wrong on real code | found of a published list | measured against |', '| --- | --- | --- | --- |');
    for (const r of rows) lines.push(`| \`${r.check}\` | ${r.precision} | ${r.recall} | ${r.groundTruth} |`);
    lines.push('', ...rows.map((r) => `- \`${r.check}\` — re-derive with \`node ${r.from}\``), '');
  }
  if (missing.length > 0) {
    lines.push('**Carrying no measured recall:**', '', ...missing.map((m) => `- \`${m.check}\` — ${m.why}`), '');
  }
  return lines;
}
