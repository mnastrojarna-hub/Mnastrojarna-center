/**
 * Vlna 25 kolo 9 (A21, stopa a21f – nálezy V8-5 ověření kola 8): údaje zadání, které se dřív četly jako jiný údaj nebo
 * vůbec, a jejich kontrola z geometrie (volá brief-facts.ts / brief-geom.ts – tam jen krátké napojení):
 *
 *  1) ZAHLOUBENÍ: „díra Ø8,5 skrz se zahloubením Ø15 hloubky 9“ – hloubka za slovem zahloubení je hloubka zahloubení,
 *     ne hloubka díry (dřív „díra je skrz, zadání: hloubka 9“ = falešná NESHODA). Kontroluje se proti prvku díry
 *     (cbDiameter × cbDepth): jiné / chybí = NESHODA,
 *  2) POLOHA OD HRAN: „25 mm od levé hrany a 15 mm od spodní hrany“, „20 mm od pravé hrany“, „10 mm od hran“, EN „from the
 *     left edge“, DE „vom linken Rand“ – poloha díry od hran obálky (dřív „poloha díry – zadání ji neuvádí“ = planá žlutá),
 *  3) KAPSA „vybrání 20 × 20 hloubky 5 uprostřed horní plochy“ – kapsa odebraná kvádrem: půdorys, hloubka od horní plochy a
 *     u „uprostřed“ poloha ve středu (jiná = NESHODA); „uprostřed“ dává i polohy středu (L/2, (L − l)/2) jako odvozené,
 *  4) DESKA JAKO ČÁST: „deska 80 × 80 × 10, na ní sloupek …, celková výška 45“ – trojice rozměrů není obálka celého dílu,
 *     když zadání uvádí celkovou výšku jinou než její členy; kontroluje se kvádr modelu těchto rozměrů.
 * Čisté funkce bez jádra.
 */
import { tr } from "../i18n";
import type { Feature, Vec3 } from "../types";
import type { MeasureCyl } from "../measure";
import type { GeomFinding } from "../w25a21/brief-geom";

const num = (s: string) => Math.abs(Number(s.replace(",", ".")));
const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
const eq = (a: number, b: number, t = 0.011) => Math.abs(a - b) <= t;
const N = String.raw`(\d+(?:[.,]\d+)?)`;

/* ───────────── 1) zahloubení ───────────── */

export type Counterbore = { d?: number; depth?: number; span: [number, number] };
const CB_RE = new RegExp(String.raw`(?:zahloub\w*|counterbor\w*|c'?bore|spot\s?face\w*|flachsenk\w*|senkung\w*|zylindersenk\w*)\s*(?:(?:o\s+|of\s+|von\s+)?[Ø⌀]\s*${N})?\s*(?:mm\s*)?,?\s*(?:(?:hloubk\w*|hl\.?|depth|deep|tief\w*)\s*(?:je\s+|=\s*|of\s+|von\s+)?${N})?`, "u");
/** zahloubení ve větě díry (text složený bez diakritiky); null = věta ho neuvádí */
export function counterboreOf(ft: string): Counterbore | null {
  const m = CB_RE.exec(ft);
  if (!m || (m[1] === undefined && m[2] === undefined)) return null;
  return { ...(m[1] !== undefined ? { d: num(m[1]) } : {}), ...(m[2] !== undefined ? { depth: num(m[2]) } : {}), span: [m.index, m.index + m[0].length] };
}

/** hloubka díry ve větě, která neleží v údaji zahloubení */
export function holeDepthOutside(ft: string, cb: Counterbore | null): RegExpExecArray | null {
  const re = /(?:hloubk\w*|hl\.|depth|deep|tief\w*)\s*(\d+(?:[.,]\d+)?)/gu;
  for (let m = re.exec(ft); m; m = re.exec(ft)) if (!cb || m.index < cb.span[0] || m.index >= cb.span[1]) return m;
  return null;
}

