/**
 * Vlna 25, stopa mat (A18, plán kap. 4b): lidské zadání základních příkazů – jedno místo pro všechny cesty textu
 * (konzole, CLI mncad, agentní API, řádek {"cmd": …}), protože všechny jdou přes `parseAgentText` (agent.ts).
 *
 * Co se tu sjednotí (jen jednoznačné zápisy, nic se tiše neuhádne):
 *   - rozkazovací tvary a obrácené pořadí: „rotuj“, „zrcadli“, „vysuň“, „kruhové pole 6“, „circular pattern 6“;
 *   - osa slovy: „kolem osy Z“, „around the Z axis“, „um die Achse X“ → osa Z / X;
 *   - jednotky úhlu: 90°, „90 °“, „90 deg“, „90 stupňů“ = 90; „1,5 rad“ / „1.5rad“ → stupně (dřív tiše 1,5°);
 *   - „rozteč 25 mm“ (mm samostatně), počet „4x“ / „4×“ / „4ks“, zaoblit „R2“, srazit „1x45°“;
 *   - úhel kruhového pole bez slova úhel: „pole kruhové 6 90°“ (číslo se znakem ° je úhel).
 * Překlep v klíčovém slově (např. „hlubka“, „kolm“, „roztc“) je CHYBA s radou (`typoHint`), nikdy tiše jiný výsledek.
 *
 * Čisté funkce bez jádra a prohlížeče (testy agent-human.test.ts).
 */
import { tr } from "./i18n";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const set = (...w: string[]) => new Set(w.map(fold));

/** rozkazovací a hovorové tvary hlav příkazů → kanonický název (doplní synonyma v agent.ts) */
export const HUMAN_HEADS: [string, ...string[]][] = [
  ["revolve", "rotuj", "orotuj", "zrotuj"],
  ["mirror", "zrcadli", "ozrcadli", "zrcadlo"],
  ["extrude", "vysuň", "vysun", "vytáhni", "vytahni"],
  ["fillet", "zaobli"],
  ["chamfer", "sraz", "zkos"],
  ["hole", "vyvrtej", "navrtej"],
  ["pattern", "opakuj", "namnož", "namnoz"],
];

const AXIS_KEYS = set("osa", "kolem", "axis", "around", "about", "achse", "um");
/** výplňová slova mezi klíčem osy a jejím názvem: „kolem osy Z“, „around the Z axis“, „um die Achse X“ */
const AXIS_FILL = set("osy", "osu", "ose", "osou", "osa", "the", "axis", "die", "der", "achse");
const DEG_UNITS = set("°", "deg", "degree", "degrees", "stupen", "stupně", "stupnu", "stupňů", "stupne");
const RAD_UNITS = set("rad", "radian", "radians", "radiánů", "radianu", "radiany");
const NUM = /^[+-]?(\d+[.,]?\d*|[.,]\d+)$/;
/** předmět za „vyvrtej / navrtej“: díru, díry, otvor (cs), hole(s) (en), Bohrung / Loch (de) */
const BODY_NOUNS = set("tělesa", "těleso", "bodies", "body", "körper");
const SPLIT_NEXT = set("xy", "xz", "yz", "podle", "dle", "by", "along", "nach", "půdorys", "nárys", "bokorys");
const HOLE_NOUNS = set("díru", "díry", "díra", "otvor", "otvory", "hole", "holes", "bohrung", "bohrungen", "loch", "löcher");
const toNum = (t: string) => parseFloat(t.replace(",", "."));
/** stupně z radiánů, zaokrouhleno na 1e-9 (aby 3.141592653589793 rad = 180 přesně) */
const radToDeg = (r: number) => String(Math.round(((r * 180) / Math.PI) * 1e9) / 1e9);

/**
 * Hlava řádku: „kruhové pole 6“ / „circular pattern 6“ / „lineární pole …“ → „pole kruhové 6“…; null = beze změny.
 * `canon` = kanonizace slova z agent.ts.
 */
export function swapPatternHead(tokens: string[], canon: (t: string) => string): string[] | null {
  if (tokens.length < 2) return null;
  const a = canon(tokens[0]);
  if ((a === "circular" || a === "linear") && canon(tokens[1]) === "pattern") return [tokens[1], tokens[0], ...tokens.slice(2)];
  return null;
}

