/**
 * UI26-01 / UI26-08: soupis ovládacích prvků CADu ze zdrojů (AST) – kolik jich je, jaké mají ikony a odkud mají vysvětlivku.
 * Používá ho test pokrytí vysvětlivek (tips-coverage.test.ts) a inventura (`npx tsx`-nezávislý výpis v témže testu).
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

export type Control = { file: string; line: number; tag: string; /** odkud je vysvětlivka; null = chybí */ help: string | null; label: string; /** popisek z okolí: <label>, vlastnost label= / title= obalu */ near: string };
export type RibbonItem = { file: string; line: number; id: string; icon: string };

const TAGS = new Set(["button", "select", "input", "textarea", "summary"]);

export function cadUiFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name) && !/\.test\./.test(e.name)) out.push(p);
    }
  };
  walk(root);
  return out.sort();
}

const attrs = (n: ts.JsxOpeningLikeElement, sf: ts.SourceFile) => {
  const m = new Map<string, string>();
  for (const a of n.attributes.properties) {
    if (ts.isJsxAttribute(a)) m.set(a.name.getText(sf), a.initializer ? a.initializer.getText(sf) : "true");
    else m.set("…", (m.get("…") ?? "") + a.expression.getText(sf) + ";");
  }
  return m;
};

/** Viditelný text prvku (literály a tr("…")) – popisek pro výpis. */
function textOf(n: ts.Node, sf: ts.SourceFile): string {
  const out: string[] = [];
  const v = (x: ts.Node) => {
    if (ts.isJsxText(x)) out.push(x.text.trim());
    else if (ts.isStringLiteral(x) && x.parent && ts.isCallExpression(x.parent) && x.parent.expression.getText(sf) === "tr") out.push(x.text);
    else ts.forEachChild(x, v);
  };
  if (ts.isJsxElement(n)) n.children.forEach(v);
  const text = out.filter(Boolean).join(" ").slice(0, 90);
  // proměnný text ({o.l}, {name} …) – popisek vznikne za běhu; samotná ikona se nepočítá
  if (!text && ts.isJsxElement(n) && n.children.some((c) => ts.isJsxExpression(c) && c.expression && !/^\(?\s*<(CadIcon|svg)/.test(c.expression.getText(sf)))) return "…";
  if (!text && ts.isJsxElement(n) && n.children.some((c) => ts.isJsxElement(c) && textOf(c, sf))) return "…";
  return text;
}

export function scanControls(files: string[], base: string): { controls: Control[]; items: RibbonItem[] } {
  const controls: Control[] = [];
  const items: RibbonItem[] = [];
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const rel = path.relative(base, f);
    const line = (n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
    const visit = (n: ts.Node, wrapped: string | null, near: string) => {
      if (ts.isObjectLiteralExpression(n)) {
        const p = new Map(n.properties.filter(ts.isPropertyAssignment).map((x) => [x.name.getText(sf), x.initializer.getText(sf)]));
        if (p.has("id") && p.has("icon")) items.push({ file: rel, line: line(n), id: p.get("id")!, icon: p.get("icon")! });
      }
      let inner = wrapped;
      let innerNear = near;
      const open = ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null;
      if (open) {
        const tag = open.tagName.getText(sf);
        const a = attrs(open, sf);
        if (tag === "TipBox" || /\bwrap\b/.test(a.get("…") ?? "")) inner = "mikronávod";
        else if (tag === "label" && a.has("title")) inner = "title popisku";
        else if (tag !== "label" && a.has("data-help")) inner = "data-help";
        if (tag === "label") innerNear = textOf(n, sf) || near;
        else if (a.has("label")) innerNear = a.get("label")!;
        else if (a.has("data-help-label")) innerNear = a.get("data-help-label")!;
        if (TAGS.has(tag) && !(tag === "input" && /"(hidden|file)"/.test(a.get("type") ?? "")) && a.get("aria-hidden") === undefined) {
          const spread = a.get("…") ?? "";
          const help = wrapped ?? (a.has("title") ? "title" : a.has("data-help") ? "data-help" : /rest|props|title/.test(spread) ? "předá volající" : null);
          controls.push({ file: rel, line: line(n), tag, help, label: textOf(n, sf) || a.get("aria-label") || a.get("placeholder") || "", near });
        }
      }
      ts.forEachChild(n, (c) => visit(c, inner, innerNear));
    };
    visit(sf, null, "");
  }
  return { controls, items };
}