/** nálezy zahloubení díry ze zadání proti prvkům stromu (díra téhož Ø) */
export function counterboreFindings(name: string, d: number, cb: { d?: number; depth?: number }, features: readonly Feature[]): GeomFinding[] {
  const hs = features.filter((f): f is Extract<Feature, { type: "hole" }> => !f.suppressed && f.type === "hole" && eq(f.diameter, d));
  if (!hs.length) return [];
  const withCb = hs.filter((h) => h.cbDiameter > 0);
  if (!withCb.length) return [{ kind: "mismatch", text: tr("díra {0}: zahloubení ze zadání{1} v modelu není", name, cb.d !== undefined ? ` Ø${fmt(cb.d)}${cb.depth !== undefined ? ` × ${fmt(cb.depth)}` : ""}` : "") }];
  for (const h of withCb) {
    if (cb.d !== undefined && !eq(h.cbDiameter, cb.d)) return [{ kind: "mismatch", text: tr("zahloubení díry {0}: model Ø{1}, zadání Ø{2}", name, fmt(h.cbDiameter), fmt(cb.d)) }];
    if (cb.depth !== undefined && !eq(h.cbDepth, cb.depth)) return [{ kind: "mismatch", text: tr("hloubka zahloubení díry {0}: model {1}, zadání {2}", name, fmt(h.cbDepth), fmt(cb.depth)) }];
  }
  return [];
}

/* ───────────── 2) poloha od hran ───────────── */

export type EdgePos = { x: { side: "lo" | "hi" | "any"; v: number }[]; y: { side: "lo" | "hi" | "any"; v: number }[]; text: string };
const SIDE: [RegExp, "x" | "y", "lo" | "hi"][] = [
  [/^(?:lev\w*|left|linke\w*)$/, "x", "lo"],
  [/^(?:prav\w*|right|rechte\w*)$/, "x", "hi"],
  [/^(?:spodn\w*|doln\w*|bottom|lower|untere\w*)$/, "y", "lo"],
  [/^(?:horn\w*|vrchn\w*|top|upper|obere\w*)$/, "y", "hi"],
  [/^(?:predn\w*|front|vordere\w*)$/, "y", "lo"],
  [/^(?:zadn\w*|back|rear|hintere\w*)$/, "y", "hi"],
];
const EDGE_RE = new RegExp(String.raw`${N}\s*(?:mm\s*)?(?:od|from|vom|von(?:\s+de[rnm])?)\s+(?:the\s+)?(?:(\p{L}+)\s+)?(?:hran\w*|okraj\w*|edges?|sides?|rand\w*|rander\w*|kante\w*)`, "gu");
/** poloha díry od hran (text složený bez diakritiky); null = věta ji neuvádí */
export function edgePosOf(ft: string, /** původní text věty (stejná délka) – do hlášky */ orig?: string): EdgePos | null {
  const e: EdgePos = { x: [], y: [], text: "" };
  const parts: string[] = [];
  for (const m of ft.matchAll(EDGE_RE)) {
    const v = num(m[1]);
    const w = m[2] ?? "";
    const s = SIDE.find(([re]) => re.test(w));
    parts.push((orig && orig.length === ft.length ? orig.slice(m.index!, m.index! + m[0].length) : m[0]).trim());
    if (s) e[s[1]].push({ side: s[2], v });
    else {
      e.x.push({ side: "any", v });
      e.y.push({ side: "any", v });
    }
  }
  if (!parts.length) return null;
  e.text = parts.join(", ");
  return e;
}

/** splní poloha díry [u, v] (rovina kolmá na osu) údaje od hran obálky [lo, hi]? */
export function edgeOk(e: EdgePos, u: number, v: number, lo: [number, number], hi: [number, number]): boolean {
  const ok = (cs: EdgePos["x"], p: number, a: number, b: number) => !cs.length || cs.some((c) => (c.side !== "hi" && eq(p - a, c.v)) || (c.side !== "lo" && eq(b - p, c.v)));
  return ok(e.x, u, lo[0], hi[0]) && ok(e.y, v, lo[1], hi[1]);
}

