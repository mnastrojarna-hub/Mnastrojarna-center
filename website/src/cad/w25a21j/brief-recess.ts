/**
 * Vlna 25 kolo 13 (A21, stopa a21j – ověření kola 12, d14 / d18): PRVEK ODEBRÁNÍ, KTERÝ ZADÁNÍ JMENUJE (drážka pro pero,
 * T-drážka, drážka / slot / Nut, kapsa bez rozměrů) – i když ho zadání určuje jen normou („dle DIN 6885“) bez rozměrů.
 *
 * Dřív „Deska 80 × 50 × 10 s drážkou pro pero dle DIN 6885“ s modelem holé desky skončila HOTOVO (prvek bez čísel nikdo
 * nehledal) a „drážka pro pero 8 × 4 … délky 30“ jen K POTVRZENÍ přes nepřečtenou větu. Teď platí:
 *  - zadání prvek jmenuje (bez záporu „bez drážky“, „no slot“, „ohne Nut“) a model nemá ŽÁDNÉ odebrání tvaru (odebraný
 *    kvádr, vysunutí / rotace / tažení / šablonování v režimu odebrat – díry se nepočítají) = NESHODA → BLOKOVÁNO;
 *  - zadání dává šířku × hloubku a délku („8 × 4 … délky 30“) a model prvek staví odebraným kvádrem: kvádr těchto
 *    rozměrů (pořadí nerozhoduje) musí v modelu být, jinak NESHODA;
 *  - prvek určený jen normou bez rozměrů a model ho má = K POTVRZENÍ: rozměry podle normy zadání neuvádí, potvrdí zákazník (R23).
 * Kapsa s rozměry („kapsa 30 × 20“) se kontroluje dál v w25a21f/brief-part.ts (pocketFindings); tady jen kapsa bez rozměrů.
 * Čisté funkce bez jádra (strom prvků modelu); napojení jedním řádkem v w25a21f/brief-extra.ts.
 */
import { tr } from "../i18n";
import type { CadDoc, Feature } from "../types";
import type { GeomFinding } from "../w25a21/brief-geom";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
const eq = (a: number, b: number) => Math.abs(a - b) <= 0.011;
const N = String.raw`(\d+(?:[.,]\d+)?)`;
const num = (s: string) => Number(s.replace(",", "."));

/** jmenované prvky odebrání (text bez diakritiky); pořadí = přednost (drážka pro pero před obecnou drážkou) */
const NAMED: RegExp[] = [
  /(?<![\p{L}])(?:drazk\w*\s+(?:pro\s+)?per\w*|perov\w*\s+drazk\w*|keyways?|key\s*seats?|keyseats?|key\s*slots?|passfedernut\w*|federnut\w*|keilnut\w*)(?![\p{L}])/u,
  /(?<![\p{L}])(?:t[- ]?drazk\w*|t[- ]?slots?|t[- ]?nut\w*)(?![\p{L}])/u,
  /(?<![\p{L}])(?:drazk\w*|slots?|grooves?|langsnut\w*|quernut\w*|nuten|nut(?=\s+(?:\d|nach|din|mit|von|fur|in|der|breite|tiefe|lange)))(?![\p{L}])/u,
  /(?<![\p{L}])(?:kaps\w*|vybran\w*|pockets?|recess\w*|tasche\w*)(?![\p{L}])/u,
];
/** zápor těsně před slovem („bez drážky“, „no slot“, „ohne Nut“, „keine Tasche“) */
const NEG = /(?<![\p{L}])(?:bez|no|without|ohne|kein\w*|zadn\w*)\s+(?:\p{L}+\s+){0,2}$/u;
/** norma, která prvek určuje („dle DIN 6885“, „to ISO 773“, „nach DIN 650“) */
const NORM = /(?<![\p{L}])(?:din|iso|csn|en)\s*\d+/u;
/** prvek, kterého se týká počet „Hirth 36 drážek“ / „16 lopatek“ – jiné pravidlo (brief-named / pole), ne prvek odebrání */
const COUNTED = /(?<![\d.,])\d+\s*(?:[×x]\s*)?$/u;

export type BriefRecess = { word: string; dims: number[]; norm: boolean; pocketDims: boolean; text: string };

