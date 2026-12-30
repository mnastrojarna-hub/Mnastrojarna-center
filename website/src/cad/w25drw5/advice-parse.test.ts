/**
 * Vlna 25 kolo 14 (drw5, cizí agent kola 13 T04 bod 1): rada ke kódu `drawing.overlap` radila `výkres pohled … poloha …`,
 * který parser nezná (✗ parse.error „neznámý pohled poloha“). Test projde VŠECHNY rady (engine/code-advice.ts) a radu
 * k překryvu na listu (w25mcpx/overlap-tip.ts) ve všech třech jazycích: každý úsek, který začíná slovem příkazu MCADu,
 * musí parser přijmout (zástupná místa aN / <id> / N se dosadí; úsek se „…“ má v INSTANCES konkrétní tvar, který se
 * zkouší místo něj; věta, která jen začíná slovem příkazu, je v PROSE). Nová rada s nepřijatelným příkazem test shodí.
 */
import { afterEach, describe, expect, it } from "vitest";
import { AGENT_COMMANDS, parseAgentText } from "../agent";
import { setLang, tr } from "../i18n";
import { CODE_ADVICE } from "../engine/code-advice";
import { textOverlapTip } from "../w25mcpx/overlap-tip";

afterEach(() => setLang("cs"));

type Lang = "cs" | "en" | "de";

/** úseky se „…“ / obecným zápisem → konkrétní tvar, který parser musí přijmout */
const INSTANCES: Record<string, string> = {
  "vysunout …": "vysunout 10",
  "sestava vazba mez vzdálenosti … min … max …": 'sestava vazba mez vzdálenosti "A" F1 "B" F2 min 5 max 20',
  "výkres A3 …": "výkres A3 na šířku",
  "prvek nápověda <typ>": "prvek nápověda hole",
  "díra … hloubka H": "díra 8 hloubka 10 v 0 0",
  "výkres …": "výkres A3",
  "sestava vazba … plocha …": "sestava vazba 1 plocha a F3",
  "sestava svar …": 'sestava svar "A" "B" koutový a5',
  "kolize pravidlo …": 'kolize pravidlo pracovní "A" "B"',
  "sestava vazba …": "sestava vazba 1 potlačit",
  "pohyb fáze …": 'pohyb fáze "F1" při vazba 1 >= 5',
  "pohyb proces …": 'pohyb proces střih "N" "O"',
  "výkres řez … odsazení …": "výkres řez XZ odsazení 0",
  "výkres upravit a1 odsazení=…": "výkres upravit a1 odsazení=12",
  'výkres upravit a1 posun="dx dy"': 'výkres upravit a1 posun="5 -3"',
  "výkres razítko …": 'výkres razítko název="Deska"',
  'upravit "prvek" parametr=nová hodnota': 'upravit "Díra 1" diameter=12',
  "kóta a1 …": "kóta a1 doplní zákazník",
  "sestava řetěz vazba 7 článků X": "sestava řetěz vazba 7 článků 60",
  "assembly chain mate 7 links X": "assembly chain mate 7 links 60",
  "baugruppe kette verknüpfung 7 glieder X": "baugruppe kette verknüpfung 7 glieder 60",
  "tolerance plocha …": "tolerance plocha F7 H7",
  "tolerance obecná …": "tolerance obecná ISO 2768-mK",
  "drawing edit a1 offset=…": "drawing edit a1 offset=12",
  'drawing edit a1 shift="dx dy"': 'drawing edit a1 shift="5 -3"',
  "zeichnung bearbeiten a1 versatz=…": "zeichnung bearbeiten a1 versatz=12",
  'zeichnung bearbeiten a1 verschiebung="dx dy"': 'zeichnung bearbeiten a1 verschiebung="5 -3"',
};

/** věty rad, které jen začínají slovem příkazu (nejsou to příkazy) */
const PROSE = new Set([
  "text nevytvářej jinou cestou",
  "odkaz nevytvářej jinak",
  "odkaz nevytvářej externě",
  "vyber vnitřní",
  "vyber plochu číslem",
  "export nevydávej",
  "poznámka výkresu jen výrobní pokyn",
  "Maße aus dem Modell",
  "Element im Baum ändern",
  "kusovník na samostatném listu",
  "kóty z modelu",
  "důvod jen věcně",
  // „bez výkresu …“ je příkaz, běžné „bez něčeho“ ne
  "bez --resume",
  "without --resume",
  "ohne --resume",
  "bez z = povrch",
  "without z = the surface",
  "ohne z = Oberfläche",
  "bez něj žádné „hotovo“",
]);

