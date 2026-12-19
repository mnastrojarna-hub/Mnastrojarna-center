/**
 * Vlna 25 kolo 11 (A21, stopa a21h – OBECNÁ POJISTKA proti falešné zelené z neznámé formulace).
 *
 * Kontrola A21 čte zadání vzory (rozměry „A × B × C“, díry, změny, revize…). Věta, kterou žádný vzor nepřečte, dřív tiše
 * přispěla jen do množiny „povolených“ čísel – „Revize: tloušťka 12.“ nebo „make it 12 thick instead“ tak skončily HOTOVO se
 * starým modelem. Teď platí: VĚTA ZADÁNÍ S ROZMĚREM (číslo délky / Ø / R), které kontrola nepřiřadila k žádnému údaji
 * (rozměr tělesa, díra, kapsa, celková výška, změna, posun, vypuštění) ani ho nevyřadila jako nepodstatné (kusy, termín,
 * cena, %, tolerance ±, Ra, měřítko 1:1, datum), NIKDY nedá HOTOVO → K POTVRZENÍ s výpisem nepřečtené věty (R23).
 *
 * Výjimka – popisná věta bez slova změny („náboj Ø60 nad talířem“): rozměr, který model skutečně má (čísla geometrických
 * příkazů deníku, obálka, změřené díry, kóty listu), je přečtený jako popis tvaru (dál ho hlídá „doplněno agentem“).
 * Věta se slovem změny / přání („raději“, „instead“, „lieber“, „revize“…) tuto výjimku nemá – její číslo musí přečíst vzor.
 * Čisté funkce bez jádra; volá je brief-guard.ts.
 */
import { briefFacts, briefTokens, fold } from "../w25a21/brief-facts";
import { briefChanges } from "../w25a21/brief-change";
import { briefNormalize } from "../w25a21d/brief-normalize";
import { setChanges } from "../w25a21f/brief-set";
import { moveChanges } from "../w25a21g/brief-general";
import { holeDrops } from "./brief-drop";
import type { BriefHole } from "../w25a21/brief-facts";

export type Unread = { text: string; nums: number[] };

