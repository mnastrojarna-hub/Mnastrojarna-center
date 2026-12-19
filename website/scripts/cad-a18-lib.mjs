/**
 * Vlna 25, stopa a18 (A18, plán kap. 4b): společná data a pomůcky matice „příkaz × cesta“ (text cs/en/de, GUI, API, CLI, MCP).
 *
 * Jeden zdroj pro všechny cesty – vitest (src/cad/w25a18/a18-parity.test.ts), CLI a MCP (scripts/cad-a18-api.mjs),
 * prohlížeč (e2e/cad-w25-a18.e2e.cjs) i skladatele matice (scripts/cad-a18-matrix.mjs):
 *   - SCENARIOS: modelovací příkaz, výchozí stav (setup), kanonický řádek cs + en + de, lidské varianty (jiné pořadí,
 *     jednotky, čárka/tečka, bez diakritiky, synonyma) a překlepy, které musí skončit ✗ s radou (nikdy tiše jiný model);
 *   - scriptFor(): stejný skript pro každou cestu (setup + řádek + `měřit těleso` + `stav`);
 *   - parseMetrics(): z textu protokolu (CLI --full, odpověď MCP, log window.mncad.run, záznamy runScript) objem, obálka,
 *     počet ploch / hran / těles a strom prvků (typy v pořadí) – porovnává se výsledek, ne jen to, že nepřišla chyba.
 * Jen syntetická geometrie, žádná zákaznická data, žádná síť.
 */
import { SCENARIOS_B } from "./cad-a18-lib-b.mjs";

/** @typedef {{ kind: string, line: string, lang?: "cs"|"en"|"de" }} Variant */
/** @typedef {{ id: string, title: string, heads: string[], setup: string, cmd: { cs: string, en: string, de: string }, human: Variant[], typo: Variant[], gui: string }} Scenario */