/** nálezy polohy děr od hran: každá díra skupiny musí údaje splnit */
export function edgeFindings(name: string, e: EdgePos, holes: readonly MeasureCyl[], bbox: [Vec3, Vec3], uvOf: (h: MeasureCyl) => { k: 0 | 1 | 2; u: number; v: number }): GeomFinding[] {
  for (const h of holes) {
    const p = uvOf(h);
    const [i, j] = p.k === 0 ? [1, 2] : p.k === 1 ? [0, 2] : [0, 1];
    if (!edgeOk(e, p.u, p.v, [bbox[0][i], bbox[0][j]], [bbox[1][i], bbox[1][j]])) return [{ kind: "mismatch", text: tr("poloha díry {0}: model {1}; {2}, zadání {3}", name, fmt(p.u), fmt(p.v), e.text) }];
  }
  return [];
}

/* ───────────── 3) kapsa ───────────── */

export type BriefPocket = { a: number; b: number; depth?: number; center: boolean; text: string; /** kolo 15 (a21m): věta, která hloubku změnila (w25a21m/pocket-depth.ts) */ changed?: string };
const POCKET_RE = new RegExp(String.raw`(?:kaps\w*|vybran\w*|pocket\w*|recess\w*|tasche\w*)\s*(?:[^\d.;]{0,16}?)${N}\s*(?:mm\s*)?[×x*]\s*${N}`, "gu");
const CENTER = /\b(?:uprostred\w*|(?:ve|na|do)\s+stred\w*|stredov\w*|in\s+the\s+(?:middle|centre|center)|centered|centred|in\s+der\s+mitte|mittig\w*|zentriert\w*)\b/;
/** kapsy zadání (text složený bez diakritiky) */
export function briefPockets(ft: string): BriefPocket[] {
  const out: BriefPocket[] = [];
  for (const m of ft.matchAll(POCKET_RE)) {
    const rest = ft.slice(m.index! + m[0].length).split(/[.;]|,\s+(?=\p{L})(?!\s*(?:hloubk|depth|tief|uprostred|in\s+the|in\s+der|mittig|centered))/u)[0];
    const d = /(?:hloubk\w*|hl\.?|depth|deep|tief\w*)\s*(?:je\s+|=\s*|of\s+|von\s+)?(\d+(?:[.,]\d+)?)/u.exec(rest);
    out.push({ a: num(m[1]), b: num(m[2]), ...(d ? { depth: num(d[1]) } : {}), center: CENTER.test(rest), text: m[0].trim() });
  }
  return out;
}

/** odebrané kvádry modelu: [min, max] */
function cutBoxes(fs: readonly Feature[]): [Vec3, Vec3][] {
  return fs.flatMap((f) => {
    if (f.suppressed || f.type !== "box" || (f as { mode?: string }).mode !== "cut") return [];
    const lo = f.size.map((s, k) => (f.centered ? f.position[k] - s / 2 : f.position[k])) as Vec3;
    return [[lo, lo.map((x, k) => x + f.size[k]) as Vec3] as [Vec3, Vec3]];
  });
}