const eq = (a: number, b: number) => Math.abs(a - b) <= 0.011;
/** konec věty – středník jen před slovem („20; 25“ je poloha, ne dvě věty) */
const SENT = /(?<=[.!?])\s+|;\s+(?=\p{L})|\n+/u;
/** slovo změny / přání – věta s ním nemá výjimku „model to číslo má“ */
const CUE = /(?<![\p{L}])(?:zmen\w*|zvets\w*|zmens\w*|zvys\w*|sniz\w*|uprav\w*|nahrad\w*|nov[aeyou]\w*|oprav\w*|prodlouz\w*|zkrat\w*|rozsir\w*|zuz\w*|prevrt\w*|pokyn\w*|revize|revid\w*|misto|namisto|radeji|radsi|chtel\w*|chce\w*|prani|vypust\w*|odstran\w*|zrus\w*|vynech\w*|bude|change\w*|increas\w*|enlarg\w*|reduc\w*|modif\w*|revis\w*|updat\w*|widen\w*|replac\w*|instead|rather|prefer\w*|wants?|wish\w*|make|omit\w*|remov\w*|delet\w*|extend\w*|shorten\w*|lengthen\w*|will|becomes?|anderung\w*|ander\w*|geander\w*|vergross\w*|verklein\w*|erhoh\w*|ersetz\w*|aufbohr\w*|statt\w*|anstatt|lieber|wunsch\w*|soll\w*|neue?\w*|verlanger\w*|verkurz\w*|entfall\w*|weglass\w*|entfern\w*|korrektur\w*|wird)(?![\p{L}])/u;
/** za číslem: jednotka, která není rozměrem dílu (kusy, čas, cena, %, hmotnost, tlak, tvrdost) */
const NOT_DIM_AFTER = /^\s*(?:ks|kus\w*|pcs|pieces?|stk|stuck\w*|dn[uiy]|den|days?|tag\w*|tyd\w*|tydn\w*|weeks?|woche\w*|mesic\w*|months?|monat\w*|hod\w*|hours?|h|stunde\w*|min\w*|kc|czk|eur|euro|€|usd|\$|%|°c|kg|g|t|let|rok\w*|years?|jahr\w*|bar|mpa|n|nm|hrc|hb|hv|stupn\w*\s+c)(?![\p{L}])|^\s*[%€$]|^\s*:\s*\d|^\.\s*\d{1,2}\.\s*\d{2,4}/u;
/** před číslem: tolerance, drsnost, měřítko, číslo dokladu / pozice / revize, cena, termín */
const NOT_DIM_BEFORE = /(?:±|\+\/-|\+-|tolerance\w*|toleranz\w*|tol\.|ra|rz|meritk\w*|scale|massstab|cislo|c\.|nr\.?|no\.?|#|pos\.?|pozic\w*|polozk\w*|item|revize|rev\.?|verze|version|cena|price|preis|termin\w*|deadline|liefer\w*|dodani|\d\s*:|(?<![\p{L}])m\d+(?:[.,]\d+)?\s*[×x*]\s*)\s*$/u;

/** geometrická tolerance („poloha děr 0,1 a 0,05“, „flatness 0.02“) – malé číslo za ní je tolerance, ne rozměr */
const GTOL = /(?<![\p{L}])(?:poloh\w*|position\w*|lage\w*|rovinnost\w*|flatness|ebenheit|kolmost\w*|perpendicular\w*|rechtwinklig\w*|rovnobeznost\w*|parallel\w*|hazeni|runout|rundlauf\w*|planlauf\w*|souosost\w*|concentric\w*|coaxial\w*|koaxial\w*|valcovitost\w*|cylindricity|zylinderform|kruhovitost\w*|roundness|rundheit|primost\w*|straightness|geradheit|symetri\w*|symmetr\w*)(?![\p{L}])[^;:]{0,40}$/u;

/** čísla údajů, které vzory zadání přečetly (díry, kapsy, výška, změny, posuny) */
function readValues(s: string): number[] {
  const f = briefFacts([s]);
  const out: number[] = [];
  const hole = (h: BriefHole) => {
    out.push(h.d, ...(h.alt ?? []), ...h.pos.flat());
    if (h.pcr !== undefined) out.push(h.pcr, 2 * h.pcr);
    for (const v of [h.depth, h.tdepth, h.ddepth, h.cb?.d, h.cb?.depth]) if (v !== undefined) out.push(v);
    if (h.edge) out.push(...h.edge.x.map((x) => x.v), ...h.edge.y.map((y) => y.v));
    if (h.sym) out.push(...h.sym.pitch);
    // lineární řada „3× po 10“ – rozteč = rozdíl sousedních poloh
    for (let i = 1; i < h.pos.length; i++) out.push(Math.abs(h.pos[i][0] - h.pos[i - 1][0]), Math.abs(h.pos[i][1] - h.pos[i - 1][1]));
  };
  [...f.holes, ...(f.removed ?? [])].forEach(hole);
  for (const t of f.tuples) out.push(...t.vals.map((v) => v.v));
  for (const p of f.pockets ?? []) out.push(p.a, p.b, ...(p.depth !== undefined ? [p.depth] : []));
  if (f.totalHeight !== undefined) out.push(f.totalHeight);
  for (const c of briefChanges(s)) out.push(c.from, c.to);
  for (const c of setChanges(s)) out.push(c.to, ...(c.rel !== undefined ? [Math.abs(c.rel)] : []));
  for (const m of moveChanges(s)) out.push(...m.to, ...(m.from ?? []), ...(m.dia !== undefined ? [m.dia] : []));
  for (const d of holeDrops(s)) if (d.d !== undefined) out.push(d.d);
  return out;
}

/** úseky věty, ze kterých vzor přečetl díru (Ø / R v nich patří díře – i nahrazený „Ø8 … nahradit Ø12“) */
function holeSpans(s: string): [number, number, boolean][] {
  const f = briefFacts([s]);
  const out: [number, number, boolean][] = [];
  // posun díry („move the hole to 30,25“) – věta posunu je přečtená celá
  for (const m of moveChanges(s)) {
    const i = s.indexOf(m.text);
    if (i >= 0) out.push([i, i + m.text.length, true]);
  }
  for (const h of [...f.holes, ...(f.removed ?? [])]) {
    for (const part of h.text.split(/[,;]\s+/)) {
      const i = s.indexOf(part.trim());
      if (part.trim() && i >= 0) out.push([i, i + part.trim().length, false]);
    }
  }
  return out;
}

/**
 * věty zadání s rozměrem, který kontrola nepřečetla; `realized` = rozměry, které model skutečně má (deník, obálka, díry,
 * kóty listu) – výjimka jen pro popisné věty bez slova změny
 */
export function unreadSentences(briefs: readonly string[], realized: readonly number[]): Unread[] {
  const out: Unread[] = [];
  const uniq = [...new Map(briefs.map((t) => [t.replace(/\s+/g, " ").trim(), t])).values()];
  const all = briefFacts(uniq);
  const known = [...all.holes.flatMap((h) => [h.d, ...(h.pcr !== undefined ? [2 * h.pcr, h.pcr] : [])]), ...all.tuples.flatMap((t) => t.vals.filter((v) => v.dia).map((v) => v.v))];
  for (const t of uniq) {
    const norm = briefNormalize(t).text;
    const ns = norm.split(SENT);
    const os = t.split(SENT);
    ns.forEach((s, i) => {
      const { toks, tuples } = briefTokens(s);
      const cands = toks.filter((k) => k.v > 0 && (k.role === "len" || k.role === "dia" || k.role === "rad") && !tuples.some((tp) => tp.at === k.at));
      if (!cands.length) return;
      const read = readValues(s);
      const spans = holeSpans(s);
      const fs = fold(s);
      const cue = CUE.test(fs);
      const left = cands.filter((k) => {
        if (read.some((v) => eq(v, k.v))) return false;
        if (spans.some(([a, b, all]) => (all || k.role !== "len") && k.at >= a && k.at < b)) return false;
        // Ø / R, který odkazuje na průměr známý ze zadání („tolerance H7 na Ø42“ po změně Ø40 → Ø42)
        if (k.role !== "len" && known.some((v) => eq(v, k.v))) return false;
        const m = /^[Ø⌀]?\s*[MR]?\d+(?:[.,]\d+)?/u.exec(s.slice(k.at));
        const end = k.at + (m ? m[0].length : 0);
        if (NOT_DIM_AFTER.test(fold(s.slice(end, end + 16))) || NOT_DIM_BEFORE.test(fold(s.slice(Math.max(0, k.at - 16), k.at)))) return false;
        if (k.v < 1 && GTOL.test(fold(s.slice(Math.max(0, k.at - 60), k.at)))) return false;
        // Ø / R, který model má (Ø tělesa „kolo Ø140“ hlídá kontrola obálky); číslo bez značky jen v popisné větě bez slova změny
        return !((k.role !== "len" || !cue) && realized.some((v) => eq(v, k.v)));
      });
      if (left.length) out.push({ text: (ns.length === os.length ? os[i] : s).trim(), nums: [...new Set(left.map((k) => k.v))] });
    });
  }
  return out;
}
