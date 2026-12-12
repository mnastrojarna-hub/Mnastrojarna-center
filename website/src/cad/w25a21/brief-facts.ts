/**
 * Vlna 25 kolo 5 (A21): zadání uživatele jako SOUBOR ÚDAJŮ – číslo s rolí (průměr, poloměr, délka, poloha, počet, úhel,
 * závit), rozměry „A × B × C“, díry (průměr, počet, polohy, roztečná kružnice, úhel, hloubka / skrz) a druhy prvků, které
 * zadání zná (kapsa, drážka, zaoblení, sražení…). Čisté funkce bez jádra.
 *
 * Čtení čísel (bod 4 zadání kola 5):
 *  - souřadnice v závorce „(120,12)“ / „(20,0) (120,0)“ = dva body; uvnitř závorky se středníkem „(−4; 44, 0; 44)“ je
 *    středník oddělovač souřadnic a čárka s mezerou oddělovač bodů (desetinná čárka zůstává: „(1,5; 2)“),
 *  - dvojice „20; 20“ / „105,926; 21,070“ = poloha (desetinná čárka v cs),
 *  - „80 × 50 × 10“, „Ø120 × 12“ = rozměry tělesa (×, x, *), „4× Ø10“ / „2x M8“ = počet,
 *  - rozsah „r 25–60“ = dvě čísla téže role, „r 45, 70, 95 a 117“ = výčet poloměrů,
 *  - Ø / ⌀ / „průměr“ = průměr, M8 = závit, R5 / „r 108“ / „poloměr“ = poloměr, „11,25°“ = úhel,
 *  - H7, F3, a4, 3D, ISO 2768-mK, ČSN 11 523, materiál… nejsou rozměry.
 */

export type Role = "dia" | "rad" | "len" | "pos" | "count" | "angle" | "thread";
export type Tok = { v: number; role: Role; at: number };
/** rozměry tělesa „A × B (× C)“ – `dia` = člen s Ø */
export type Tuple = { vals: { v: number; dia: boolean }[]; at: number; text: string };
/** díra ze zadání */
export type BriefHole = {
  text: string;
  /** průměr (u závitu jmenovitý průměr) */
  d: number;
  thread?: string;
  /** integrace kola 5: další přípustný průměr – „otvor Ø20 skrz (změna na Ø22)“: d = 22, alt = [20] (zadání připouští obojí) */
  alt?: number[];
  /** počet (null = zadání ho neuvádí) */
  n: number | null;
  /** polohy [a, b] v rovině kolmé na osu díry */
  pos: [number, number][];
  /** poloměr roztečné kružnice */
  pcr?: number;
  /** úhel (první) díry na roztečné kružnici [°] */
  ang?: number;
  center: boolean;
  through: boolean;
  depth?: number;
  /** kolo 6 (a21c): „rozteč 80 × 40 souměrně ke středu“ – polohy odvozené ze středu obálky (brief-layout.ts) */
  sym?: BriefSym;
  /** kolo 6 (a21c): počet 1 jen z jednotného čísla („otvor Ø10“), ne výslovně – pozdější zadání jím počet skupiny nemění */
  nImplicit?: boolean;
};
export type BriefKind = "pocket" | "fillet" | "chamfer" | "shell" | "thread";
export type BriefFacts = {
  toks: Tok[];
  tuples: Tuple[];
  holes: BriefHole[];
  /** druhy prvků, které zadání zmiňuje */
  kinds: Set<BriefKind>;
  /** „celková výška N“ */
  totalHeight?: number;
};

import { applyChanges, briefChanges, mergeAcross, sumWithin } from "./brief-change";
import { CENTER_W, symCount, symOf, type BriefSym } from "./brief-layout";

export const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const NUM = String.raw`-?\d+(?:[.,]\d+)?`;
export const numOf = (s: string) => Math.abs(Number(s.replace(/\s/g, "").replace(",", ".")));
/** podstatná jména počtu: „4 díry“, „16 otvorů“, „36 zubů“, „16 lopatek“ (po složení diakritiky) */
const COUNT_NOUN = String.raw`(?:diry|dira|der|otvor\w*|zub\w*|lopat\w*|draz\w*|rez\w*|kus\w*|ks|holes?|teeth|tooth|blades?|slots?|pcs|bohrung\w*|zahn\w*|zahne|schaufel\w*|nuten|stuck)\b`;