/** prvky odebrání ze zadání (jedna za každou větu / část věty) */
export function briefRecesses(texts: readonly string[]): BriefRecess[] {
  const out: BriefRecess[] = [];
  for (const t of texts)
    for (const raw of t.split(/(?<=[.;!?])\s+|\n+|,\s+(?=\p{L})/u)) {
      const s = fold(raw);
      // pojmenovaný prvek bez nativní podpory (Hirth, drážkování …) hlídá w25a21i/brief-named.ts
      if (/(?<![\p{L}])(?:hirth\w*|drazkovan\w*|splin\w*|ryhovan\w*|vroubk\w*|knurl\w*|randel\w*)(?![\p{L}])/u.test(s)) continue;
      for (const re of NAMED) {
        const m = re.exec(s);
        if (!m) continue;
        if (NEG.test(s.slice(Math.max(0, m.index - 30), m.index)) || COUNTED.test(s.slice(Math.max(0, m.index - 8), m.index))) break;
        const rest = s.slice(m.index + m[0].length).replace(/(?<![\p{L}])(?:din|iso|csn|en)\s*\d[\d\s.-]*/gu, " ");
        const tup = new RegExp(String.raw`${N}\s*(?:mm\s*)?[×x*]\s*${N}(?:\s*(?:mm\s*)?[×x*]\s*${N})?`, "u").exec(rest);
        const len = new RegExp(String.raw`(?:delk\w*|dlouh\w*|length|long|lange|lang)\s*(?:je\s+|=\s*|of\s+|von\s+)?${N}|${N}\s*(?:mm\s*)?(?:dlouh\w*|long|lang)`, "u").exec(rest);
        const dims = tup ? [tup[1], tup[2], tup[3]].filter((x): x is string => x !== undefined).map(num) : [];
        if (dims.length === 2 && len) dims.push(num(len[1] ?? len[2]));
        const pocket = re === NAMED[3];
        out.push({ word: raw.slice(m.index, m.index + m[0].length).trim() || m[0], dims, norm: NORM.test(s), pocketDims: pocket && !!tup, text: raw.trim() });
        break;
      }
    }
  return out;
}

/** odebrání tvaru v modelu (ne díra): kvádr / vysunutí nekruhové skici / rotace / tažení / šablonování v režimu odebrat */
function cutFeatures(fs: readonly Feature[]): Feature[] {
  return fs.filter((f) => {
    if (f.suppressed || (f as { mode?: string }).mode !== "cut") return false;
    if (f.type === "box" || f.type === "revolve" || f.type === "sweep" || f.type === "loft") return true;
    if (f.type === "extrude") {
      const sk = fs.find((x): x is Extract<Feature, { type: "sketch" }> => x.id === f.sketchId && x.type === "sketch");
      return !(sk && sk.entities.filter((e) => !e.construction).every((e) => e.type === "circle"));
    }
    return false;
  });
}

/** nálezy jmenovaných prvků odebrání proti stromu modelu */
export function recessFindings(texts: readonly string[], doc: Pick<CadDoc, "features">): GeomFinding[] {
  const rs = briefRecesses(texts);
  if (!rs.length) return [];
  const cuts = cutFeatures(doc.features);
  const boxes = cuts.flatMap((f) => (f.type === "box" ? [[...f.size].sort((a, b) => a - b)] : []));
  const out: GeomFinding[] = [];
  for (const r of rs) {
    if (r.pocketDims) continue; // kapsa s rozměry – w25a21f/brief-part.ts
    if (!cuts.length) {
      out.push({ kind: "mismatch", text: tr("prvek ze zadání „{0}“ model nemá – v modelu není žádné odebrání tvaru (kvádr / vysunutí / rotace odebrat); vymodeluj ho, nebo předat blokováno \"…\"", r.word) });
      continue;
    }
    if (r.dims.length === 3 && boxes.length && cuts.every((f) => f.type === "box")) {
      const want = [...r.dims].sort((a, b) => a - b);
      if (!boxes.some((b) => b.every((x, i) => eq(x, want[i])))) out.push({ kind: "mismatch", text: tr("prvek ze zadání „{0}“ {1}: odebrané kvádry modelu {2}", r.word, r.dims.map(fmt).join(" × "), boxes.map((b) => b.map(fmt).join(" × ")).join(", ")) });
      continue;
    }
    if (r.norm && r.dims.length < 2) out.push({ kind: "added", text: tr("prvek ze zadání „{0}“ je určený jen normou – rozměry zadání neuvádí (norma je odvozuje od dalších údajů); rozměry v modelu potvrdí zákazník (R23)", r.word) });
  }
  return out;
}
