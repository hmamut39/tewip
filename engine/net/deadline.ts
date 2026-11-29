// Every outbound request gets a deadline, because Node's `fetch` does not have one.
//
// OWASP ASI08, Cascading Failures, asked of this repository and answered badly: ten of Tewip's
// fourteen outbound calls had no deadline at all - GitHub, GitLab, Figma, Slack, Linear, Azure
// Boards, Jira and Rally. `fetch` has no default request timeout, so each of those could wait
// forever on a connection that was accepted and then went quiet.
//
// That is not a theoretical hang. Tewip runs in CI. A Jira instance behind a VPN that accepts the
// connection and never answers would stall the job until GitHub killed it twenty-five minutes
// later, and the only evidence a person would get is "the build hung" - no error, no cause, no
// line to look at. Of all the ways this project could fail, producing no explanation is the one it
// spends its phases refusing to let other people's code get away with.
//
// The Model Context Protocol states the rule for the same reason, and the wording is worth having
// here: implementations "SHOULD establish timeouts for all sent requests", to guard against hung
// connections and resource exhaustion. It also says to enforce a maximum regardless of progress,
// so a peer cannot keep a request alive by talking.
//
// Two numbers rather than one, because the two kinds of wait are not alike.

/**
 * A model call, which can legitimately think for a while.
 *
 * Ninety seconds was already the figure in `llm/client.ts` and `llm/anthropic.ts`, written out
 * separately in each. It is here once now, which is the smaller half of why this file exists.
 */
export const MODEL_TIMEOUT_MS = 90_000;

/**
 * Anything else: an issue tracker, a CI API, a design tool, a chat webhook.
 *
 * Thirty seconds is long for a REST call and short enough that a hung one is a failure rather than
 * a stall. Deliberately not the model's ninety: a Jira that has not answered in half a minute is
 * not thinking.
 */
export const API_TIMEOUT_MS = 30_000;

/**
 * The signal to hand `fetch`.
 *
 * A function rather than a constant signal: `AbortSignal.timeout` starts counting the moment it is
 * created, so one shared instance would abort every later call at a moment decided by the first.
 */
export const deadline = (ms: number = API_TIMEOUT_MS): AbortSignal => AbortSignal.timeout(ms);