/** prázdné místo stejné délky (indexy textu se zachovají) */
const blank = (s: string, a: number, b: number) => s.slice(0, a) + " ".repeat(b - a) + s.slice(b);

/** odstraní označení norem a materiálu (nejsou rozměry) – se zachováním délky textu */
function stripNorms(t: string): string {
  const res = [/\b(?:ISO|ČSN|CSN|DIN|EN|W\.?\s?Nr\.?)\s*\d[\d\s.-]*[\p{L}-]*/giu, /(?:materiál|material|werkstoff|ocel|steel|stahl)\b[^.;\n]*/giu, /\bRa\s*\d+(?:[.,]\d+)?/gu, /\b\d+\s*D\b/gu];
  for (const re of res) t = t.replace(re, (m) => " ".repeat(m.length));
  return t;
}

/** čísla zadání s rolí (bod 4) */
export function briefTokens(text: string): { toks: Tok[]; tuples: Tuple[] } {
  let s = stripNorms(text.replace(/−/g, "-"));
  const f = fold(s);
  const toks: Tok[] = [];
  const tuples: Tuple[] = [];
  const add = (v: number, role: Role, at: number) => {
    if (Number.isFinite(v)) toks.push({ v, role, at });
  };
  // 1) souřadnice v závorce: jen čísla a oddělovače
  for (const m of [...s.matchAll(/\(([\s\d.,;:+-]+)\)/g)]) {
    const inner = m[1];
    if (!/\d/.test(inner)) continue;
    const parts = inner.includes(";") ? inner.split(/;|,\s+/) : inner.split(/[,\s]+/);
    for (const p of parts) if (p.trim() && /\d/.test(p)) add(numOf(p.trim()), "pos", m.index!);
    s = blank(s, m.index!, m.index! + m[0].length);
  }
  // 2) počet „4× Ø10“, „2x M8“, „16× Ø8“ (× hned za číslem, vpravo Ø / M / slovo)
  for (const m of [...s.matchAll(new RegExp(String.raw`(?<![\p{L}\d.,Ø⌀])(\d+)\s*[×x*]\s*(?=[Ø⌀]|M\d|\p{L})`, "gu"))]) {
    add(Number(m[1]), "count", m.index!);
    s = blank(s, m.index!, m.index! + m[0].length);
  }
  // 3) rozměry tělesa „80 × 50 × 10“, „Ø120 × 12“ (člen s ° je úhel sražení „2×45°“)
  const MEM = String.raw`([Ø⌀]\s*)?(\d+(?:[.,]\d+)?)(\s*°)?`;
  for (const m of [...s.matchAll(new RegExp(String.raw`(?<![\p{L}\d.,])${MEM}\s*[×x*]\s*${MEM}(?:\s*[×x*]\s*${MEM})?`, "gu"))]) {
    const mem = [[m[1], m[2], m[3]], [m[4], m[5], m[6]], [m[7], m[8], m[9]]].filter((x) => x[1] !== undefined);
    const vals: Tuple["vals"] = [];
    for (const [dia, n, deg] of mem) {
      const v = numOf(n!);
      if (deg) add(v, "angle", m.index!);
      else {
        add(v, dia ? "dia" : "len", m.index!);
        vals.push({ v, dia: !!dia });
      }
    }
    if (vals.length >= 2) tuples.push({ vals, at: m.index!, text: m[0].trim() });
    s = blank(s, m.index!, m.index! + m[0].length);
  }
  // 4) polohy „20; 20“, „105,926; 21,070“ (ne „hloubka 3; 2 díry“ – za druhým číslem počet)
  for (const m of [...s.matchAll(new RegExp(String.raw`(?<![\p{L}\d.,])(${NUM})\s*;\s*(${NUM})(?!\d|[.,]\d)(?!\s*(?:[×x*]|${COUNT_NOUN}))`, "gu"))]) {
    if (new RegExp(String.raw`^\s*${COUNT_NOUN}`, "u").test(fold(s.slice(m.index! + m[0].length)))) continue;
    add(numOf(m[1]), "pos", m.index!);
    add(numOf(m[2]), "pos", m.index!);
    s = blank(s, m.index!, m.index! + m[0].length);
  }
  // 5) ostatní čísla s rolí podle značky a slova před / za číslem
  const re = new RegExp(String.raw`(?<![\p{L}\d.,])(?:([Ø⌀])\s*|([MR])(?=\d))?(${NUM})(\s*°)?(?![\d])(?!(?!mm)\p{L})`, "gu");
  let prev: Tok | null = null;
  let prevEnd = -1;
  for (const m of s.matchAll(re)) {
    const at = m.index!;
    const v = numOf(m[3]);
    const before = f.slice(Math.max(0, at - 24), at);
    const after = fold(s.slice(at + m[0].length, at + m[0].length + 16));
    let role: Role = "len";
    if (m[1]) role = "dia";
    else if (m[2] === "M") role = "thread";
    else if (m[2] === "R") role = "rad";
    else if (m[4]) role = "angle";
    else if (new RegExp(String.raw`^\s*${COUNT_NOUN}`, "u").test(after)) role = "count";
    else if (/(?:^|[^\p{L}])r\s*$/u.test(before) || /(?:polomer\w*|radius)\s*$/u.test(before)) role = "rad";
    else if (/(?:prumer\w*|diameter|durchmesser)\s*$/u.test(before)) role = "dia";
    else if (prev && prevEnd >= 0 && /^\s*(?:,|\/|a|and|und|–|-|az|bis|to)\s*$/u.test(f.slice(prevEnd, at)) && (prev.role === "rad" || prev.role === "dia" || prev.role === "len")) role = prev.role; // výčet / rozsah „r 45, 70, 95 a 117“, „r 25–60“
    const t: Tok = { v, role, at };
    add(v, role, at);
    prev = t;
    prevEnd = at + m[0].length;
  }
  toks.sort((a, b) => a.at - b.at);
  return { toks, tuples };
}

