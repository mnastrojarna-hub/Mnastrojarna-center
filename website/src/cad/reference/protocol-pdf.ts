/**
 * Protokol 1 : 1 jako PDF (vlna 24, K2-6): tabulka položka po položce na stránkách A4 na šířku (stejný zapisovač jako výkres –
 * vektorové PDF s písmem Roboto). Dokud nejsou všechny položky SHODA nebo NEČITELNÉ, nese každá stránka vodoznak
 * „PRACOVNÍ – NEOVĚŘENO“ (korporátní červená) a stav v záhlaví. Za tabulkou následuje kontrolní výkres (příloha protokolu –
 * kóty na místech předlohy s čísly aN ze sloupce „Kóta“), u neověřeného protokolu se stejným vodoznakem.
 */
import type { DrawingResult, DText, Poly } from "../drawing";
import { tr } from "../i18n";
import type { Vec2 } from "../types";
import { kindName, readName, statusName, type RefInventory, type RefProtocol } from "./inventory";
import { classSummary, protocolOk } from "./protocol";

type Page = { sheet: { name: "A4"; w: number; h: number }; polys: Poly[]; texts: DText[] };
/** list výkresu jako stránka PDF */
export type SheetPage = Pick<DrawingResult, "sheet" | "polys" | "texts">;

const W = 297;
const H = 210;
const COLS: { key: string; w: number }[] = [
  { key: "id", w: 12 },
  { key: "kind", w: 20 },
  { key: "value", w: 52 },
  { key: "read", w: 22 },
  { key: "actual", w: 40 },
  { key: "status", w: 34 },
  { key: "ann", w: 14 },
  { key: "note", w: 83 },
];
const ROW = 5;
const SIZE = 2.6;

/** text oříznutý na šířku sloupce (přibližně 0,5 × výška písma na znak) */
const clip = (s: string, w: number, size = SIZE) => {
  const n = Math.max(3, Math.floor(w / (size * 0.5)));
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
};
const line = (a: Vec2, b: Vec2, layer: Poly["layer"] = "thin"): Poly => ({ pts: [a, b], layer });

/** stránky protokolu (rozložení tabulky) – testovatelné bez PDF */
export function protocolPages(p: RefProtocol, inv: RefInventory, o: { title: string; source: string }): Page[] {
  const ok = protocolOk(p);
  const pages: Page[] = [];
  const x0 = 10;
  const per = Math.floor((H - 40) / ROW) - 1;
  const chunks = Math.max(1, Math.ceil(p.rows.length / per));
  const it = new Map(inv.items.map((x) => [x.id, x]));
  for (let c = 0; c < chunks; c++) {
    const rows = p.rows.slice(c * per, (c + 1) * per);
    const polys: Poly[] = [];
    const texts: DText[] = [];
    texts.push({ x: x0, y: 14, s: tr("Protokol 1 : 1 – kontrola podle předlohy"), size: 5, bold: true });
    texts.push({ x: x0, y: 21, s: clip(`${o.title} · ${tr("předloha")} „${o.source}“ · ${p.at} · ${tr("strana {0}/{1}", c + 1, chunks)}`, 200, 3), size: 3 });
    texts.push({ x: W - 10, y: 14, s: ok ? tr("OVĚŘENO") : tr("PRACOVNÍ – NEOVĚŘENO"), size: 5, bold: true, anchor: "end", ...(ok ? {} : { brand: true }) });
    texts.push({ x: W - 10, y: 21, s: `SHODA ${p.counts.match} · NESHODA ${p.counts.mismatch} · CHYBÍ ${p.counts.missing} · NEČITELNÉ ${p.counts.illegible}`, size: 3, anchor: "end" });
    const y0 = 26;
    const head = [tr("ID"), tr("Druh"), tr("Předloha"), tr("Čitelnost"), tr("Výkres"), tr("Stav"), tr("Kóta"), tr("Poznámka")];
    let x = x0;
    const xs: number[] = [];
    for (const [i, col] of COLS.entries()) {
      xs.push(x);
      texts.push({ x: x + 1, y: y0 + ROW - 1.4, s: head[i], size: SIZE, bold: true });
      x += col.w;
    }
    const x1 = x;
    const yEnd = y0 + ROW * (rows.length + 1);
    for (let r = 0; r <= rows.length + 1; r++) polys.push(line([x0, y0 + r * ROW], [x1, y0 + r * ROW], r <= 1 ? "frame" : "thin"));
    for (const xv of [...xs, x1]) polys.push(line([xv, y0], [xv, yEnd]));
    rows.forEach((r, i) => {
      const y = y0 + ROW * (i + 2) - 1.4;
      const item = it.get(r.id);
      const where = item?.view ? `${tr("pohled {0}", item.view)}` : "";
      const cells = [r.id, kindName(r.kind), r.value, readName(r.read), r.actual ?? "", statusName(r.status), r.ann ?? "", [r.note ?? "", where].filter(Boolean).join(" · ")];
      cells.forEach((s, k) => texts.push({ x: xs[k] + 1, y, s: clip(s, COLS[k].w - 2), size: SIZE, ...(k === 5 && (r.status === "mismatch" || r.status === "missing") ? { bold: true, brand: true } : {}) }));
    });
    if (c === chunks - 1) {
      const cs = classSummary(p);
      if (cs) texts.push({ x: x0, y: Math.min(H - 8, yEnd + 6), s: clip(cs, W - 20, 2.8), size: 2.8 });
    }
    // vodoznak: stav „pracovní – neověřeno“ přes celou stránku, dokud nejsou všechny položky SHODA nebo NEČITELNÉ
    if (!ok) texts.push({ x: W / 2, y: H / 2 + 20, s: tr("PRACOVNÍ – NEOVĚŘENO"), size: 22, anchor: "middle", rotate: -20, brand: true, bold: true });
    pages.push({ sheet: { name: "A4", w: W, h: H }, polys, texts });
  }
  return pages;
}

/** příloha: list kontrolního výkresu, u neověřeného protokolu s vodoznakem „pracovní – neověřeno“ */
export function attachPage(sheet: SheetPage, ok: boolean): SheetPage {
  if (ok) return sheet;
  const { w, h } = sheet.sheet;
  return { ...sheet, texts: [...sheet.texts, { x: w / 2, y: h / 2, s: tr("PRACOVNÍ – NEOVĚŘENO"), size: Math.max(14, Math.min(w, h) / 9), anchor: "middle", rotate: -20, brand: true, bold: true }] };
}

/** protokol jako PDF (bajty); `attach` = kontrolní výkres za tabulkou */
export async function protocolPdf(p: RefProtocol, inv: RefInventory, o: { title: string; source: string; attach?: SheetPage[] }): Promise<Uint8Array> {
  const { drawingsToPdf } = await import("../pdf");
  const ok = protocolOk(p);
  const blob = await drawingsToPdf([...(protocolPages(p, inv, o) as unknown as SheetPage[]), ...(o.attach ?? []).map((x) => attachPage(x, ok))], tr("Protokol 1 : 1 – {0}", o.title), undefined, { subject: protocolOk(p) ? tr("ověřeno") : tr("pracovní – neověřeno"), keywords: `match=${p.counts.match} mismatch=${p.counts.mismatch} missing=${p.counts.missing} illegible=${p.counts.illegible}` });
  return new Uint8Array(await blob.arrayBuffer());
}
