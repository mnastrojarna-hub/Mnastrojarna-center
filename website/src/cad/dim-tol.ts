/**
 * Vlna 24, kolo 3, R13 – tolerance je STRUKTUROVANÝ údaj kóty, ne přípona textu.
 *
 * Datový model (`DimTol`, pole `tolerance` u kót v types.ts):
 *  * `fit`    – pole / uložení ISO 286 („H7“, „h6“, „H7/g6“); zobrazení řídí dosavadní `tolShow` (značka / úchylky / mezní rozměry),
 *  * `dev`    – horní a dolní úchylka v mm (+0,1 / −0,05),
 *  * `sym`    – souměrná úchylka ± v mm,
 *  * `limits` – mezní rozměry max / min v mm.
 *
 * `dimTolOf(a)` vrátí toleranci kóty a odkud je: `field` (strukturované pole – jediný zdroj, který se počítá jako předepsaná
 * tolerance pro pravidla agenta), `suffix` (starší zápis v příponě – čte se kvůli zpětné kompatibilitě, převádí se na pole),
 * `text` (ručně přepsaný text kóty – R13: přepis není údaj z modelu, tolerance v něm se nepočítá).
 * Pravidla tolerancí (co kde musí být) dělá stopa t; tady je jen model a čtení.
 */
import { fitDeviations, fitOfSuffix, itValue, FIT_MAX_SIZE } from "./drawing-fits";
import { cadLocale, tr } from "./i18n";
import type { DrawingAnnotation } from "./types";

export type DimTol =
  | { kind: "fit"; code: string }
  | { kind: "dev"; upper: number; lower: number }
  | { kind: "sym"; v: number }
  | { kind: "limits"; max: number; min: number };

export type DimTolSource = "field" | "suffix" | "text";

const NUM = "([0-9]+(?:[.,][0-9]+)?)";
const num = (s: string) => Number(s.replace(",", "."));
const sign = (s: string) => (s === "-" || s === "−" ? -1 : 1);

/** přípona kóty bez stoupání závitu („×1,5“) a doplňků Chytrých kót („)“, „ (=90)“) */
function tolPart(a: Extract<DrawingAnnotation, { type: "dim" }>): string {
  let s = a.suffix ?? "";
  if (a.prefix === "M") s = s.replace(/^×\d+(?:[.,]\d+)?/, "");
  return s.replace(/\)$/, "").replace(/ \(=[^()]*\)$/, "").trim();
}

