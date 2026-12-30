/**
 * Vlna 25 kolo 18 (stopa pravda): KAŽDÁ HODNOTA MODELU A VÝKRESU MUSÍ MÍT ZDROJ (R23 / A21, plán 4d.1).
 *
 * Nezávislé ověření kola 17 vyvrátilo opravy AG17-01 / AG17-02 / R16b: byly to seznamy frází, jinak formulované zadání
 * dalo dál lživé HOTOVO (10 z 30). Příčina: verdikt hledal číslo modelu v MNOŽINĚ VŠECH čísel odvoditelných ze zadání bez
 * ohledu na roli – tloušťka 10 „měla zdroj“ v Ø10 díry nebo v 60 − 50 (šířka minus poloha díry), výchozí materiál „Ocel“
 * zdroj vůbec nepotřeboval, díra uprostřed měla zdroj v polovině délky, „cca 100“ bylo jako „100“.
 *
 * Princip (žádný seznam vět): hodnota, kterou model / výkres použije, má zdroj jen tehdy, když ji dává zadání ve SVÉ ROLI
 * jistě (číslem bez „cca“), předloha, zapsaný zdroj kóty (zadal uživatel, odhad se souhlasem, doplní zákazník, ověřené
 * odvození) nebo nastavení firmy. Hodnota bez zdroje = otevřený bod R23 → K POTVRZENÍ (nikdy HOTOVO), výkres PRACOVNÍ
 * (body jdou do `dimSources.held`), ve zprávě otázka pro uživatele. Kontrolované hodnoty:
 *  - rozměry tělesa (obálka změřená jádrem): zdroj = rozměr tělesa v zadání („A × B × C“, délka, tloušťka, Ø tělesa,
 *    součet délek), ne průměr díry ani poloha;
 *  - poloha díry: zdroj = poloha / střed / vzdálenost od hran / roztečná kružnice / souměrnost v zadání téže díry;
 *  - materiál (je-li výrobní list – razítko a hmotnost ho používají): zdroj = označení nebo druh materiálu v zadání;
 *  - přibližné číslo zadání (approx.ts) není zdroj, i když ho model použil přesně;
 *  - signál: úsek zadání, který hodnotu odkládá (defer.ts).
 * Čisté funkce; napojení jedním řádkem ve w25gui/brief-op.ts.
 */
import { stackLengths } from "../w28agenti/brief-derived";
import { tr } from "../i18n";
import type { MeasureCyl } from "../measure";
import type { CadDoc, Vec3 } from "../types";
import type { BriefVerdict } from "../w25gui/brief-check";
import { briefFacts, type BriefHole } from "../w25a21/brief-facts";
import { near } from "../w25a21/brief-derive";
import { approxPositions, approxValues, withoutApprox } from "./approx";
import { deferClauses } from "./defer";
import { materialSource } from "./material-source";

export type SourceGap = { kind: "material" | "envelope" | "hole-pos" | "approx" | "defer"; text: string; ask: string };

export type SourceIn = {
  briefs: readonly string[];
  doc: Pick<CadDoc, "material" | "materialName" | "kind" | "reference" | "refList">;
  measured?: { bbox: [Vec3, Vec3] | null; holes: readonly MeasureCyl[] };
  /** čísla předlohy a zapsané zdroje kót (zadal uživatel, odhad, doplní zákazník, ověřené odvození) */
  sourced: readonly number[];
  /** dokument má výrobní list (razítko uvádí materiál) */
  prodSheet: boolean;
  /** rozměry, které model použil (deník + změřené) */
  modelValues: readonly number[];
  /** zadání dovoluje rozměry dle uvážení */
  discretion: boolean;
  /** kolo 17 (AG17-02): zadání samo říká, že materiál chybí – nález už existuje */
  materialDeclared?: boolean;
};

const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
const AX = ["X", "Y", "Z"] as const;
const has = (set: readonly number[], v: number) => set.some((x) => near(v, x));

