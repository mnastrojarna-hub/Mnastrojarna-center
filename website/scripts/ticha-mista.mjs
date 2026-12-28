/** Soupis míst, kde kód chybu zahodí bez záznamu (HL28-03). Bez argumentu vypíše místa, `--json` strojově; používá ho test tiche-mista.test.ts. */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DIRS = ["src/cad", "src/components/cad"];
const walk = (d, out = []) => {
  for (const e of readdirSync(join(ROOT, d), { withFileTypes: true })) {
    const p = `${d}/${e.name}`;
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(e.name) && !/\.(test|d)\.tsx?$/.test(e.name) && !/\/i18n\/(en|de)\.ts$/.test(p)) out.push(p);
  }
  return out;
};
/** tělo nic nedělá, nebo jen vrátí náhradu, a chybu nikomu nepředá */
const constant = (n) =>
  !n || ts.isLiteralExpression(n) || [ts.SyntaxKind.NullKeyword, ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword].includes(n.kind) ||
  (ts.isIdentifier(n) && n.text === "undefined") || ts.isVoidExpression(n) || (ts.isParenthesizedExpression(n) && constant(n.expression)) ||
  (ts.isArrayLiteralExpression(n) && !n.elements.length) || (ts.isObjectLiteralExpression(n) && !n.properties.length) ||
  (ts.isAsExpression(n) && constant(n.expression)) || (ts.isPrefixUnaryExpression(n) && constant(n.operand));
const quietBlock = (b) => b.statements.every((s) => ts.isEmptyStatement(s) || ts.isContinueStatement(s) || ts.isBreakStatement(s) || (ts.isReturnStatement(s) && constant(s.expression)));
const quietFn = (f) => f && (ts.isArrowFunction(f) || ts.isFunctionExpression(f)) && (ts.isBlock(f.body) ? quietBlock(f.body) : constant(f.body));

export function silentPlaces(files = DIRS.flatMap((d) => walk(d))) {
  const out = [];
  for (const file of files) {
    const src = readFileSync(join(ROOT, file), "utf8");
    if (!src.includes("catch") && !src.includes(".then(")) continue;
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const add = (node, what, inner) => out.push({ file, line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, what: what.replace(/\s+/g, " ").slice(0, 160), why: (/\/\*\s*([\s\S]*?)\s*\*\/|\/\/\s*(.*)/.exec(inner) ?? []).slice(1).find(Boolean)?.replace(/\s+/g, " ") ?? "" });
    const visit = (n) => {
      if (ts.isTryStatement(n) && n.catchClause && quietBlock(n.catchClause.block)) add(n, n.tryBlock.getText(sf).slice(1), n.catchClause.getFullText(sf));
      else if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
        const m = n.expression.name.text;
        const h = m === "catch" ? n.arguments[0] : m === "then" ? n.arguments[1] : undefined;
        if (h && quietFn(h)) add(n, n.expression.expression.getText(sf), src.slice(h.getStart(sf), src.indexOf("\n", h.end)));
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = silentPlaces();
  if (process.argv.includes("--json")) console.log(JSON.stringify(all));
  else { for (const p of all) console.log(`${p.file}:${p.line}\t${p.what}\t${p.why}`); console.error(`${all.length} míst`); }
}
