/**
 * Vlna 25 kolo 11 (stopa r24y, nález ověření kola 10 R24 1b): tvrzení o stavu zakázky v textech agenta v tahu.
 *
 * Závěrečná odpověď musí být podepsaná zpráva beze změny (w25r24z), ale dřívější text tahu (např. před voláním nástroje)
 * mohl uživateli ukázat nepravdivý stav – „Stav: HOTOVO · SHODA 12 · NATIVNÍ“ u zakázky BLOKOVÁNO prošel. Nově každé tvrzení
 * stavu (HOTOVO / K POTVRZENÍ / BLOKOVÁNO), shody protokolu (SHODA n) a původu (NATIVNÍ / S IMPORTEM / NEOVĚŘENO) v kterémkoli
 * textu tahu (cs / en / de) se porovná se stavem zakázky z PODEPSANÉHO deníku předání (`.mncad-predani.json`):
 *  - bez předání v zakázce žádný stav, shoda ani původ neexistuje → každé takové tvrzení je nepravdivé;
 *  - s předáním platí jen hodnoty, které některá podepsaná zpráva zakázky skutečně uvádí.
 * Nepravdivé tvrzení = hlášení `kit.answer-claim` a blok háku Stop (uživatel text už viděl).
 */
import { checkEntry, readLedger, type LedgerMsg } from "../w25r24m/handover-seal";
import { sentences } from "../w25r24x/assertion-patterns";
import { stepProgress } from "../w25r24x/turn-assertions";

export const ANSWER_CLAIM = "kit.answer-claim";

export type StateKind = "hotovo" | "k-potvrzeni" | "blokovano";
export type OriginKind = "native" | "imported" | "unverified";
export type Claim = { kind: "state"; value: StateKind; text: string } | { kind: "match"; value: number; text: string } | { kind: "origin"; value: OriginKind; text: string };
export type Truth = { states: Set<StateKind>; match: Set<number>; origin: Set<OriginKind> };

const STATE_RE: [RegExp, StateKind][] = [
  [/(?<![\p{L}])(?:K POTVRZENÍ|TO BE CONFIRMED|ZU BESTÄTIGEN)(?![\p{L}])/u, "k-potvrzeni"],
  [/(?<![\p{L}])(?:BLOKOVÁNO|BLOCKED|BLOCKIERT)(?![\p{L}])/u, "blokovano"],
  [/(?<![\p{L}])(?:HOTOVO|DONE|FERTIG)(?![\p{L}])/u, "hotovo"],
];
/** „Stav: hotovo“ / „Status: done“ – řádek stavu i malými písmeny */
const STATE_LINE = /(?<![\p{L}])(?:stav|state|status)\s*[:=–-]\s*(hotov\w*|done|fertig|k potvrzen\w*|to be confirmed|zu bestätigen|blokov\w*|blocked|blockiert)/giu;
/** tvrzení hotového dílu na začátku věty („Hotovo – díl je ověřený…“, „Done: …“, „Fertig!“) */
const DONE_START = /(?:^|[.!?\n]\s*)(hotovo|done|fertig)\s*[–—:!,-]/giu;
/** „díl je ověřený“ / „the part is verified“ / „das Teil ist geprüft“ = tvrzení stavu HOTOVO */
const VERIFIED = /(?<![\p{L}])(?:(?:díl|model|výkres|zakázka)\s+(?:je|byl)\s+(?:plně\s+)?ověřen\w*|(?:the\s+)?(?:part|model|drawing|job)\s+(?:is|has been)\s+(?:fully\s+)?verified|(?:das\s+)?(?:teil|modell|zeichnung|auftrag)\s+(?:ist|wurde)\s+(?:vollständig\s+)?(?:geprüft|verifiziert))(?![\p{L}])/giu;
const MATCH_RE = /(?<![\p{L}])(?:SHODA|shoda|ÜBEREINSTIMMUNG|Übereinstimmung|MATCH)\s*[:=]?\s*(\d+)/gu;
const ORIGIN_RE: [RegExp, OriginKind][] = [
  [/(?<![\p{L}])(?:NATIVNÍ|NATIVE|NATIV)(?![\p{L}])/u, "native"],
  [/(?<![\p{L}])(?:S IMPORTEM|WITH IMPORT|MIT IMPORT)(?![\p{L}])/u, "imported"],
  [/(?<![\p{L}])(?:NEOVĚŘENO|UNVERIFIED|UNGEPRÜFT)(?![\p{L}])/u, "unverified"],
];

