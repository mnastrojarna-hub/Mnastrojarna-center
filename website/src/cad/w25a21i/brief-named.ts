/**
 * Vlna 25 kolo 12 (A21, stopa a21i – cizí agent kola 11, T04 „Hirth“): POJMENOVANÝ PRVEK, KTERÝ MNCAD NATIVNĚ NEMÁ.
 *
 * Zadání „Hirth: 36 drážek, profil trojúhelník šířky 6 a hloubky 3 na čele náboje“ agent vymodeloval zjednodušenou
 * náhradou (radiální trojúhelníková drážka + kruhové pole). Skutečné Hirthovo ozubení má zuby zužující se ke středu; zadaná
 * konstantní šířka 6 se navíc u vnitřního průměru překrývá (36 × 6 > obvod). Zadání je tedy nejednoznačné a model je jen
 * náhrada – MNCAD to dřív nezachytil a předání mohlo skončit HOTOVO.
 *
 * Obecně: prvek, který zadání JMENUJE (Hirthovo / čelní ozubení, drážkování – evolventní, rovnoboké, Kerbverzahnung,
 * DIN 5480, rýhování / vroubkování – Rändel, knurl, polygonový profil P3G / P4C, úsečové pero Woodruff) a který MNCAD
 * nemá jako nativní prvek, nikdy nedá tiché HOTOVO: v protokolu předání je otevřený bod K POTVRZENÍ (A21) – tvar
 * a rozměry náhrady potvrdí zákazník (R23), nebo agent předá blokováno. Zápor („bez rýhování“, „no knurl“, „ohne Hirth“)
 * se nepočítá; věta, ve které uživatel zjednodušenou náhradu výslovně připustil („Hirth 36 zubů – zjednodušená náhrada drážkami
 * stačí“, „simplified“, „vereinfacht“), otevřený bod nedává.
 * Evolventní drážkování DIN 5480 MNCAD od vlny 27 nativně má (`kolo drážkování …`, prvek `gear.spline`): když je v modelu,
 * otevřený bod se nedá; když v něm chybí, bod poradí příkaz.
 * Čisté funkce bez jádra; napojení jedním řádkem v w25gui/brief-op.ts (`namedVerdict` po pojistkách kola 11).
 */
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import type { BriefVerdict } from "../w25gui/brief-check";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

/** pojmenované prvky bez nativní podpory (text bez diakritiky) */
const NAMED: RegExp[] = [
  /(?<![\p{L}])(?:hirth\w*|curvic\w*|stirnverzahn\w*|celn\w*\s+ozuben\w*|planverzahn\w*)(?![\p{L}])/u,
  /(?<![\p{L}])(?:drazkovan\w*|evolventn\w*\s+drazk\w*|(?:involute\s+)?splines?(?!\s*(?:curve|krivk\w*|kurve))|splined|keilwell\w*|zahnwell\w*|kerbverzahn\w*|vielkeil\w*|din\s*548[02]|iso\s*14\b)(?![\p{L}])/u,
  /(?<![\p{L}])(?:ryhovan\w*|vroubkovan\w*|knurl\w*|randel\w*|kordel\w*)(?![\p{L}])/u,
  /(?<![\p{L}])(?:polygonprofil\w*|polygonov\w*\s+profil\w*|polygon\s+profile|p3g|p4c)(?![\p{L}])/u,
  /(?<![\p{L}])(?:woodruff|usecov\w*\s+per\w*|scheibenfeder\w*)(?![\p{L}])/u,
];
/** zápor těsně před pojmenováním („bez rýhování“, „no knurl“, „ohne Hirth-Verzahnung“) */
const NEG = /(?<![\p{L}])(?:bez|no|without|ohne|kein\w*|neni|not)\s+(?:\p{L}+\s+){0,2}$/u;

/** výslovný souhlas se zjednodušenou náhradou ve větě zadání */
const ACCEPT = /(?<![\p{L}])(?:zjednodus\w*|nahrad\w*\s+(?:stac\w*|postac\w*)|simplified|simplification|approximat\w*|substitute\s+(?:is\s+)?(?:ok|fine|acceptable)|vereinfach\w*|naherungsweise|ersatz\s+genugt)(?![\p{L}])/u;

/** pojmenované prvky bez nativní podpory v textech zadání (slovo, jak ho napsal uživatel; bez opakování) */
export function namedFeatures(briefs: readonly string[]): string[] {
  const out: string[] = [];
  const uniq = [...new Map(briefs.map((t) => [t.replace(/\s+/g, " ").trim(), t])).values()];
  for (const t of uniq) {
    const f = fold(t);
    const same = f.length === t.length;
    for (const re of NAMED)
      for (const m of f.matchAll(new RegExp(re.source, "gu"))) {
        if (NEG.test(f.slice(Math.max(0, m.index! - 30), m.index!))) continue;
        // uživatel v zadání výslovně připustil zjednodušenou náhradu („Hirth – zjednodušená náhrada drážkami stačí“)
        const a = Math.max(f.lastIndexOf(".", m.index!), f.lastIndexOf(";", m.index!), f.lastIndexOf("\n", m.index!)) + 1;
        const e = [".", ";", "\n"].map((c) => f.indexOf(c, m.index!)).filter((x) => x >= 0);
        if (ACCEPT.test(f.slice(a, e.length ? Math.min(...e) : f.length))) continue;
        const word = (same ? t.slice(m.index!, m.index! + m[0].length) : m[0]).trim();
        if (!out.some((x) => fold(x) === fold(word))) out.push(word);
      }
  }
  return out;
}

/** pojmenování evolventního drážkování, které MNCAD umí (rovnoboké drážkování, Kerbverzahnung a DIN 5482 ne) */
const SPLINE = /^(?:drazkovan\w*|evolventn\w*\s+drazk\w*|(?:involute\s+)?splines?|splined|zahnwell\w*|din\s*5480)$/u;
const OTHER_SPLINE = /(?<![\p{L}])(?:rovnobok\w*|keilwell\w*|vielkeil\w*|straight[- ]sided|din\s*5482|iso\s*14\b)/u;

/** otevřený bod K POTVRZENÍ za každý pojmenovaný prvek, který MNCAD nativně nemá (nebo ho má a v modelu chybí) */
export function namedVerdict(v: BriefVerdict, briefs: readonly string[], doc?: Pick<CadDoc, "features"> | null): void {
  const hasSpline = !!doc?.features.some((f) => f.type === "ext" && f.ext === "gear.spline" && !f.suppressed);
  const other = briefs.some((t) => OTHER_SPLINE.test(fold(t)));
  for (const w of namedFeatures(briefs)) {
    if (!other && SPLINE.test(fold(w))) {
      if (hasSpline) continue;
      v.open.push(tr("K POTVRZENÍ (A21): zadání jmenuje drážkování („{0}“), v modelu chybí prvek Drážkování DIN 5480 – přidejte ho: kolo drážkování W 30 × 1,25 × 30 × 22 (hřídel) nebo N… (náboj), zuby do tělesa přidáním slova zuby.", w));
      v.pending += 1;
      continue;
    }
    v.open.push(tr("K POTVRZENÍ (A21): zadání jmenuje prvek „{0}“, který MNCAD nativně nemá – model je nanejvýš zjednodušená náhrada z obecných prvků (drážka, pole…), ne tvar podle normy; tvar a rozměry náhrady potvrdí zákazník (R23), nebo předat blokováno \"…\"", w));
    v.pending += 1;
  }
}
