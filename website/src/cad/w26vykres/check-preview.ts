/**
 * Vlna 26 (N22-08): kontrolní náhled sestavy – PDF listů sestavy s razítkem „JEN PRO KONTROLU“ na každé straně a na konci se
 * seznamem dílů bez platného výkresu a otevřených bodů. Slouží k prohlídce rozpracované sestavy; výrobní export
 * (`výkres export`) neúplné sestavy dál odmítá, náhled se do záznamu výstupů nepíše a stav výstupu nemění.
 */
import type { PartLookup } from "../asm-refresh";
import type { DrawingResult, DText } from "../drawing";
import { exportSheets, renderSheet } from "../drawing-export";
import { sheetOptions, type DrawingCompute, type DrawingExtras } from "../drawing-agent";
import { sheetDimCheck } from "../drawing-dimcheck";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { docLevel, levelExtras } from "../w26podsestavy/bom-level";
import { partSheets, sheetStateText, type PartSheet } from "./attach";

type Page = Pick<DrawingResult, "sheet" | "polys" | "texts" | "warnings"> & { frameRect?: DrawingResult["frameRect"] };
export const PREVIEW_UNIT = "state:preview";
export const previewStamp = (missing: number, incomplete = false): string => (incomplete ? tr("NEÚPLNÉ – JEN PRO KONTROLU, NENÍ PRO VÝROBU (seznam na konci)") : missing ? tr("JEN PRO KONTROLU – NENÍ PRO VÝROBU · díly bez platného výkresu: {0} (seznam na konci)", missing) : tr("JEN PRO KONTROLU – NENÍ PRO VÝROBU"));

function stamped<T extends Page>(p: T, text: string): T {
  const fr = p.frameRect ?? { x: 20, y: 10, w: p.sheet.w - 30, h: p.sheet.h - 20 };
  const mark = (y: number): DText => ({ x: fr.x + 2, y, s: text, size: 3.5, bold: true, brand: true, layer: "text", u: PREVIEW_UNIT });
  // nahoře i dole v okraji listu mimo rám (ISO 5457): nic nepřekryje a nezmizí ani při oříznutí jednoho okraje
  return { ...p, texts: [...p.texts, mark(Math.max(3.6, fr.y - 3)), mark(Math.min(p.sheet.h - 1.5, fr.y + fr.h + 5.5))] };
}

/** zalomení textu na šířku sloupce (Roboto ≈ 0,52 výšky na znak) */
function wrap(s: string, w: number, size: number): string[] {
  const max = Math.max(8, Math.floor(w / (0.52 * size)));
  const out: string[] = [];
  let cur = "";
  for (const word of s.split(/\s+/)) {
    if (cur && cur.length + 1 + word.length > max) {
      out.push(cur);
      cur = word;
    } else cur = cur ? `${cur} ${word}` : word;
    while (cur.length > max) {
      out.push(cur.slice(0, max));
      cur = cur.slice(max);
    }
  }
  return cur ? [...out, cur] : out;
}

