/**
 * Vlna 25 kolo 6 (A21, stopa a21c): ZMĚNA ZADÁNÍ zapsaná slovy a souhra více zadání téže zakázky.
 *
 * 1) Změna slovy – „zvětšit z Ø40 na Ø42“, „změna na Ø42“, „Ø40 → Ø42“, „místo 40 bude 42“, „42 místo 40“,
 *    EN „change Ø40 to Ø42“, „from Ø40 to Ø42“, „42 instead of 40“, DE „von Ø40 auf Ø42 ändern“, „42 statt 40“:
 *    starý rozměr už NENÍ požadavek – v údajích zadání se nahradí novým (díra, roztečná kružnice, obálka, výška, hloubka,
 *    poloha, čísla rolí). Model se starým rozměrem je pak NESHODA, model s novým SHODA. „z ØA na ØB“ bez slovesa změny
 *    (přechod kužele „z Ø40 na Ø20“) změna není; šipka ano.
 * 2) Více zadání téže skupiny děr – opakované nebo doplňující zadání téže skupiny (stejný Ø / závit) je JEDEN požadavek:
 *    pozdější zadání přepisuje údaje, které uvádí (počet, polohy, roztečná kružnice, úhel, hloubka), ostatní zůstanou.
 *    Počty se přes zadání nesčítají. Výjimka: zadání výslovně přidává („další díra Ø8“, „additional“, „zusätzlich“) – sčítá se.
 *    V jednom zadání se díry téhož Ø sčítají (dvě věty = dvě díry). Čisté funkce bez jádra.
 */
import { isBackRef } from "../w25a21m/hole-ref";
import type { BriefHole, Tok, Tuple } from "./brief-facts";
import { targetOfSentence, type ChangeTarget } from "../w25a21d/change-target";
import { extraChanges } from "../w25a21g/brief-general";
import { samePlace } from "../w25a21j/brief-respot";

export type BriefChange = {
  from: number;
  to: number;
  /** změna průměru (Ø u některé hodnoty) – mění jen průměry */
  dia: boolean;
  /** kolo 7 (a21d, bod 4): změna bez Ø jen pro jeden druh rozměru (slovo věty nebo výklad nejednoznačné změny) */
  target?: Exclude<ChangeTarget, "dia">;
  /** kolo 7 (a21d): u rozměrů tělesa jen člen tohoto pořadí („40 × 40 × 10“, místo 40 bude 42 – který ze dvou) */
  vi?: number;
};

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/ø/g, "Ø");
const num = (s: string) => Math.abs(Number(s.replace(",", ".")));
const N = String.raw`([Ø⌀]\s*)?(?<![\d.,])(\d+(?:[.,]\d+)?)(?![\d])`;
/** sloveso / slovo změny ve větě (bez něj „z ØA na ØB“ popisuje tvar – přechod, kužel); kolo 13 (a21j): i „Customer request: … from 12 to 15“ (požadavek / pokyn zákazníka) */
const VERB = /\b(?:zmen\w*|zvets\w*|zmens\w*|zvys\w*|sniz\w*|uprav\w*|nahrad\w*|nove|novy|nova|oprav\w*|prodlouz\w*|zkrat\w*|rozsir\w*|zuz\w*|prevrt\w*|pokyn\w*|pozadav\w*|request\w*|instruction\w*|anweisung\w*|wunsch\w*|revize|change\w*|increas\w*|enlarg\w*|reduc\w*|modif\w*|revis\w*|updat\w*|widen\w*|replac\w*|anderung\w*|ander\w*|geander\w*|vergross\w*|verklein\w*|erhoh\w*|ersetz\w*|aufbohr\w*)\b/;
const sentences = (t: string) => t.split(/(?<=[.;!?])\s+|\n+/);

