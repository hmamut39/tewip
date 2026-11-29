// Reading source as source: one scanner that knows a comment from a string from a pattern.
//
// Both halves of this module needed it and both got it wrong in a different direction first, which
// is the argument for having it once.
//
// `tools.ts` blanked comments with a plain regex and lost three real tools from the official MCP
// filesystem server - `copy_file`, `move_file`, `search_files` - because a glob in a string holds
// `/*`, so "blank from `/*` to the next `*/`" ate the code between two unrelated path patterns.
//
// `guards.ts` blanked strings without stripping comments first, and an apostrophe in an English
// sentence - "Tewip's own server" - opened a string that stayed open for the rest of the file, so
// every later line was one quote out of step and the checker found its own regex and reported it
// as a human approval gate.
//
// Both are the same mistake: deciding what a character means without tracking what you are inside.
const NL = String.fromCharCode(10);
const blankOut = (s: string) => s.replace(/[^\n]/g, ' ');

/** An import, including the inner lines of a parenthesised one. */
const AN_IMPORT = /^\s*(?:from\s+[\w.]+\s+import\b|import\b|export\s*[{*])/;
/** A line that could be the inside of a parenthesised import: names, commas, aliases, nothing else. */
const JUST_NAMES = /^[\s\w,*.]*(?:as\s+\w+\s*,?)?[\s\w,*.]*$/;

/**
 * Whether the character at `at` sits on an import line.
 *
 * Because an import is not a control. `from langchain_community.tools import HumanInputRun` is a
 * re-export, and `tewip agent` read five of them in LangChain as "something here stops and waits
 * for a person" - the most damaging thing a guard finding can get wrong, because a guard finding is
 * a reassuring claim and the reader is being told a control exists. The same line of reasoning as
 * the removal notice browser-use charged for in Phase 240.
 *
 * Measured before it was built, across the nine corpus repositories that declare tools: **15 of 150
 * guard findings sit on an import line** - 9 in LangChain, 4 in n8n's `import { DRY_RUN }`, and 2 in
 * CrewAI, one of which was pinned in Phase 241 as this project's first real sandbox finding.
 *
 * The lines inside a parenthesised import matter as much as the first one: four of the fifteen are
 * a bare `HumanApprovalCallbackHandler,` or `stop_after_attempt,` on its own line, which is what a
 * formatter does to a long `from x import (...)`. Looking back is bounded, and stops at the first
 * line that could not be part of an import.
 */
export function onAnImportLine(text: string, at: number): boolean {
  const from = text.lastIndexOf(NL, at) + 1;
  const to = text.indexOf(NL, at);
  if (AN_IMPORT.test(text.slice(from, to === -1 ? text.length : to))) return true;
  let start = from;
  for (let back = 0; back < 40 && start > 0; back += 1) {
    const prev = text.lastIndexOf(NL, start - 2) + 1;
    const line = text.slice(prev, start - 1);
    if (AN_IMPORT.test(line)) {
      const between = text.slice(prev, from);
      const opens = (between.match(/[({]/g) ?? []).length;
      const closes = (between.match(/[)}]/g) ?? []).length;
      return opens > closes;
    }
    if (line.trim() !== '' && !JUST_NAMES.test(line)) return false;
    start = prev;
  }
  return false;
}

export interface Blanked {
  /** Comments gone, string contents kept: for finding a tool's name, which *is* a string. */
  code: string;
  /** Comments and string and pattern contents all gone: for finding a call, which is never one. */
  calls: string;
}

/**
 * One pass, both answers, lengths and line breaks preserved throughout.
 *
 * Keeping the length means every index into either result still points at the same place in the
 * original, which is what lets a tool's description be read back out of the untouched source after
 * the docstring it lives in has been blanked for matching.
 */
export function blank(text: string, python: boolean): Blanked {
  const code: string[] = [];
  const calls: string[] = [];
  const keep = (s: string) => {
    code.push(s);
    calls.push(s);
  };
  const drop = (s: string) => {
    code.push(blankOut(s));
    calls.push(blankOut(s));
  };
  let before = '';
  let i = 0;
  while (i < text.length) {
    const two = text.slice(i, i + 2);
    const three = text.slice(i, i + 3);

    // A comment is blanked in both, because nothing in one is code.
    if ((python && text[i] === '#') || (!python && two === '//')) {
      const end = text.indexOf(NL, i);
      const stop = end === -1 ? text.length : end;
      drop(text.slice(i, stop));
      i = stop;
      continue;
    }
    if (!python && two === '/*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end === -1 ? text.length : end + 2;
      drop(text.slice(i, stop));
      i = stop;
      continue;
    }
    // A Python docstring is documentation, and a framework documents its own decorator by showing
    // it being used. crewAI's `@tool` docstring contains `@tool` and `def greet(...)`.
    //
    // A docstring, though - not every triple-quoted string. The difference is statement position,
    // and it is the whole difference between documentation and a value: `"""Do a thing."""` on a
    // line of its own is a docstring, and `PROMPT = """You are an agent. The page said: {page}"""`
    // is the commonest way anybody writes a prompt template in Python. Blanking both meant this
    // function could not be given to the flow readers at all, so they were handed the raw text
    // instead - comments, docstrings and all - and LangChain is the repository that charged for it:
    // its `langchain_openai` class docstrings carry complete working examples, one of which fetches
    // an image with `httpx.get(image_url).content` and puts it in a `HumanMessage`. Tewip reported
    // that as two prompt-injection flows in the most-read documentation in the ecosystem.
    if (python && (three === '"""' || three === "'''")) {
      const end = text.indexOf(three, i + 3);
      const stop = end === -1 ? text.length : end + 3;
      // The prefix belongs to the quotes rather than to whatever came before them: LangChain's
      // `ExaSearchResults` opens its docstring `r"""`, and reading the `r` as code on the line
      // would make every raw docstring a value.
      const lineStart = text.lastIndexOf(NL, i - 1) + 1;
      let k = i;
      while (k > lineStart && k > i - 2 && 'rRbBuUfF'.includes(text[k - 1] ?? '')) k -= 1;
      if (text.slice(lineStart, k).trim() === '') {
        drop(text.slice(i, stop));
        i = stop;
        continue;
      }
      // A value. Treated like any other string: contents kept for whoever is reading a name or a
      // template, blanked for whoever is looking for a call.
      const inner = text.slice(i + 3, end === -1 ? text.length : end);
      const closer = end === -1 ? '' : three;
      code.push(three, inner, closer);
      calls.push(three, blankOut(inner), closer);
      before = three[0] ?? before;
      i = stop;
      continue;
    }

    const ch = text[i];
    const quote = ch === '"' || ch === "'" || ch === '`';
    // A regex literal, not a division: only where an expression cannot have just ended.
    const regex = !python && ch === '/' && (before === '' || '(,=:[!&|?{};+*'.includes(before));
    if (!quote && !regex) {
      keep(ch);
      if (!/\s/.test(ch)) before = ch;
      i += 1;
      continue;
    }

    const close = quote ? ch : '/';
    let j = i + 1;
    while (j < text.length && text[j] !== close) {
      if (text[j] === '\\') {
        j += 2;
        continue;
      }
      // An unterminated quote must not swallow the file; only a backtick spans lines.
      if (text[j] === NL && quote && ch !== '`') break;
      j += 1;
    }
    const inner = text.slice(i + 1, j);
    const closer = text[j] ?? '';
    code.push(ch, inner, closer);
    calls.push(ch, blankOut(inner), closer);
    before = closer || before;
    i = j + 1;
  }
  return { code: code.join(''), calls: calls.join('') };
}
