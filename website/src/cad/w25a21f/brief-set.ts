/**
 * Vlna 25 kolo 9 (A21, stopa a21f – nález V8-3 (P1) ověření kola 8): ZMĚNA ZADÁNÍ BEZ STARÉ HODNOTY.
 *
 * „Deska 70 × 70 × 10. Oprava od zákazníka: tloušťka bude 12.“ – změna „X bude N“ (EN „change thickness to 12“, „thickness
 * will be 12“, „new thickness 12“, DE „Dicke wird 12“, „neue Dicke 12“, „Dicke auf 12 ändern“) se dřív nečetla: model se
 * starou tloušťkou 10 prošel jako HOTOVO a správný model 12 byl NESHODA. Teď:
 *  - slovo rozměru (tloušťka, výška, délka, šířka, hloubka, průměr) určí, KTERÝ údaj zadání se mění; stará hodnota se vezme
 *    z údajů zadání PŘED touto změnou (tloušťka = nejmenší člen „A × B × C“, délka = 1., šířka = 2., výška = celková výška,
 *    jinak 3. člen; hloubka = hloubka jediné skupiny děr; průměr = Ø jediné skupiny děr / Ø tělesa),
 *  - vznikne běžná změna z → na (brief-change.ts – starý rozměr přestane být požadavek), změny platí v pořadí zápisu, takže
 *    platí POSLEDNÍ hodnota („bude 12“, později „bude 14“ → 14),
 *  - když stará hodnota nejde jednoznačně určit, změna se neztratí: předání je K POTVRZENÍ s otázkou (R23).
 * Čisté funkce bez jádra.
 */
import { briefChanges, type BriefChange } from "../w25a21/brief-change";
import type { BriefFacts } from "../w25a21/brief-facts";
import { tr } from "../i18n";
import { extraSetChanges } from "../w25a21h/brief-rel";
import { pickHoles } from "../w25a21k/brief-mul";

export type SetWhat = "thick" | "len" | "width" | "height" | "depth" | "dia" | /** kolo 11 (a21h): věta rozměr neurčuje („Prodloužit o 10 mm“) */ "any";
export type SetChange = { what: SetWhat; to: number; text: string; /** kolo 11 (a21h): relativní změna ± N (w25a21h/brief-rel.ts) */ rel?: number; /** kolo 14 (a21k): násobná změna × k (w25a21k/brief-mul.ts) */ mul?: number };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/ø/g, "Ø");
const WORDS: [SetWhat, string][] = [
  ["thick", String.raw`tloust\w*|sil[aueyo]|thickness|dicke|starke|blechdicke`],
  ["height", String.raw`vysk\w*|height|hohe`],
  ["len", String.raw`delk\w*|length|lange`],
  ["width", String.raw`sirk\w*|width|breite`],
  ["depth", String.raw`hloubk\w*|depth|tiefe`],
  ["dia", String.raw`prumer\w*|diameter|durchmesser`],
];
const N = String.raw`[Ø⌀]?\s*(\d+(?:[.,]\d+)?)(?![\d])`;
/** doplněk za slovem rozměru („desky“, „of the plate“, „der Platte“, „díry“) – krátký, bez čísla */
const TAIL = String.raw`(?:\s+(?!bude\b|will\b|to\b|wird\b|auf\b|na\b|is\b|ist\b|je\b|z\b|ze\b|from\b|von\b|misto\b|instead\b|statt\b|=)[^\d\s.;,:=]{1,14}){0,3}`;
/** sloveso změny ve větě („oprava“, „změna“, „change“, „Korrektur“, „ändern“) */
const VERB = /\b(?:oprav\w*|zmen\w*|uprav\w*|pokyn\w*|revize|correct\w*|chang\w*|modif\w*|revis\w*|updat\w*|set|make|korrektur\w*|anderung\w*|ander\w*|geander\w*|aendern|setzen)\b/;
const num = (s: string) => Math.abs(Number(s.replace(",", ".")));