/** strany A4 na výšku: díly bez platného výkresu (pozice, název, číslo, ks, stav) a ostatní otevřené body */
export function listPages(title: string, asm: boolean, parts: readonly (PartSheet & { pos?: number })[], open: readonly string[]): Page[] {
  const [W, H, L, R, T, B] = [210, 297, 20, 200, 10, 287];
  const pages: Page[] = [];
  let p!: Page;
  let y = 0;
  const line = (x1: number, y1: number, x2: number, y2: number, thin = true) => p.polys.push({ pts: [[x1, y1], [x2, y2]], layer: thin ? "dim" : "frame" });
  const text = (x: number, s: string, o: Partial<DText> = {}) => p.texts.push({ x, y, s, size: 3, layer: "text", ...o });
  const open1 = () => {
    p = { sheet: { name: "A4", w: W, h: H }, polys: [], texts: [], warnings: [], frameRect: { x: L, y: T, w: R - L, h: B - T } };
    for (const [a, b, c, d] of [[L, T, R, T], [R, T, R, B], [R, B, L, B], [L, B, L, T]]) line(a, b, c, d, false);
    pages.push(p);
    y = T + 9;
    text(L + 4, tr("Kontrolní náhled – {0}", title), { size: 5, bold: true });
    y += 9;
  };
  const need = (h: number) => {
    if (y + h > B - 4) open1();
  };
  open1();
  if (asm) {
    text(L + 4, parts.length ? tr("Díly bez platného výkresu ({0})", parts.length) : tr("Každý vyráběný díl má výkres ze stejné geometrie."), { bold: true, size: 3.5 });
    y += 6;
  } else if (!open.length) text(L + 4, tr("Bez otevřených bodů."), { bold: true, size: 3.5 });
  const col = [L + 4, L + 14, L + 66, L + 104, L + 114];
  if (parts.length) {
    [tr("Poz."), tr("Název"), tr("Číslo výkresu"), tr("Ks"), tr("Stav")].forEach((s, i) => text(col[i], s, { size: 2.5, bold: true }));
    y += 1.6;
    line(L + 4, y, R - 4, y);
    y += 4;
  }
  for (const x of parts) {
    const cells = [[x.pos ? String(x.pos) : "–"], wrap(x.name, 50, 3), wrap(x.number ?? "–", 36, 3), [String(x.qty)], wrap(sheetStateText(x), R - 4 - col[4], 3)];
    const n = Math.max(...cells.map((c) => c.length));
    need(4.2 * n + 2);
    const y0 = y;
    cells.forEach((c, i) => c.forEach((s, k) => ((y = y0 + 4.2 * k), text(col[i], s))));
    y = y0 + 4.2 * (n - 1) + 1.6;
    line(L + 4, y, R - 4, y);
    y += 4.4;
  }
  if (open.length) {
    y += 4;
    need(12);
    text(L + 4, tr("Otevřené body listu ({0})", open.length), { bold: true, size: 3.5 });
    y += 6;
    for (const o of open) {
      const ls = wrap(o, R - L - 12, 3);
      need(4.2 * ls.length + 1);
      ls.forEach((s, i) => (text(i ? L + 7 : L + 4, i ? s : `– ${s}`), (y += 4.2)));
      y += 1;
    }
  }
  return pages;
}

export type CheckPreview = { sheets: Page[]; missing: PartSheet[]; open: string[] };

/** listy sestavy s razítkem + seznam; výrobní kontroly se neobcházejí – co by export odmítl, je v seznamu otevřených bodů */
export async function checkPreview(d: CadDoc, compute: DrawingCompute, extras: DrawingExtras, partOf?: PartLookup): Promise<CheckPreview> {
  const asm = d.kind === "assembly";
  if (!d.drawings?.length) throw new Error(asm ? tr("sestava nemá list – nejdřív výkres auto") : tr("díl nemá list – nejdřív výkres auto"));
  const missing = (asm ? partSheets(d, partOf, extras.subOf) : []).filter((x) => x.state !== "ok");
  const posOf = new Map((levelExtras(extras, docLevel(d)).bom ?? []).map((r) => [r.name, r.pos]));
  const open: string[] = [];
  const sheets: Page[] = [];
  const idx = exportSheets(d, "all");
  for (const i of idx) {
    const s = await renderSheet(d, i, compute, extras, {});
    sheets.push(s.out);
    // AU28-29: u dílu každý chybějící rozměr zvlášť a celým jménem, ne jen zkrácený souhrn
    const miss = asm ? [] : (sheetDimCheck(d, s.out, s.anns, sheetOptions(d.drawings![i]))?.items ?? []).filter((q) => q.status === "missing" || q.status === "partial");
    const gaps = miss.map((q) => tr("chybí kóta: {0}", q.label) + (q.why ? ` (${q.why})` : ""));
    for (const w of [...s.warnings, ...gaps]) open.push(idx.length > 1 ? `${s.name}: ${w}` : w);
  }
  const list = listPages(d.name, asm, missing.map((m) => ({ ...m, ...(posOf.has(m.name) ? { pos: posOf.get(m.name) } : {}) })).sort((a, b) => (a.pos ?? 1e9) - (b.pos ?? 1e9)), [...new Set(open)]);
  return { sheets: [...sheets, ...list].map((p) => stamped(p, previewStamp(missing.length, !asm && open.length > 0))), missing, open: [...new Set(open)] };
}
