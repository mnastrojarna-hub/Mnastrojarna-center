/**
 * Měření dílu bez výkresu (BD28-10): seznam znaků k měření z údajů u ploch, naměřené hodnoty a jejich vyhodnocení. Čistý výpočet.
 * Číslo znaku = pozice na legendě (leaflet.ts); má-li pozice víc děr nebo údajů, přidá se pořadí (3.1, 3.2). Meze se vždy počítají
 * z platného údaje – po změně tolerance se hodnoty jen znovu vyhodnotí. Po změně tvaru hodnoty neplatí, dokud se díl nezměří znovu.
 */
import type { FaceLite } from "../agent";
import { dimTolDeviations } from "../dim-tol";
import { modelId } from "../doc-outputs";
import { parseTolArg } from "../drawing-tolrules";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { measFresh, type MeasDoc, type MeasVal } from "./measured";
import { planeDatum } from "./check";
import { specSig } from "./sig";
import { factsOf, sameCylinder } from "./spec";
import { GDT_NAME, raNum } from "./table";
import { tagsOf } from "./tags";

export type Char = {
  /** stálé jméno znaku na témže tvaru: plocha a druh údaje */
  id: string;
  no: string;
  faces: number[];
  /** předpis slovy („Ø10 H7“, „poloha Ø0,1 A B“) */
  what: string;
  unit: "mm" | "µm" | "";
  lo?: number;
  hi?: number;
  /** závit: kalibr prošel / neprošel */
  go?: true;
  /** hodnota je odchylka od modelu (vzdálenost rovinné plochy), ne rozměr */
  dev?: true;
};
export const PIECES_MAX = 200;

export const nM = (v: number): string => String(Math.round(v * 1e5) / 1e5 || 0).replace(".", ",");
const EPS = 1e-7;

export function charsOf(doc: CadDoc, faces: readonly FaceLite[]): Char[] {
  const { facts } = factsOf(doc, faces);
  const out: Char[] = [];
  tagsOf(doc, faces).forEach((t, i) => {
    const l: Omit<Char, "no">[] = [];
    // každá díra pozice se měří zvlášť; díra rozdělená na dvě půlky je jedna
    const seen = new Set<number>();
    for (const k of t.faces) {
      if (seen.has(k)) continue;
      const same = sameCylinder(faces, k).filter((x) => t.faces.includes(x));
      same.forEach((x) => seen.add(x));
      const f = facts.get(k);
      const cyl = faces.find((x) => x.index === k)?.cyl;
      if (!f) continue;
      const at = Math.min(...same);
      // rovina se měří jako vzdálenost od jediné rovnoběžné základny; bez ní zbývá odchylka od modelu
      const base = planeDatum(faces, facts, k);
      const dist = base?.dist;
      const add = (kind: string, c: Omit<Char, "no" | "id" | "faces">) => l.push({ id: `${at}:${kind}`, faces: same, ...c });
      f.tol.forEach((x, n) => {
        const d = cyl && !cyl.cone ? 2 * cyl.r : null;
        const tol = parseTolArg(x.text, d ?? (dist || 100)).tol;
        const dv = tol && dimTolDeviations(tol, d ?? (dist || 0));
        if (!dv) return;
        if (d) add(`tol${n || ""}`, { what: `Ø${nM(d)} ${x.text}`, unit: "mm", lo: d + dv.lower, hi: d + dv.upper });
        else if (dist) add(`dist${n || ""}`, { what: tr("{0} od základny {1}", `${nM(dist)} ${x.text}`, base!.label), unit: "mm", lo: dist + dv.lower, hi: dist + dv.upper });
        else if (tol!.kind !== "limits") add(`tol${n || ""}`, { what: tr("odchylka od modelu {0}", x.text), unit: "mm", lo: dv.lower, hi: dv.upper, dev: true });
      });
      if (f.thread) add("thread", { what: tr("závit {0} – kalibr", f.thread), unit: "", go: true });
      const ra = raNum(f.ra);
      if (f.ra && ra > 0) add("ra", { what: f.ra, unit: "µm", lo: 0, hi: ra });
      for (const g of f.gtol) {
        const v = raNum(g.value);
        if (v > 0) add(g.symbol, { what: `${GDT_NAME[g.symbol]()} ${g.value}${g.datum ? ` ${g.datum.replace(/\|/g, " ")}` : ""}`, unit: "mm", lo: 0, hi: v });
      }
    }
    l.forEach((c, n) => out.push({ ...c, no: l.length > 1 ? `${i + 1}.${n + 1}` : String(i + 1) }));
  });
  return out;
}

