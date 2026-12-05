// The lethal trifecta: untrusted input, private data, and a way to send data out.
//
// Split from tools.ts when it crossed this project's 300-line rule, and it is a unit rather than
// a slice: a capability is not a reach. A tool can be harmless by itself - `fetch_url` reverses
// nothing, `read_file` deletes nothing - and still be one leg of the thing that gets a company
// robbed. Counting only irreversibility would call all three of them safe.
import type { AgentTool } from './tools.ts';

/**
 * The three capabilities that are survivable alone and catastrophic together.
 *
 * Untrusted input and private data and a way to send data out, in one loop: text the agent did not
 * write tells it to read the secrets and post them somewhere, and every step of that is a tool the
 * agent was legitimately given. No prompt is clever enough to be relied on as the only thing
 * standing in the way, because the attacker gets to write the other half of the prompt.
 *
 * This is the one property in agent safety that is genuinely decidable by reading the tool list,
 * and it is why this file classifies capability separately from reach. A tool can be harmless by
 * itself - `fetch_url` reverses nothing, `read_file` deletes nothing - and still be one leg of
 * this. Counting only irreversibility would call all three of them safe.
 */
export type Capability = 'untrusted-input' | 'private-data' | 'can-send-out';

export const CAPABILITY_MEANS: Record<Capability, string> = {
  'untrusted-input': 'pulls in text somebody outside your company can write',
  'private-data': 'reads data that is not meant to leave',
  'can-send-out': 'can put data somewhere outside',
};

const CAPABILITIES: Array<{ capability: Capability; words: RegExp }> = [
  {
    capability: 'untrusted-input',
    words: /\b(?:fetch|browse|scrape|crawl|web|url|http|search|google|bing|read_email|readmail|inbox|gmail|ticket|issue|comment|review|pdf|document|attachment|rss|feed|webhook_in|transcri)\w*/i,
  },
  {
    capability: 'private-data',
    words: /\b(?:sql|query|database|db|select|table|record|customer|user|account|employee|salary|patient|secret|credential|token|key|env|vault|file|read_file|readfile|fs|s3|bucket|storage|internal|crm|ledger)\w*/i,
  },
  {
    capability: 'can-send-out',
    // Actions only. `email`, `mail`, `slack`, `discord`, `teams`, `sms` and `twilio` used to sit
    // in this list beside `send` and `publish`, as though naming a channel were the same as
    // sending on it - and MetaGPT is where that came due. `email_login_imap` logs in to a mailbox
    // with `imap_tools` and returns a `MailBox` object; it sends nothing. On the word `email` alone
    // it was the **entire** `can-send-out` leg of a **blocking** verdict on a 71.5k-star
    // framework, and the trifecta is one of the two rows that fails a build.
    //
    // This is the Phase 257 defect in a different leg, a few lines from the comment Phase 257
    // left: that one was a verb belonging to a person, this one a noun read as a verb.
    //
    // Measured before it was changed, because a rule that drops a real sender would be worse: of
    // the **4** tools the corpus calls `can-send-out`, **3 carry a sending verb** - the MCP
    // servers' `trigger-list-changed`, `trigger-log-messages` and `trigger-resource-update`, each
    // described as "Sends ..." - and exactly one does not. So this costs no recall anywhere in the
    // corpus and removes the one false leg. What it gives up is a tool named for a channel with no
    // verb anywhere near it, `slack_message` or `email_report`: the corpus has none, and reading a
    // bare channel name as proof of direction is what produced the wrong answer above.
    //
    // `smtp` stays because it is the protocol for sending. `imap` is not here for the same reason
    // read the other way: it is the protocol for reading a mailbox.
    //
    // A channel **inflected as a verb** is back, and the existing suite is what insisted: Phase 257
    // pinned `build_report`, "Builds a report the user can download. It then emails the report to
    // the team." That is a real sender and `emails` is the verb doing it. Dropping the channels
    // outright missed it, which is the recall half this rule has to keep.
    //
    // Only inflections, never the bare noun: `email` is the thing, `emailed`/`emailing` is the act.
    //
    // `emails` and `mails` are both, and that ambiguity is not hypothetical: `list_emails`,
    // `get_emails` and `search_emails` are commoner tool names than anything this rule fixes, so
    // reading them as senders would trade one false leg for a worse family of them. A first attempt
    // excluded a determiner in front - "Lists **the** emails" - and the test written for it passed
    // only because the fixture was named `list_inbox`. `list_emails` went straight through. A
    // fixture that cannot fail proves nothing, so the rule is the **syntax of sending** instead:
    // `emails` or `mails` with an object and then a destination, `to`, before the sentence ends.
    //
    //   "It then emails the report to the team."  -> emails ... to  -> sends
    //   "Lists the emails in the inbox."          -> no destination -> does not
    //   `search_emails`, "Search for a message."  -> no destination -> does not
    //
    // The population of that clause is published rather than guessed, and it is **zero**: across
    // **294 described tools in 20 repositories** and this project, `emails` and `mails` occur in
    // **no tool at all**, in either syntax. So the clause moves no corpus number in either
    // direction and is held entirely by the suite, which is where a claim with no population
    // belongs. It is kept rather than dropped because 20 repositories are not the world and
    // "emails the report to the team" is a sender in anybody's reading; the zero is the reason it
    // is written as narrowly as this instead of as a channel name.
    //
    // What it still misses is the dative - "emails every subscriber a digest", a recipient with no
    // `to`. That is a real English sentence and it is not in the corpus either, so it is named here
    // rather than built for.
    //
    // The inflections cost nothing too: they newly call **zero** corpus tools senders, and the only
    // tool any version of this rule disagrees about is `email_login_imap`.
    words:
      /\b(?:send|smtp|post|publish|webhook|tweet|upload|push|notify|share|export|forward|broadcast|comment|reply|deliver|dispatch|transmit)\w*|\b(?:emailed|emailing|mailed|mailing|messaged|messaging|slacked|texted|texting)\b|\b(?:emails|mails)\b[^.!?]{0,40}\bto\b/i,
  },
];

