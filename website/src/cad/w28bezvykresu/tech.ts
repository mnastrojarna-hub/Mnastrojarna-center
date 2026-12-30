/**
 * Postup výroby z tolerancí (BD28-11): z údajů u plochy vyplyne, čím ji obrobit a jak je náročná. Je to vodítko pro konstruktéra
 * („tahle tolerance znamená brousit“), ne cena ani technologický postup dílny – program nezná stroje ani počet kusů.
 */
import type { FaceLite } from "../agent";
import { dimTolDeviations } from "../dim-tol";
import { modelId } from "../doc-outputs";
import { FIT_MAX_SIZE, itValue } from "../drawing-fits";
import { parseTolArg } from "../drawing-tolrules";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { planeDatum } from "./check";
import { factsLine } from "./legend";
import { specSig } from "./sig";
import { factsOf } from "./spec";
import { raNum, type Facts } from "./table";
import { tagsOf } from "./tags";

/** 1 běžné obrábění · 2 zvýšená přesnost · 3 přesné · 4 nejnáročnější (broušení a jemnější) */
export type Level = 1 | 2 | 3 | 4;
export const LEVELS: Level[] = [1, 2, 3, 4];
export const LEVEL_COLOR: Record<Level, string> = { 1: "#8fb7a3", 2: "#f2c200", 3: "#f08a24", 4: "#c2261f" };
export const levelName = (l: Level): string => (l === 1 ? tr("běžné obrábění") : l === 2 ? tr("zvýšená přesnost") : l === 3 ? tr("přesné obrábění") : tr("nejnáročnější"));

export type TechRow = {
  /** číslo jako na legendě */
  no: string;
  faces: number[];
  what: string;
  level: Level;
  steps: string[];
  /** údaje, které o náročnosti rozhodují („H6“, „Ra 0,4“) */
  driver: string[];
  /** co by stačilo povolit, aby plocha klesla o stupeň níž („H7“) */
  easier?: string;
};
type Kind = "hole" | "shaft" | "plane";
type Need = { it: number; ra: number; form: number; pos: number };
const NONE: Need = { it: 99, ra: 99, form: 99, pos: 99 };
const FORM = new Set(["flat", "straight", "circ", "cyl", "par", "perp", "angle", "prof", "line"]);
const n1 = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");

/** nejhrubší stupeň IT, který se do pásma vejde; pásmo užší než IT1 = 0 */
export function gradeOf(size: number, band: number): number {
  const s = Math.min(Math.max(size, 0.5), FIT_MAX_SIZE);
  for (let g = 16; g >= 1; g--) if (itValue(s, g) / 1000 <= band + 1e-6) return g;
  return 0;
}

/** náročnost jednoho požadavku podle toho, čím se běžně dosáhne */
const itLevel = (g: number, k: Kind): Level => (g >= 11 ? 1 : g >= 9 ? 2 : g >= (k === "plane" ? 8 : 7) ? 3 : 4);
/** vrták a výhrubník dají horší povrch než fréza a soustružnický nůž, proto je díra o stupeň přísnější */
const raLevel = (ra: number, k: Kind): Level => (k === "hole" ? (ra >= 6.3 ? 1 : ra >= 3.2 ? 2 : ra >= 0.8 ? 3 : 4) : ra >= 3.2 ? 1 : ra >= 1.6 ? 2 : ra >= 0.8 ? 3 : 4);
const formLevel = (v: number): Level => (v >= 0.1 ? 1 : v >= 0.04 ? 2 : v >= 0.015 ? 3 : 4);
const posLevel = (v: number): Level => (v >= 0.2 ? 1 : v >= 0.08 ? 2 : v >= 0.03 ? 3 : 4);
export const levelOf = (n: Need, k: Kind): Level => Math.max(itLevel(n.it, k), raLevel(n.ra, k), formLevel(n.form), posLevel(n.pos)) as Level;