/** rozměry tělesa, které zadání dává jistě (role délka / rozměr tělesa / Ø tělesa), + jejich součty */
export function bodySizes(briefs: readonly string[], sourced: readonly number[] = []): number[] {
  const f = briefFacts(withoutApprox(briefs));
  const holeD = new Set(f.holes.flatMap((h) => [h.d, ...(h.alt ?? []), ...(h.cb?.d ? [h.cb.d] : [])]).map((x) => Math.round(x * 1000)));
  const lens = [...new Set(f.toks.filter((t) => t.role === "len" && t.v > 0).map((t) => t.v))];
  const out = new Set<number>([...lens, ...sourced.filter((x) => x > 0)]);
  for (const t of f.tuples) for (const x of t.vals) out.add(x.v);
  for (const t of f.toks) if (t.role === "rad" && t.v > 0) out.add(2 * t.v);
  // Ø, který není průměrem díry ze zadání, je průměr tělesa (hřídel, kotouč, příruba)
  for (const t of f.toks) if (t.role === "dia" && t.v > 0 && !holeD.has(Math.round(t.v * 1000))) out.add(t.v);
  if (f.totalHeight) out.add(f.totalHeight);
  for (const v of stackLengths(briefs)) out.add(v); // vlna 28: součet úseků hřídele
  const L = [...out];
  for (let i = 0; i < lens.length; i++) for (let j = i + 1; j < lens.length; j++) out.add(lens[i] + lens[j]);
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) out.add(L[i] + L[j]);
  if (lens.length > 2) out.add(lens.reduce((a, b) => a + b, 0));
  return [...out];
}

/** osa díry prochází středem obálky (díra souosá s rotačním tělesem) */
function coaxial(h: MeasureCyl, bb: [Vec3, Vec3]): boolean {
  const k = [0, 1, 2].reduce((a, b) => (Math.abs(h.axis[b]) > Math.abs(h.axis[a]) ? b : a), 0);
  return [0, 1, 2].every((j) => j === k || Math.abs(h.from[j] - (bb[0][j] + bb[1][j]) / 2) <= 0.01 + 1e-3 * (bb[1][j] - bb[0][j]));
}

/** díra zadání bez jakékoli informace o poloze */
const noPosition = (h: BriefHole): boolean => !h.chgRef && !h.pos.length && !h.center && h.pcr === undefined && !h.sym && !h.edge;

