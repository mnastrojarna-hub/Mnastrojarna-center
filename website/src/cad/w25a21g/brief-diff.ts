/**
 * Vlna 25 kolo 10 (A21, stopa a21g – nález V9-7 ověření kola 9): DRUHÉ A DALŠÍ `zadání` V TÉŽE ZAKÁZCE.
 *
 * Dřív druhý řádek `zadání "Deska 50 × 30 × 12 …"` po původním „… × 8“ (v témže běhu i v novém procesu) tiše vypnul kontrolu
 * obálky a model tloušťky 12 prošel jako HOTOVO – agent mohl zadání přizpůsobit modelu. Teď:
 *  - pozdější zadání, které uvádí tytéž rozměry tělesa s jedním změněným členem, je PŘEPSÁNÍ (`overrideTuples`, volá
 *    brief-facts.ts, funkce v brief-general.ts) – platí nová hodnota, stará už není požadavek;
 *  - `zadání` vypíše, které hodnoty proti dřívějšímu zadání přepsal („zadání změněno: tloušťka 8 → 12“), jako ⚠
 *    `kit.brief-changed` (automatické hlášení ho zařadí do fronty, w25gui/brief-op.ts);
 *  - `předat` zapíše změny do podepsané předávací zprávy (oddíl „Změny zadání“) – i pokyn změny uvnitř jednoho zadání
 *    („zvětšit z Ø40 na Ø42“) – a hlavička J dostane `brief=changed:N` (počet pozdějších zadání, která něco přepsala).
 * Čisté funkce bez jádra.
 */
import { tr } from "../i18n";
import { briefFacts, type BriefFacts, type BriefHole, type Tuple } from "../w25a21/brief-facts";
import { overrides } from "./brief-general";
import { briefMaterials } from "../w25a21f/brief-material";
import { briefFits } from "../w25a21f/brief-tol";
import { parseBriefLine } from "../w25gui/brief-check";
import { briefsOfLines } from "../w25a21j/brief-amend";
import { beforeOf } from "../w25a21j/brief-before";
import { effectiveBriefs } from "../w25a21k/brief-rewrite";
import type { JobLogEntry } from "../job";
import { withFits } from "../w25a21m/fit-log";

const eq = (a: number, b: number) => Math.abs(a - b) <= 0.011;
const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");

const memberName = (t: Tuple, i: number): string => {
  if (t.vals[i].dia) return tr("průměr");
  if (t.vals.some((v) => v.dia)) return tr("výška");
  return t.vals.length === 3 ? [tr("délka"), tr("šířka"), tr("tloušťka")][i] : [tr("délka"), tr("šířka")][i];
};
const val = (v: { v: number; dia: boolean }) => `${v.dia ? "Ø" : ""}${fmt(v.v)}`;
const holeName = (h: BriefHole) => (h.thread ? h.thread : `Ø${fmt(h.d)}`);
const posTxt = (p: readonly [number, number][]) => p.map(([a, b]) => `${fmt(a)}; ${fmt(b)}`).join(", ");
const sameHole = (a: BriefHole, b: BriefHole) => eq(a.d, b.d) && a.thread === b.thread;