/** kroky obrobení; `d` = průměr díry nebo čepu */
function stepsOf(n: Need, k: Kind, d: number, hard: boolean): string[] {
  // poloha plochu nezjemňuje, mění jen způsob upnutí
  const l = levelOf({ ...n, pos: 99 }, k);
  const fine = n.ra < 0.4 || n.it <= 4 || n.form < 0.004;
  const out: string[] = [];
  if (k === "hole") {
    if (l === 1) out.push(d <= 32 ? tr("vrtat Ø{0}", n1(d)) : tr("vrtat, vyvrtat na Ø{0}", n1(d)));
    else if (d > 32) out.push(tr("vrtat"), l === 2 ? tr("vyvrtat na Ø{0}", n1(d)) : tr("vyvrtat hrubě a načisto"));
    else {
      const allow = d <= 5 ? 0.1 : d <= 20 ? 0.2 : 0.3;
      if (l === 2) out.push(tr("vrtat Ø{0}", n1(d - (d <= 10 ? 0.5 : 1))), tr("vyhrubovat Ø{0}", n1(d)));
      else {
        if (d > 10) out.push(tr("vrtat Ø{0}", n1(Math.floor(d - 1))), tr("vyhrubovat Ø{0}", n1(d - allow)));
        else out.push(tr("vrtat Ø{0}", n1(d - allow)));
        if (l === 3 && !hard) out.push(tr("vystružit"));
      }
    }
    if (hard && l > 1) out.push(tr("po tepelném zpracování brousit"));
    else if (l === 4) out.push(d < 6 ? tr("vystružit jemně nebo honovat") : tr("brousit"));
    if (fine && d >= 6) out.push(tr("honovat"));
  } else if (k === "shaft") {
    out.push(l === 1 ? tr("soustružit") : tr("soustružit hrubě a načisto"));
    if (hard && l > 1) out.push(tr("po tepelném zpracování brousit"));
    else if (l === 4) out.push(tr("brousit"));
    if (fine) out.push(tr("lapovat nebo superfinišovat"));
  } else {
    out.push(l === 1 ? tr("frézovat") : tr("frézovat hrubě a načisto"));
    if (hard && l > 1) out.push(tr("po tepelném zpracování brousit"));
    else if (l >= 3) out.push(l === 4 ? tr("brousit") : tr("brousit nebo jemně frézovat"));
    if (fine) out.push(tr("lapovat"));
  }
  if (posLevel(n.pos) >= 3) out.push(posLevel(n.pos) === 4 ? tr("polohu udělat na souřadnicovém stroji, na jedno upnutí se základnou") : tr("na jedno upnutí se základnou"));
  return out;
}

const HARD = /hrc|hv\s*\d|\d\s*hv|kal(?:it|en)|cement|nitrid|harden|h[äa]rt|einsatz/i;
const RA = [0.1, 0.2, 0.4, 0.8, 1.6, 3.2, 6.3];
const VAL = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2];

type Item = { text: string; need: Partial<Need>; easier: (ok: (n: Partial<Need>) => boolean) => string | null };
function itemsOf(f: Facts, size: number, dia: number | null): Item[] {
  const out: Item[] = [];
  for (const t of f.tol) {
    const tol = parseTolArg(t.text, size).tol;
    const dv = tol && dimTolDeviations(tol, size);
    if (!dv) continue;
    const it = gradeOf(size, dv.upper - dv.lower);
    const z = dia ? /^([A-Za-z]{1,2})(\d{1,2})$/.exec(t.text) : null;
    out.push({
      text: t.text,
      need: { it },
      easier: (ok) => {
        for (let g = it + 1; g <= 12; g++) if (ok({ it: g })) return z ? `${z[1]}${g}` : tr("pásmo {0} mm", n1(Math.floor(itValue(Math.min(Math.max(size, 0.5), FIT_MAX_SIZE), g) / 10) / 100 || 0.01));
        return null;
      },
    });
  }
  const ra = f.ra ? raNum(f.ra) : 0;
  if (ra > 0) out.push({ text: f.ra!, need: { ra }, easier: (ok) => { const v = RA.find((x) => x > ra && ok({ ra: x })); return v ? `Ra ${n1(v)}` : null; } });
  for (const g of f.gtol) {
    const v = raNum(g.value);
    if (!(v > 0)) continue;
    const key: keyof Need = FORM.has(g.symbol) ? "form" : "pos";
    out.push({ text: g.value, need: { [key]: v }, easier: (ok) => { const w = VAL.find((x) => x > v && ok({ [key]: x })); return w ? `${/^Ø/.test(g.value) ? "Ø" : ""}${n1(w)}` : null; } });
  }
  return out;
}

