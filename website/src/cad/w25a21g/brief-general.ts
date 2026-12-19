/**
 * Vlna 25 kolo 10 (A21, stopa a21g – nálezy ověření kola 9, oddíl (2)): ZMĚNA ZADÁNÍ OBECNĚ, ne jen „tloušťka bude N“.
 *
 *  1) Výplňová slova mezi slovesem změny a hodnotou („šířka bude nakonec 55“, „will finally be“, „wird nun“) se před čtením
 *     vypustí – dřív se věta nečetla a model se starou šířkou prošel jako HOTOVO.
 *  2) „místo díry Ø8 bude Ø10“ / „instead of the hole Ø8 use Ø10“ / „statt der Bohrung Ø8 wird Ø10“: podstatné jméno mezi
 *     „místo“ a starou hodnotou se přesune před „místo“ („díry místo Ø8 bude Ø10“) – věta zůstane větou díry (polohy) a
 *     změna z → na se přečte jako dosud (brief-change.ts).
 *  3) „změnit díru Ø8 na Ø10“ / „change hole Ø8 to Ø10“ / „Bohrung Ø8 auf Ø10 ändern“ – změna z → na i se slovem mezi
 *     slovesem a starou hodnotou (`extraChanges`, volá brief-change.ts).
 *  4) POSUN DÍRY: „díru posunout na 30; 25“, „move the hole to 30; 25“, „Bohrung auf 30; 25 verschieben“, „díra bude
 *     v 30; 25“, „posun z 20; 25 na 30; 25“ – nahradí polohu díry, ke které se vztahuje (stará poloha, Ø ve větě, nebo
 *     jediná díra s jedinou polohou). Když díru nejde určit jednoznačně, změna se neztratí: otázka R23 (K POTVRZENÍ).
 * Čisté funkce bez jádra.
 */
import type { BriefHole, Tuple } from "../w25a21/brief-facts";
import { tr } from "../i18n";
import { relMove } from "../w25a21i/brief-relmove";
import { coordParts, impliedMove } from "../w25a21j/brief-coord";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/ø/g, "Ø");

/* ───────────── 1) a 2) úprava textu ───────────── */

/** slovesa budoucí / nové hodnoty (po složení diakritiky) */
const FUT = String.raw`bude|budou|ma\s+byt|maji\s+byt|will\s+be|shall\s+be|should\s+be|becomes?|is\s+now|wird|werden|soll(?:\s+sein)?|ist\s+jetzt`;
/** výplňová slova mezi slovesem a hodnotou */
const FILL = String.raw`nakonec|finalne|definitivne|nyni|ted|pak|potom|spise|radeji|nove|uz|jen|ale|finally|eventually|actually|now|instead|then|just|nun|jetzt|doch|letztlich|schliesslich|endgultig|stattdessen|dann|neu`;
const V = String.raw`[Ø⌀]?\s*\d`;
/** slovo bez čísla (podstatné jméno, člen), které není sloveso nové hodnoty */
const W = String.raw`(?![Ø⌀]|(?:${FUT}|je|is|ist|use|make|dat|na|to|auf)(?![\p{L}]))[^\s\d;,.:]{1,16}`;
const KW = String.raw`misto|namisto|instead\s+of|statt|anstatt|anstelle\s+von`;
const NV = String.raw`[Ø⌀]?\s*\d+(?:[.,]\d+)?`;
type Rule = { re: RegExp; out: (g: string[]) => string };
const RULES: Rule[] = [
  // „bude nakonec 55“, „wird nun 55“ → „bude 55“
  { re: new RegExp(String.raw`(?<![\p{L}])(${FUT})((?:\s+(?:${FILL}))+)(?=\s*(?::|=)?\s*${V})`, "gdu"), out: (g) => g[1] },
  // „will finally be 55“ → „will be 55“
  { re: new RegExp(String.raw`(?<![\p{L}])(will|shall|should)((?:\s+(?:${FILL}))+)(\s+be)(?=\s*${V})`, "gdu"), out: (g) => g[1] + g[3] },
  // „místo díry Ø8 bude Ø10“ → „díry místo Ø8 bude Ø10“
  { re: new RegExp(String.raw`(?<![\p{L}])(${KW})((?:\s+${W}){1,3})(?=\s*${V})`, "gdu"), out: (g) => `${g[2].trim()} ${g[1]}` },
  // „instead of Ø8 hole use Ø10“ → „hole instead of Ø8 use Ø10“
  { re: new RegExp(String.raw`(?<![\p{L}])(${KW})(\s+${NV})((?:\s+${W}){1,2})(?=\s*,?\s*(?:(?:${FUT}|use|je|ist|neu|nove)\s+)?${V})`, "gdu"), out: (g) => `${g[3].trim()} ${g[1]}${g[2]}` },
  // „místo 10 bude tloušťka 12“ → „tloušťka místo 10 bude 12“
  { re: new RegExp(String.raw`(?<![\p{L}])(${KW})(\s+${NV})(\s*,?\s*(?:${FUT}|use|je|ist|neu|nove))((?:\s+${W}){1,2})(?=\s*${V})`, "gdu"), out: (g) => `${g[4].trim()} ${g[1]}${g[2]}${g[3]}` },
];

