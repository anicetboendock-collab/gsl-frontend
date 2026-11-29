/**
 * Execute les calculettes TypeScript de l'assistant plan d'affaires (src/lib/plan-affaires/formulas.ts) sur des
 * cas lus en JSON sur l'entree standard : `[{ inputs, params, templates }]` -> `[resultat]` sur la sortie standard.
 * Utilise par le test de parite Python/TypeScript (backend/dcl_assistant/tests/test_formulas_parity.py).
 */
import { compute, type FormulaInputs, type FormulaParams } from "../src/lib/plan-affaires/formulas";

type Case = { inputs: FormulaInputs; params: FormulaParams; templates: Record<string, string> };

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  const cases = JSON.parse(raw) as Case[];
  process.stdout.write(JSON.stringify(cases.map((c) => compute(c.inputs, c.params, c.templates))));
});