/** změny zapsané slovy v jednom textu zadání */
export function briefChanges(text: string): BriefChange[] {
  const out: BriefChange[] = [];
  let tgt: ChangeTarget | null = null;
  const push = (fd: string | undefined, fv: string, td: string | undefined, tv: string) => {
    const from = num(fv);
    const to = num(tv);
    if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return;
    const dia = !!(fd || td) || tgt === "dia";
    out.push({ from, to, dia, ...(!dia && tgt ? { target: tgt as Exclude<ChangeTarget, "dia"> } : {}) });
  };
  for (const raw of sentences(text.replace(/−/g, "-"))) {
    const s = fold(raw);
    tgt = targetOfSentence(raw);
    const verb = VERB.test(s);
    // šipka: „Ø40 → Ø42“, „40 -> 42“ (sama o sobě je změna)
    for (const m of s.matchAll(new RegExp(String.raw`${N}\s*(?:→|->|=>|⇒)\s*${N}`, "gu"))) push(m[1], m[2], m[3], m[4]);
    // „z Ø40 na Ø42“ / „from Ø40 to Ø42“ / „von Ø40 auf Ø42“ – jen se slovesem změny
    if (verb) for (const m of s.matchAll(new RegExp(String.raw`(?<![\p{L}])(?:z|ze|from|von)\s+${N}\s*(?:mm\s+)?(?:na|to|auf)\s+${N}`, "gu"))) push(m[1], m[2], m[3], m[4]);
    // „místo 40 bude 42“ / „instead of 40 use 42“ / „statt 40 neu 42“
    for (const m of s.matchAll(new RegExp(String.raw`(?<![\p{L}])(?:misto|namisto|instead\s+of|statt|anstatt|anstelle\s+von)\s+${N}\s*(?:mm\s*)?,?\s*(?:bude|je|ma\s+byt|nove|nově|dat|use|make\s+it|now|is|jetzt|neu|nun|wird|ist)?\s*${N}`, "gu"))) push(m[1], m[2], m[3], m[4]);
    // „Ø42 místo Ø40“ / „42 instead of 40“ / „42 statt 40“ – nová hodnota první
    for (const m of s.matchAll(new RegExp(String.raw`${N}\s*(?:mm\s*)?(?:misto|namisto|instead\s+of|statt|anstatt|anstelle\s+von)\s+${N}`, "gu"))) push(m[3], m[4], m[1], m[2]);
    // kolo 10 (a21g): „změnit díru Ø8 na Ø10“, „change hole Ø8 to Ø10“, „Bohrung Ø8 auf Ø10 ändern“
    for (const e of extraChanges(raw)) push(e.fd, e.fv, e.td, e.tv);
  }
  // duplicitní zápis téže změny
  return [...new Map(out.map((c) => [`${c.from}|${c.to}|${c.dia}|${c.target ?? ""}`, c])).values()];
}

const eq = (a: number, b: number) => Math.abs(a - b) <= 0.011;

/** nahradí starý rozměr novým v údajích zadání (změny v pořadí zápisu; řetěz 40 → 42 → 44 platí až do konce) */
export function applyChanges(changes: readonly BriefChange[], x: { holes: BriefHole[]; toks: Tok[]; tuples: Tuple[]; totalHeight?: number }): { totalHeight?: number } {
  let totalHeight = x.totalHeight;
  for (const c of changes) {
    // kolo 7 (a21d, bod 4): změna bez Ø s určeným druhem mění jen ten druh rozměru
    const k = (want: "dia" | "len" | "depth" | "pos") => (c.dia ? want === "dia" : !c.target || c.target === want);
    for (const h of x.holes) {
      if (k("dia") && !h.thread && eq(h.d, c.from)) {
        h.d = c.to;
        delete h.alt;
      }
      if (k("dia") && h.pcr !== undefined && eq(2 * h.pcr, c.from)) h.pcr = c.to / 2;
      if (c.dia) continue;
      if (k("depth") && h.depth !== undefined && eq(h.depth, c.from)) h.depth = c.to;
      if (k("pos")) h.pos = h.pos.map(([a, b]) => [eq(a, c.from) ? c.to : a, eq(b, c.from) ? c.to : b]);
      if (k("pos") && h.sym) h.sym = { ...h.sym, pitch: h.sym.pitch.map((p) => (eq(p, c.from) ? c.to : p)) };
    }
    for (const t of x.tuples) t.vals.forEach((v, i) => {
      if (v.dia ? k("dia") : k("len") && (c.vi === undefined || c.vi === i)) if (eq(v.v, c.from)) v.v = c.to;
    });
    if (k("len") && !c.dia && totalHeight !== undefined && eq(totalHeight, c.from)) totalHeight = c.to;
    for (const t of x.toks) {
      if (t.role === "count") continue;
      const okRole = c.dia ? t.role === "dia" : !c.target ? true : c.target === "pos" ? t.role === "pos" : t.role === "len";
      if (okRole && eq(t.v, c.from)) t.v = c.to;
      else if ((c.dia || !c.target) && t.role === "rad" && eq(2 * t.v, c.from)) t.v = c.to / 2;
    }
  }
  return totalHeight !== undefined ? { totalHeight } : {};
}