/** Tolerance ze zápisu („H7“, „±0,1“, „+0,1/−0,05“, „+0,1 0“); null = zápis není tolerance. */
export function parseDimTol(s0: string): DimTol | null {
  const s = s0.trim().replace(/^\(|\)$/g, "").trim();
  if (!s) return null;
  const fit = fitOfSuffix(s);
  if (fit) return { kind: "fit", code: fit };
  let m = new RegExp(`^±\\s*${NUM}$`).exec(s);
  if (m) return { kind: "sym", v: num(m[1]) };
  m = new RegExp(`^([+\\-−])?\\s*${NUM}\\s*(?:/|\\s)\\s*([+\\-−])?\\s*${NUM}$`).exec(s);
  if (m && (m[1] || m[3])) {
    const a = sign(m[1] ?? "+") * num(m[2]);
    const b = sign(m[3] ?? "+") * num(m[4]);
    return { kind: "dev", upper: Math.max(a, b), lower: Math.min(a, b) };
  }
  // mezní rozměry v závorce „(20,1/19,95)“ – zápis fmtDimTol (popis díry nese toleranci textem)
  if (m && /^\(/.test(s0.trim())) return { kind: "limits", max: Math.max(num(m[2]), num(m[4])), min: Math.min(num(m[2]), num(m[4])) };
  return null;
}

/** Tolerance kóty a její zdroj; null = kóta toleranci nemá (platí nepředepsané tolerance listu). */
export function dimTolOf(a: DrawingAnnotation): { tol: DimTol; src: DimTolSource } | null {
  if (a.type !== "dim") return null;
  if (a.tolerance) return { tol: a.tolerance, src: "field" };
  const suf = parseDimTol(tolPart(a));
  if (suf) return { tol: suf, src: "suffix" };
  const t = (a.text ?? "").replace(/<>/g, " ").trim();
  // přepsaný text: tolerance za posledním číslem („Ø30 H7“, „50 ±0,1“)
  const m = /(±\s*[0-9][0-9.,]*|[+\-−]\s*[0-9][0-9.,]*\s*(?:\/|\s)\s*[+\-−]?\s*[0-9][0-9.,]*|\b[A-Za-z]{1,2}\d{1,2}(?:\/[A-Za-z]{1,2}\d{1,2})?)\s*$/.exec(t);
  const txt = m ? parseDimTol(m[1]) : null;
  return txt ? { tol: txt, src: "text" } : null;
}

/* ───────── R13 / R9b (vlna 24, kolo 4): předpona, přípona a text kóty s „<>“ ───────── */

const N = String.raw`\d+(?:[.,]\d+)?`;
/** tolerance zapsaná textem kdekoli v doplňku kóty: „±0,1“, „±0°30′“, „-0,1“, „+0,1/-0,05“, „+0,1 0“, „(20,1/19,95)“, „H7“, „H7/g6“ */
const TOL_TOKEN = new RegExp(String.raw`±\s*${N}\s*(?:°\s*(?:${N}\s*['′])?|['′])?|\(\s*${N}\s*\/\s*${N}\s*\)|[+\-−]\s*${N}(?:\s*(?:\/|\s)\s*[+\-−]?\s*${N})?|(?<![A-Za-z])[A-Za-z]{1,2}\d{1,2}(?:\/[A-Za-z]{1,2}\d{1,2})?(?![A-Za-z\d])`, "g");
/** počet „n× “ na začátku předpony (Chytré kóty: díry, stejné rozteče) */
const COUNT = /^\s*(\d+)\s*[×x]\s*/;
/** značka před hodnotou: Ø, M (závit), R, SR, SØ, □, zahloubení */
const SYMBOL = /^\s*(?:S\s*Ø|SR|Ø|⌀|M|R|□|⌴|⌵)\s*/;

/* ───────── R9b / R13 (vlna 24, kolo 6 – R4O1-2, R4O1-3): doplněk kóty tak, jak ho přečte dílna ───────── */

/** desetinné oddělovače podobné čárce, které NFKC nepřevede (˒ U+02D2, ‚ U+201A, arabská čárka a oddělovače) */
const SEP_LIKE: Readonly<Record<string, string>> = { "˒": ",", "‚": ",", "،": ",", "٫": ",", "٬": ",", "⸲": ",", "ꓹ": "," };
/** písmena zaměnitelná s číslicí (latinka, cyrilice, řečtina, arménština): O/o → 0, l/I → 1, З/з → 3, б → 6 */
const DIGIT_LIKE: Readonly<Record<string, string>> = { O: "0", o: "0", "О": "0", "о": "0", "Ο": "0", "ο": "0", "Օ": "0", "օ": "0", l: "1", I: "1", "ǀ": "1", "І": "1", "і": "1", "Ӏ": "1", "ӏ": "1", "ı": "1", "З": "3", "з": "3", "Ʒ": "3", "ʒ": "3", "Ȝ": "3", "ȝ": "3", "б": "6" };
const ND = /\p{Nd}/u;
/** hodnota desetinné číslice libovolného písma (Unicode: číslice 0–9 jsou souvislé řady po deseti) */
function ndValue(ch: string): number {
  let cp = ch.codePointAt(0)!;
  let n = 0;
  while (n < 9 && ND.test(String.fromCodePoint(cp - 1))) {
    cp--;
    n++;
  }
  return n;
}

/**
 * Text doplňku kóty, jak ho přečte dílna: NFKC (horní / dolní indexy ⁺⁰₋₁, plnošířkové ０ → ASCII), číslice jiných písem
 * (٠, ५ …) → 0–9, oddělovače podobné čárce (˒ ‚ ، ٫) → „,“ a slova jen z písmen zaměnitelných s číslicí a číslic („O“, „l“,
 * „O,l“, „З“) → číslice. `look` = znaky, které na listu vypadají jako číslice / znaménko / oddělovač, ale nejsou ASCII – kóta
 * s nimi ukazuje jinou hodnotu, než má geometrie (R13); `s` = přepis pro hledání tolerance (R9b).
 */
export function shopReading(s0: string): { s: string; look: string[] } {
  const look: string[] = [];
  let s = "";
  for (const ch of s0) {
    let c = SEP_LIKE[ch] ?? ch.normalize("NFKC");
    if (!/[0-9]/.test(c) && ND.test(ch)) c = String(ndValue(ch));
    if (c !== ch && /[0-9+\-−,.]/.test(c)) look.push(ch);
    s += c;
  }
  s = s.replace(/[\p{L}\p{N}.,]+/gu, (tok) => {
    const cs = [...tok];
    if (!cs.some((ch) => DIGIT_LIKE[ch]) || !cs.every((ch) => DIGIT_LIKE[ch] || /[0-9.,]/.test(ch))) return tok;
    look.push(...cs.filter((ch) => DIGIT_LIKE[ch]));
    return cs.map((ch) => DIGIT_LIKE[ch] ?? ch).join("");
  });
  return { s, look };
}

/**
 * Rozbor doplňků kóty (předpona, přípona, text s „<>“ = měřená hodnota): části, které tvoří Chytré kóty a příkazy (počet „n× “,
 * značka Ø / M / R, stoupání a toleranční třída závitu „×1,5-6g“, sražení „×45°“, „ (=celkem)“ stejných roztečí, závorka pomocné
 * kóty, slova bez číslic „TYP“), se vynechají; co zbude:
 *  - `tol` – tolerance zapsaná textem (R9b: patří do pole kóty, `výkres tolerance`),
 *  - `stray` – cizí číslice (R13: mění čtenou hodnotu – předpona „1“ u 20 = „120“, přípona „0“ u 80 = „800“, text „1<>“).
 * `value` = měřená hodnota (kontrola „ (=celkem)“ = počet × rozteč).
 */
export function dimAffixes(a: DrawingAnnotation, value?: number): { tol: string[]; stray: string[] } {
  const tol: string[] = [];
  const stray: string[] = [];
  if (a.type !== "dim") return { tol, stray };
  const thread = /^\s*\(?\s*(?:\d+\s*[×x]\s*)?M\s*$/.test(a.prefix ?? "");
  let count = 1;
  const pre = (s0: string) => {
    // R4O1-3: číslice jiných písem, indexy a písmena podobná číslici („l“ + 120 = „1120“) se čtou jako číslice
    const rd = shopReading(s0);
    let p = rd.s.replace(/^\s*\(\s*/, "");
    const c = COUNT.exec(p);
    if (c) {
      count = Number(c[1]);
      p = p.slice(c[0].length);
    }
    p = p.replace(SYMBOL, "");
    if (/\d/.test(p) || rd.look.length) stray.push(s0.trim());
  };
  const suf = (s0: string, th: boolean) => {
    // „ (=celkem)“ se hledá PŘED odebráním závorky pomocné kóty – jinak „(=30)“ ztratí „)“ a Chytrá kóta stejných roztečí
    // „2× 15 (=30)“ by byla „přepsaná“ (R13 ✗, souhra vr × Chytré kóty, kolo 4)
    // R4O1-2 / R4O1-3: tolerance horním / dolním indexem („ ⁺⁰˒²/₋₀˒₁“) i z písmen („ ±O,l“) je tolerance textem (R9b);
    // znak, který na listu vypadá jako číslice a není jí, mění čtenou hodnotu (R13)
    const rd = shopReading(s0);
    let s = rd.s;
    const tot = new RegExp(String.raw`\s*\(=\s*(${N})\s*\)(\s*\))?\s*$`).exec(s);
    if (tot) {
      // „n× rozteč (=celkem)“: celkem musí být počet × rozteč (jinak text lže o rozměru)
      if (value !== undefined && count > 1 && Math.abs(count * value - num(tot[1])) > Math.max(0.01, count * value * 1e-4)) stray.push(tot[0].trim());
      s = s.slice(0, tot.index) + (tot[2] ? ")" : "");
    }
    s = s.replace(/\)\s*$/, "");
    if (th) s = s.replace(new RegExp(String.raw`^\s*[×x]\s*${N}`), "").replace(/-\s*[3-9][A-Za-z](?:[3-9][A-Za-z])?/, "");
    s = s.replace(new RegExp(String.raw`[×x]\s*${N}\s*°`, "g"), " ");
    for (const m of s.matchAll(TOL_TOKEN)) tol.push(m[0].trim());
    s = s.replace(TOL_TOKEN, " ").replace(/\bmm\b/g, " ");
    if (/\d/.test(s) || rd.look.length) stray.push(s0.trim());
  };
  pre(a.prefix ?? "");
  // vlna 26: zápich „1,3 × Ø23,8“ z Chytrých kót (ne ruční přípona) – Ø ověřuje kontrola úplnosti z tělesa
  suf((a.auto || a.filled) && !thread ? (a.suffix ?? "").replace(new RegExp(String.raw`^\s*×\s*Ø\s*${N}`), "") : (a.suffix ?? ""), thread);
  const t = a.text ?? "";
  const at = t.indexOf("<>");
  if (at >= 0) {
    const before = t.slice(0, at);
    pre(before);
    suf(t.slice(at + 2).replace(/<>/g, " "), thread || /M\s*$/.test(before));
  }
  return { tol, stray };
}

/** kóta v závorce = pomocná (ISO 129-1): předpona „(“ (i s mezerou před ní) nebo přepsaný text „(…)“ */
export const isAuxDim = (a: DrawingAnnotation): boolean => a.type === "dim" && ((a.prefix ?? "").trimStart().startsWith("(") || /^\(.*\)$/.test((a.text ?? "").trim()));

/** text kóty, jak ho list ukáže (bez jádra – jako drawing.ts `dimLabel`): „<>“ = hodnota s předponou a příponou */
export function dimShownText(a: DrawingAnnotation, value: number): string {
  if (a.type !== "dim") return "";
  const v = (Math.round(value * 1000) / 1000).toLocaleString(cadLocale(), { maximumFractionDigits: 3, useGrouping: false });
  const sym = a.kind === "diameter" ? "Ø" : a.kind === "radius" ? "R" : "";
  const base = `${a.prefix ?? ""}${sym}${v}${a.kind === "angle" ? "°" : ""}${a.suffix ?? ""}${a.tolerance ? ` ${fmtDimTol(a.tolerance)}` : ""}`;
  return a.text != null ? a.text.split("<>").join(base) : base;
}

/**
 * R9 / R10 (vlna 24, kolo 4): věrohodnost strukturované tolerance k jmenovitému rozměru – null = v pořádku, jinak důvod.
 * Neplatná struktura (± ≤ 0, horní úchylka ≤ dolní, max ≤ min, pole ISO 286, které pro rozměr není) a zjevný nesmysl: dolní
 * mezní rozměr ≤ 0 nebo pásmo širší než IT18 i čtvrtina rozměru (±999 na Ø30).
 */
export function dimTolImplausible(t: DimTol, nominal: number): string | null {
  if (t.kind === "sym" && !(t.v > 0)) return tr("souměrná úchylka ±{0} musí být kladná", mm(t.v));
  if (t.kind === "dev" && !(t.upper > t.lower)) return tr("horní úchylka {0} musí být větší než dolní {1}", signed(t.upper), signed(t.lower));
  if (t.kind === "limits" && !(t.max > t.min && t.min > 0)) return tr("mezní rozměry {0}/{1}: horní musí být větší než dolní a dolní kladný", mm(t.max), mm(t.min));
  if (!(nominal > 0)) return null;
  // uložení dvojicí polí („H7/g6“ – kóta sestavy): každé pole musí být pro rozměr definované, pásma jsou z tabulek
  if (t.kind === "fit" && t.code.includes("/")) {
    const bad = t.code.split("/").find((z) => !fitDeviations(nominal, z.trim()));
    return bad ? tr("pole {0} není pro rozměr {1} mm v ISO 286 definováno", bad, mm(nominal)) : null;
  }
  const d = dimTolDeviations(t, nominal);
  if (!d) return t.kind === "fit" ? tr("pole {0} není pro rozměr {1} mm v ISO 286 definováno", t.code, mm(nominal)) : null;
  if (nominal + d.lower <= 1e-9) return tr("dolní mezní rozměr {0} mm není kladný – tolerance je větší než rozměr", mm(nominal + d.lower));
  const band = d.upper - d.lower;
  const it18 = nominal <= FIT_MAX_SIZE ? itValue(nominal, 18) / 1000 : 0;
  if (band > Math.max(it18, nominal / 4) + 1e-9) return tr("pásmo {0} mm je širší než IT18 i čtvrtina rozměru {1} mm – zjevně nesmyslná tolerance", mm(band), mm(nominal));
  return null;
}

/** Mezní úchylky [mm] tolerance k jmenovitému rozměru; null = pole ISO 286 mimo rozsah. */
export function dimTolDeviations(t: DimTol, nominal: number): { upper: number; lower: number } | null {
  if (t.kind === "sym") return { upper: t.v, lower: -t.v };
  if (t.kind === "dev") return { upper: t.upper, lower: t.lower };
  if (t.kind === "limits") return { upper: t.max - nominal, lower: t.min - nominal };
  const d = fitDeviations(nominal, t.code);
  return d ? { upper: d.upper / 1000, lower: d.lower / 1000 } : null;
}

const mm = (n: number) => (Math.round(n * 10000) / 10000).toLocaleString(cadLocale(), { maximumFractionDigits: 4, useGrouping: false });
const signed = (n: number) => (Math.abs(n) < 1e-9 ? "0" : `${n > 0 ? "+" : "−"}${mm(Math.abs(n))}`);

/** Zápis tolerance za hodnotou kóty: „H7“, „±0,1“, „+0,1/−0,05“, „(30,1/29,95)“. */
export function fmtDimTol(t: DimTol): string {
  if (t.kind === "fit") return t.code;
  if (t.kind === "sym") return `±${mm(t.v)}`;
  if (t.kind === "dev") return `${signed(t.upper)}/${signed(t.lower)}`;
  return `(${mm(t.max)}/${mm(t.min)})`;
}
