/**
 * Vlna 25 kolo 5 (A21, bod 2): kdy je rozměr ODVOZENÝ ze zadání.
 *
 * Dřív stačilo, že hodnota vznikne z libovolných dvou čísel zadání (b1 ± b2, b/2, 2b) – 12 = 20 − 8 (poloha − průměr díry)
 * nebo 60 = 80 − 20 prošly jako „ze zadání“. Teď se odvozuje jen podle ROLE čísla (brief-facts.ts):
 *  - průměr d: d, d/2 (poloměr, poloha na roztečné kružnici), |d1 − d2| / 2 (stěna mezi souosými průměry),
 *  - poloměr r: r, 2r; délky a poloměry mezi sebou: a + b, |a − b| (výška náboje = celková − talíř, r 60 − r 25),
 *  - poloha p: p, |p1 − p2| (rozteč), L − p a p ± L (od protější hrany, konec prvku),
 *  - úhel: zadaný, 360/n (n = počet kusů), 90, 180, 360.
 * Průměr se nikdy nesčítá s délkou ani polohou (20 − Ø8 není rozměr). Počet kusů není rozměr.
 *
 * `kóta aN odvozeno "výraz"` je zdroj jen, když výraz jde vyhodnotit, jeho výsledek je hodnota kóty a každé číslo výrazu je ze
 * zadání (nebo předlohy / P-odkaz / jiná kóta aN) – a součet / rozdíl nemíchá průměr s polohou či délkou. Jinak je kóta dál
 * „doplněno agentem“ s důvodem. Čisté funkce bez jádra.
 */
import { tr } from "../i18n";
import type { Role, Tok } from "./brief-facts";

const q = (x: number) => Math.round(x * 1e6) / 1e6;
export const near = (a: number, b: number) => Math.abs(a - b) <= 0.005 + 1e-4 * Math.max(1, Math.abs(b));

/** hodnoty odvoditelné ze zadání podle rolí (+ `extra` = čísla předlohy a zapsané zdroje kót: role délka) */
export function roleSet(toks: readonly Tok[], extra: readonly number[] = []): number[] {
  const by = (r: Role) => [...new Set(toks.filter((t) => t.role === r && t.v > 0).map((t) => q(t.v)))];
  const dia = by("dia");
  const rad = by("rad");
  const pos = [...new Set(toks.filter((t) => t.role === "pos").map((t) => q(t.v)))];
  const counts = by("count");
  const lenL = [...new Set([...by("len"), ...rad, ...dia.map((d) => q(d / 2)), ...extra.filter((x) => x > 0).map(q)])];
  const out = new Set<number>([90, 180, 360, ...by("angle"), ...by("thread")]);
  for (const n of counts) if (Number.isInteger(n) && n >= 2 && n <= 720) out.add(q(360 / n));
  for (const d of dia) {
    out.add(d);
    out.add(q(d / 2));
  }
  for (let i = 0; i < dia.length; i++) for (let j = i + 1; j < dia.length; j++) out.add(q(Math.abs(dia[i] - dia[j]) / 2));
  for (const r of rad) out.add(q(2 * r));
  for (const x of extra) if (x > 0) {
    out.add(q(x / 2));
    out.add(q(2 * x));
  }
  for (const a of lenL) out.add(a);
  for (let i = 0; i < lenL.length; i++)
    for (let j = i + 1; j < lenL.length; j++) {
      out.add(q(lenL[i] + lenL[j]));
      out.add(q(Math.abs(lenL[i] - lenL[j])));
    }
  for (const p of pos) {
    out.add(Math.abs(p));
    for (const L of lenL) {
      out.add(q(Math.abs(L - Math.abs(p))));
      out.add(q(L + Math.abs(p)));
    }
  }
  for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) out.add(q(Math.abs(pos[i] - pos[j])));
  out.delete(0);
  return [...out];
}

export const inSet = (v: number, set: readonly number[]): boolean => Math.abs(v) < 1e-9 || set.some((x) => near(Math.abs(v), x));

/* ───────────────────────── výraz „odvozeno“ ───────────────────────── */

type T = { t: "n"; v: number; raw: string } | { t: "ref"; name: string } | { t: "op"; v: string } | { t: "fn"; v: string } | { t: "deg" };

