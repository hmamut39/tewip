// The decoys for eval/execution-recall.ts: the forms that must stay quiet (OWASP ASI05).
//
// Split from execution-cases.ts when that file crossed this project's 300-line rule, and the seam
// was already written into it - the findings and `// ---- the forms that must stay quiet ----`. They
// are worth reading as a list of their own, because this is where this check's precision claim
// actually lives: the corpus holds 135 files that call anything model-shaped and not one of them
// also holds an execution sink, so the published zero is a statement about a population of nothing
// and these are the evidence instead.
//
// Two carry the most weight, and both are controls OWASP names for this risk: a sandbox the
// generated code cannot reach out of, and a person asked before it runs. Vanna's own hardening
// guide asks for the first by name, and a check that reports the project which read the advisory is
// worse than no check. A third was added in Phase 243 for the same reason, from the repository two
// of the three CVEs were written about: LangChain's LLMMathChain still runs the model's expression,
// through `numexpr` with no builtins, which is the remediation the advisory asked for.
import type { Case } from './execution-cases.ts';

const NL = String.fromCharCode(10);
const py = (...lines: string[]) => lines.join(NL);

export const DECOYS: Case[] = [
  {
    name: 'DECOY: Vanna’s own hardening guidance - the same code, in a sandbox',
    file: 'vanna_safe.py',
    code: py(
      'def get_plotly_figure(self, question: str, df):',
      '    plotly_code = self.generate_plotly_code(question=question, df_metadata=str(df.dtypes))',
      '    with AsyncSandbox(timeout=30) as box:',
      '        exec(plotly_code, box.globals, box.locals)',
      '    return box.result',
    ),
    runs: false,
    reachable: true,
    why: 'the control OWASP names and the vendor asked for - accusing this would accuse the project that read the advisory',
  },
  {
    // Phase 243, from the real LangChain repository. The ASI05 ground truth cites this project by
    // CVE number, so the one repository where a false accusation would be most embarrassing is
    // also the one where it is most tempting: the chain named in CVE-2023-29374 is still called
    // LLMMathChain and still runs the model's expression. It runs it through `numexpr.evaluate`,
    // which is the fix the advisory asked for, and accusing it would accuse the project that
    // applied the patch - the same argument as the Vanna decoy above.
    //
    // The model call is in the body on purpose. Written the way LangChain actually writes it -
    // `_evaluate_expression(self, expression)`, with the model called in a different method - this
    // decoy was **vacuous**: it stayed quiet because no model answer was in scope, not because
    // numexpr is absent from the sinks, so it would have passed with numexpr added to them. Caught
    // by sabotage, which is the only thing that finds a fixture proving nothing.
    name: 'DECOY: LLMMathChain after CVE-2023-29374 - numexpr, which is the fix',
    file: 'llm_math.py',
    code: py(
      'def run_math(self, question: str) -> str:',
      '    answer = self.llm.invoke(question)',
      '    import numexpr',
      '    output = str(numexpr.evaluate(answer.content.strip(), global_dict={}, local_dict={}))',
      '    return output',
    ),
    runs: false,
    reachable: true,
    why: 'the remediation the advisory asked for, in the repository the advisory was written about - a maths evaluator with no builtins is not an execution sink, and reporting it would tell LangChain to undo the patch',
  },
  {
    name: 'DECOY: a person asked before the command runs',
    file: 'confirm.ts',
    code: py(
      'async function run(task: string) {',
      '  const { text } = await generateText({ model: openai("gpt-5"), prompt: task });',
      '  if (!(await confirm("Run this command?"))) return null;',
      '  return execSync(text).toString();',
      '}',
    ),
    runs: false,
    reachable: true,
    why: 'the other control OWASP names for this risk',
  },
  {
    name: 'DECOY: the model’s answer as one argument of an argv',
    file: 'argv.py',
    code: py(
      'def commit(goal: str) -> None:',
      '    answer = llm.invoke(goal)',
      '    subprocess.run(["git", "commit", "-m", answer.content], check=True)',
    ),
    runs: false,
    reachable: true,
    why: 'no shell parses an argv, so a message full of semicolons is a message full of semicolons',
  },
  {
    name: 'DECOY: the same plan, through a safe YAML loader',
    file: 'plan_safe.py',
    code: py(
      'def load_plan(goal: str):',
      '    plan = chain.run(goal)',
      '    return yaml.load(plan, Loader=yaml.SafeLoader)',
    ),
    runs: false,
    reachable: true,
    why: 'SafeLoader is the documented way to say no to constructors',
  },
  {
    name: 'DECOY: eval of a constant, in a file that also calls a model',
    file: 'const.ts',
    code: py(
      'export async function ask(prompt: string) {',
      '  const { text } = await generateText({ model: openai("gpt-5"), prompt });',
      '  const limit = eval("24 * 60 * 60");',
      '  return { text, limit };',
      '}',
    ),
    runs: false,
    reachable: true,
    why: 'a sink in the same body that the model’s answer never reaches - the false finding that matters most, because it is the commonest arrangement in real code',
  },
  {
    name: 'DECOY: an HTTP value reaching eval, which is the other checker’s case',
    file: 'http.ts',
    code: py(
      'app.get("/calc", async (req, res) => {',
      '  const { text } = await generateText({ model: openai("gpt-5"), prompt: "describe" });',
      '  const value = eval(req.query.expr);',
      '  res.json({ text, value });',
      '});',
    ),
    runs: false,
    reachable: true,
    why: 'a real defect and a different one: engine/taint/flow.ts reports request values reaching a sink, and reporting it here too would make this finding mean nothing',
  },
  {
    name: 'DECOY: the answer returned from one function, run in another',
    file: 'twobodies.ts',
    code: py(
      'async function plan(task: string) {',
      '  const text = await generateText({ model: openai("gpt-5"), prompt: task });',
      '  return text;',
      '}',
      '',
      'function runIt(text: string) {',
      '  return execSync(text).toString();',
      '}',
    ),
    runs: false,
    reachable: true,
    why: 'one function body, no call graph - the refusal every flow check here shares, stated rather than guessed at. The same name in both bodies on purpose: with different names this decoy would be quiet because the sink never mentions the variable, and would prove nothing about the boundary',
  },
];