/**
 * vypustí výplňová slova za slovesem změny a přesune slova mezi „místo“ a hodnotou před „místo“. Hledá se ve složeném textu
 * (bez diakritiky, stejná délka jako originál), přepisuje se originál – diakritika a velká písmena zůstanou.
 */
export function changeNorm(text: string): string {
  let s = text;
  for (const r of RULES) {
    const f = [...s].map((c) => fold(c).slice(0, 1) || c).join("");
    if (f.length !== s.length) return s; // neobvyklé znaky – raději nic neměnit
    const hits = [...f.matchAll(r.re)];
    for (const m of hits.reverse()) {
      const ix = (m as RegExpMatchArray & { indices: [number, number][] }).indices;
      const g = ix.map((p) => (p ? s.slice(p[0], p[1]) : ""));
      s = s.slice(0, ix[0][0]) + r.out(g) + s.slice(ix[0][1]);
    }
  }
  return s;
}

/* ───────────── 3) změna se slovem mezi slovesem a starou hodnotou ───────────── */

const CH_VERB = String.raw`zmen\w*|zvets\w*|zmens\w*|uprav\w*|nahrad\w*|oprav\w*|prevrt\w*|change\w*|increas\w*|enlarg\w*|reduc\w*|modif\w*|replac\w*|ander\w*|vergross\w*|verklein\w*|ersetz\w*|aufbohr\w*`;
const NUM = String.raw`([Ø⌀]\s*)?(?<![\d.,])(\d+(?:[.,]\d+)?)(?![\d]|\s*;)`;
const WORD = String.raw`(?:\s+(?![Ø⌀])[^\s\d;,.:]{1,16}){0,3}`;
/** „změnit díru Ø8 na Ø10“, „change hole Ø8 to Ø10“, „díru Ø8 změnit na Ø10“, „Bohrung Ø8 auf Ø10 ändern“ */
const EXTRA_RES = [
  new RegExp(String.raw`(?<![\p{L}])(?:${CH_VERB})${WORD}\s+${NUM}\s*(?:mm\s+)?(?:na|to|auf|in)\s+${NUM}`, "gu"),
  new RegExp(String.raw`${NUM}${WORD}\s+(?:${CH_VERB})\s+(?:na|to|auf)\s+${NUM}`, "gu"),
  new RegExp(String.raw`${NUM}\s+(?:auf|to|na)\s+${NUM}\s+(?:${CH_VERB})`, "gu"),
];

/** dvojice (stará, nová) hodnota zapsané se slovem mezi slovesem a hodnotou; jen ve větě se slovesem změny */
export function extraChanges(sentence: string): { fd?: string; fv: string; td?: string; tv: string }[] {
  const s = fold(sentence);
  if (!new RegExp(String.raw`(?<![\p{L}])(?:${CH_VERB})`, "u").test(s)) return [];
  if (MOVE_VERB.test(s)) return []; // posun díry je změna polohy (moveChanges)
  const out: { fd?: string; fv: string; td?: string; tv: string }[] = [];
  for (const re of EXTRA_RES) for (const m of s.matchAll(re)) {
    // obě hodnoty stejného druhu (Ø k Ø, číslo k číslu) – jinak to není změna téhož rozměru
    if (!!m[1] !== !!m[3]) continue;
    out.push({ fd: m[1], fv: m[2], td: m[3], tv: m[4] });
  }
  return out;
}