/** lexer výrazu; skončí u prvního znaku, který do výrazu nepatří (komentář „(r 108, úhel …)“ se zahodí) */
function lex(s: string): T[] {
  const out: T[] = [];
  let i = 0;
  const src = s.replace(/[−–—]/g, "-").replace(/[·×⋅*]/g, "*").replace(/[÷:]/g, "/");
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^\d+(?:[.,]\d+)?/.exec(src.slice(i));
    if (num) {
      out.push({ t: "n", v: Number(num[0].replace(",", ".")), raw: num[0] });
      i += num[0].length;
      continue;
    }
    const ref = /^[PaA]\d+\b/.exec(src.slice(i));
    if (ref) {
      out.push({ t: "ref", name: ref[0] });
      i += ref[0].length;
      continue;
    }
    const fn = /^(sin|cos|tan|tg|sqrt|odmocnina|pi|π)(?![\p{L}])/iu.exec(src.slice(i));
    if (fn) {
      out.push({ t: "fn", v: fn[1].toLowerCase() });
      i += fn[0].length;
      continue;
    }
    if (c === "√") {
      out.push({ t: "fn", v: "sqrt" });
      i++;
      continue;
    }
    if (c === "°") {
      out.push({ t: "deg" });
      i++;
      continue;
    }
    if ("+-*/()".includes(c)) {
      out.push({ t: "op", v: c });
      i++;
      continue;
    }
    if (c === "Ø" || c === "⌀" || c === "=") {
      i++;
      continue;
    }
    break;
  }
  return out;
}

type Node = { v: number; lits: { v: number; raw: string }[]; /** literály sčítanců nejvyšší úrovně (jen sčítanec z jednoho čísla) */ terms: { v: number; sign: number; lit: boolean }[] };

/** rekurzivní sestup: výraz → sčítanec (+|−) …; sčítanec → činitel (*|/) …; činitel → −činitel | fn činitel | ( výraz ) | číslo[°] | odkaz */
function parse(toks: T[], ref: (name: string) => number | undefined): Node | null {
  let i = 0;
  const lits: { v: number; raw: string }[] = [];
  const peek = () => toks[i];
  const op = (v: string) => peek()?.t === "op" && (peek() as { v: string }).v === v;
  const factor = (): { v: number; lit: boolean } | null => {
    const t = peek();
    if (!t) return null;
    if (op("-")) {
      i++;
      const f = factor();
      return f ? { v: -f.v, lit: f.lit } : null;
    }
    if (t.t === "fn") {
      i++;
      if (t.v === "pi" || t.v === "π") return { v: Math.PI, lit: false };
      const f = factor();
      if (!f) return null;
      const rad = (f.v * Math.PI) / 180;
      const v = t.v === "sin" ? Math.sin(rad) : t.v === "cos" ? Math.cos(rad) : t.v === "tan" || t.v === "tg" ? Math.tan(rad) : Math.sqrt(f.v);
      return { v, lit: false };
    }
    if (op("(")) {
      i++;
      const e = expr();
      if (!e || !op(")")) return null;
      i++;
      return { v: e.v, lit: false };
    }
    if (t.t === "n") {
      i++;
      if (peek()?.t === "deg") i++;
      lits.push({ v: t.v, raw: t.raw });
      return { v: t.v, lit: true };
    }
    if (t.t === "ref") {
      i++;
      const v = ref(t.name);
      if (v === undefined) return null;
      return { v, lit: false };
    }
    return null;
  };
  const term = (): { v: number; lit: boolean } | null => {
    let a = factor();
    if (!a) return null;
    while (op("*") || op("/")) {
      const o = (peek() as { v: string }).v;
      i++;
      const b = factor();
      if (!b) return null;
      a = { v: o === "*" ? a.v * b.v : a.v / b.v, lit: false };
    }
    return a;
  };
  const expr = (): { v: number; terms: Node["terms"] } | null => {
    const first = term();
    if (!first) return null;
    const terms: Node["terms"] = [{ v: first.v, sign: 1, lit: first.lit }];
    let v = first.v;
    while (op("+") || op("-")) {
      const o = (peek() as { v: string }).v;
      i++;
      const b = term();
      if (!b) return null;
      terms.push({ v: b.v, sign: o === "+" ? 1 : -1, lit: b.lit });
      v += o === "+" ? b.v : -b.v;
    }
    return { v, terms };
  };
  const e = expr();
  if (!e || i !== toks.length || !Number.isFinite(e.v)) return null;
  return { v: e.v, lits, terms: e.terms };
}

