/**
 * Technické podmínky na výkresu (vlna 26, N19-19a): řádky z modelu (`CadDoc.functional` druhu `condition`), odkazy „TP n“ k plochám
 * a kresba tabulky – nad razítkem (č., podmínka, místo / operace, kontrola), nebo na samostatném listu i se sloupci pro zápis
 * výsledku. Text se láme podle skutečné šířky písma, nic se nekrátí.
 */
import type { DText, PmiMark, Poly } from "../drawing";
import { textWidth } from "../drawing-symbols";
import { tr } from "../i18n";
import { fmt } from "../springs/types";
import type { CadDoc, FunctionalMark } from "../types";
import { facesOf } from "./tech-faces";

export type TechRow = { n: number; text: string; place: string; check: string };

const SIZE = 2.5;
const LINE = 3.5;
const PAD = 1.9;
const HEAD = 5;

const num = (v: number) => fmt(v);

export const techMarks = (doc: Pick<CadDoc, "functional">): FunctionalMark[] => (doc.functional ?? []).filter((m) => m.kind === "condition" && m.text);

/** místo a operace podmínky pro tabulku; číslo plochy modelu na papír nepatří – nahrazuje ho odkaz „TP n“ na výkresu */
export function techPlace(doc: Pick<CadDoc, "features" | "components">, m: FunctionalMark, n: number, sheet = true): string {
  const f = m.feature ? (doc.features.find((x) => x.id === m.feature)?.name ?? doc.components?.find((x) => x.id === m.feature)?.name ?? tr("prvek už v modelu není")) : "";
  const faces = facesOf(m).map((x) => ({ n: x.face!.index + 1, dia: x.geom?.t === "cyl" ? `Ø${num(2 * x.geom.r)}` : "" }));
  const face = !faces.length ? "" : sheet ? [faces.length > 1 ? tr("plochy s odkazem TP {0} ({1}×)", n, faces.length) : tr("plocha s odkazem TP {0}", n), ...new Set(faces.map((x) => x.dia))].filter(Boolean).join(", ") : faces.map((x) => [`F${x.n}`, x.dia].filter(Boolean).join(" ")).join(", ");
  return [face, f, m.place ?? "", m.operation ? tr("operace {0}", m.operation) : ""].filter(Boolean).join(" · ") || tr("celý díl");
}

/** jeden řádek výpisu: „1. F3 Ø20 · operace broušení: Bez rysek (kontrola: vizuálně)“ */
export const techLine = (d: Pick<CadDoc, "features" | "components">, m: FunctionalMark, n: number): string => `${n}. ${techPlace(d, m, n, false)}: ${m.text}${m.check ? tr(" (kontrola: {0})", m.check) : ""}`;

export const techRowsOf = (doc: Pick<CadDoc, "functional" | "features" | "components" | "kind">): TechRow[] =>
  techMarks(doc).map((m, i) => ({ n: i + 1, text: m.text!, place: techPlace(doc, m, i + 1) === tr("celý díl") && doc.kind === "assembly" ? tr("celá sestava") : techPlace(doc, m, i + 1), check: m.check ?? "–" }));

/** odkazy k plochám: víc podmínek téže plochy = jeden odkaz „TP 1, 3“ */
export function techPmi(doc: Pick<CadDoc, "functional" | "kind">): PmiMark[] {
  if (doc.kind === "assembly" || doc.kind === "draft") return [];
  const by = new Map<number, { id: string; geom?: FunctionalMark["geom"]; n: number[] }>();
  techMarks(doc).forEach((m, i) =>
    facesOf(m).forEach((x, k) => {
      const g = by.get(x.face!.index);
      if (g) g.n.push(i + 1);
      else by.set(x.face!.index, { id: k ? `${m.id}-${k + 1}` : m.id, ...(x.geom ? { geom: x.geom } : {}), n: [i + 1] });
    }),
  );
  return [...by].map(([face, { id, geom, n }]) => ({ id, kind: "note", face, text: `TP ${n.join(", ")}`, ...(geom ? { geom } : {}) }));
}

