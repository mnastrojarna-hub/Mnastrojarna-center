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
import { fitDeviations, fitOfSuffix } from "./drawing-fits";
import { cadLocale } from "./i18n";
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
