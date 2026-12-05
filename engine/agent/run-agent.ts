// Running `tewip agent`: scan, render, write the baseline, decide the exit code.
//
// Split out of `agent-command.ts` in Phase 196, when the capability inventory took that file past
// this project's 300-line rule. The same shape as `vouch/run-vouch.ts` next door: the report is one
// file and the command around it is another, so the MCP server can ask the same question without
// anything being printed to the stream it speaks on.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { scanAgent } from './scan.ts';
import { judgeAgent, type AgentDecision } from './agent-verdict.ts';
import { attestAgent, bundleText, renderAgentAttestation, type AgentAttestation } from './agent-attest.ts';
import { driftSince, renderDrift } from './agent-drift.ts';
import { changedSince, inventoryOf, renderInventory, type Inventory } from './inventory.ts';
import { INVENTORY_AT, renderAgent, type AgentCommand } from './agent-command.ts';

const NL = String.fromCharCode(10);

/** The baseline somebody accepted, or null when there is none to compare against. */
function baselineAt(root: string): Inventory | null {
  const at = join(root, INVENTORY_AT);
  if (!existsSync(at)) return null;
  try {
    return JSON.parse(readFileSync(at, 'utf8')) as Inventory;
  } catch {
    // A baseline nobody can read is not a baseline. Treated as absent rather than as empty, which
    // would report every capability in the project as newly arrived.
    return null;
  }
}

export function runAgent(cmd: AgentCommand): { report: string; decision: AgentDecision } {
  const scan = scanAgent(cmd.root);
  const now = inventoryOf(scan);
  const baseline = baselineAt(cmd.root);
  const decision = judgeAgent(scan);
  let report = renderAgent(scan, cmd.root);
  if (cmd.inventory) {
    report += NL + renderInventory(now, baseline, INVENTORY_AT).join(NL);
    // Writing is approval; gating is checking, and doing both in one run means the check accepts
    // what it has just flagged. The first gated run failed on an unapproved capability, wrote the
    // new baseline on its way out, and the next run passed - a gate that can only ever fail once.
    // So `--gate` compares and does not write, and a person re-baselines deliberately.
    if (!cmd.gate) {
      const at = join(cmd.root, INVENTORY_AT);
      mkdirSync(dirname(at), { recursive: true });
      writeFileSync(at, `${JSON.stringify(now, null, 2)}${NL}`, 'utf8');
    }
  }
  // Sealed before the report is written, so a run that fails to write the bundle does not leave a
  // report claiming an audit that has no artifact behind it.
  if (cmd.attest) {
    const bundle = attestAgent(scan, decision, cmd.root);
    mkdirSync(dirname(cmd.attest), { recursive: true });
    writeFileSync(cmd.attest, bundleText(bundle), 'utf8');
    report += NL + renderAgentAttestation(bundle).join(NL);
  }
  if (cmd.since) {
    // Built fresh rather than reusing a bundle written this run, so `--since` works on its own.
    const mine = attestAgent(scan, decision, cmd.root);
    try {
      const kept = JSON.parse(readFileSync(cmd.since, 'utf8')) as AgentAttestation;
      report += NL + renderDrift(driftSince(kept, mine), cmd.since).join(NL);
    } catch (error) {
      // A file that cannot be read is not a comparison that found nothing.
      report += NL + renderDrift({ refused: `that file could not be read as an audit bundle: ${error instanceof Error ? error.message : String(error)}`, was: 'unknown', now: mine.verdict, worse: false, better: false, rows: [], added: [], removed: [], fingerprintMoved: false }, cmd.since).join(NL);
    }
  }
  if (cmd.out) writeFileSync(cmd.out, report, 'utf8');
  else console.log(report);
  // One policy, read rather than re-derived. This used to ask `guards.some(kind === 'asks-a-person')`
  // while the report asked whether the gate can *refuse*, so a project whose only gate discards the
  // answer was described in bold as having a control that does nothing and still exited 0. See
  // agent-verdict.ts: the gate fails on a tool that cannot be undone with nothing able to refuse in
  // front of it, and on the complete trifecta - an approval step in front of one tool does not
  // close a path that runs through three.
  if (cmd.gate && decision.verdict === 'blocking') process.exitCode = 1;
  // A capability nobody approved. Gated only when a baseline exists: the first run of `--inventory`
  // writes one, and failing a build because there was nothing to compare against yet would teach
  // people to pass `--inventory` without `--gate` and never come back.
  if (cmd.gate && cmd.inventory && baseline && changedSince(baseline, now).added.length > 0) process.exitCode = 1;
  // The decision, not a count. `ungated` used to be returned here and nothing anywhere read it -
  // a number computed on every run, carried out of the function, and dropped. A caller that wants
  // to know whether this project blocks can now ask the same question the report and the exit code
  // ask, instead of a second number that could disagree with both.
  return { report, decision };
}
