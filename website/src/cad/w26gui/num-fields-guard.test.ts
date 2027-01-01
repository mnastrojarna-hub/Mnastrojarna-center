/**
 * Noční oprava 24. 12. (stopa gui, M26-04 „vzorce v každém číselném poli“): strážce nad VŠEMI poli zdrojů CADu.
 *
 * Požadavek majitele: každé číselné pole (kóta, rozměr, parametr, vlastnost, dialog) přijme vzorec a po Enter ho vyhodnotí;
 * chybný vzorec ukáže hlášku a zadání NEsmaže. Strážce kola 18 (w25gui18/num-expr.test.ts) hlídal jen pole označená
 * `type="number"` / `inputMode` a měl dvě výjimky (funkční rozměry, číslo plochy řezu); formulář hlášení ležel mimo jeho
 * strom. Tento test:
 *  1. projde každé `<input>` / `<textarea>` ve zdrojích CADu (components/cad/** a formulář hlášení CADu);
 *  2. číselné pole (značka `type="number"`, `inputMode` decimal / numeric, čtení čísla přímo v obsluze) musí být v souboru,
 *     který vzorec vyhodnocuje (`NumField`, `formulaCommitProps`, `numText`, `evalNumText`…); `type="number"` je zakázané
 *     úplně (prohlížeč „15-5“ zahodí dřív, než ho kód uvidí);
 *  3. jmenovitě hlídá pole, která vzorec dřív neuměla (značka musí nést vyhodnocení vzorce přímo);
 *  4. soubor s textovým polem, který čte čísla (`Number(` / `parseFloat(`) a vzorce nevyhodnocuje, musí být ve vědomém
 *     seznamu výjimek s důvodem – nové číselné pole bez vzorce tak neprojde bez povšimnutí.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(__dirname, "../..");
const ROOT = process.env.NUM_GUARD_ROOT ? path.resolve(process.env.NUM_GUARD_ROOT) : SRC; // NUM_GUARD_ROOT = důkaz na starém stromu

/** zdroje CADu s poli: celé GUI CADu + formulář hlášení CADu (stránka /cad/report) */
function cadFiles(): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else if (p.endsWith(".tsx")) out.push(p);
    }
  };
  walk(path.join(ROOT, "components/cad"));
  for (const f of fs.readdirSync(path.join(ROOT, "components"))) if (/^cad-.*\.tsx$/.test(f)) out.push(path.join(ROOT, "components", f));
  return out.sort();
}
const rel = (f: string) => path.relative(ROOT, f).split(path.sep).join("/");

type Tag = { tag: string; line: number };
/** značky <input …> / <textarea …> kromě zaškrtávátek, posuvníků, souborů, barev a hesel */
function fields(src: string): Tag[] {
  const out: Tag[] = [];
  const re = /<(?:input|textarea)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    let i = m.index + 6;
    let depth = 0;
    for (; i < src.length; i++) {
      const c = src[i];
      if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (depth === 0 && c === ">") break;
    }
    const tag = src.slice(m.index, i + 1);
    if (/type="(range|checkbox|radio|file|color|hidden|password|search)"/.test(tag)) continue;
    out.push({ tag, line: src.slice(0, m.index).split("\n").length });
  }
  return out;
}

