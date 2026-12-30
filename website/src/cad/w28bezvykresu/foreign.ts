/**
 * Čtení cizích modelů (BD28-07), část barvy: co znamenají barvy ploch v souboru zákazníka. Význam určí člověk jednou, tabulka
 * se zapamatuje pod jménem zákazníka a příště stačí „převzít“. Údaj k ploše vznikne jen z barvy, která říká konkrétní hodnotu
 * (H7, ±0,02, Ra 0,8, dosedací); barva „závit“ nebo „díra s uložením“ hodnotu nemá, plocha se proto jen vypíše k doplnění.
 */
import type { FaceLite } from "../agent";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import type { FactInput } from "./parse";
import { sameCylinder } from "./spec";
import { checkTable, setRow, template, type ColorRow, type ColorTable } from "./table";

export type FileColor = { color: string; faces: number[]; /** popis ploch: průměry děr a čepů, počet rovin a ostatních */ holes: number[]; shafts: number[]; planar: number; other: number; row?: ColorRow };

const rgb = (c: string) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
/** odstíny do téhle vzdálenosti jsou tatáž barva (převod barev mezi programy zaokrouhluje) */
const NEAR = 12;
export const sameColor = (a: string, b: string): boolean => Math.hypot(...rgb(a).map((v, k) => v - rgb(b)[k])) <= NEAR;

/** barvy ploch ze souboru, od nejčastější; `t` = tabulka, podle které se hledá význam */
export function fileColors(doc: Pick<CadDoc, "faceColors">, faces: readonly FaceLite[], t?: ColorTable): FileColor[] {
  const by: { color: string; faces: number[] }[] = [];
  for (const f of [...faces].sort((a, b) => a.index - b.index)) {
    const c = doc.faceColors?.[f.index]?.toLowerCase();
    if (!c || !/^#[0-9a-f]{6}$/.test(c)) continue;
    const g = by.find((x) => sameColor(x.color, c));
    if (g) g.faces.push(f.index);
    else by.push({ color: c, faces: [f.index] });
  }
  const at = new Map(faces.map((f) => [f.index, f]));
  const dia = (l: FaceLite[]) => [...new Set(l.map((f) => Math.round(2000 * f.cyl!.r) / 1000))].sort((a, b) => a - b);
  return by
    .sort((a, b) => b.faces.length - a.faces.length || a.faces[0] - b.faces[0])
    .map((g) => {
      const l = g.faces.map((i) => at.get(i)!);
      const cyl = l.filter((f) => f.cyl && !f.cyl.cone);
      const row = t?.rows.find((r) => sameColor(r.color, g.color));
      const planar = l.filter((f) => f.planar).length;
      return { ...g, holes: dia(cyl.filter((f) => f.cyl!.inner)), shafts: dia(cyl.filter((f) => !f.cyl!.inner)), planar, other: l.length - cyl.length - planar, ...(row ? { row } : {}) };
    });
}

/** uložená tabulka, která zná nejvíc barev souboru (aspoň dvě, nebo všechny) */
export function bestTable(colors: readonly FileColor[], tables: readonly ColorTable[]): { table: ColorTable; hits: number } | null {
  const n = (t: ColorTable) => colors.filter((c) => t.rows.some((r) => r.when !== "general" && sameColor(r.color, c.color))).length;
  const best = tables.map((table) => ({ table, hits: n(table) })).sort((a, b) => b.hits - a.hits)[0];
  return best && best.hits > 0 && (best.hits >= 2 || best.hits === colors.length) ? best : null;
}

/** tabulka souboru, do které se význam zapíše: vlastní tabulka dokumentu, nebo nová – předloha programu ne, její barvy jsou jiné */
export function fileTable(doc: CadDoc, name: string): ColorTable {
  const t = doc.mbd?.table;
  return t && !t.base ? t : { name, rows: template("empty").rows };
}
/** význam barvy; dřívější význam téže barvy se nahradí */
export function meanColor(t: ColorTable, color: string, when: string): ColorTable {
  return setRow({ name: t.name, rows: t.rows.filter((r) => r.when === when || !sameColor(r.color, color)) }, { when, color });
}

/** konkrétní údaj, který význam barvy nese; null = barva říká jen druh */
export function factOfWhen(when: string): FactInput | null {
  const [k, v] = [when.split(":")[0], when.slice(when.indexOf(":") + 1)];
  if (when === "seat") return { seat: true };
  if (!when.includes(":")) return null;
  if (k === "fit" && v !== "hole" && v !== "shaft") return { tol: v };
  if (k === "tol") return { tol: v };
  if (k === "ra") return { ra: `Ra ${v.replace(".", ",")}` };
  return null;
}

/** co se z barev převezme: plochy s údajem, plochy, na které se význam nehodí, a barvy bez hodnoty nebo bez významu */
export function planTake(colors: readonly FileColor[], faces: readonly FaceLite[]): { set: { faces: number[]; facts: FactInput }[]; misfit: { row: ColorRow; faces: number[] }[]; vague: FileColor[]; unknown: FileColor[] } {
  const at = new Map(faces.map((f) => [f.index, f]));
  const out: ReturnType<typeof planTake> = { set: [], misfit: [], vague: [], unknown: [] };
  for (const c of colors) {
    if (!c.row) {
      out.unknown.push(c);
      continue;
    }
    if (c.row.when === "general") continue;
    const facts = factOfWhen(c.row.when);
    if (!facts) {
      out.vague.push(c);
      continue;
    }
    const fits = (f: FaceLite) => {
      if (facts.seat) return !!f.planar;
      if (!facts.tol || !/^[A-Za-z]/.test(facts.tol)) return true;
      return !!f.cyl && !f.cyl.cone && !!f.cyl.inner === /^[A-Z]/.test(facts.tol);
    };
    const good: number[] = [];
    const seen = new Set<number>();
    const bad: number[] = [];
    for (const i of c.faces) {
      if (seen.has(i)) continue;
      sameCylinder(faces, i).forEach((k) => seen.add(k)); // díra ze dvou půlválců = jeden údaj
      (fits(at.get(i)!) ? good : bad).push(i);
    }
    if (good.length) out.set.push({ faces: good, facts });
    if (bad.length) out.misfit.push({ row: c.row, faces: bad });
  }
  return out;
}

/** tabulka pod jménem zákazníka; stejné jméno se nahradí */
export function keepTable(list: readonly ColorTable[] | undefined, t: ColorTable, name: string): ColorTable[] {
  const next = checkTable({ name, rows: t.rows });
  const same = (x: ColorTable) => x.name.toLowerCase() === next.name.toLowerCase();
  return [...(list ?? []).filter((x) => !same(x)), next].sort((a, b) => a.name.localeCompare(b.name));
}

const dias = (l: readonly number[]) => l.slice(0, 4).map((d) => `Ø${String(d).replace(".", ",")}`).join(", ") + (l.length > 4 ? " …" : "");
/** co barva na dílu pokrývá: „díry Ø10, Ø12 · roviny 3“ */
export const colorShapes = (c: FileColor): string =>
  [
    c.holes.length ? tr("díry {0}", dias(c.holes)) : "",
    c.shafts.length ? tr("čepy {0}", dias(c.shafts)) : "",
    c.planar ? tr("roviny: {0}", c.planar) : "",
    c.other ? tr("jiné plochy: {0}", c.other) : "",
  ].filter(Boolean).join(" · ");

/** tabulka, podle které se barvy souboru čtou (předloha programu ne – její barvy zákazník nepoužil) */
export const activeTable = (d: CadDoc): ColorTable | undefined => (d.mbd?.table && !d.mbd.table.base ? d.mbd.table : undefined);