/** změny „X bude N“ v jednom textu zadání (v pořadí zápisu) */
export function setChanges(text: string): SetChange[] {
  const out: { at: number; c: SetChange }[] = [];
  for (const raw of text.split(/(?<=[.;!?])\s+|\n+/)) {
    // věta se starou hodnotou („z 10 na 12“, „místo 10 bude 12“, „10 → 12“) je změna z → na (brief-change.ts)
    if (briefChanges(raw).length) continue;
    const s = fold(raw);
    const verb = VERB.test(s);
    for (const [what, w] of WORDS) {
      // „tloušťka (desky) bude 12“, „thickness will be / becomes / is now 12“, „Dicke wird 12“, „tloušťka = 12“
      const strong = new RegExp(String.raw`(?<![\p{L}])(?:${w})${TAIL}\s*(?::\s*)?(?:bude(?:\s+nove)?|nove|ma\s+byt|will\s+be|should\s+be|shall\s+be|becomes?|is\s+now|now|wird(?:\s+neu)?|soll\s+sein|ist\s+(?:jetzt|neu)|neu|=)\s*${N}`, "gu");
      for (const m of s.matchAll(strong)) out.push({ at: m.index!, c: { what, to: num(m[1]), text: raw.trim() } });
      // „nová tloušťka 12“, „new thickness 12“, „neue Dicke 12“
      for (const m of s.matchAll(new RegExp(String.raw`(?<![\p{L}])(?:nov[aeyou]\w*|new|neue?[nrs]?)\s+(?:${w})${TAIL}\s*(?::|=|je|is|ist)?\s*${N}`, "gu"))) out.push({ at: m.index!, c: { what, to: num(m[1]), text: raw.trim() } });
      // se slovesem změny: „change thickness to 12“, „tloušťku změnit na 12“, „Dicke auf 12 ändern“, „Oprava: tloušťka 12“
      if (verb) {
        for (const m of s.matchAll(new RegExp(String.raw`(?<![\p{L}])(?:${w})${TAIL}\s*(?::\s*)?(?:(?:zmen\w*|oprav\w*|uprav\w*|nastav\w*)\s+)?(?:na|to|auf)\s+${N}`, "gu"))) out.push({ at: m.index!, c: { what, to: num(m[1]), text: raw.trim() } });
        for (const m of s.matchAll(new RegExp(String.raw`(?<![\p{L}])(?:oprav\w*|zmen\w*|korrektur\w*|anderung\w*|correction|change)\s*:?\s*(?:${w})${TAIL}\s*:?\s*${N}`, "gu"))) out.push({ at: m.index!, c: { what, to: num(m[1]), text: raw.trim() } });
      }
    }
    out.push(...extraSetChanges(raw, s)); // kolo 11 (a21h): „Revize: tloušťka 12“, „make it 12 thick instead“, „prodloužit o 10 mm“
  }
  // tatáž změna nalezená dvěma vzory jednou (podle polohy a hodnoty)
  const seen = new Set<string>();
  return out
    .sort((a, b) => a.at - b.at)
    .filter((x) => {
      const k = `${x.c.what}|${x.c.to}|${x.c.rel ?? ""}|${x.c.mul ?? ""}|${x.c.text}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((x) => x.c);
}

const eq = (a: number, b: number) => Math.abs(a - b) <= 0.011;

/**
 * změna „X bude N“ → změna z → na podle údajů zadání před ní; null = stará hodnota nejde určit jednoznačně (otázka R23)
 */
export function resolveSet(c: SetChange, f: BriefFacts): BriefChange | null {
  // kolo 14 (a21k): násobek „twice as deep“, „na polovinu“ – nová = stará × k
  if (c.mul !== undefined) {
    const r = resolveSet({ what: c.what, to: 0, text: c.text }, f);
    return r ? { ...r, to: Math.round(r.from * c.mul * 1e4) / 1e4 } : null;
  }
  // kolo 11 (a21h): relativní změna – stará hodnota jako u „X bude N“, nová = stará ± N
  if (c.rel !== undefined) {
    const r = resolveSet({ what: c.what, to: 0, text: c.text }, f);
    return r ? { ...r, to: Math.max(0, r.from + c.rel) } : null;
  }
  const tup = f.tuples.find((t) => t.vals.length === 3 && t.vals.every((v) => !v.dia)) ?? f.tuples.find((t) => t.vals.length >= 2 && t.vals.every((v) => !v.dia));
  const member = (i: number): BriefChange | null => (tup && tup.vals[i] ? { from: tup.vals[i].v, to: c.to, dia: false, target: "len", vi: i } : null);
  switch (c.what) {
    case "any":
      return null;
    case "thick": {
      if (!tup || tup.vals.length !== 3) return null;
      const vs = tup.vals.map((v) => v.v);
      const min = Math.min(...vs);
      const i = vs.lastIndexOf(min);
      return member(i);
    }
    case "len":
      return member(0);
    case "width":
      return member(1);
    case "height": {
      if (f.totalHeight !== undefined) return { from: f.totalHeight, to: c.to, dia: false, target: "len", vi: -1 };
      const dt = f.tuples.find((t) => t.vals.length === 2 && t.vals[0].dia && !t.vals[1].dia);
      if (dt) return { from: dt.vals[1].v, to: c.to, dia: false, target: "len", vi: 1 };
      return tup && tup.vals.length === 3 ? member(2) : null;
    }
    case "depth": {
      const ds = [...new Set(f.holes.filter((h) => h.depth !== undefined).map((h) => h.depth!))];
      return ds.length === 1 ? { from: ds[0], to: c.to, dia: false, target: "depth" } : null;
    }
    case "dia": {
      const hs = [...new Set(pickHoles(c.text, f.holes.filter((h) => !h.thread)).map((h) => h.d))]; // kolo 14 (a21k): „střední díru“ = středová díra
      if (hs.length === 1 && !/\b(?:desk\w*|kotouc\w*|telo|plate|disc|disk|scheibe|platte)\b/.test(fold(c.text))) return { from: hs[0], to: c.to, dia: true };
      const bd = f.tuples.filter((t) => t.vals[0]?.dia).map((t) => t.vals[0].v);
      if (!hs.length && new Set(bd).size === 1) return { from: bd[0], to: c.to, dia: true };
      return null;
    }
  }
}

const nameOf = (w: SetWhat): string => (w === "thick" ? tr("tloušťka") : w === "len" ? tr("délka") : w === "width" ? tr("šířka") : w === "height" ? tr("výška") : w === "depth" ? tr("hloubka") : w === "any" ? tr("rozměr") : tr("průměr"));
/** otázka k nevyřešené změně */
export const setQuestion = (c: SetChange): string => tr("změna „{0}“ ({1} {2}) – MNCAD nepozná, kterého rozměru zadání se týká; potvrď ho u uživatele (R23)", c.text, nameOf(c.what), (c.mul !== undefined ? `× ${Math.round(c.mul * 1000) / 1000}` : c.rel !== undefined ? (c.rel < 0 ? "−" : "+") + String(Math.abs(c.rel)) : String(c.to)).replace(".", ","));

/** změna se vyřešila na tutéž hodnotu (zadání jen opakuje údaj) */
export const noop = (c: BriefChange): boolean => eq(c.from, c.to);