export const passes = (c: Char, v: MeasVal): boolean => (typeof v === "boolean" ? v : v >= (c.lo ?? -Infinity) - EPS && v <= (c.hi ?? Infinity) + EPS);
export const limitsText = (c: Char): string => (c.go ? "" : c.lo === 0 && !c.dev ? tr("max. {0}", nM(c.hi!)) : `${nM(c.lo!)} … ${nM(c.hi!)}`);
export const valText = (v: MeasVal | null | undefined): string => (v === null || v === undefined ? "" : typeof v === "boolean" ? (v ? tr("prošel") : tr("neprošel")) : nM(v));

const val = (m: MeasDoc | undefined, c: Char, piece: number): MeasVal | null => m?.vals[c.id]?.[piece] ?? null;

export type Verdict = { ok: number; bad: Char[]; open: Char[] };
/** výsledek jednoho kusu */
export function verdictOf(chars: readonly Char[], m: MeasDoc | undefined, piece: number): Verdict {
  const r: Verdict = { ok: 0, bad: [], open: [] };
  for (const c of chars) {
    const v = val(m, c, piece);
    if (v === null) r.open.push(c);
    else if (passes(c, v)) r.ok++;
    else r.bad.push(c);
  }
  return r;
}

/** plocha je vyhovující, až když má změřené všechny své znaky na každém kusu; jediná špatná hodnota ji shodí hned */
function facesOf(chars: readonly Char[], vals: MeasDoc["vals"], pieces: number): MeasDoc["faces"] {
  const by = new Map<number, 0 | 1 | null>();
  for (const c of chars) for (const f of c.faces) {
    const l = Array.from({ length: pieces }, (_, k) => vals[c.id]?.[k] ?? null);
    const s = l.some((v) => v !== null && !passes(c, v)) ? 0 : l.length && l.every((v) => v !== null) ? 1 : null;
    const was = by.get(f);
    by.set(f, was === undefined ? s : was === 0 || s === 0 ? 0 : was === null || s === null ? null : 1);
  }
  return Object.fromEntries([...by].filter((x): x is [number, 0 | 1] => x[1] !== null));
}

/** zapíše hodnoty (null = smazat); starší měření jiného tvaru se nemíchá – začíná se znovu */
export function withValues(doc: CadDoc, chars: readonly Char[], set: readonly { id: string; piece: number; v: MeasVal | null }[], show?: boolean): CadDoc {
  const old = measFresh(doc) ? doc.mbd!.measured! : undefined;
  const vals: MeasDoc["vals"] = Object.fromEntries(Object.entries(old?.vals ?? {}).map(([k, v]) => [k, [...v]]));
  for (const s of set) {
    const l = (vals[s.id] ??= []);
    while (l.length <= s.piece) l.push(null);
    l[s.piece] = s.v;
    while (l.length && l[l.length - 1] === null) l.pop();
    if (!l.length) delete vals[s.id];
  }
  const { measured: _old, ...rest0 } = doc.mbd ?? {};
  void _old;
  // 3D okno ukazuje jen jeden pohled
  const rest = show ? { ...rest0 } : rest0;
  if (show) delete rest.look;
  if (!Object.keys(vals).length) {
    const next: CadDoc = { ...doc, mbd: rest };
    if (!Object.keys(rest).length) delete next.mbd;
    return next;
  }
  const id = modelId(doc);
  const on = show ?? old?.show ?? false;
  const pieces = Math.max(...Object.values(vals).map((v) => v.length));
  return { ...doc, mbd: { ...rest, measured: { sig: id.sig, rev: id.rev, spec: specSig(doc), vals, faces: facesOf(chars, vals, pieces), ...(on ? { show: true as const } : {}) } } };
}

/** po změně údajů nebo zápisu: vyhodnotit znovu (tvar je týž) */
export function remeasure(doc: CadDoc, faces: readonly FaceLite[]): CadDoc {
  const m = doc.mbd?.measured;
  return m && measFresh(doc) && m.spec !== specSig(doc) ? withValues(doc, charsOf(doc, faces), []) : doc;
}
