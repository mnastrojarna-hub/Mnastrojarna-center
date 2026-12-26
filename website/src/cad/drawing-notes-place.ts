/**
 * Poznámky a odkazové čáry na listu (vlna 24 kolo 3, C2): volný text patří do bloku nad razítkem (R4) – i u člověka je to
 * výchozí umístění nástroje „Text“; odkazová čára poznámky nesmí křížit jiný pohled ani izometrii a nesmí vést přes půl listu.
 * Čisté funkce nad výsledkem výkresu (`res.tables`, `res.views`, `res.isoRect`).
 */
import { annToSheet, type DrawingResult } from "./drawing";
import type { DrawingIssue } from "./drawing-issues";
import { tr } from "./i18n";
import type { DrawingAnnotation, Vec2 } from "./types";

type Rect = { x: number; y: number; w: number; h: number };
/** řádkování volného textu nad razítkem [× výška písma] */
const LINE = 1.6;

/**
 * Výchozí místo dalšího řádku volného textu (mm listu, y dolů – účaří vlevo): nad razítkem (a kusovníkem / tabulkami nad ním),
 * zarovnáno s levým okrajem razítka, nad posledním textem, který tam už je.
 */
export function notesBlockAt(res: Pick<DrawingResult, "tables" | "frameRect" | "sheet">, anns: readonly DrawingAnnotation[], size = 3.5): Vec2 {
  const tables = res.tables ?? [];
  const title = tables.find((t) => t.kind === "title");
  const fr = res.frameRect ?? { x: 20, y: 10, w: res.sheet.w - 30, h: res.sheet.h - 20 };
  const x = title ? title.x + 1.5 : fr.x + fr.w - 178.5;
  // horní okraj sloupce nad razítkem: razítko a tabulky, které nad ním leží ve stejném sloupci
  const col = tables.filter((t) => title && t.x < title.x + title.w && t.x + t.w > title.x);
  let top = col.length ? Math.min(...col.map((t) => t.y)) : fr.y + fr.h - 50;
  // texty, které už v bloku nad razítkem jsou (účaří v pásu 60 mm nad horním okrajem sloupce)
  for (const a of anns) {
    if (a.type !== "text" || a.view !== "sheet") continue;
    if (a.at[0] < x - 2 || a.at[0] > x + (title?.w ?? 178)) continue;
    if (a.at[1] > top + 0.5 || a.at[1] < top - 60) continue;
    top = Math.min(top, a.at[1] - (a.size || 3.5));
  }
  return [x, top - (LINE - 1) * size - 1.5];
}

/** úsečka × obdélník (Liang–Barsky, dotyk okrajem se nepočítá) */
function segHitsRect(p: Vec2, q: Vec2, r: Rect, pad = 0.5): boolean {
  const [x0, y0, x1, y1] = [r.x + pad, r.y + pad, r.x + r.w - pad, r.y + r.h - pad];
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  let t0 = 0;
  let t1 = 1;
  for (const [pp, qq] of [[-dx, p[0] - x0], [dx, x1 - p[0]], [-dy, p[1] - y0], [dy, y1 - p[1]]] as [number, number][]) {
    if (Math.abs(pp) < 1e-12) {
      if (qq < 0) return false;
      continue;
    }
    const t = qq / pp;
    if (pp < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

export type LeaderProblem = { ann: DrawingAnnotation; why: "view" | "iso" | "long"; view?: string; len: number };

/**
 * Odkazové čáry poznámek, geometrických tolerancí a drsností (popisek → šipka) na listu: kříží jiný pohled / izometrii, nebo
 * jsou delší než polovina šířky rámu.
 */
export function leaderProblems(res: Pick<DrawingResult, "views" | "isoRect" | "frameRect" | "sheet">, anns: readonly DrawingAnnotation[]): LeaderProblem[] {
  const out: LeaderProblem[] = [];
  const half = ((res.frameRect?.w ?? res.sheet.w) as number) / 2;
  for (const a of anns) {
    if ((a.type !== "note" && a.type !== "gdt" && a.type !== "roughness") || !a.leader) continue;
    const P = annToSheet(res.views, a.view, a.at);
    const T = annToSheet(res.views, a.view, a.leader);
    const len = Math.hypot(T[0] - P[0], T[1] - P[1]);
    const other = res.views.find((v) => v.key !== a.view && segHitsRect(P, T, { x: v.px, y: v.py, w: v.w * v.s, h: v.h * v.s }));
    if (other) out.push({ ann: a, why: "view", view: other.key, len });
    else if (res.isoRect && segHitsRect(P, T, res.isoRect)) out.push({ ann: a, why: "iso", len });
    else if (len > half) out.push({ ann: a, why: "long", len });
  }
  return out;
}

const VIEW_CS: Record<string, string> = { front: "přední", back: "zadní", top: "horní", bottom: "spodní", left: "levý", right: "pravý", section: "řez A–A" };
const label = (a: DrawingAnnotation) => (a.type === "note" ? `„${a.text}“` : a.type === "gdt" ? a.value : a.type === "roughness" ? a.ra : a.type);

/** text jednoho problému */
export function leaderProblemText(x: LeaderProblem): string {
  const fmt = (n: number) => String(Math.round(n)).replace(".", ",");
  return x.why === "view" ? tr("odkaz {0} kříží pohled {1}", label(x.ann), tr(VIEW_CS[x.view ?? ""] ?? x.view ?? "")) : x.why === "iso" ? tr("odkaz {0} kříží izometrii", label(x.ann)) : tr("odkaz {0} je dlouhý {1} mm – přes půl listu", label(x.ann), fmt(x.len));
}

/** ⚠ hlášení listu: odkazová čára přes jiný pohled / izometrii / přes půl listu (rada: popisek blíž k ploše) */
export function leaderIssue(res: Pick<DrawingResult, "views" | "isoRect" | "frameRect" | "sheet">, anns: readonly DrawingAnnotation[], sheetId?: string): DrawingIssue | null {
  const ps = leaderProblems(res, anns);
  if (!ps.length) return null;
  const text = tr("odkazové čáry: {0} – popisek posuňte blíž k ploše (výkres upravit <id> posun=\"dx dy\" nebo táhnout myší); odkaz nesmí křížit jiný pohled ani vést přes půl listu", ps.map(leaderProblemText).join("; "));
  return { level: "warn", code: "drawing.overlap", kind: "other", text, data: { leaders: ps.map((x) => ({ id: x.ann.id, why: x.why, view: x.view, len: Math.round(x.len) })) }, ...(sheetId ? { sheetId } : {}) };
}
