/**
 * Kontrola úplnosti bez výkresu (BD28-08): dílna dostane jen model, takže co není na ploše nebo v obecné toleranci, to neví nikdo.
 * Čistá funkce nad údaji ploch (spec.ts) – stejný seznam vypíše konzole, ukáže okno „Bez výkresu“ a dostane předání bez výkresu.
 * `stop` = bez opravy se předat nedá; ostatní jsou upozornění.
 */
import type { FaceLite } from "../agent";
import { parseZone } from "../drawing-fits";
import { tr } from "../i18n";
import type { CadDoc, GdtSymbol } from "../types";
import { factsLine, nFaces } from "./legend";
import { paintStale } from "./paint";
import { proposals } from "./propose";
import { tableOf } from "./sig";
import { factsOf, sameCylinder } from "./spec";
import { GDT_NAME, rowHits, rowLabel, rowOf, type Facts } from "./table";

export type Finding = {
  key: string;
  kind: "undecided" | "conflict" | "datum" | "color" | "lost";
  stop: boolean;
  text: string;
  /** plochy k označení v modelu (prázdné = celý díl) */
  faces: number[];
  /** příkaz, který nález vyřeší, když je jednoznačný */
  fix?: string;
};

/** charakteristiky, které bez základny nedávají smysl (ISO 1101) */
const NEEDS_DATUM = new Set<GdtSymbol>(["par", "perp", "angle", "conc", "sym", "runout", "truns"]);
/** tolerance tvaru: podle ISO 1101 základnu nemají */
const FORM = new Set<GdtSymbol>(["straight", "flat", "circ", "cyl"]);
const letters = (d: string | undefined): string[] => [...new Set((d ?? "").match(/[A-Z]/g) ?? [])];
const fs = (l: readonly number[]) => l.slice(0, 6).map((i) => `F${i + 1}`).join(", ") + (l.length > 6 ? " …" : "");
const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** základna, od které se měří poloha roviny s úchylkou: jediná rovnoběžná základna v jiné výšce, jinak null */
export function planeDatum(faces: readonly FaceLite[], facts: ReadonlyMap<number, Facts>, index: number): { label: string; face: number; dist: number } | null {
  const f = faces.find((x) => x.index === index);
  if (!f?.planar || !f.normal || !f.center) return null;
  const hits: { label: string; face: number; dist: number }[] = [];
  for (const g of faces) {
    const d = facts.get(g.index)?.datum[0];
    if (!d || g.index === index || !g.planar || !g.normal || !g.center || Math.abs(dot(f.normal, g.normal)) < 1 - 1e-6) continue;
    const dist = Math.abs(dot(f.normal, f.center) - dot(f.normal, g.center));
    if (dist > 1e-4) hits.push({ label: d, face: g.index, dist: Math.round(dist * 1e6) / 1e6 });
  }
  return hits.length === 1 ? hits[0] : null;
}

