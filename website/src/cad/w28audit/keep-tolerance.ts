/**
 * AU28-19: příkaz, který list jen přerovnává (auto, formát, pohledy, Chytré kóty …), nesmí zahodit předepsanou toleranci.
 *
 * Tolerance se při přegenerování přenáší podle klíče kóty. Kóta doplněná dokótováním klíč nemá a kóta jiného pohledu ho může
 * dostat jiný – „8 JS9“ se tak potichu změnilo na „8“. Tady se po příkazu porovná, co list předepisoval předtím a potom:
 *  1. rozměr na listu zůstal bez tolerance → dostane ji zpět (jen když je jednoznačný),
 *  2. rozměr z listu zmizel a jeho pohled ne → vrátí se původní kóta,
 *  3. jinak se ztráta vypíše (⚠ drawing.tolerance-missing), nikdy tiše.
 */
import { splitSuffix } from "../dim-suffix";
import { fmtDimTol } from "../dim-tol";
import type { DrawingAnnotation, DrawingDoc } from "../types";

type Dim = Extract<DrawingAnnotation, { type: "dim" }>;
const num = (v: number) => Math.round(v * 1e4) / 1e4;

/** hodnota kóty ze souřadnic pohledu (úhel ve stupních) */
function size(a: Dim): number {
  if (a.kind === "diameter") return num(2 * a.r);
  if (a.kind === "radius") return num(a.r);
  if (a.kind === "horizontal") return num(Math.abs(a.b[0] - a.a[0]));
  if (a.kind === "vertical") return num(Math.abs(a.b[1] - a.a[1]));
  if (a.kind === "angle") {
    const dir = (p: readonly number[], q: readonly number[]) => Math.atan2(q[1] - p[1], q[0] - p[0]);
    const d = Math.abs(dir(a.a, a.b) - dir(a.a2, a.b2)) % Math.PI;
    return num((Math.min(d, Math.PI - d) * 180) / Math.PI);
  }
  if (!("b" in a)) return 0;
  return num(Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]));
}
/** druh rozměru: průměr je týž rozměr, ať ho nese kružnice, nebo úsečka s Ø */
const sort = (a: Dim): string => (a.kind === "angle" ? "∠" : a.kind === "radius" || a.prefix === "R" ? "R" : a.kind === "diameter" || /Ø|^M/.test(a.prefix ?? "") ? "Ø" : "—");
const head = (a: Extract<DrawingAnnotation, { type: "callout" }>) => (a.lines[0] ?? "").replace(/^\d+×\s*/, "").trim();

type Need = { ann: DrawingAnnotation; key: string; tol: string };
function need(a: DrawingAnnotation): Need | null {
  if (a.type === "dim") {
    const suf = splitSuffix(a).user.trim();
    if (!a.tolerance && !/[A-Za-z]{1,2}\d|[±+−-]\s*\d/.test(suf)) return null;
    return { ann: a, key: `${sort(a)}${size(a)}`, tol: a.tolerance ? JSON.stringify(a.tolerance) : suf };
  }
  return a.type === "callout" && a.tol?.trim() ? { ann: a, key: `c${head(a)}`, tol: a.tol.trim() } : null;
}

export type Lost = { label: string; view: string };

/** porovná předpisy listu před příkazem a po něm; vrátí opravené značky listu, počet vrácených a to, co vrátit nešlo */
export function keepTolerances(before: readonly DrawingAnnotation[], after: readonly DrawingAnnotation[], views?: readonly string[]): { annotations: DrawingAnnotation[]; back: string[]; lost: Lost[] } {
  const anns = [...after];
  const back: string[] = [];
  const lost: Lost[] = [];
  const same = (n: Need) => anns.filter((a) => ((m) => m?.key === n.key && m.tol === n.tol)(need(a))).length;
  const needs = before.map(need).filter((x): x is Need => !!x);
  for (const n of needs) {
    // tolerance z jiné kóty téhož rozměru (Ø z řezu místo Ø z půdorysu) předpis plní
    if (same(n) > 0) continue;
    const a = n.ann;
    const label = a.type === "dim" ? `${sort(a).replace("—", "")}${String(size(a)).replace(".", ",")}` : a.type === "callout" ? head(a) : "";
    const free = anns.map((b, i) => ({ b, i })).filter(({ b }) => !need(b) && (b.type === "dim" ? a.type === "dim" && b.text === undefined && `${sort(b)}${size(b)}` === n.key : b.type === "callout" && a.type === "callout" && head(b) === head(a)));
    const here = free.filter(({ b }) => b.view === a.view);
    const hit = here.length === 1 ? here[0] : free.length === 1 ? free[0] : null;
    if (hit) {
      const b = { ...hit.b };
      if (b.type === "dim" && a.type === "dim") {
        if (a.tolerance) b.tolerance = a.tolerance;
        else {
          const s = splitSuffix(b);
          b.suffix = `${s.head}${splitSuffix(a).user}${s.tail}`;
        }
      } else if (b.type === "callout" && a.type === "callout") b.tol = a.tol;
      if (a.tolShow) b.tolShow = a.tolShow;
      anns[hit.i] = b as DrawingAnnotation;
      back.push(label);
      continue;
    }
    if (!free.length && (!views || views.includes(a.view)) && !anns.some((b) => b.id === a.id)) {
      const { auto: _k, ...own } = a;
      void _k;
      anns.push(own as DrawingAnnotation);
      back.push(label);
      continue;
    }
    lost.push({ label: `${label} ${a.type === "callout" ? a.tol : splitSuffix(a as Dim).user.trim() || tolText(a as Dim)}`.trim(), view: a.view });
  }
  return { annotations: back.length ? anns : (after as DrawingAnnotation[]), back, lost };
}
const tolText = (a: Dim): string => (a.tolerance ? fmtDimTol(a.tolerance) : "");

/** příkazy, kterými se tolerance mění nebo maže schválně */
const ON_PURPOSE = new Set(["del", "edit", "tol", "mbd", "mark", "mdim", "recompute", "drawing", "drawings", "back", "rev", "feature", "export", "status"]);
export const mayKeep = (k: string): boolean => !ON_PURPOSE.has(k);

/** dvojice listů téhož id před příkazem a po něm */
export const pairs = (before: readonly DrawingDoc[] | undefined, after: readonly DrawingDoc[] | undefined): [DrawingDoc, number][] =>
  (after ?? []).flatMap((s, i) => ((o) => (o && o !== s && o.annotations !== s.annotations ? [[o, i] as [DrawingDoc, number]] : []))((before ?? []).find((x) => x.id === s.id)));