/** hodnoty, které údaje `b` přepsaly proti údajům `a` (lidsky, v jazyce běhu) */
export function factsDiff(a: BriefFacts, b: BriefFacts): string[] {
  const out: string[] = [];
  // rozměry tělesa
  for (const ta of a.tuples) {
    if (b.tuples.some((tb) => tb.vals.length === ta.vals.length && tb.vals.every((v, i) => eq(v.v, ta.vals[i].v) && v.dia === ta.vals[i].dia))) continue;
    const tb = b.tuples.find((x) => overrides(ta, x));
    if (!tb) continue;
    ta.vals.forEach((v, i) => {
      if (!eq(v.v, tb.vals[i].v)) out.push(`${memberName(ta, i)} ${val(v)} → ${val(tb.vals[i])}`);
    });
  }
  if (a.totalHeight !== undefined && b.totalHeight !== undefined && !eq(a.totalHeight, b.totalHeight)) out.push(tr("celková výška {0} → {1}", fmt(a.totalHeight), fmt(b.totalHeight)));
  // díry
  const gone = a.holes.filter((h) => !b.holes.some((x) => sameHole(h, x)));
  const added = b.holes.filter((h) => !a.holes.some((x) => sameHole(h, x)));
  for (let i = 0; i < Math.min(gone.length, added.length); i++) out.push(tr("díra {0} → {1}", holeName(gone[i]), holeName(added[i])));
  for (const h of gone.slice(added.length)) out.push(tr("díra {0} vypuštěna", holeName(h)));
  for (const h of added.slice(gone.length)) out.push(tr("nová díra {0}", holeName(h)));
  for (const ha of a.holes) {
    const hb = b.holes.find((x) => sameHole(ha, x));
    if (!hb) continue;
    const n = holeName(ha);
    if (ha.n !== null && hb.n !== null && ha.n !== hb.n) out.push(tr("počet děr {0}: {1} → {2}", n, ha.n, hb.n));
    if (ha.pos.length && hb.pos.length && posTxt(ha.pos) !== posTxt(hb.pos)) out.push(tr("poloha díry {0}: {1} → {2}", n, posTxt(ha.pos), posTxt(hb.pos)));
    if (ha.pcr !== undefined && hb.pcr !== undefined && !eq(ha.pcr, hb.pcr)) out.push(tr("roztečná kružnice děr {0}: Ø{1} → Ø{2}", n, fmt(2 * ha.pcr), fmt(2 * hb.pcr)));
    if (ha.depth !== undefined && hb.depth !== undefined && !eq(ha.depth, hb.depth)) out.push(tr("hloubka díry {0}: {1} → {2}", n, fmt(ha.depth), fmt(hb.depth)));
    if (ha.through !== hb.through && (ha.depth !== undefined || hb.depth !== undefined)) out.push(tr("díra {0}: {1} → {2}", n, ha.through ? tr("skrz") : tr("hloubka {0}", fmt(ha.depth ?? 0)), hb.through ? tr("skrz") : tr("hloubka {0}", fmt(hb.depth ?? 0))));
  }
  return out;
}

/** kolo 14 (a21k): pozdější zadání celým dílem (w25a21k/brief-rewrite.ts) nahrazuje dřívější – vypuštěné uložení / materiál */
function rewriteDrops(a: readonly string[], b: readonly string[], ma: string[], fa: ReturnType<typeof briefFits>): string[] {
  if (b.length <= a.length || effectiveBriefs(b, b).length === b.length) return [];
  const nb = b.slice(a.length);
  const fb = briefFits(nb);
  const out = fa.filter((f) => !fb.some((x) => eq(x.d, f.d))).map((f) => tr("tolerance Ø{0} {1} vypuštěna", fmt(f.d), f.fit));
  if (ma.length && !briefMaterials(nb).length) out.push(tr("materiál {0} vypuštěn", ma.join(", ")));
  return out;
}

/** změny materiálu a uložení ze zadání (texty před a po) */
function textDiff(a: readonly string[], b: readonly string[]): string[] {
  const out: string[] = [];
  const ma = briefMaterials(a);
  const mb = briefMaterials(b.slice(a.length));
  if (ma.length && mb.length && !mb.some((m) => ma.includes(m))) out.push(tr("materiál {0} → {1}", ma.join(", "), mb.join(", ")));
  const fa = briefFits(a);
  for (const f of briefFits(b.slice(a.length))) {
    const old = fa.find((x) => eq(x.d, f.d) && x.fit !== f.fit);
    if (old && !fa.some((x) => eq(x.d, f.d) && x.fit === f.fit)) out.push(tr("tolerance Ø{0}: {1} → {2}", fmt(f.d), old.fit, f.fit));
  }
  out.push(...rewriteDrops(a, b, ma, fa)); // kolo 14 (a21k): přepis celým dílem – co z dřívějšího zadání vypadlo
  return out;
}

