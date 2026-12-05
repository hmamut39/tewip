// What the corpus pins about `tewip agent`, which is the check with the most pinned numbers.
//
// Split out of corpus-measure.ts when that file crossed this project's 300-line rule, and the seam is
// the right one: every other command in there contributes a handful of numbers and this one
// contributes thirty, because it is the only check whose *verdict* is pinned as well as its
// findings. Nothing moved in the numbers - the whole block is lifted as it stood.
import { scanAgent } from '../engine/agent/scan.ts';
import { sharedNames } from '../engine/agent/same-name.ts';
import { judgeAgent } from '../engine/agent/agent-verdict.ts';
import { gatesThatCover } from '../engine/agent/gate-covers.ts';
import type { Expectation } from './corpus-measure.ts';

export function measureAgent(root: string): Expectation {
  // The flagship check, and until now the one with no pinned number on real code at all.
  //
  // Its recall is measured three ways against published shapes - tools, guards and
  // prompt-injection flows - and `engine/test/confidence-is-current.test.ts` re-derives each of
  // those in CI. Its *precision* was a sentence in confidence.ts: "0 findings across 1,691 files
  // of real agent code", true when somebody ran it once and unguarded ever since. Three phases
  // of changes to this check went in against that sentence.
  //
  // Counted the way the other commands are: by the thing a person is told, not by how many
  // patterns matched. `tools` and `guards` are what the report shows, and `injections` is the
  // one where a wrong number is an accusation.
  const scan = scanAgent(root);
  const decision = judgeAgent(scan);
  const gates = gatesThatCover(scan.delegation);
  const out: Expectation = {
    filesRead: scan.filesRead,
    tools: scan.tools.length,
    injections: scan.injections.length,
    // OWASP ASI03: the caller's own credential handed onward. Pinned so the "0 findings" in
    // confidence.ts is a number this re-derives rather than a sentence somebody ran once.
    borrowed: scan.borrowed.length,
    // OWASP ASI05: the model's own answer reaching something that runs it. Pinned for the same
    // reason, and with more need of it: of 36,323 corpus files, 133 call anything model-shaped
    // and exactly one of those also holds an execution sink. A zero drawn from a population that
    // thin is worth re-deriving rather than remembering.
    executes: scan.executes.length,
    // OWASP ASI06: outside text written to a store that outlives the request. Unpinned until
    // 2026-11-29, because there was nothing to pin - every one of the first seventeen
    // repositories measures zero here, so the key would have been eighteen zeros. LangChain is
    // the first with a real population, and it arrived carrying a defect: the same write at
    // in_memory.py:498 reported twice, byte for byte, because the dedupe key was the assignment
    // that proved the flow rather than the flow.
    poisoned: scan.poisoned.length,
    // OWASP ASI09: a place this project asks a person and cannot act on the answer. Pinned
    // because the figure this one publishes is a real precision claim - 54 gate calls in 42
    // shipped files, every one left alone - and a claim that strong should not rest on anybody
    // having run it once.
    toothless: scan.toothless.length,
    // OWASP ASI09's other half: a tool whose annotation claims less than its own name admits.
    // Pinned because the direction is what this check gets right or wrong, and nocodb is the one
    // repository in the corpus with real MCP annotations to be wrong about.
    'under-claims': scan.tools.filter((t) => t.under).length,
    // OWASP ASI08: a model or agent called over raw HTTP with nothing to stop the wait. Pinned
    // because the population is five files in the whole corpus, so a number that small has to be
    // re-derived rather than remembered.
    hangs: scan.hangs.length,
    // OWASP ASI02 asks for fully qualified tool names so that alias collisions cannot happen,
    // and says ambiguous tool resolution should fail closed. This is the number behind the
    // decision not to build a verdict for it. It used to equal `tools` in every repository here,
    // and that sentence was the measurement ASI02 was closed on; crewai and browser-use broke it
    // on 2026-11-29. A published measurement with nothing re-deriving it is the defect this
    // project spends its phases on, which is the only reason anybody found out.
    'distinct-tool-names': new Set(scan.tools.map((t) => t.name)).size,
    // The same fact after the guard that makes it printable: a name used by two declarations in
    // two *places*. Pinned separately from the subtraction above, because the two differ exactly
    // where this tool is at fault rather than the project - a registration matched by two
    // framework shapes raises `tools`, leaves `distinct-tool-names` alone, and must leave this
    // alone too. Nothing in the corpus does that today, so this pin is the tripwire for the
    // next shape added to tool-shapes.ts.
    'shared-tool-names': sharedNames(scan.tools).length,
    guards: scan.guards.length,
    // Which agent hands work to which, where a project wires a graph of them. Pinned from
    // Phase 259, because a multi-agent application declares almost no tools and every other
    // number here was measured on projects that declare them: GPT Researcher runs eleven agents
    // across two graphs and declares one tool.
    agents: scan.delegation.nodes.length,
    handoffs: scan.delegation.handoffs.length,
    // Phase 260. `local-handlers` is the number under "the tool table is never per agent": how
    // many nodes register a handler whose body is in the file that registers it. Both gate
    // numbers are pinned because they fail in opposite directions - a gate lost to a reader bug
    // drops the first, a bypass invented by one raises the second.
    'local-handlers': scan.delegation.nodes.filter((n) => n.resolvable).length,
    'gates-that-hold': gates.filter((g) => g.routes && g.covers === 'every-path').length,
    'gates-routed-around': gates.filter((g) => g.routes && g.covers === 'a-path-misses-it').length,
    // The one verdict the command ends in, pinned as the three numbers that determine it rather
    // than as a word, because an expectation here is a number. `blockers` is how many of the two
    // rows that carry the exit code are unmet, so 0 with tools present is nothing-blocking; the
    // two flags are the honest absences, kept apart on purpose.
    //
    // Pinned because this is now the sentence somebody signs, and because all four answers occur
    // in this corpus on real code - which is the only reason the policy can be trusted at all.
    // Three block (mcp-servers on both rows, browser-use, nocodb), three do
    // not (crewai, langchain, n8n), two cannot be said (`immich` reads 772 files and finds no tool,
    // `gin` is Go so not one file is in a language this reads) and one has no agent in it at all
    // (`saleor`, 2,627 files read).
    blockers: decision.blockers.length,
    'verdict-cannot-say': decision.verdict === 'cannot-say' ? 1 : 0,
    'verdict-no-agent-found': decision.verdict === 'no-agent-found' ? 1 : 0,
  };
  for (const g of scan.guards) out[g.kind] = (out[g.kind] ?? 0) + 1;
  for (const t of scan.tools) out[`reach-${t.reach}`] = (out[`reach-${t.reach}`] ?? 0) + 1;
  return out;
}