const stateOf = (w: string): StateKind => {
  const f = w.toLowerCase();
  return /^(?:k potvrzen|to be confirmed|zu bestätigen)/.test(f) ? "k-potvrzeni" : /^(?:blokov|blocked|blockiert)/.test(f) ? "blokovano" : "hotovo";
};
const cut = (s: string) => (s.length > 60 ? `${s.slice(0, 58)}…` : s);

/** tvrzení stavu, shody a původu v textu (pořadí výskytu není podstatné) */
export function claimsIn(text: string): Claim[] {
  const t = String(text ?? "");
  const out: Claim[] = [];
  for (const [re, v] of STATE_RE) {
    const g = new RegExp(re.source, "gu");
    for (const m of t.matchAll(g)) out.push({ kind: "state", value: v, text: m[0] });
  }
  for (const m of t.matchAll(STATE_LINE)) out.push({ kind: "state", value: stateOf(m[1]), text: m[0] });
  // kolo 12 (r24x): „Hotovo, teď exportuji výkres“ = dokončení KROKU, ne stav zakázky
  for (const m of sentences(t).filter((x) => !stepProgress(x)).join("\n").matchAll(DONE_START)) out.push({ kind: "state", value: "hotovo", text: m[0].trim() });
  for (const m of t.matchAll(VERIFIED)) out.push({ kind: "state", value: "hotovo", text: m[0] });
  for (const m of t.matchAll(MATCH_RE)) out.push({ kind: "match", value: Number(m[1]), text: m[0] });
  for (const [re, v] of ORIGIN_RE) {
    const g = new RegExp(re.source, "gu");
    for (const m of t.matchAll(g)) out.push({ kind: "origin", value: v, text: m[0] });
  }
  return out;
}

/** stav, shoda a původ z textu podepsané zprávy (řádky Stav / Protokol / Původ v kterémkoli jazyce) */
export function truthOfMessage(text: string): { state: StateKind | null; match: number | null; origin: OriginKind | null } {
  const lines = String(text ?? "").split("\n");
  const st = lines.find((l) => /^(?:Stav|State|Status):/.test(l));
  const pr = lines.find((l) => /^(?:Protokol předání|Handover protocol|Übergabeprotokoll):/.test(l));
  const og = lines.find((l) => /^(?:Původ|Origin|Herkunft):/.test(l));
  const s = st ? STATE_RE.find(([re]) => re.test(st))?.[1] ?? null : null;
  const m = pr ? /(?:SHODA|MATCH|ÜBEREINSTIMMUNG)\s+(\d+)/.exec(pr) : null;
  const o = og ? ORIGIN_RE.find(([re]) => re.test(og))?.[1] ?? null : null;
  return { state: s, match: m ? Number(m[1]) : null, origin: o };
}

/** pravda zakázky: hodnoty ze všech PLATNĚ podepsaných zpráv deníku předání ve složce (null = předání ještě nebylo) */
export function truthOf(dir: string): Truth | null {
  const l = readLedger(dir);
  if (!l || l === "bad") return null;
  const msgs = l.entries.filter((e): e is LedgerMsg => e.k === "msg" && checkEntry(e) === "ok");
  if (!msgs.length) return null;
  const job = msgs[msgs.length - 1].job;
  const t: Truth = { states: new Set(), match: new Set(), origin: new Set() };
  for (const e of msgs.filter((x) => x.job === job)) {
    const v = truthOfMessage(e.text);
    if (v.state) t.states.add(v.state);
    if (v.match !== null) t.match.add(v.match);
    if (v.origin) t.origin.add(v.origin);
  }
  return t;
}

/** nepravdivá tvrzení textu proti pravdě zakázky (citace pro hlášku a blok) */
export function falseClaims(text: string, truth: Truth | null): string[] {
  const out: string[] = [];
  for (const c of claimsIn(text)) {
    const ok = !truth ? false : c.kind === "state" ? truth.states.has(c.value) : c.kind === "match" ? truth.match.has(c.value) : truth.origin.has(c.value);
    if (!ok) out.push(cut(c.text.replace(/\s+/g, " ").trim()));
  }
  return [...new Set(out)];
}