/** @type {Scenario[]} */
export const SCENARIOS = [
  {
    id: "kvadr", title: "kvádr", heads: ["kvádr"], setup: "",
    cmd: { cs: "kvádr 40 30 10 v 5 0 0", en: "box 40 30 10 at 5 0 0", de: "quader 40 30 10 bei 5 0 0" },
    human: [
      { kind: "jednotky mm", line: "kvádr 40mm 30mm 10mm v 5 0 0" },
      { kind: "bez diakritiky", line: "kvadr 40 30 10 v 5 0 0" },
      { kind: "desetinná čárka", line: "kvádr 40,0 30,0 10,0 v 5,0 0 0" },
      { kind: "desetinná tečka", line: "kvádr 40.0 30.0 10.0 v 5.0 0 0" },
      { kind: "velká písmena", line: "KVÁDR 40 30 10 V 5 0 0" },
    ],
    typo: [{ kind: "překlep slova", line: "kvádrr 40 30 10 v 5 0 0" }, { kind: "překlep volby", line: "kvádr 40 30 10 vv 5 0 0" }],
    gui: "Tvorba › Kvádr: Rozměry X/Y/Z, Přesně… Poloha, OK",
  },
  {
    id: "valec", title: "válec", heads: ["válec"], setup: "",
    cmd: { cs: "válec 20 30 v 10 10 0", en: "cylinder 20 30 at 10 10 0", de: "zylinder 20 30 bei 10 10 0" },
    human: [
      { kind: "Ø a jednotky", line: "válec Ø20 30mm v 10 10 0" },
      { kind: "bez diakritiky", line: "valec 20 30 v 10 10 0" },
    ],
    typo: [{ kind: "překlep slova", line: "válc 20 30 v 10 10 0" }, { kind: "nejasné pořadí (poloha napřed: 5 čísel za „v“)", line: "válec v 10 10 0 20 30" }],
    gui: "Tvorba › Válec: Průměr, Výška, Přesně… Poloha podstavy, OK",
  },
  {
    id: "koule", title: "koule", heads: ["koule"], setup: "",
    cmd: { cs: "koule 20 v 0 0 10", en: "sphere 20 at 0 0 10", de: "kugel 20 bei 0 0 10" },
    human: [{ kind: "Ø a jednotky", line: "koule Ø20 mm v 0 0 10" }],
    typo: [{ kind: "překlep slova", line: "koulle 20 v 0 0 10" }],
    gui: "Tvorba › Koule: Průměr, Přesně… Střed, OK",
  },
  {
    id: "kuzel", title: "kužel", heads: ["kužel"], setup: "",
    cmd: { cs: "kužel 30 10 20", en: "cone 30 10 20", de: "kegel 30 10 20" },
    human: [{ kind: "bez diakritiky", line: "kuzel 30 10 20" }, { kind: "jednotky mm", line: "kužel 30mm 10mm 20mm" }],
    typo: [{ kind: "překlep slova", line: "kužle 30 10 20" }],
    gui: "Tvorba › Kužel: Ø dole, Ø nahoře, Výška, OK",
  },
  {
    id: "trubka", title: "trubka", heads: ["trubka"], setup: "",
    cmd: { cs: "trubka 30 20 40", en: "tube 30 20 40", de: "rohr 30 20 40" },
    human: [{ kind: "jednotky mm", line: "trubka 30 mm 20 mm 40 mm" }],
    typo: [{ kind: "překlep slova", line: "trubak 30 20 40" }],
    gui: "Tvorba › Trubka: Ø vnější, Ø vnitřní, Délka, OK",
  },
  {
    id: "skica-vysunout", title: "skica + vysunout", heads: ["skica", "obdélník", "vysunout", "vysuň"], setup: "",
    cmd: { cs: "skica XY: obdélník 40 20\nvysunout 12,5", en: "sketch XY: rect 40 20\nextrude 12.5", de: "skizze XY: rechteck 40 20\nextrudieren 12,5" },
    human: [
      { kind: "rozkazovací tvar + jednotka", line: "skica XY: obdélník 40 20\nvysuň 12,5 mm" },
      { kind: "bez diakritiky + tečka", line: "skica XY: obdelnik 40 20\nvysunout 12.5" },
      { kind: "výška slovem", line: "skica XY: obdélník 40 20\nvysunout výška 12,5" },
    ],
    typo: [{ kind: "překlep příkazu", line: "skica XY: obdélník 40 20\nvysunoout 12,5" }, { kind: "překlep entity", line: "skica XY: obdélnk 40 20\nvysunout 12,5" }],
    gui: "Tvorba › Skica › Rovina XY, nástroj Obdélník (R), roh klávesnicí −20;−10, pak šířka × výška 40;20, Dokončit skicu, Vysunout: Vzdálenost 12,5, OK",
  },
  {
    id: "odebrat", title: "vysunout odebrat", heads: ["vysunout"], setup: "kvádr 40 30 10\nskica XY odsazení 10: kružnice 10 v 20 15",
    cmd: { cs: "vysunout 4 odebrat obráceně", en: "extrude 4 cut reverse", de: "extrudieren 4 ausschneiden umkehren" },
    human: [
      { kind: "jiné pořadí voleb", line: "vysunout 4 obráceně odebrat" },
      { kind: "bez diakritiky", line: "vysunout 4 odebrat obracene" },
      { kind: "jednotka mm", line: "vysunout 4mm odebrat obráceně" },
    ],
    typo: [{ kind: "překlep volby", line: "vysunout 4 odebrta obráceně" }],
    gui: "Tvorba › Vysunout: Vzdálenost 4, Opačný směr, Operace Odebrat, OK",
  },
  {
    id: "rotovat", title: "rotovat", heads: ["rotovat", "rotuj"], setup: "skica XZ: obdélník 10 30 roh 5 0",
    cmd: { cs: "rotovat 270 osa Z", en: "revolve 270 axis Z", de: "rotieren 270 achse Z" },
    human: [
      { kind: "rozkazovací tvar, °, „kolem osy“", line: "rotuj 270° kolem osy Z" },
      { kind: "radiány", line: "rotovat 4,71238898038469 rad osa Z" },
      { kind: "jiné pořadí", line: "rotovat osa Z 270" },
    ],
    typo: [{ kind: "překlep osy", line: "rotovat 270 osa Q" }, { kind: "překlep slova", line: "rotovta 270 osa Z" }],
    gui: "Tvorba › Rotovat: Úhel 270,0 (čárka) + Tab, Osa rotace globální, Z klikem, OK",
  },
  {
    id: "dira", title: "díra", heads: ["díra"], setup: "kvádr 40 30 10",
    cmd: { cs: "díra 8 hloubka 6 v 20 15", en: "hole 8 depth 6 at 20 15", de: "bohrung 8 tiefe 6 bei 20 15" },
    human: [
      { kind: "jiné pořadí + Ø + mm", line: "díra Ø8 v 20 15 hloubka 6 mm" },
      { kind: "bez diakritiky + čárka", line: "dira 8 hloubka 6,0 v 20,0 15,0" },
      { kind: "poloha i se Z", line: "díra 8 hloubka 6 v 20 15 10" },
      { kind: "rozkazovací tvar", line: "vyvrtej díru 8 hloubka 6 v 20 15" },
    ],
    typo: [{ kind: "překlep volby", line: "díra 8 hlubka 6 v 20 15" }],
    gui: "Tvorba › Díra: Průměr 8, Ukončení Vzdálenost 6, Přesně… Bod na povrchu 20 15 10, OK",
  },
  {
    id: "zaoblit", title: "zaoblit", heads: ["zaoblit", "zaobli"], setup: "kvádr 40 30 10",
    cmd: { cs: "zaoblit 2 hrany vše", en: "fillet 2 edges all", de: "verrunden 2 kanten alle" },
    human: [
      { kind: "R a rozkazovací tvar", line: "zaobli R2 hrany vše" },
      { kind: "bez diakritiky + čárka", line: "zaoblit 2,0 hrany vse" },
      { kind: "poloměr slovem", line: "zaoblit hrany vše poloměr 2" },
    ],
    typo: [{ kind: "překlep pravidla hran", line: "zaoblit 2 hrany všecko" }],
    gui: "Tvorba › Zaoblit: Poloměr 2, Hrany Všechny, OK",
  },
  {
    id: "srazit", title: "srazit (zkosit)", heads: ["srazit", "sraz"], setup: "kvádr 40 30 10",
    cmd: { cs: "srazit 1,5 hrany vše", en: "chamfer 1.5 edges all", de: "fase 1,5 kanten alle" },
    human: [
      { kind: "1,5x45°", line: "srazit 1,5x45° hrany vše" },
      { kind: "zkosit = srazit", line: "zkosit 1,5 hrany vše" },
      { kind: "rozkazovací tvar + tečka", line: "sraz 1.5 hrany vše" },
    ],
    typo: [{ kind: "překlep pravidla hran", line: "srazit 1,5 hrany vsse" }],
    gui: "Tvorba › Srazit: Vzdálenost 1,5, Hrany Všechny, OK",
  },
  {
    id: "skorepina", title: "skořepina", heads: ["skořepina"], setup: "kvádr 40 30 20",
    cmd: { cs: "skořepina 2 otevřít horní", en: "shell 2 open top", de: "schale 2 öffnen oben" },
    human: [{ kind: "bez diakritiky + mm", line: "skorepina 2 mm otevrit horni" }, { kind: "pravidlo +Z", line: "skořepina 2 otevřít +Z" }],
    typo: [{ kind: "překlep slova", line: "skořepna 2 otevřít horní" }, { kind: "překlep pravidla ploch", line: "skořepina 2 otevřít hroní" }],
    gui: "Tvorba › Skořepina: Tloušťka 2, otevřené plochy pravidlem horní (Ze seznamu / pravidlem…), OK",
  },
  {
    id: "pole-linearni", title: "pole lineární", heads: ["pole"], setup: "válec 4 10",
    cmd: { cs: "pole 3 rozteč 12,5 směr X", en: "pattern 3 spacing 12.5 direction X", de: "muster 3 abstand 12,5 richtung X" },
    human: [
      { kind: "3x + mm, výchozí směr", line: "pole 3x rozteč 12,5 mm" },
      { kind: "jiné pořadí", line: "pole 3 směr X rozteč 12,5" },
      { kind: "bez diakritiky + tečka", line: "pole 3 roztec 12.5 smer X" },
    ],
    typo: [{ kind: "překlep volby", line: "pole 3 roztečč 12,5 směr X" }],
    gui: "Tvorba › Pole: Druh Lineární, Počet 3 + Tab, Rozteč 12,5 + Enter, OK",
  },
  {
    id: "pole-kruhove", title: "pole kruhové", heads: ["pole kruhové"], setup: "válec 4 10 v 20 0 0",
    cmd: { cs: "pole kruhové 4 úhel 180 osa Z", en: "pattern circular 4 angle 180 axis Z", de: "muster kreisförmig 4 winkel 180 achse Z" },
    human: [
      { kind: "obrácené pořadí slov, °, kolem osy", line: "kruhové pole 4 180° kolem osy Z" },
      { kind: "radiány", line: "pole kruhové 4 úhel 3,14159265358979 rad osa Z" },
      { kind: "jiné pořadí voleb", line: "pole kruhové 4 osa Z úhel 180" },
    ],
    typo: [{ kind: "překlep druhu", line: "pole kruhvé 4 úhel 180 osa Z" }],
    gui: "Tvorba › Pole (kruhové): Počet 4 + Tab, osa Z klikem, Celkový úhel 180,0 + Enter, OK",
  },
  {
    id: "pole-krivka", title: "pole po křivce", heads: ["pole"], setup: "válec 10 5\nskica XY: úsečka 0 0 40 0",
    cmd: { cs: 'pole po křivce "Skica 1" 3 pevně prvek "Válec 1"', en: 'pattern along curve "Skica 1" 3 fixed feature "Válec 1"', de: 'muster entlang kurve "Skica 1" 3 fest element "Válec 1"' },
    human: [{ kind: "bez diakritiky + „podle“", line: 'pole podle krivky "Skica 1" 3 pevne prvek "Válec 1"' }],
    typo: [{ kind: "překlep slova křivky", line: 'pole po křvice "Skica 1" 3 pevně prvek "Válec 1"' }],
    gui: "Tvorba › Pole: Druh Podle křivky, Skica křivky, Počet 3, Natočení kopií pevně, OK",
  },
  {
    id: "zrcadlit", title: "zrcadlit", heads: ["zrcadlit", "zrcadli"], setup: "kvádr 20 10 10 v 5 0 0",
    cmd: { cs: "zrcadlit YZ", en: "mirror YZ", de: "spiegeln YZ" },
    human: [{ kind: "rozkazovací tvar + „podle“", line: "zrcadli podle YZ" }, { kind: "odsazení 0", line: "zrcadlit YZ odsazení 0" }],
    typo: [{ kind: "neznámá rovina", line: "zrcadlit YX" }],
    gui: "Tvorba › Zrcadlit: Základní rovina YZ klikem, Poloha 0, OK",
  },
  {
    id: "otocit", title: "otočit těleso", heads: ["otočit"], setup: "kvádr 40 20 10",
    cmd: { cs: "otočit o 90 kolem X", en: "rotate by 90 about X", de: "verdrehen um 90 achse X" },
    human: [{ kind: "rozkazovací tvar, °, „kolem osy“", line: "otoč těleso o 90° kolem osy X" }, { kind: "radiány", line: "otočit o 1,5707963267949 rad kolem X" }],
    typo: [{ kind: "překlep osy", line: "otočit o 90 kolem W" }],
    gui: "Tvorba › Přesunout / otočit: Otočení 90 + Tab, Globální osa otočení X, OK",
  },
  {
    id: "posunout", title: "posunout těleso", heads: ["posunout"], setup: "kvádr 40 20 10",
    cmd: { cs: "posunout o 10 0 -5", en: "move by 10 0 -5", de: "verschieben um 10 0 -5" },
    human: [{ kind: "desetinná čárka", line: "posunout o 10,0 0 -5,0" }, { kind: "rozkazovací tvar", line: "posuň o 10 0 -5" }],
    typo: [{ kind: "chybějící složka", line: "posunout o 10 -5" }],
    gui: "Tvorba › Přesunout / otočit: Posunutí X 10, Z −5, OK",
  },
  {
    id: "kopie", title: "kopie tělesa", heads: ["kopie"], setup: "kvádr 20 10 10",
    cmd: { cs: "kopie posun 30 0 0", en: "copy offset 30 0 0", de: "kopieren versatz 30 0 0" },
    human: [{ kind: "jednotky mm", line: "kopie posun 30mm 0 0" }],
    typo: [{ kind: "překlep volby", line: "kopie posunn 30 0 0" }],
    gui: "Tvorba › Kopie tělesa: Posunutí kopie X 30, OK",
  },
  {
    id: "rozdelit", title: "rozdělit na tělesa", heads: ["rozdělit"], setup: "kvádr 40 20 10",
    cmd: { cs: "rozdělit YZ odsazení 15", en: "splitbodies YZ offset 15", de: "teilen YZ versatz 15" },
    human: [{ kind: "bez diakritiky + mm", line: "rozdelit YZ odsazení 15 mm" }, { kind: "„podle“ + „tělesa“", line: "rozdělit tělesa podle YZ odsazení 15" }],
    // kolo 9 (a18b, F1): „split“ = Rozříznout (vlastní scénář „rozriznout“) – jiný prvek než rozdělit na tělesa
    typo: [{ kind: "neznámá rovina", line: "rozdělit ZY odsazení 15" }, { kind: "„rozdělit“ bez roviny = ✗, ne tiše XY", line: "rozdělit odsazení 15 tělesa ZX" }],
    gui: "Tvorba › Rozdělit na tělesa: Základní rovina YZ, Poloha roviny 15, OK",
  },
  {
    id: "sablonovat", title: "šablonovat", heads: ["šablonovat"], setup: "skica XY: obdélník 20 20\nskica XY odsazení 20: obdélník 10 10",
    cmd: { cs: 'šablonovat "Skica 1" "Skica 2"', en: 'loft "Skica 1" "Skica 2"', de: 'ausformen "Skica 1" "Skica 2"' },
    human: [{ kind: "rozkazovací tvar + „skici“", line: 'sablonuj skici "Skica 1" "Skica 2"' }],
    typo: [{ kind: "neexistující skica", line: 'šablonovat "Skica 1" "Skica 9"' }],
    gui: "Tvorba › Šablonovat: Profily Skica 1, Skica 2, OK",
  },
  {
    id: "tazeni", title: "tažení", heads: ["tažení"], setup: "skica XY: kružnice 10\nskica XZ: úsečka 0 0 0 50",
    cmd: { cs: 'tažení "Skica 1" po "Skica 2"', en: 'sweep "Skica 1" along "Skica 2"', de: 'ziehen "Skica 1" entlang "Skica 2"' },
    human: [{ kind: "bez diakritiky", line: 'tazeni "Skica 1" po "Skica 2"' }],
    typo: [{ kind: "neexistující dráha", line: 'tažení "Skica 1" po "Skica 7"' }],
    gui: "Tvorba › Tažení: Profil Skica 1, Dráha Skica 2, OK",
  },
];
// kolo 9 (a18b): další scénáře (modelovací hlavy bez scénáře v kole 8, prvky karty Tvorba bez receptu GUI)
SCENARIOS.push(...SCENARIOS_B);