/** zalomení textu do šířky (mm); slovo delší než sloupec se rozdělí */
export function wrapText(s: string, w: number, size = SIZE): string[] {
  const out: string[] = [];
  let cur = "";
  for (let word of s.trim().split(/\s+/)) {
    if (cur && textWidth(`${cur} ${word}`, size) <= w) {
      cur += ` ${word}`;
      continue;
    }
    if (cur) out.push(cur);
    while (textWidth(word, size) > w && word.length > 1) {
      let k = word.length - 1;
      while (k > 1 && textWidth(word.slice(0, k), size) > w) k--;
      out.push(word.slice(0, k));
      word = word.slice(k);
    }
    cur = word;
  }
  if (cur || !out.length) out.push(cur);
  return out;
}

type Col = { t: string; w: number; get: (r: TechRow) => string };
const columns = (w: number, form: boolean): Col[] => {
  const k = form ? [0.05, 0.35, 0.22, 0.17, 0.11, 0.1] : [0.06, 0.42, 0.29, 0.23];
  const all: Omit<Col, "w">[] = [
    { t: tr("Č."), get: (r) => String(r.n) },
    { t: tr("Podmínka"), get: (r) => r.text },
    { t: tr("Místo / operace"), get: (r) => r.place },
    { t: tr("Kontrola"), get: (r) => r.check },
    { t: tr("Výsledek"), get: () => "" },
    { t: tr("Podpis"), get: () => "" },
  ];
  return k.map((x, i) => ({ ...all[i], w: x * w }));
};
const rowLines = (cols: Col[], r: TechRow) => cols.map((c) => wrapText(c.get(r), c.w - 2.4));
const rowH = (lines: string[][], form: boolean) => Math.max(form ? 9 : 0, Math.max(...lines.map((l) => l.length)) * LINE + PAD);

/** výška tabulky [mm]; `form` = kontrolní tabulka samostatného listu (sloupce Výsledek a Podpis, vyšší řádky) */
export function techTableHeight(rows: readonly TechRow[] | undefined, w: number, form = false): number {
  if (!rows?.length) return 0;
  const cols = columns(w, form);
  return 2 * HEAD + rows.reduce((h, r) => h + rowH(rowLines(cols, r), form), 0) + (form ? 0 : 3);
}

/** Tabulka shora dolů od `y0` v šířce `w`; vrací dolní hranu. */
export function drawTechTable(x: number, y0: number, w: number, rows: readonly TechRow[], polys: Poly[], texts: DText[], form = false): number {
  const cols = columns(w, form);
  let y = y0 + HEAD;
  texts.push({ x: x + 1.5, y: y - 1.4, s: form ? tr("Technické podmínky – kontrolní tabulka") : tr("Technické podmínky"), size: 2.8, bold: true, anchor: "start", layer: "text" });
  const line = (yy: number, width?: number) => polys.push({ layer: "title", ...(width ? { width } : {}), pts: [[x, yy], [x + w, yy]] });
  line(y);
  let cx = x;
  for (const c of cols) {
    texts.push({ x: cx + 1.2, y: y + HEAD - 1.5, s: c.t, size: SIZE, bold: true, anchor: "start", layer: "text" });
    cx += c.w;
  }
  y += HEAD;
  line(y, 0.5);
  for (const r of rows) {
    const lines = rowLines(cols, r);
    cx = x;
    cols.forEach((c, i) => {
      lines[i].forEach((s, k) => s && texts.push({ x: cx + 1.2, y: y + LINE * (k + 1) - 0.2, s, size: SIZE, anchor: "start", layer: "text" }));
      cx += c.w;
    });
    y += rowH(lines, form);
    line(y);
  }
  cx = x;
  for (const c of cols.slice(0, -1)) {
    cx += c.w;
    polys.push({ layer: "title", pts: [[cx, y0 + HEAD], [cx, y]] });
  }
  polys.push({ layer: "frame", width: 0.7, pts: [[x, y0], [x + w, y0], [x + w, y], [x, y], [x, y0]] });
  return y;
}