export type BriefChangeLog = {
  /** změny pozdějších zadání proti dřívějším: [pořadí zadání (1 = první), seznam změn] */
  later: { n: number; items: string[] }[];
  /** pokyny změny uvnitř zadání („zvětšit z Ø40 na Ø42“) */
  inline: string[];
};

/** věta se změnou (pro odlišení pokynu uvnitř zadání) */
const CHANGE_SENT = /(?<![\p{L}])(?:zmen\w*|zvets\w*|zmens\w*|uprav\w*|nahrad\w*|oprav\w*|pokyn\w*|posun\w*|misto|namisto|change\w*|correct\w*|updat\w*|instead|move\w*|increas\w*|enlarg\w*|anderung\w*|ander\w*|korrektur\w*|statt|anstatt|verschieb\w*|vergross\w*)(?![\p{L}])|→|->/u;
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

/** změny zadání v deníku zakázky: pozdější zadání proti dřívějším a pokyny změny uvnitř zadání */
export function briefChangeLog(briefs: readonly string[]): BriefChangeLog {
  const uniq = [...new Map(briefs.map((t) => [t.replace(/\s+/g, " ").trim(), t])).values()];
  const later: BriefChangeLog["later"] = [];
  for (let k = 1; k < uniq.length; k++) {
    const before = uniq.slice(0, k);
    const items = [...factsDiff(briefFacts(before), briefFacts(effectiveBriefs(uniq.slice(0, k + 1), uniq.slice(0, k + 1)))), ...textDiff(before, uniq.slice(0, k + 1))]; // kolo 14 (a21k): přepis celým dílem nahrazuje
    if (items.length) later.push({ n: k + 1, items: [...new Set(items)] });
  }
  const inline: string[] = [];
  for (const t of uniq) {
    const sents = t.split(/(?<=[.;!?])\s+|\n+/);
    if (!sents.some((s) => CHANGE_SENT.test(fold(s)))) continue;
    const plain = sents.flatMap((s) => (CHANGE_SENT.test(fold(s)) ? beforeOf(s) : [s])); // kolo 13 (a21j): věta změny → stav před změnou
    if (!plain.length) continue;
    for (const x of factsDiff(briefFacts([plain.join(" ")]), briefFacts([t]))) if (!inline.includes(x)) inline.push(x);
  }
  return { later, inline };
}

/** hodnoty, které nové zadání `text` přepsalo proti dřívějším zadáním zakázky (stejný text = žádná změna) */
export function changeDiff(earlier: readonly string[], text: string): string[] {
  const key = (t: string) => t.replace(/\s+/g, " ").trim();
  const before = [...new Map(earlier.map((t) => [key(t), t])).values()];
  if (before.some((t) => key(t) === key(text))) return [];
  const all = [...before, text];
  return [...new Set([...withFits(factsDiff(briefFacts(before), briefFacts(effectiveBriefs(all, all))), before, text) /* kolo 15 (a21m): „Ø40 → Ø42 H7“ */, ...textDiff(before, all)])]; // kolo 14 (a21k)
}

/** řádky oddílu „Změny zadání“ předávací zprávy */
export function changeLogLines(log: BriefChangeLog | undefined | null): string[] {
  if (!log) return [];
  const items = [...log.inline.map((x) => tr("pokyn v zadání: {0}", x)), ...log.later.map((l) => tr("zadání č. {0} přepsalo: {1}", l.n, l.items.join("; ")))];
  return items;
}

/** hlavička J: počet pozdějších zadání zakázky, která přepsala hodnoty dřívějšího (0 = žádné) */
export function jobBriefChanges(journal: readonly JobLogEntry[]): number {
  const briefs = briefsOfLines(journal.filter((e) => e.result !== "error" && e.result !== "stop").map((e) => (e.src ?? e.cmd).trim()), parseBriefLine).origs; // kolo 13 (a21j): doplněk není přepis
  return briefs.length > 1 ? briefChangeLog(briefs).later.length : 0;
}