/* ───────────────────────── díry a druhy prvků ───────────────────────── */

const HOLE_W = /\b(?:dira|diry|der|otvor\w*|vrt\w*|skrz|pruchoz\w*|zahloub\w*|holes?|bores?|through|drill\w*|counterbor\w*|countersink\w*|bohrung\w*|loch|locher|durchgehend\w*|senkung\w*)\b|\d\s*[×x]\s*[Øø⌀]|[Øø⌀]\s*\d+(?:[.,]\d+)?\s*h\d/;
/** věta, která navazuje na předchozí (díra Ø8, hloubka 10; …, první pod úhlem 11,25°) */
const CONT_W = /^(?:prvni\w*|first|erste\w*|poloha|polohy|uhel|pod|hloubk\w*|hl\.?|depth|deep|tief\w*|skrz|pruchoz\w*|through|durch\w*|rovnomern\w*|evenly|equally|gleichmass\w*|na|on|auf|v|at|bei|tolerance\w*|h\d|roztec\w*|soumern\w*|symetri\w*|symmetri\w*|pitch|spacing|uprostred\w*)\b/;
/** integrace kola 5: lineární řada „3× po 10 ve směru X“ / „3x at 10 in X direction“ / „3x im Abstand 10 in X-Richtung“ */
const LIN_RE = String.raw`(\d+)\s*[×x*]\s*(?:po|s\s+roztec\w*|roztec\w*|at|every|pitch|spacing|im\s+abstand(?:\s+von)?|je|alle)\s*(\d+(?:[.,]\d+)?)`;
const LIN_W = new RegExp(String.raw`^${LIN_RE}`, "u");
const KIND_W: [BriefKind, RegExp][] = [
  ["pocket", /\b(?:kaps\w*|drazk\w*|vyrez\w*|vybran\w*|zub\w*|hirth|ozuben\w*|osazen\w*|zapich\w*|lopat\w*|pocket\w*|slots?|groove\w*|cutouts?|recess\w*|teeth|tooth|step|tasche\w*|nut|nuten|zahn\w*|zahne|ausschnitt\w*|absatz\w*)\b/],
  ["fillet", /\b(?:zaobl\w*|radius\w*|radiu|fillet\w*|rounded|rounding|rundung\w*|verrund\w*)\b/],
  ["chamfer", /\b(?:zkosen\w*|srazen\w*|faz\w*|chamfer\w*|fase\w*|bevel\w*)\b|[×x]\s*45\s*°/],
  ["shell", /\b(?:skorep\w*|tloustk\w* sten\w*|shell\w*|wall thickness|wandstark\w*|schale\w*)\b/],
  ["thread", /\b(?:zavit\w*|thread\w*|gewinde\w*)\b|(?<![\p{L}])m\d/u],
];