/** jména příkazů bez voleb v radě („v CLI použij výkres export“) – jen pojmenování, ne celý řádek */
const NAMES = new Set(["výkres export", "drawing export", "zeichnung export"]);

/** úseky rady oddělené závorkami, středníkem, dvojtečkou, pomlčkou, „nebo“, lomítkem a čárkou – ne uvnitř uvozovek */
function pieces(body: string, onlyParens = false): string[] {
  const res: string[] = [];
  let cur = "";
  let q: string | null = null;
  let depth = 0;
  const push = () => {
    if (!onlyParens || depth > 0) res.push(cur);
    cur = "";
  };
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (q) {
      cur += c;
      if (c === q) q = null;
      continue;
    }
    if (c === '"') q = '"';
    else if (c === "„") q = "“";
    else if (c === "“") q = "”";
    if (c === "(" || c === ")") {
      push();
      depth += c === "(" ? 1 : -1;
      continue;
    }
    const m = /^(?:[;|]|: | – | nebo | or | oder | či | bzw\. | \/ |, )/.exec(body.slice(i));
    if (m && !q) {
      push();
      i += m[0].length - 1;
      continue;
    }
    cur += c;
  }
  push();
  return res.map((s) => s.trim()).filter(Boolean);
}

function heads(lang: Lang): Set<string> {
  const out = new Set<string>();
  for (const r of AGENT_COMMANDS) for (const alt of (lang === "cs" ? r.cmd : lang === "en" ? r.en : r.de).split(/ · | \/ |, /)) {
    const w = alt.trim().split(/\s+/)[0]?.toLowerCase();
    if (w && /\p{L}/u.test(w)) out.add(w);
  }
  return out;
}

const inst = (p: string) => p.replace(/\baN\b|<id>/g, "a1").replace(/(^|\s)N(?=\s|$)/g, "$17").replace(/"<(?:název|name)>"/g, '"Deska"');

/** příkazové úseky textu rady, které parser odmítne (prázdné = vše v pořádku) */
function rejected(text: string, lang: Lang, onlyParens: boolean): string[] {
  const H = heads(lang);
  const body = !onlyParens && text.includes(": ") ? text.slice(text.indexOf(": ") + 2) : text;
  const bad: string[] = [];
  for (const p of pieces(body, onlyParens)) {
    const w = p.split(/\s+/);
    if (w.length < 2 || !H.has(w[0].toLowerCase()) || PROSE.has(p) || NAMES.has(p)) continue;
    // překlad šablony se „…“ / <…> zkouší česká rada přes INSTANCES (stejný příkaz) – v en / de se přeskočí
    if (lang !== "cs" && /…|<[^>]*>|dx dy/.test(p)) continue;
    const i0 = inst(p);
    const cmd = INSTANCES[i0] ?? i0;
    const r = parseAgentText(cmd);
    if (r.errors.length) bad.push(`${p}  →  ${r.errors[0].message.slice(0, 120)}`);
  }
  return bad;
}

describe("rady obsahují jen příkazy, které parser přijme (T04 bod 1)", () => {
  it("cs: každá rada ke kódu (všechny úseky začínající příkazem)", () => {
    setLang("cs");
    const bad = Object.entries(CODE_ADVICE).flatMap(([k, a]) => rejected(a.fix, "cs", false).map((x) => `${k}: ${x}`));
    expect(bad).toEqual([]);
  });
  it.each(["en", "de"] as const)("%s: příkazy v závorkách každé přeložené rady", (lang) => {
    setLang(lang);
    const bad = Object.entries(CODE_ADVICE).flatMap(([k, a]) => rejected(tr(a.fix), lang, true).map((x) => `${k}: ${x}`));
    expect(bad).toEqual([]);
  });
  it.each(["cs", "en", "de"] as const)("%s: rada k překryvu na listu (drawing.overlap) – bez „výkres pohled … poloha …“", (lang) => {
    setLang(lang);
    const t = textOverlapTip();
    expect(rejected(t, lang, true)).toEqual([]);
    expect(t).not.toMatch(/poloha …|position …/);
    expect(tr(CODE_ADVICE["drawing.overlap"].fix)).not.toMatch(/poloha …|position …/);
  });
  it("kontrola sama: neexistující příkaz v radě test pozná", () => {
    setLang("cs");
    expect(rejected("překryv: posuň pohled (výkres pohled … poloha …)", "cs", false)).toHaveLength(1);
    expect(rejected("x: výkres razítko tolerance ISO 2768-m", "cs", false)).toHaveLength(1);
    expect(rejected("x: výkres nepředepsané ISO 2768-mK", "cs", false)).toEqual([]);
  });
});