/** klíč skupiny děr: týž Ø (u závitu týž závit) */
const same = (a: BriefHole, b: BriefHole) => eq(a.d, b.d) && a.thread === b.thread;

/** díry JEDNOHO zadání téhož Ø se sčítají (dvě věty = dvě díry); kolo 7 (a21d, N3): věta změny („otvor zvětšit z Ø20 na Ø22“)
 *  odkazuje na díru uvedenou jinde v témže zadání – nepřibývá, jen přepíše údaje, které uvádí */
export function sumWithin(hs: readonly BriefHole[]): BriefHole[] {
  const out: BriefHole[] = [];
  for (const h of hs) {
    const o = out.find((x) => same(x, h));
    if (!o) {
      out.push({ ...h, pos: [...h.pos] });
      continue;
    }
    if (isBackRef(o, h)) {
      o.text += `; ${h.text}`; // kolo 15 (a21m): druhá zmínka téže díry („Die Bohrung Ø10 wird gerieben“) není další díra
      continue;
    }
    if (h.chgRef || o.chgRef) {
      const [base, upd] = o.chgRef && !h.chgRef ? [{ ...h, pos: [...h.pos] }, o] : [o, h];
      const merged = mergeAcross([base], [{ ...upd, chgRef: false }], "");
      const m = merged[0];
      delete m.chgRef;
      out[out.indexOf(o)] = m;
      continue;
    }
    o.n = o.n !== null && h.n !== null ? o.n + h.n : null;
    o.pos.push(...h.pos);
    o.text += `; ${h.text}`;
    if (o.pcr === undefined && h.pcr !== undefined) o.pcr = h.pcr;
    if (o.ang === undefined && h.ang !== undefined) o.ang = h.ang;
    if (!o.sym && h.sym) o.sym = h.sym;
    o.center ||= h.center;
  }
  return out;
}

/** zadání výslovně přidává díry („další díra Ø8“, „přidat“, „additional“, „zusätzlich“) – pak se počty sčítají */
const ADD_W = /\b(?:dals\w*|navic|pridat|pridej\w*|pridan\w*|doplnit\s+dir\w*|additional|another|extra|further|zusatzlich\w*|weitere\w*)\b/;

/** díry pozdějšího zadání proti dřívějším: táž skupina = jeden požadavek (pozdější přepisuje, co uvádí); jiná skupina přibude */
export function mergeAcross(acc: readonly BriefHole[], later: readonly BriefHole[], laterText: string): BriefHole[] {
  const add = ADD_W.test(fold(laterText));
  const out = acc.map((h) => ({ ...h, pos: [...h.pos] }));
  for (const h of later) {
    const o = out.find((x) => same(x, h));
    if (!o) {
      // kolo 13 (a21j): pozdější zadání má díru jiného Ø PŘESNĚ v poloze dřívější díry = táž díra přepsaná (w25a21j/brief-respot.ts)
      const at = add ? -1 : samePlace(out, h);
      if (at >= 0) out.splice(at, 1, { ...h, pos: [...h.pos], text: `${out[at].text}; ${h.text}` });
      else out.push({ ...h, pos: [...h.pos] });
      continue;
    }
    if (add) {
      o.n = o.n !== null && h.n !== null ? o.n + h.n : null;
      o.pos.push(...h.pos);
    } else {
      // „otvor Ø10 …“ bez počtu (jednotné číslo) počet skupiny nemění; výslovný počet ano
      if (h.n !== null && !(h.nImplicit && o.n !== null)) o.n = h.n;
      if (h.pos.length) o.pos = [...h.pos];
      if (h.pcr !== undefined) o.pcr = h.pcr;
      if (h.ang !== undefined) o.ang = h.ang;
      if (h.sym) o.sym = h.sym;
      if (h.depth !== undefined) {
        o.depth = h.depth;
        o.through = false;
      } else if (h.through) {
        o.through = true;
        delete o.depth;
      }
    }
    o.text += `; ${h.text}`;
    o.center ||= h.center;
  }
  return out;
}