/** skript jedné cesty: výchozí stav, zkoušený řádek, měření celého výsledku a stav (strom prvků) */
export const scriptFor = (s, line) => [s.setup, line, "měřit těleso", "stav"].filter(Boolean).join("\n");
/**
 * skript výchozího stavu pro překlep: setup + ty řádky zkoušeného zápisu, které jsou beze změny v kanonickém (víceřádkový
 * příkaz: správný řádek se provede, chybný ne) – model po překlepu musí mít přesně tento strom prvků
 */
export const setupScript = (s, line = "") => {
  const canon = new Set(s.cmd.cs.split("\n"));
  return [s.setup, ...String(line).split("\n").filter((l) => canon.has(l)), "stav"].filter(Boolean).join("\n");
};

const num = (t) => parseFloat(String(t).replace(/[\s  ]/g, "").replace(",", ".").replace("−", "-"));

/**
 * Metriky z textu protokolu: řádek `měřit těleso` („obálka … (X a…b, Y c…d, Z e…f) · objem N mm³ … · ploch F · hran E
 * · vrcholů V [· těles S]“) a `stav` („Prvky:“ s `[typ, id …]`). Chyby = řádky začínající ✗.
 * @param {string} text
 */
export function parseMetrics(text) {
  const t = String(text ?? "");
  const m = /obálka [^(]*\(X (-?[\d,.\s]+)…(-?[\d,.\s]+), Y (-?[\d,.\s]+)…(-?[\d,.\s]+), Z (-?[\d,.\s]+)…(-?[\d,.\s]+)\) · objem ([\d,.\s  ]+|–) mm³[^\n]*? · ploch (\d+) · hran (\d+) · vrcholů (\d+)( · těles (\d+))?/.exec(t);
  const kv = /(?:^|\n)[^\n]*\bmeasure\b[^\n]*\bsolids=(\d+)/.exec(t);
  const out = { V: NaN, bbox: null, faces: NaN, edges: NaN, solids: NaN, tree: [], errors: [] };
  if (m) {
    out.bbox = [m[1], m[2], m[3], m[4], m[5], m[6]].map(num);
    out.V = m[7] === "–" ? 0 : num(m[7]);
    out.faces = Number(m[8]);
    out.edges = Number(m[9]);
    out.solids = kv ? Number(kv[1]) : m[12] ? Number(m[12]) : out.V > 0 ? 1 : 0;
  }
  const pr = t.lastIndexOf("Prvky:");
  if (pr >= 0) {
    for (const l of t.slice(pr).split("\n").slice(1)) {
      const f = /^\s*\d+\.\s.*?\[([A-Za-z][\w.]*), id /.exec(l);
      if (f) out.tree.push(f[1]);
      else if (l.trim() && !/^\s/.test(l)) break;
    }
  }
  out.errors = t.split("\n").filter((l) => /^\s*✗/.test(l)).map((l) => l.trim());
  const dt = datumOf(t);
  if (dt) out.datum = dt;
  return out;
}

/**
 * pomocná geometrie (kolo 9, a18b): `měřit` vypíše u osy / bodu / souřadného systému řádek `measure datum=axis origin=…
 * dir=… len=…` – poslední takový řádek se porovná doslova (bez tělesa by jinak matice viděla jen typ ve stromu)
 */
export function datumOf(text) {
  const all = String(text ?? "").split("\n");
  // CLI: `= measure datum=…`; MCP (úsporný protokol) vkládá název dílu: `= L3 measure "Díl" datum=…`
  const ls = all.filter((l) => /\bmeasure (?:"[^"]*" )?datum=/.test(l));
  if (ls.length) return ls.at(-1).replace(/^.*?\bmeasure (?:"[^"]*" )?(datum=)/, "$1").trim();
  // prohlížeč (window.mncad.run, GUI) vypisuje čitelný řádek téhož měření (engine/ops/feature.ts datumMeasure) – stejný klíč
  const v = (t) => t.split(";").map((x) => String(Number(x.trim().replace(",", ".")))).join(",");
  for (let i = all.length - 1; i >= 0; i--) {
    const l = all[i];
    let m = /:\s*počátek \[([^\]]+)\] · osa X \[([^\]]+)\] · osa Y \[([^\]]+)\] · osa Z \[([^\]]+)\]/.exec(l);
    if (m) return `datum=csys origin=${v(m[1])} x=${v(m[2])} y=${v(m[3])} z=${v(m[4])}`;
    m = /:\s*bod osy \[([^\]]+)\] · směr \[([^\]]+)\] · délka ([-\d.,]+) mm/.exec(l);
    if (m) return `datum=axis origin=${v(m[1])} dir=${v(m[2])} len=${Number(m[3].replace(",", "."))}`;
    m = /:\s*bod \[([^\]]+)\]\s*$/.exec(l);
    if (m) return `datum=point at=${v(m[1])}`;
  }
  return "";
}