export type DerivCheck = { ok: true; expr: string } | { ok: false; why: string };

/**
 * Ověří zapsané odvození kóty: výraz z poznámky (`z P3 − P5`, `120 + 108 · cos 11,25°`, `(120 − 95) / 2`) musí dát hodnotu kóty,
 * každé číslo výrazu musí být ze zadání / předlohy (`toks`, `extra`) a sčítance nesmí míchat průměr s délkou / polohou.
 */
export function checkDerivation(note: string, value: number, toks: readonly Tok[], extra: readonly number[], ref: (name: string) => number | undefined): DerivCheck {
  const body = note.replace(/^\s*(?:z|ze|from|aus|von)\s+/iu, "");
  const all = lex(body);
  // nejdelší začátek, který je úplný výraz (zbytek je komentář)
  let node: Node | null = null;
  let used = 0;
  for (let k = all.length; k > 0 && !node; k--) {
    node = parse(all.slice(0, k), ref);
    used = k;
  }
  if (!node || used === 0) return { ok: false, why: tr("odvození není výpočet (zapiš výraz z čísel zadání, např. „32 − 12“)") };
  if (!near(Math.abs(node.v), Math.abs(value))) return { ok: false, why: tr("výraz dává {0}, kóta má {1}", fmt(node.v), fmt(value)) };
  const roles = (v: number): Set<Role | "extra"> => {
    const s = new Set<Role | "extra">(toks.filter((t) => near(Math.abs(t.v), v)).map((t) => t.role));
    if (toks.some((t) => t.role === "dia" && near(t.v / 2, v))) s.add("rad");
    if (toks.some((t) => t.role === "rad" && near(2 * t.v, v))) s.add("dia");
    if (extra.some((x) => near(Math.abs(x), v))) s.add("extra");
    return s;
  };
  const CONST = [1, 2, 90, 180, 360];
  // konstanta (½, 360°) jen jako činitel / úhel – sčítanec „10 + 2“ musí být ze zadání
  const addLits = new Set(node.terms.filter((t) => t.lit).map((t) => Math.abs(t.v)));
  const foreign = node.lits.filter((l) => roles(l.v).size === 0 && (addLits.has(l.v) && node.terms.length >= 2 ? true : !CONST.some((c) => near(l.v, c))));
  if (foreign.length) return { ok: false, why: tr("čísla {0} nejsou v zadání", foreign.map((l) => l.raw).join(", ")) };
  // počet kusů je rozměr jen jako dělitel plného kruhu (rozteč 360° / n), jinak (16 · 8, 4 + 10) ne
  const countOnly = (v: number) => { const r = roles(Math.abs(v)); return r.size === 1 && r.has("count"); };
  if (node.lits.some((l) => countOnly(l.v)) && !node.lits.some((l) => near(l.v, 360))) return { ok: false, why: tr("počet kusů není rozměr") };
  if (node.terms.length >= 2) {
    // sčítance: průměr se nesčítá s délkou ani s polohou (20 − Ø8, 10 · 2 − 8); stěna mezi průměry se píše (d1 − d2) / 2
    const diaOnly = (t: Node["terms"][number]) => t.lit && (() => { const r = roles(Math.abs(t.v)); return r.has("dia") && ![...r].some((x) => x !== "dia" && x !== "count"); })();
    if (node.terms.some(diaOnly) && node.terms.some((t) => !diaOnly(t))) return { ok: false, why: tr("sčítá / odečítá průměr s délkou nebo polohou – geometricky to není rozměr zadání") };
    if (node.terms.some((t) => t.lit && (() => { const r = roles(Math.abs(t.v)); return r.size === 1 && r.has("count"); })())) return { ok: false, why: tr("počet kusů není rozměr") };
  }
  return { ok: true, expr: body.trim() };
}

const fmt = (n: number) => String(Math.round(n * 1e4) / 1e4).replace(".", ",");
