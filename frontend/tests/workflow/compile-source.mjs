import ts from "typescript";
import { readFileSync } from "node:fs";

export function compileSource(url) {
  return ts.transpileModule(readFileSync(new URL(url), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
}