export function findings(doc: CadDoc, faces: readonly FaceLite[]): Finding[] {
  const out: Finding[] = [];
  const add = (kind: Finding["kind"], stop: boolean, key: string, l: number[], text: string, fix?: string) => out.push({ kind, stop, key: `${kind}:${key}`, faces: l, text, ...(fix ? { fix } : {}) });
  const { facts, lost } = factsOf(doc, faces);
  const table = tableOf(doc);
  const byIndex = new Map(faces.map((f) => [f.index, f]));

  // co se po změně modelu nenašlo
  for (const m of lost) add("lost", true, m.id, [], tr("údaj {0} nemá v nynějším modelu plochu – zadejte ho znovu", [m.tol, m.ra, m.label ? tr("základna {0}", m.label) : "", m.gtol?.map((g) => `${GDT_NAME[g.symbol]()} ${g.value}`).join(" "), m.text].filter(Boolean).join(" ") || m.id));

  // co není určeno
  proposals(doc, faces, facts).forEach((p) => add("undecided", true, p.key, p.faces, tr("není rozhodnuto: {0} ({1})", p.label, p.why), tr("barvy potvrdit \"{0}\"", p.key)));
  const bare = faces.filter((f) => !facts.get(f.index)).map((f) => f.index);
  if (!doc.mbd?.general?.tol) add("undecided", true, "general", bare, tr("není určena obecná tolerance – platí pro polohy děr a pro {0} bez údaje, např. tolerance obecná ISO 2768-mK", nFaces(bare.length)));
  const noRa = faces.filter((f) => !facts.get(f.index)?.ra && !facts.get(f.index)?.thread).map((f) => f.index);
  if (!doc.mbd?.general?.ra && noRa.length) add("undecided", false, "ra", noRa, tr("{0} nemá drsnost a obecná drsnost není zadaná, např. tolerance obecná Ra 3,2", nFaces(noRa.length)));

  // základny
  const datums = new Map<string, number[]>();
  for (const [i, f] of facts) for (const d of f.datum) datums.set(d, [...(datums.get(d) ?? []), i]);
  for (const [d, l] of datums) {
    const planes = l.filter((i, k) => l.findIndex((x) => sameCylinder(faces, x).includes(i)) === k);
    if (planes.length > 1) add("datum", true, `twice:${d}`, l, tr("základna {0} je na víc plochách ({1}) – nechte ji jen na jedné", d, fs(l)));
  }
  const seen = new Set<string>();
  for (const [i, f] of facts) {
    const same = sameCylinder(faces, i);
    const once = (k: string) => {
      const key = `${Math.min(...same)}:${k}`;
      return seen.has(key) ? false : !!seen.add(key);
    };
    const g3 = byIndex.get(i);
    for (const g of f.gtol) {
      const name = `${GDT_NAME[g.symbol]()} ${g.value}`;
      const missing = letters(g.datum).filter((d) => !datums.has(d));
      const self = letters(g.datum).filter((d) => f.datum.includes(d));
      if (missing.length && once(`miss:${g.symbol}`)) add("datum", true, `miss:${i}:${g.symbol}`, same, tr("{0}: {1} odkazuje na základnu {2}, která na modelu není", fs(same), name, missing.join(", ")));
      if (self.length && once(`self:${g.symbol}`)) add("datum", true, `self:${i}:${g.symbol}`, same, tr("{0}: {1} odkazuje na základnu {2}, která je na téže ploše", fs(same), name, self.join(", ")));
      if (g.datum && FORM.has(g.symbol) && once(`form:${g.symbol}`)) add("datum", false, `form:${i}:${g.symbol}`, same, tr("{0}: {1} je tolerance tvaru a k základně se nevztahuje – základna {2} půjde do STEP jen jako text", fs(same), name, g.datum.replace(/\|/g, " ")));
      if (!g.datum && NEEDS_DATUM.has(g.symbol) && once(`none:${g.symbol}`)) add("datum", true, `none:${i}:${g.symbol}`, same, tr("{0}: {1} nemá základnu", fs(same), name));
    }
    // co si odporuje
    const tols = [...new Set(f.tol.map((t) => t.text))];
    if (tols.length > 1 && once("two")) add("conflict", true, `two:${i}`, same, tr("{0} má dvě různé tolerance: {1}", fs(same), tols.join(" × ")));
    for (const t of f.tol) {
      const z = parseZone(t.text);
      if (z && (!g3?.cyl || g3.cyl.cone || !!g3.cyl.inner !== z.hole) && once(`side:${t.text}`)) add("conflict", true, `side:${i}`, same, tr("{0}: uložení {1} k ploše nepatří ({2})", fs(same), t.text, !g3?.cyl || g3.cyl.cone ? tr("není to válec") : g3.cyl.inner ? tr("je to díra") : tr("je to čep")));
      if (!z && g3?.planar && !planeDatum(faces, facts, i) && once(`from:${t.text}`)) add("datum", true, `from:${i}`, same, tr("{0}: u roviny s tolerancí {1} není jasné, odkud se měří – označte právě jednu rovnoběžnou základnu", fs(same), t.text));
    }
  }

  // barvy
  const on = !!doc.mbd?.on;
  if (paintStale(doc)) add("color", true, "stale", [], tr("barvy patří ke starší podobě modelu nebo údajů – obarvěte znovu"), tr("barvy podle tolerancí"));
  const outside = on ? [...facts].filter(([, f]) => !rowOf(table, f)).map(([i]) => i) : [];
  if (outside.length) add("color", true, "outside", outside, tr("údaj bez barvy v tabulce: {0} – přidejte řádek do barevné tabulky", outside.slice(0, 4).map((i) => `F${i + 1} ${factsLine(facts.get(i))}`).join(", ")));
  const alien = new Map<string, number[]>();
  const wrong = new Map<string, { row: (typeof table.rows)[number]; faces: number[] }>();
  for (const [k, c0] of Object.entries(doc.faceColors ?? {})) {
    const i = Number(k);
    if (!byIndex.has(i)) continue;
    const c = c0.toLowerCase();
    const row = table.rows.find((r) => r.color === c);
    const f = facts.get(i);
    if (!row) alien.set(c, [...(alien.get(c) ?? []), i]);
    else if (row.when === "general" ? rowOf(table, f)?.when !== "general" : !f || !rowHits(row.when, f)) wrong.set(row.id, { row, faces: [...(wrong.get(row.id)?.faces ?? []), i] });
  }
  for (const { row, faces: l } of wrong.values())
    add("conflict", true, `paint:${row.id}`, l, tr("ručně zadaná barva {0} znamená „{1}“, ale údaj plochy je jiný: {2}", row.color, rowLabel(row), l.slice(0, 4).map((i) => `F${i + 1} ${factsLine(facts.get(i)) || tr("bez údaje")}`).join(", ")));
  // zapnuté barvy podle tolerancí ruční barvu překrývají – ven nejde, předání nezdrží
  for (const [c, l] of alien) add("color", !on, `alien:${c}`, l, on ? tr("ručně zadaná barva {0} není v tabulce ({1}) – teď je překrytá barvami podle tolerancí", c, fs(l)) : tr("barva {0} není v barevné tabulce ({1}) – dílna nepozná, co znamená", c, fs(l)));
  if (!on) add("color", false, "off", [], tr("barvy podle tolerancí jsou vypnuté – v souboru budou jen údaje, ne barvy"), tr("barvy podle tolerancí"));
  return out.sort((a, b) => Number(b.stop) - Number(a.stop));
}
export const stops = (l: readonly Finding[]): Finding[] => l.filter((x) => x.stop);