/**
 * Tokeny za hlavou příkazu → tokeny v kanonickém zápisu (viz hlavička souboru). `cmd` = kanonická hlava.
 * Vrací nové pole; vstup nemění.
 */
export function humanTokens(cmd: string, tokens: string[], canon: (t: string) => string): string[] {
  const out: string[] = [];
  const angleCmd = cmd === "pattern" || cmd === "revolve" || cmd === "chamfer" || cmd === "rotatebody";
  for (let i = 0; i < tokens.length; i++) {
    let t = tokens[i];
    const f = fold(t);
    const prev = out[out.length - 1];
    // osa slovy: výplň za klíčem osy vynechat („kolem osy Z“ → „kolem Z“); „Z axis“ za názvem osy také
    if (AXIS_FILL.has(f) && prev !== undefined && AXIS_KEYS.has(fold(prev)) && i + 1 < tokens.length) continue;
    if (AXIS_FILL.has(f) && prev !== undefined && /^[+-]?[xyz]$/i.test(prev) && out.length >= 2 && AXIS_KEYS.has(fold(out[out.length - 2]))) continue;
    if (f === "the" && prev !== undefined && AXIS_KEYS.has(fold(prev))) continue;
    // samostatná jednotka za číslem: mm, °, deg, stupňů → vynechat; rad → převést předchozí číslo na stupně
    // (jen když za jednotkou nenásleduje číslo – „pole kruhové 6 deg 90“ = klíč úhlu „deg“, ne jednotka počtu)
    const nextNum = NUM.test((tokens[i + 1] ?? "").replace(/(°|mm)$/i, ""));
    // vlna 25 kolo 8 (a18): i za průměrem / poloměrem „Ø20 mm“, „R2 mm“ (dřív ✗ neznámé slovo „mm“ jen u Ø)
    if (f === "mm" && prev !== undefined && NUM.test(prev.replace(/^[Øø⌀Rr]/, ""))) continue; // mm je jen jednotka, nikdy klíč
    // vlna 25 kolo 8 (a18): předmět za rozkazovacím tvarem „vyvrtej díru 8 …“ (dřív ✗ „díru“ – myslíte „dira“?)
    if (i === 0 && cmd === "hole" && HOLE_NOUNS.has(f)) continue;
    // „rozdělit tělesa [podle] YZ“ (zápis z nápovědy „rozdělit [tělesa] XY…“): dřív „tělesa podle YZ“ = název zdrojového tělesa
    // (✗ těleso „podle YZ“ v dílu není); jen když hned za tím je rovina nebo „podle“ – „rozdělit těleso 2 YZ“ zůstane volbou
    if (i === 0 && cmd === "splitbodies" && BODY_NOUNS.has(f) && SPLIT_NEXT.has(fold(tokens[1] ?? ""))) continue;
    if (i === 1 && cmd === "splitbodies" && (f === "podle" || f === "dle") && out.length === 0) continue;
    if (prev !== undefined && NUM.test(prev.replace(/°$/, "")) && !nextNum) {
      if (angleCmd && DEG_UNITS.has(f)) continue;
      // DE „90 Grad“ = 90° (jinde je „grad“ klíč úhlu – jen za číslem, když za ním číslo nenásleduje)
      if (angleCmd && f === "grad") continue;
      if (angleCmd && RAD_UNITS.has(f)) {
        out[out.length - 1] = radToDeg(toNum(prev));
        continue;
      }
    }
    // přípona mm u čísla („10,5mm“) – číslo v milimetrech
    if (/^[+-]?(\d+[.,]?\d*|[.,]\d+)mm$/i.test(t)) t = t.slice(0, -2);
    if (angleCmd) {
      // přípona jednotky: 1,5rad · 90deg · 90°
      const mr = /^([+-]?(?:\d+[.,]?\d*|[.,]\d+))(rad|deg)$/i.exec(t);
      if (mr) t = mr[2].toLowerCase() === "rad" ? radToDeg(toNum(mr[1])) : mr[1];
    }
    // počet „4x“ / „4×“ / „4ks“ (pole, kopie)
    const mc = /^(\d+)\s*(x|×|ks|stk|pcs)$/i.exec(t);
    if (mc && (cmd === "pattern" || cmd === "copybody")) t = mc[1];
    // zaoblení „R2“ / „r2,5“
    if (cmd === "fillet" && /^r(\d+[.,]?\d*|[.,]\d+)$/i.test(t)) t = t.slice(1);
    // sražení „1x45°“ / „1×45“: 45° = stejné odsazení; jiný úhel potřebuje referenční plochu
    if (cmd === "chamfer") {
      const mx = /^(\d+[.,]?\d*)\s*[x×]\s*(\d+[.,]?\d*)°?$/i.exec(t);
      if (mx) {
        if (Math.abs(toNum(mx[2]) - 45) > 1e-9) throw new Error(tr("srazit {0}: úhel jiný než 45° potřebuje referenční plochu – srazit {1} úhel {2} plocha F3 [hrany …]", t, mx[1], mx[2]));
        t = mx[1];
      }
    }
    // kruhové pole: číslo se znakem ° bez slova úhel = úhel („pole kruhové 6 90°“)
    if (cmd === "pattern" && /°$/.test(t) && NUM.test(t.slice(0, -1)) && !(prev !== undefined && canon(prev) === "angle")) {
      out.push("úhel", t);
      continue;
    }
    out.push(t);
  }
  return out;
}