/** věty zadání: tečka / středník + slovo, čárka + slovo; věta bez slova díry a bez Ø / M patří k předchozí („…, první pod úhlem 11,25°“) */
function clauses(text: string): { text: string; at: number }[] {
  const out: { text: string; at: number }[] = [];
  let at = 0;
  // konec věty: tečka; dvojtečka / středník / čárka před slovem; středník před počtem kusů („hloubka 3; 2 díry“)
  // integrace kola 5: i čárka před počtem kusů („kolo Ø140, 8 děr“, „otvor Ø20 skrz, 6 děr Ø6 …“) – jinak se Ø jiné části
  // (kola, středového otvoru) přiřadí k počtu / roztečné kružnici následující skupiny děr
  for (const m of text.matchAll(new RegExp(String.raw`\.\s+|[:;,]\s+(?=\p{L})|[;,]\s+(?=\d+\s*(?:[×x]|\p{L}))`, "gu"))) {
    if (/^[;,]/.test(m[0]) && /^\d+\s*\p{L}/u.test(text.slice(m.index! + m[0].length)) && !new RegExp(String.raw`^\d+\s+${COUNT_NOUN}`, "u").test(fold(text.slice(m.index! + m[0].length)))) continue;
    out.push({ text: text.slice(at, m.index!), at });
    at = m.index! + m[0].length;
  }
  out.push({ text: text.slice(at), at });
  const merged: { text: string; at: number }[] = [];
  for (const c of out) {
    const fc = fold(c.text.trim());
    const own = HOLE_W.test(fc) || /[Ø⌀]|(?<!\p{L})M\d/u.test(c.text);
    if (!own && merged.length && (CONT_W.test(fc) || LIN_W.test(fc))) merged[merged.length - 1].text += `, ${c.text}`;
    else merged.push({ ...c });
  }
  return merged;
}