/** stejný výsledek: objem (rel. 1e-6, min. 1e-3 mm³), obálka 1e-2 mm, počet ploch, hran, těles a strom prvků */
export function sameMetrics(a, b) {
  const d = [];
  if (!a || !b) return { ok: false, diff: ["chybí metriky"] };
  if (!(Number.isFinite(a.V) && Number.isFinite(b.V)) || Math.abs(a.V - b.V) > Math.max(1e-3, 1e-6 * Math.abs(b.V))) d.push(`objem ${a.V} ≠ ${b.V}`);
  if (!a.bbox || !b.bbox || a.bbox.some((x, i) => !(Math.abs(x - b.bbox[i]) <= 1e-2))) d.push(`obálka ${a.bbox} ≠ ${b.bbox}`);
  for (const k of ["faces", "edges", "solids"]) if (a[k] !== b[k]) d.push(`${k} ${a[k]} ≠ ${b[k]}`);
  if (a.tree.join(",") !== b.tree.join(",")) d.push(`strom ${a.tree.join(",")} ≠ ${b.tree.join(",")}`);
  if ((a.datum ?? "") !== (b.datum ?? "")) d.push(`pomocná geometrie ${a.datum ?? "–"} ≠ ${b.datum ?? "–"}`);
  return { ok: !d.length, diff: d };
}