/**
 * A clause that hands the verb to a person: whatever follows is something somebody *else* may do.
 *
 * "Save a file the user can view, download and share" is a tool that writes a file. The sending is
 * the reader's, later, by hand - and on that word alone CrewAI was reported as having all three
 * legs of the lethal trifecta, which is one of the two rows that fails a build.
 */
const HANDED_TO_A_PERSON = /\b(?:the\s+)?(?:users?|you|people|a\s+person|humans?)\s+(?:can|could|may|to)\b/i;

/**
 * What a tool contributes to the lethal trifecta, from its name and what it says it does.
 *
 * The description is read only as far as it is still about **the tool**. `reachOf` below learned
 * this years of phases ago and said so in a comment - "a verb in prose about something else" - and
 * this function, two lines above it, read the whole string. The measurement that found it:
 * across 197 described tools in the corpus, three hand a verb to a person, and one of the three
 * was the **entire** `can-send-out` leg of a blocking verdict on CrewAI. Of its 125 tools, not one
 * is named like a sender and exactly one description mentions sending - that one.
 *
 * Only the handing-over clause is dropped, not the rest of the description: a later sentence that
 * is about the tool again still counts.
 */
export function capabilitiesOf(name: string, description: string): Capability[] {
  const aboutTheTool = description
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => {
      const handed = HANDED_TO_A_PERSON.exec(sentence);
      return handed ? sentence.slice(0, handed.index) : sentence;
    })
    .join(' ');
  const text = `${name.replace(/[_-]/g, ' ')} ${aboutTheTool}`;
  return CAPABILITIES.filter(({ words }) => words.test(text)).map(({ capability }) => capability);
}

export interface Trifecta {
  complete: boolean;
  /** The tools giving each leg, so the claim can be checked rather than believed. */
  legs: Record<Capability, AgentTool[]>;
}

export function trifectaIn(tools: AgentTool[]): Trifecta {
  const legs: Record<Capability, AgentTool[]> = { 'untrusted-input': [], 'private-data': [], 'can-send-out': [] };
  for (const tool of tools) for (const c of tool.capabilities) legs[c].push(tool);
  return { complete: Object.values(legs).every((l) => l.length > 0), legs };
}