/* ───────────── překlep v klíčovém slově ───────────── */

/** Damerauova–Levenštejnova vzdálenost (optimal string alignment) */
export function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[m][n];
}

/**
 * Nevyužité slovo, které je překlepem klíčového slova (`words` = slova voleb a příkazů z agent.ts) → nejbližší slovo;
 * jinak null. Mez: 1 záměna u slov 4–6 znaků, 2 u delších. Čísla a krátká slova se neposuzují.
 */
export function typoOf(word: string, words: Iterable<string>): string | null {
  const w = fold(word);
  if (w.length < 3 || /\d/.test(w)) return null;
  // totéž slovo se ve skriptu opakuje na stovkách řádků (vlna 27: vzdálený server má na požadavek 2 s výpočtu)
  if (!(words instanceof Set)) return nearest(w, words);
  let c = typoCache.get(words);
  if (!c || c.size !== words.size || c.hits.size > 2000) typoCache.set(words, (c = { size: words.size, hits: new Map() }));
  let hit = c.hits.get(w);
  if (hit === undefined) c.hits.set(w, (hit = nearest(w, words)));
  return hit;
}
const typoCache = new WeakMap<Set<string>, { size: number; hits: Map<string, string | null> }>();
/** množina písmen slova jako bitová maska */
const letterCache = new Map<string, number>();
function letters(s: string): number {
  let m = letterCache.get(s);
  if (m === undefined) {
    m = 0;
    for (let i = 0; i < s.length; i++) m |= 1 << s.charCodeAt(i) % 32;
    if (letterCache.size > 20_000) letterCache.clear();
    letterCache.set(s, m);
  }
  return m;
}
function nearest(w: string, words: Iterable<string>): string | null {
  const lim = w.length >= 7 ? 2 : 1;
  const minKey = w.length === 3 ? 4 : 3; // „úhl“ → „úhel“, „axs“ → „axis“; tříznaková slova jen proti delším klíčům
  let best: string | null = null;
  let bd = Infinity;
  const mw = letters(w);
  for (const k of words) {
    if (k === w || Math.abs(k.length - w.length) > lim || k.length < minKey) continue;
    // jedna úprava změní nejvýš dvě písmena množiny – většina klíčů odpadne bez výpočtu vzdálenosti
    let x = mw ^ letters(k);
    let n = 0;
    for (; x; x &= x - 1) n++;
    if (n > 2 * lim) continue;
    const dd = editDistance(w, k);
    if (dd <= lim && dd < bd) {
      bd = dd;
      best = k;
    }
  }
  return best;
}

/** chybová hláška překlepu s radou (parse.error) */
export const typoMessage = (word: string, hint: string, usage: string) => tr("neznámé slovo „{0}“ – myslíte „{1}“? Nic se neprovedlo, opravte řádek ({2})", word, hint, usage);