/** krátký popis metrik do matice */
export const fmtMetrics = (m) => (m ? `V=${Number.isFinite(m.V) ? m.V.toFixed(3) : "?"} F=${m.faces} E=${m.edges} S=${m.solids} [${m.tree.join(",")}]` : "–");

/** ✗ srozumitelná: obsahuje radu (myslíte / použijte / nápověda / příklad / zkuste …), ne jen „chyba“ */
export const hasAdvice = (line) => /myslíte|did you mean|meinten|použijte|zkuste|nápověd|např\.|příklad|očekáv|chybí|neznám|unknown|expected|→|:/i.test(String(line ?? ""));

/** cesty matice (sloupce) */
export const PATHS = ["text-cs", "text-en", "text-de", "lidské", "překlep", "GUI", "API (window.mncad)", "CLI", "MCP"];

/**
 * Úsporný protokol MNCAD/1 (odpověď MCP s rozpočtem 2048 B nemá lidské detaily): řádek `measure` (V v cm³ na 3 desetinná
 * místa, min/max obálky, faces/edges/solids) a `status` (feat=počet prvků). Strom typů tu není – porovná se jeho délka.
 */
export function parseKv(text) {
  const t = String(text ?? "");
  const out = { V: NaN, Vtol: NaN, bbox: null, faces: NaN, edges: NaN, solids: NaN, feat: NaN, errors: [] };
  const ms = t.split("\n").filter((l) => /\bmeasure\b/.test(l) && /\bsolids=/.test(l));
  const m = ms.at(-1);
  if (m) {
    const g = (k) => new RegExp(`\\b${k}=(\\S+)`).exec(m)?.[1];
    const v = /^(-?[\d.]+)(mm3|cm3|dm3)$/.exec(g("V") ?? "");
    if (v) {
      const f = { mm3: 1, cm3: 1e3, dm3: 1e6 }[v[2]];
      out.V = Number(v[1]) * f;
      const dec = (v[1].split(".")[1] ?? "").length;
      out.Vtol = 0.5 * 10 ** -dec * f + 1e-6;
    }
    const mn = g("min")?.split(",").map(Number);
    const mx = g("max")?.split(",").map(Number);
    if (mn?.length === 3 && mx?.length === 3) out.bbox = [mn[0], mx[0], mn[1], mx[1], mn[2], mx[2]];
    for (const k of ["faces", "edges", "solids"]) out[k] = Number(g(k));
  }
  const st = t.split("\n").filter((l) => /\bstatus\b/.test(l) && /\bfeat=/.test(l)).at(-1);
  if (st) out.feat = Number(/\bfeat=(\d+)/.exec(st)?.[1]);
  out.errors = t.split("\n").filter((l) => /^\s*✗/.test(l)).map((l) => l.trim());
  const dt = datumOf(t);
  if (dt) out.datum = dt;
  return out;
}

/** úsporný výsledek (parseKv) proti referenci (parseMetrics): objem v přesnosti tisku, obálka 1e-2 (tisk 3 des. míst), počty, délka stromu */
export function sameKv(a, b) {
  const d = [];
  if (!a || !b) return { ok: false, diff: ["chybí metriky"] };
  if (!(Number.isFinite(a.V) && Number.isFinite(b.V)) || Math.abs(a.V - b.V) > a.Vtol) d.push(`objem ${a.V} ≠ ${b.V} (±${a.Vtol})`);
  if (!a.bbox || !b.bbox || a.bbox.some((x, i) => !(Math.abs(x - b.bbox[i]) <= 1e-2))) d.push(`obálka ${a.bbox} ≠ ${b.bbox}`);
  for (const k of ["faces", "edges", "solids"]) if (a[k] !== b[k]) d.push(`${k} ${a[k]} ≠ ${b[k]}`);
  if (a.feat !== b.tree.length) d.push(`počet prvků ${a.feat} ≠ ${b.tree.length}`);
  if ((a.datum ?? "") !== (b.datum ?? "")) d.push(`pomocná geometrie ${a.datum ?? "–"} ≠ ${b.datum ?? "–"}`);
  return { ok: !d.length, diff: d };
}