/** postup a náročnost ploch s údajem; pořadí a čísla jako na legendě */
export function techOf(doc: CadDoc, faces: readonly FaceLite[]): TechRow[] {
  const { facts } = factsOf(doc, faces);
  const by = new Map(faces.map((f) => [f.index, f]));
  const out: TechRow[] = [];
  tagsOf(doc, faces).forEach((t, i) => {
    const face = by.get(t.faces[0]);
    const f = facts.get(t.faces[0]);
    if (!face || !f) return;
    const base = { no: String(i + 1), faces: t.faces };
    const c = face.cyl && !face.cyl.cone ? face.cyl : null;
    const hard = f.treat.some((x) => x.what === "heat" && HARD.test(x.text));
    if (f.thread) {
      const cls = Number(/-(\d)/.exec(f.thread)?.[1] ?? 6);
      const level: Level = cls >= 6 ? 1 : cls === 5 ? 2 : 3;
      out.push({ ...base, what: f.thread, level, steps: [...(c?.inner ? [tr("vrtat Ø{0}", n1(2 * c.r))] : [tr("soustružit Ø{0}", n1(2 * (c?.r ?? 0)))]), c?.inner ? tr("závitovat {0}", f.thread) : tr("řezat závit {0}", f.thread)], driver: level > 1 ? [f.thread] : [], ...(level > 1 ? { easier: tr("třída 6") } : {}) });
      return;
    }
    if (!c && !face.planar) return;
    const kind: Kind = c ? (c.inner ? "hole" : "shaft") : "plane";
    const size = c ? 2 * c.r : (planeDatum(faces, facts, face.index)?.dist ?? 50);
    const items = itemsOf(f, size, c ? size : null);
    const merge = (l: Partial<Need>[]): Need => l.reduce<Need>((s, x) => ({ it: Math.min(s.it, x.it ?? 99), ra: Math.min(s.ra, x.ra ?? 99), form: Math.min(s.form, x.form ?? 99), pos: Math.min(s.pos, x.pos ?? 99) }), NONE);
    const need = merge(items.map((x) => x.need));
    const level = levelOf(need, kind);
    const drive = level > 1 ? items.filter((x) => levelOf(merge([x.need]), kind) === level) : [];
    const easier = drive.map((x) => x.easier((n) => levelOf(merge([n]), kind) < level));
    out.push({ ...base, what: `${c ? `Ø${n1(2 * c.r)} ` : ""}${factsLine(f)}`, level, steps: stepsOf(need, kind, size, hard), driver: drive.map((x) => x.text), ...(easier.length && easier.every(Boolean) ? { easier: easier.join(" · ") } : {}) });
  });
  return out;
}

export const techLine = (r: TechRow): string => `${r.steps.join(" → ")}${r.driver.length ? tr(" (rozhoduje {0})", r.driver.join(", ")) : ""}`;
/** barvy náročnosti pro 3D okno */
export function withCostLook(doc: CadDoc, rows: readonly TechRow[]): CadDoc {
  const colors = Object.fromEntries(rows.flatMap((r) => r.faces.map((f) => [f, LEVEL_COLOR[r.level]])));
  const m = doc.mbd?.measured;
  return { ...doc, mbd: { ...doc.mbd, ...(m ? { measured: { ...m, show: undefined } } : {}), look: { kind: "cost", sig: modelId(doc).sig, spec: specSig(doc), colors } } };
}
export function withoutLook(doc: CadDoc): CadDoc {
  const { look: _look, ...rest } = doc.mbd ?? {};
  void _look;
  const next: CadDoc = { ...doc, mbd: rest };
  if (!Object.keys(rest).length) delete next.mbd;
  return next;
}