/* ───────────── 4) posun díry ───────────── */

export type MoveChange = { text: string; to: [number, number]; from?: [number, number]; dia?: number; /** kolo 12 (a21i): relativní posun o [dx, dy]; null = směr nejasný (otázka R23) */ by?: [number, number] | null };

const MOVE_VERB = /(?<![\p{L}])(?:posun\w*|presun\w*|premist\w*|move\w*|shift\w*|relocat\w*|verschieb\w*|versetz\w*|verleg\w*)/u;
const HOLE_N = /(?<![\p{L}])(?:dira|diry|diru|dire|dirou|otvor\w*|vrt\w*|holes?|bores?|bohrung\w*|loch\w*)(?![\p{L}])/u;
const CHANGE_W = /(?<![\p{L}])(?:zmen\w*|oprav\w*|uprav\w*|pokyn\w*|change\w*|correct\w*|updat\w*|revis\w*|ander\w*|korrektur\w*)/u;
const P = String.raw`(-?\d+(?:[.,]\d+)?)\s*;\s*(-?\d+(?:[.,]\d+)?)`;
const PE = String.raw`(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)`; // EN „to 30,25“ (desetinná tečka)
const num = (s: string) => Number(s.replace(",", "."));

/** věta posunu díry (pro brief-facts: taková věta nezakládá novou díru) */
export function isMoveClause(ftext: string): boolean {
  const s = fold(ftext);
  if (!HOLE_N.test(s) && !/(?<![\p{L}])(?:poloh\w*|position|lage)(?![\p{L}])/u.test(s)) return false;
  if (MOVE_VERB.test(s)) return new RegExp(P).test(s) || new RegExp(String.raw`\bto\s+${PE}`).test(s) || relMove(s) !== null; // kolo 12 (a21i): „o 10 mm doprava“
  // „Změna: díra bude v 30; 25“, „Änderung: Bohrung wird bei 30; 25“, „change: the hole will be at 30; 25“
  return CHANGE_W.test(s) && new RegExp(String.raw`(?:${FUT})\s+(?:v|ve|na|at|to|bei|auf|an)\s+${P}`, "u").test(s);
}

/** posuny děr v jednom textu zadání (v pořadí zápisu) */
export function moveChanges(text: string): MoveChange[] {
  const out: MoveChange[] = [];
  for (const raw of text.split(/(?<=[.!?])\s+|\n+/)) {
    for (const part0 of raw.split(/;\s+(?=\p{L})/u)) for (const [part, many] of coordParts(part0).map((p, _i, a) => [p, a.length > 1] as const)) { // kolo 13 (a21j): dvě změny v jedné větě
      const s = fold(part);
      if (!isMoveClause(s) && !(many && impliedMove(s))) continue;
      const dm = /[Ø⌀]\s*(\d+(?:[.,]\d+)?)/u.exec(s);
      // kolo 12 (a21i): relativní posun „o 10 mm doprava“ (bez nové polohy x; y) – w25a21i/brief-relmove.ts
      const rm = new RegExp(P).test(s) || new RegExp(String.raw`\bto\s+${PE}`).test(s) ? null : relMove(s);
      if (rm) {
        out.push({ text: part.trim(), to: [0, 0], by: rm.by, ...(dm ? { dia: num(dm[1]) } : {}) });
        continue;
      }
      const fromTo = new RegExp(String.raw`(?:z|ze|from|von)\s+${P}\s+(?:na|do|to|auf|nach)\s+${P}`, "u").exec(s);
      if (fromTo) {
        out.push({ text: part.trim(), from: [num(fromTo[1]), num(fromTo[2])], to: [num(fromTo[3]), num(fromTo[4])], ...(dm ? { dia: num(dm[1]) } : {}) });
        continue;
      }
      const ps = [...s.matchAll(new RegExp(P, "gu"))];
      const pe = ps.length ? null : new RegExp(String.raw`\bto\s+${PE}`).exec(s);
      const p = ps.length ? ps[ps.length - 1] : pe;
      if (!p) continue;
      out.push({ text: part.trim(), to: [num(p[1]), num(p[2])], ...(dm ? { dia: num(dm[1]) } : {}) });
    }
  }
  return out;
}