/** mezery ve zdrojích hodnot modelu / výkresu (prázdné = každá hodnota má zdroj) */
export function sourceGaps(i: SourceIn): SourceGap[] {
  const gaps: SourceGap[] = [];
  if (!i.briefs.length) return gaps;
  const attached = !!i.doc.reference || !!i.doc.refList?.items?.length;
  const approx = approxValues(i.briefs);
  const certain = bodySizes(i.briefs, i.sourced);
  const certainAll = [...briefFacts(withoutApprox(i.briefs)).toks.map((t) => t.v), ...i.sourced];

  // 1) přibližné číslo zadání použité modelem
  const used = [...i.modelValues, ...(i.measured?.bbox ? [0, 1, 2].map((k) => i.measured!.bbox![1][k] - i.measured!.bbox![0][k]) : []), ...(i.measured?.holes ?? []).map((h) => h.diameter)];
  const approxHit = new Set<string>();
  if (!i.discretion)
    for (const a of approx) {
      if (!has(used, a.v) || has(certainAll, a.v) || approxHit.has(a.quote)) continue;
      approxHit.add(a.quote);
      gaps.push({ kind: "approx", text: tr("rozměr {0} je v zadání jen přibližně („{1}“) – model ho použil jako přesný", fmt(a.v), a.quote), ask: tr("Platí rozměr {0} přesně? Zadání ho uvádí jen přibližně („{1}“).", fmt(a.v), a.quote) });
    }
  const approxV = approx.map((a) => a.v);
  if (!i.discretion && i.measured?.holes.length)
    for (const q of approxPositions(i.briefs))
      gaps.push({ kind: "approx", text: tr("poloha je v zadání jen přibližně („{0}“) – model ji použil jako přesnou", q), ask: tr("Kde přesně má být prvek? Zadání uvádí polohu jen přibližně („{0}“).", q) });

  // 2) rozměry tělesa (obálka změřená jádrem)
  const bb = i.measured?.bbox;
  if (bb && !i.discretion && (i.doc.kind ?? "part") === "part") {
    for (let k = 0; k < 3; k++) {
      const e = Math.round((bb[1][k] - bb[0][k]) * 1000) / 1000;
      if (e <= 0.01 || has(certain, e) || has(approxV, e)) continue;
      gaps.push({ kind: "envelope", text: tr("rozměr tělesa {0} ve směru {1} nemá zdroj – zadání ho jako rozměr dílu neuvádí (číslo jiné role, např. průměr nebo poloha díry, zdrojem není)", fmt(e), AX[k]), ask: tr("Jaký má být rozměr dílu ve směru {0}? Model má {1}, zadání ho neuvádí.", AX[k], fmt(e)) });
    }
  }

  // 3) poloha díry
  if (i.measured?.holes.length && !i.discretion) {
    const f = briefFacts(i.briefs);
    const holeD = f.holes.map((h) => h.d);
    const rotational = f.tuples.some((t) => t.vals.some((x) => x.dia)) || f.toks.some((t) => t.role === "dia" && !holeD.some((d) => near(d, t.v)));
    const seen = new Set<number>();
    for (const h of f.holes) {
      if (!noPosition(h)) continue;
      const ds = [h.d, ...(h.alt ?? [])];
      const hits = i.measured.holes.filter((m) => ds.some((d) => near(m.diameter, d)));
      if (!hits.length) continue;
      // rotační díl (Ø tělesa v zadání): jediná díra souosá s tělesem má zdroj v druhu dílu (kroužek, pouzdro, kotouč)
      if (rotational && hits.length === 1 && bb && coaxial(hits[0], bb)) continue;
      const key = Math.round(h.d * 1000);
      if (seen.has(key)) continue;
      seen.add(key);
      gaps.push({ kind: "hole-pos", text: tr("poloha díry Ø{0} nemá zdroj – zadání ji neuvádí („{1}“); model ji zvolil sám", fmt(h.d), h.text.trim()), ask: tr("Kde má být díra Ø{0}? Zadání neuvádí její polohu.", fmt(h.d)) });
    }
  }

  // 4) materiál (razítko a hmotnost výrobního listu)
  if (i.prodSheet && (i.doc.kind ?? "part") === "part" && !i.materialDeclared) {
    const ms = materialSource(i.briefs);
    const label = i.doc.materialName?.trim() || i.doc.material || "ocel";
    if (!ms.given.length && !ms.kind)
      gaps.push({ kind: "material", text: tr("materiál nemá zdroj – zadání ho neuvádí; razítko a hmotnost počítají s „{0}“, který je jen předpoklad", label), ask: tr("Z jakého materiálu má díl být? Zadání materiál neuvádí (model počítá s „{0}“).", label) });
    else if (ms.loose.length && !ms.matches(i.doc.materialName))
      gaps.push({ kind: "material", text: tr("materiál ze zadání „{0}“ model nemá (razítko: „{1}“)", ms.loose.join(" / "), label), ask: tr("Má díl být z materiálu „{0}“? Model má „{1}“.", ms.loose.join(" / "), label) });
  }

  // 5) signál: úsek zadání, který hodnotu odkládá
  for (const c of deferClauses(i.briefs, attached))
    gaps.push({ kind: "defer", text: tr("zadání hodnotu odkládá – „{0}“: hodnota modelu z tohoto místa nemá jistý zdroj", c.text), ask: tr("Zadání říká „{0}“ – jakou hodnotu mám použít?", c.text) });
  return gaps;
}

/** otevřené body K POTVRZENÍ (R23) do verdiktu A21 + otázky; úsek, který už cituje jiný bod, jen jednou */
export function sourceVerdict(v: BriefVerdict & { asks?: string[] }, gaps: readonly SourceGap[]): void {
  const asks: string[] = v.asks ?? [];
  const low = (s: string) => s.toLowerCase();
  for (const g of gaps) {
    if (g.kind === "defer") {
      const q = /„([^“]+)“/.exec(g.text)?.[1] ?? "";
      if (q && v.open.some((o) => low(o).includes(low(q)))) continue;
    }
    v.open.push(tr("K POTVRZENÍ (A21): hodnota bez zdroje – {0}; zeptej se uživatele (R23) a odpověď zapiš do zadání (zadání doplnit \"…\")", g.text));
    v.pending += 1;
    if (!asks.includes(g.ask)) asks.push(g.ask);
  }
  if (asks.length) v.asks = asks;
}
