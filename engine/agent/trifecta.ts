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
    words: /\b(?:send|email|mail|smtp|post|publish|webhook|slack|discord|teams|sms|twilio|tweet|upload|push|notify|share|export|forward|broadcast|comment|reply)\w*/i,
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