const eq = (a: number, b: number) => Math.abs(a - b) <= 0.011;
const eqP = (a: [number, number], b: [number, number]) => eq(a[0], b[0]) && eq(a[1], b[1]);

/** použije posuny na díry zadání; vrátí otázky (R23) k posunům, u kterých díru nejde určit */
export function applyMoves(moves: readonly MoveChange[], holes: BriefHole[]): string[] {
  const q: string[] = [];
  for (const mv of moves) {
    const cand = holes.filter((h) => mv.dia === undefined || eq(h.d, mv.dia));
    // kolo 12 (a21i): relativní posun – jediná skupina děr se známými polohami se posune celá; jinak otázka (níže)
    if (mv.by !== undefined) {
      const by = mv.by;
      if (by && cand.length === 1 && cand[0].pos.length && cand[0].pcr === undefined) {
        cand[0].pos = cand[0].pos.map(([a, b]) => [Math.round((a + by[0]) * 1e4) / 1e4, Math.round((b + by[1]) * 1e4) / 1e4] as [number, number]);
        delete cand[0].sym;
        delete cand[0].edge;
        continue;
      }
      if (!by) {
        for (const h of cand) h.pos = [];
        q.push(tr("posun díry „{0}“ – zadání neuvádí jednoznačný směr posunu (doprava / doleva / nahoru / dolů, ±X / ±Y); potvrď ho u uživatele (R23)", mv.text));
        continue;
      }
    } else if (mv.from) {
      const h = cand.find((x) => x.pos.some((p) => eqP(p, mv.from!)));
      if (h) {
        h.pos = h.pos.map((p) => (eqP(p, mv.from!) ? [...mv.to] as [number, number] : p));
        delete h.sym;
        continue;
      }
    } else {
      const one = cand.filter((x) => x.pos.length === 1 && x.pcr === undefined && (x.n === null || x.n === 1));
      if (one.length === 1 && cand.length === 1) {
        one[0].pos = [[...mv.to] as [number, number]];
        delete one[0].sym;
        delete one[0].edge;
        continue;
      }
      // díra bez polohy v zadání (jen „díra Ø8“) – posun je její poloha
      const nopos = cand.filter((x) => !x.pos.length && x.pcr === undefined && !x.sym && (x.n === null || x.n === 1));
      if (nopos.length === 1 && cand.length === 1) {
        nopos[0].pos = [[...mv.to] as [number, number]];
        nopos[0].n = 1;
        delete nopos[0].nImplicit;
        delete nopos[0].edge;
        continue;
      }
    }
    // nejasné: polohy dotčených děr už nejsou jisté (stará ani nová se nevynucuje) – K POTVRZENÍ s otázkou, ne NESHODA
    for (const h of cand) {
      h.pos = [];
      delete h.sym;
      delete h.edge;
    }
    q.push(tr("posun díry „{0}“ – MNCAD nepozná, které díry zadání se týká; potvrď ho u uživatele (R23)", mv.text));
  }
  return q;
}

/* ───────────── 5) přepsání rozměrů tělesa pozdějším zadáním (V9-7, brief-diff.ts) ───────────── */

const pat = (t: Tuple) => t.vals.map((v) => (v.dia ? "Ø" : "-")).join("");
/** tuple `b` přepisuje `a`: stejný počet a druh členů, liší se právě jeden člen (ostatní stejné) */
export function overrides(a: Tuple, b: Tuple): boolean {
  if (a.vals.length !== b.vals.length || pat(a) !== pat(b)) return false;
  const diff = a.vals.filter((v, i) => !eq(v.v, b.vals[i].v)).length;
  return diff === 1;
}

/** rozměry tělesa pozdějšího zadání: tytéž rozměry s jedním změněným členem nahradí dřívější (jinak přibudou) */
export function overrideTuples(prev: readonly Tuple[], next: readonly Tuple[]): Tuple[] {
  // jen proti dřívějším zadáním – dva rozměry v témže zadání (deska a příložka) se nepřepisují
  const out = [...prev];
  const extra: Tuple[] = [];
  for (const t of next) {
    const i = prev.findIndex((p) => overrides(p, t));
    if (i >= 0) out[i] = t;
    else extra.push(t);
  }
  return [...out, ...extra];
}