/** kapsa zadání proti kvádru odebranému z horní plochy (jiný způsob stavby kapsy se nekontroluje – nic se nepředpokládá) */
export function pocketFindings(ps: readonly BriefPocket[], features: readonly Feature[], bbox: [Vec3, Vec3]): GeomFinding[] {
  const boxes = cutBoxes(features);
  const other = features.some((f) => !f.suppressed && (f.type === "extrude" || f.type === "revolve") && (f as { mode?: string }).mode === "cut");
  const out: GeomFinding[] = [];
  const used = new Set<number>();
  const top = bbox[1][2];
  for (const p of ps) {
    const want = [p.a, p.b].sort((x, y) => x - y);
    const k = boxes.findIndex((b, i) => !used.has(i) && eq(Math.min(b[1][0] - b[0][0], b[1][1] - b[0][1]), want[0]) && eq(Math.max(b[1][0] - b[0][0], b[1][1] - b[0][1]), want[1]));
    if (k < 0) {
      if (boxes.length && !other) out.push({ kind: "mismatch", text: tr("kapsa {0} ze zadání v modelu není (odebrané kvádry: {1})", p.text, boxes.map((b) => `${fmt(b[1][0] - b[0][0])} × ${fmt(b[1][1] - b[0][1])}`).join(", ")) });
      continue;
    }
    used.add(k);
    const b = boxes[k];
    if (p.depth !== undefined && b[1][2] >= top - 1e-6) {
      const depth = top - Math.max(b[0][2], bbox[0][2]);
      if (!eq(depth, p.depth)) out.push({ kind: "mismatch", text: tr("hloubka kapsy {0}: model {1}, zadání {2}", p.text, fmt(depth), fmt(p.depth)) });
    }
    if (p.center) {
      const cx = (b[0][0] + b[1][0]) / 2;
      const cy = (b[0][1] + b[1][1]) / 2;
      const mx = (bbox[0][0] + bbox[1][0]) / 2;
      const my = (bbox[0][1] + bbox[1][1]) / 2;
      if (!eq(cx, mx) || !eq(cy, my)) out.push({ kind: "mismatch", text: tr("kapsa {0} není uprostřed: model střed {1}; {2}, střed plochy {3}; {4}", p.text, fmt(cx), fmt(cy), fmt(mx), fmt(my)) });
    }
  }
  return out;
}

/** „uprostřed“ v zadání: polohy středu z rozměrů (L/2 a (L − l)/2 – souměrně umístěný prvek) jako odvozené polohy */
const MIDDLE = /\b(?:uprostred\w*|(?:ve|na|do)\s+stred\w*|in\s+the\s+(?:middle|centre|center)|centered|centred|in\s+der\s+mitte|mittig\w*|zentriert\w*)\b/;
export function centerPositions(ft: string, lens: readonly number[]): number[] {
  // „středový otvor“ je druh díry (v ose), ne umístění prvku uprostřed
  if (!MIDDLE.test(ft)) return [];
  const ls = [...new Set(lens.filter((x) => x > 0))];
  const out = new Set<number>();
  for (const a of ls) out.add(a / 2);
  for (const a of ls) for (const b of ls) if (a > b) out.add((a - b) / 2);
  return [...out];
}

/* ───────────── 4) deska jako část + celková výška ───────────── */

/** trojice rozměrů je část dílu (deska pod sloupkem), ne obálka: zadání uvádí celkovou výšku, která není jejím členem */
export const tripleIsPart = (vals: readonly number[], totalHeight: number | undefined): boolean => totalHeight !== undefined && !vals.some((v) => eq(v, totalHeight));

/** kvádr modelu (přidaný) s rozměry trojice; bez kvádrů aspoň půdorys obálky */
export function partFindings(text: string, vals: readonly number[], features: readonly Feature[], size: readonly number[]): GeomFinding[] {
  const want = [...vals].sort((a, b) => a - b);
  const boxes = features.filter((f): f is Extract<Feature, { type: "box" }> => !f.suppressed && f.type === "box" && (f as { mode?: string }).mode !== "cut");
  if (boxes.length) {
    if (boxes.some((b) => [...b.size].sort((p, q) => p - q).every((x, i) => eq(x, want[i])))) return [];
    return [{ kind: "mismatch", text: tr("{0}: v modelu není kvádr těchto rozměrů (kvádry: {1})", text, boxes.map((b) => b.size.map(fmt).join(" × ")).join(", ")) }];
  }
  const foot = [size[0], size[1]].sort((a, b) => a - b);
  const top2 = want.slice(1);
  if (top2.every((x, i) => eq(x, foot[i]))) return [];
  return [{ kind: "mismatch", text: tr("{0}: půdorys modelu {1} × {2}", text, fmt(size[0]), fmt(size[1])) }];
}