const NUMERIC_TAG = /type="number"|inputMode="(decimal|numeric)"|Number\(e(?:vent)?\.(target|currentTarget)\.value|parseFloat\(e(?:vent)?\./;
const FORMULA_AWARE = /formulaCommitProps|numText\(|evalNumText\(|evalExpr\(|isFormulaText|<NumField\b|parseFunctionalList\(|faceNoOf\(|issueNumber\(|shopParse\(/; // shopParse = míra dílny ve 2D (čárka, tečka i vzorec, w27vykres2d/rescale.ts)
const READS_NUMBER = /\bNumber\(|\bparseFloat\(/;

/**
 * Pole, která vzorec dřív neuměla – značka pole musí nést vyhodnocení vzorce (ne jen „někde v souboru“).
 * [soubor, poznávací text značky, co ve značce musí být]
 */
const NAMED: [string, string, RegExp][] = [
  ["components/cad/drawing-smart-extra.tsx", "data-functional", /onBlur=\{commit\}/], // seznam funkčních rozměrů – commit = parseFunctionalList
  ["components/cad/section-panel.tsx", 'tr("Číslo plochy")', /formulaCommitProps\(/],
  ["components/cad-issue-form.tsx", "data-issue-number", /commitNumber\(/],
  ["components/cad/drawing-views-panel.tsx", 'tr("Jmenovitý rozměr [mm]")', /formulaCommitProps\(/],
];

/**
 * Vědomé výjimky: soubor má textové pole a čte čísla, ale vzorec v něm nedává smysl (nebo čísla nečte z pole).
 * Každá s důvodem – přidání řádku = rozhodnutí, ne zapomenutí.
 */
const EXEMPT: Record<string, string> = {
  "components/cad/airframe-panel.tsx": "výčet souřadnic řezů trupu a bodů profilu (více čísel v jednom poli), rozměry částí mají pole Num se vzorci",
  "components/cad/cad-app.tsx": "pole jsou název dokumentu, označení materiálu a heslo sdílení; Number( čte indexy a nastavení, ne pole",
  "components/cad/motion-player.tsx": "jediné textové pole je název uloženého pohledu studie; Number( čte posuvník časové osy",
  "components/cad/library-dialog.tsx": "jediné pole je hledání v knihovně („M8x30“) – text dotazu, ne hodnota",
};

describe("strážce M26-04: každé číselné pole zdrojů CADu přijme vzorec", () => {
  const files = cadFiles();

  it("prochází celé GUI CADu i formulář hlášení", () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.map(rel)).toContain("components/cad-issue-form.tsx");
  });

  it('žádné type="number" a každé označené číselné pole je v souboru, který vyhodnocuje vzorec', () => {
    const bad: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      const aware = FORMULA_AWARE.test(src);
      for (const { tag, line } of fields(src)) {
        if (/type="number"/.test(tag)) bad.push(`${rel(f)}:${line} type="number"`);
        else if (NUMERIC_TAG.test(tag) && !aware) bad.push(`${rel(f)}:${line} číselné pole bez vyhodnocení vzorce`);
      }
    }
    expect(bad).toEqual([]);
  });

  it.each(NAMED)("%s – pole „%s“ vyhodnocuje vzorec", (file, needle, must) => {
    const src = fs.readFileSync(path.join(ROOT, file), "utf8");
    const tags = fields(src).filter((t) => t.tag.includes(needle));
    expect(tags.length, `pole „${needle}“ v ${file} nenalezeno – aktualizujte strážce`).toBeGreaterThan(0);
    for (const t of tags) {
      expect(t.tag, `${file}:${t.line}`).toMatch(must);
      expect(t.tag, `${file}:${t.line}`).not.toMatch(/type="number"/);
    }
    expect(src).toMatch(FORMULA_AWARE);
  });

  it("soubor s textovým polem, který čte čísla a vzorce nevyhodnocuje, je jen ve zdůvodněném seznamu výjimek", () => {
    const found: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      if (fields(src).length && READS_NUMBER.test(src) && !FORMULA_AWARE.test(src)) found.push(rel(f));
    }
    expect(found.filter((f) => !(f in EXEMPT))).toEqual([]);
    // výjimka, která už neplatí (soubor vzorce umí nebo zmizel), se ze seznamu odstraní
    if (!process.env.NUM_GUARD_ROOT) expect(Object.keys(EXEMPT).filter((f) => !found.includes(f))).toEqual([]);
    for (const why of Object.values(EXEMPT)) expect(why.length).toBeGreaterThan(20);
  });
});
