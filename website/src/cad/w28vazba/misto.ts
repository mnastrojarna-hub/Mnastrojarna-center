/**
 * ZV28-08: kde je chyba. Ze záznamu protokolu (data kolize, zaseknutí, překryvů listu, nebo souřadnice přímo ve větě) udělá
 * místo, na které umí okno najet a které jde nakreslit do obrázku: body v modelu, nebo polohu na listu výkresu.
 */
import type { Entry } from "../engine/protocol-types";
import { tr } from "../i18n";
import type { Vec3 } from "../types";
import type { SheetPlace } from "./mista-listu";

export type ModelMark = { at: Vec3; /** poloměr kroužku [mm] */ r?: number };
export type Spot = {
  /** pořadí od 1 (ukázat chybu N) */
  no: number;
  code: string;
  level: string;
  line: number | null;
  doc?: string;
  text: string;
  model?: ModelMark[];
  sheet?: SheetPlace[];
  /** poloha mechanismu: krok studie, ve kterém chyba nastala */
  step?: number;
};

const vec = (v: unknown): Vec3 | null => (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number" && Number.isFinite(x)) ? (v as Vec3) : null);
type Item = { at?: unknown; box?: unknown };
const mark = (i: Item): ModelMark[] => {
  const at = vec(i.at);
  if (!at) return [];
  const b = i.box as [unknown, unknown] | undefined;
  const [lo, hi] = Array.isArray(b) ? [vec(b[0]), vec(b[1])] : [null, null];
  return [{ at, ...(lo && hi ? { r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 } : {}) }];
};

const NUM = "(-?\\d+(?:[.,]\\d+)?)";
const TRIPLE = new RegExp(`\\[${NUM}; ${NUM}; ${NUM}\\]`, "g");
/** souřadnice zapsané ve větě hlášky „… u [-36; 0; 9]“ */
export const pointsIn = (text: string): Vec3[] => [...text.matchAll(TRIPLE)].map((m) => [1, 2, 3].map((i) => Number(m[i].replace(",", "."))) as Vec3);

/** místo jednoho záznamu; null = záznam místo nemá */
export function spotOf(e: Pick<Entry, "code" | "level" | "text" | "data" | "line" | "doc">): Omit<Spot, "no"> | null {
  if (e.level !== "warn" && e.level !== "error") return null;
  const d = (e.data ?? {}) as { places?: SheetPlace[]; items?: Item[]; rub?: Item[]; parts?: Item[]; step?: number; at?: unknown };
  const base = { code: e.code ?? "msg", level: e.level, line: e.line, ...(e.doc ? { doc: e.doc } : {}), text: e.text };
  if (Array.isArray(d.places) && d.places.length) return { ...base, sheet: d.places.slice(0, 12) };
  const own = vec(d.at);
  const list = own ? [{ at: own }] : (d.items ?? []).flatMap(mark).length ? d.items!.flatMap(mark) : d.rub?.length ? d.rub.flatMap(mark) : (d.parts ?? []).flatMap(mark);
  const model = (list.length ? list : pointsIn(e.text).map((at) => ({ at }))).slice(0, 12);
  return model.length ? { ...base, model, ...(typeof d.step === "number" ? { step: d.step } : {}) } : null;
}

/** očíslovaná místa chyb a upozornění běhu; stejné místo dvakrát = jednou */
export function spotsOf(entries: readonly Entry[]): Spot[] {
  const seen = new Set<string>();
  return entries
    .flatMap((e) => {
      const s = spotOf(e);
      const key = s && JSON.stringify([s.code, s.doc, s.model ?? s.sheet!.map((p) => [p.sheet, p.x, p.y])]);
      if (!s || seen.has(key!)) return [];
      seen.add(key!);
      return [s];
    })
    .sort((a, b) => Number(b.level === "error") - Number(a.level === "error"))
    .map((s, i) => ({ no: i + 1, ...s }));
}

/** krátký název chyby na tlačítko: začátek věty do první pomlčky nebo dvojtečky */
export const shortText = (t: string, max = 48): string => {
  const s = t.split(/ [–·] |: |; /)[0].trim() || t;
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};
const n = (v: number) => String(Math.round(v * 100) / 100 + 0).replace(".", ",");
/** „výkres „List 1“ [120; 84,5]“ / „[10; 0; 20]“ */
export function whereText(s: Pick<Spot, "model" | "sheet">): string {
  if (s.sheet) return tr("list „{0}“ {1}", s.sheet[0].sheet, s.sheet.slice(0, 4).map((p) => `[${n(p.x)}; ${n(p.y)}]`).join(" "));
  return (s.model ?? []).slice(0, 4).map((m) => `[${m.at.map(n).join("; ")}]`).join(" ");
}
export const spotLine = (s: Spot): string => ` ${s.no}. ${s.code}${s.line ? ` (${tr("řádek {0}", s.line)})` : ""} ${s.doc ? `„${s.doc}“ ` : ""}${whereText(s)} – ${s.text.length > 110 ? `${s.text.slice(0, 109)}…` : s.text}`;
export const spotKv = (s: Spot): string =>
  [`no=${s.no}`, `code=${s.code}`, ...(s.line ? [`line=${s.line}`] : []), ...(s.doc ? [`doc="${s.doc.replace(/"/g, "'")}"`] : []), ...(s.sheet ? [`sheet="${s.sheet[0].sheet.replace(/"/g, "'")}"`, `xy=${s.sheet.map((p) => `${p.x},${p.y}`).join(";")}`] : [`at=${s.model!.map((m) => m.at.map((v) => Math.round(v * 1e3) / 1e3 + 0).join(",")).join(";")}`]), ...(s.step !== undefined ? [`step=${s.step}`] : [])].join(" ");