/** díry zadání z vět se slovem díry (díra, otvor, skrz, hole, Bohrung…) a s průměrem / závitem */
function briefHoles(text: string, countOnly?: number[]): BriefHole[] {
  const out: BriefHole[] = [];
  for (const c of clauses(text.replace(/−/g, "-"))) {
    const t = c.text;
    const ft = fold(t).replace(/ø/g, "Ø");
    if (!HOLE_W.test(ft)) continue;
    // roztečná kružnice „na roztečné kružnici Ø90“ / „na r 108“
    const pcdM = /(?:roztecn\w*(?:\s+kruznic\w*)?|roztec\w*|pcd|pitch\s+circle|bolt\s+circle|teilkreis\w*|lochkreis\w*)\s*(?:o\s+|of\s+|von\s+)?[Ø⌀]?\s*(\d+(?:[.,]\d+)?)/u.exec(ft);
    const rM = /(?:\b(?:na|on|auf|at)\s+)(?:r|polomer\w*|radius)\s*(\d+(?:[.,]\d+)?)/u.exec(ft);
    // kolo 6 (a21c): „rozteč 80 × 40 souměrně ke středu“ je lineární rozteč, ne roztečná kružnice
    const sym = symOf(ft);
    const pcr = sym ? undefined : pcdM ? numOf(pcdM[1]) / 2 : rM ? numOf(rM[1]) : undefined;
    // průměr díry: první Ø, který není roztečná kružnice; závit M8
    const pcdDia = !sym && pcdM && pcdM[0].includes("Ø") ? pcdM.index + pcdM[0].lastIndexOf("Ø") : -1;
    // integrace kola 5: „otvor Ø20 skrz (změna na Ø22)“ – platí cílová hodnota změny
    const chgM = /(?:zmen\w*\s+na|zmenen\w*\s+na|changed?\s+to|anderung\s+auf|geandert\s+auf|→|->)\s*([Ø⌀])\s*(\d+(?:[.,]\d+)?)/u.exec(ft);
    const chgAt = chgM ? chgM.index + chgM[0].lastIndexOf(chgM[1]) : -1;
    const dias = [...ft.matchAll(/[Ø⌀]\s*(\d+(?:[.,]\d+)?)/g)].map((m) => ({ v: numOf(m[1]), at: m.index! })).filter((x) => x.at !== pcdDia && x.at !== chgAt);
    const kw = HOLE_W.exec(ft);
    const kAt = kw ? kw.index : 0;
    const dia = dias.find((x) => x.at >= kAt) ?? [...dias].reverse().find((x) => x.at < kAt);
    const th = /(?<!\p{L})M(\d+(?:[.,]\d+)?)(?:\s*[×x]\s*(\d+(?:[.,]\d+)?))?/u.exec(t);
    if (!dia && !th) {
      // integrace kola 5: „…, 8 děr“ bez průměru – nový počet pro jedinou skupinu děr (briefFacts)
      const cOnly = new RegExp(String.raw`(?<![\d.,])(\d+)\s*(?:[×x*]\s*|\s+)(?=${COUNT_NOUN})`, "u").exec(ft);
      if (cOnly) countOnly?.push(Number(cOnly[1]));
      continue;
    }
    const d = th && (!dia || th.index < dia.at) ? numOf(th[1]) : chgM && dia ? numOf(chgM[2]) : dia!.v;
    const pos: [number, number][] = [];
    for (const m of t.matchAll(new RegExp(String.raw`(?<![\p{L}\d.,])(${NUM})\s*;\s*(${NUM})(?!\d|[.,]\d)(?!\s*(?:[×x*]|${COUNT_NOUN}))`, "gu"))) pos.push([Number(m[1].replace(",", ".")), Number(m[2].replace(",", "."))]);
    for (const m of t.matchAll(/\((-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\)/g)) pos.push([Number(m[1]), Number(m[2])]);
    const cnt = new RegExp(String.raw`(?<![\d.,])(\d+)\s*(?:[×x*]\s*(?=[Ø⌀m]\s*\d|${COUNT_NOUN})|\s+(?=${COUNT_NOUN}))`, "u").exec(ft); // „6× díra Ø10“ = 6 kusů (integrace kola 5)
    const single = /\b(?:dira|otvor|hole|bore|bohrung|loch)\b/.test(ft);
    // lineární řada: počet kusů, a se směrem X / Y a jednou polohou i polohy dalších kusů (u = X, v = Y)
    const lin = new RegExp(LIN_RE, "u").exec(ft);
    if (lin && pos.length === 1) {
      const dir = /(?:smer\w*|direction|richtung)\s*([xy])\b|\b([xy])[- ]?(?:direction|richtung)\b/u.exec(ft.slice(lin.index));
      const ax = dir ? (dir[1] ?? dir[2]) : null;
      const step = numOf(lin[2]);
      const [u0, v0] = pos[0];
      pos.length = 0;
      if (ax) for (let k = 0; k < Number(lin[1]); k++) pos.push(ax === "x" ? [u0 + k * step, v0] : [u0, v0 + k * step]);
    }
    const n = cnt ? Number(cnt[1]) : lin ? Number(lin[1]) : pos.length ? pos.length : sym ? symCount(sym) : single ? 1 : null;
    const angM = /(-?\d+(?:[.,]\d+)?)\s*°/.exec(t);
    const depthM = /(?:hloubk\w*|hl\.|depth|deep|tief\w*)\s*(\d+(?:[.,]\d+)?)/u.exec(ft);
    out.push({
      text: t.trim(),
      d,
      ...(th && (!dia || th.index < dia.at) ? { thread: `M${th[1]}${th[2] ? `x${th[2]}` : ""}` } : {}),
      // kolo 6 (a21c): „(změna na Ø22)“ = změna zadání – starý Ø už není požadavek (dřív alt: připouštělo obojí)
      n,
      ...(!cnt && !lin && !pos.length && !sym && single ? { nImplicit: true } : {}),
      ...(sym && !pos.length ? { sym } : {}),
      pos: pcr !== undefined && pos.length ? [] : pos,
      ...(pcr !== undefined ? { pcr } : {}),
      ...(angM ? { ang: numOf(angM[1]) } : pcr !== undefined && pos.length ? { ang: (Math.atan2(pos[0][1], pos[0][0]) * 180) / Math.PI } : {}),
      center: /\b(?:stredov\w*|v ose|central\w*|centre|center|centred|centered|zentral\w*|mittig\w*)\b/.test(ft) || CENTER_W.test(ft),
      through: /\b(?:skrz|pruchoz\w*|through|thru|durch|durchgehend\w*)\b/.test(ft),
      ...(depthM ? { depth: numOf(depthM[1]) } : {}),
    });
  }
  return out;
}

/**
 * údaje zadání (více řádků `zadání`): čísla a druhy prvků se sčítají; kolo 6 (a21c): díry téže skupiny přes zadání = jeden
 * požadavek (pozdější přepisuje), změna slovy („z Ø40 na Ø42“) nahradí starý rozměr novým (brief-change.ts)
 */
export function briefFacts(texts: readonly string[]): BriefFacts {
  const toks: Tok[] = [];
  const tuples: Tuple[] = [];
  let holes: BriefHole[] = [];
  const kinds = new Set<BriefKind>();
  let totalHeight: number | undefined;
  // stejné zadání zapsané znovu (opakovaný běh téže zakázky) je tentýž požadavek, ne další díra / další obálka
  const uniq = [...new Map(texts.map((t) => [t.replace(/\s+/g, " ").trim(), t])).values()];
  const changes = uniq.flatMap(briefChanges);
  for (const t of uniq) {
    const r = briefTokens(t);
    toks.push(...r.toks);
    tuples.push(...r.tuples);
    const cOnly: number[] = [];
    const own = briefHoles(t, cOnly);
    applyChanges(changes, { holes: own, toks: [], tuples: [] });
    holes = mergeAcross(holes, sumWithin(own), t);
    // „Změna zákazníka: kolo Ø140, 8 děr“ – počet bez průměru mění jedinou skupinu děr s počtem (pole); víc skupin = nejasné, nemění se nic
    const groups = holes.filter((h) => h.n !== null && h.n > 1);
    if (cOnly.length === 1 && groups.length === 1) groups[0].n = cOnly[0];
    const ft = fold(t);
    for (const [k, re] of KIND_W) if (re.test(ft)) kinds.add(k);
    const h = /(?:celkov\w*\s+vysk\w*(?:\s+dilu)?|total\s+height|overall\s+height|gesamthohe)\s*(?:je\s+|=\s*|of\s+|von\s+)?(\d+(?:[.,]\d+)?)/u.exec(ft);
    if (h) totalHeight = numOf(h[1]);
  }
  const ch = applyChanges(changes, { holes: [], toks, tuples, ...(totalHeight !== undefined ? { totalHeight } : {}) });
  totalHeight = ch.totalHeight;
  // tatáž obálka zapsaná ve více zadáních (i po změně) je jeden údaj
  const tup = [...new Map(tuples.map((x) => [x.vals.map((v) => `${v.dia ? "Ø" : ""}${v.v}`).join("×"), x])).values()];
  return { toks, tuples: tup, holes, kinds, ...(totalHeight !== undefined ? { totalHeight } : {}) };
}

/** jen čísla (rozměry) zadání – počty kusů nejsou rozměry */
export const briefNumbers = (text: string): number[] => briefTokens(text).toks.filter((t) => t.role !== "count").map((t) => t.v);
