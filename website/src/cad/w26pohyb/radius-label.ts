/**
 * Vlna 26 N21-04: popisek poloměru proti skutečné geometrii 2D výkresu. Oblouk třemi body dal R6,1881, odkaz psal „R6“ a výkres
 * mlčel. Odkaz (nebo kóta s přepsaným textem) „R…“ / „Ø…“, jehož šipka leží na oblouku či kružnici, se porovná s jejím
 * poloměrem; odchylka nad zaokrouhlení popisku = ⚠. Popisek zaokrouhlený na desetiny či setiny (R6,2 a R6,19) je v pořádku.
 */
import { mtextPlain } from "../draft/annot/mtext";
import { angleOf, dist, normA, onSweep, pointInPoly, rad, sub, TAU, type Affine } from "../draft/geom";
import { findBlock, insertItemXfs } from "../draft/layout/blocks";
import type { DInsert, DViewport } from "../draft/layout/types";
import { vpPolygon, vpXf } from "../draft/layout/util";
import { polylineCurves } from "../draft/kinds-core";
import type { CmdCtx } from "../draft/commands";
import type { DraftEntity, DraftModel, DPolyline, Vec2 } from "../draft/model";
import { tr } from "../i18n";

export type RadiusMismatch = { id: string; target: string; label: string; r: number; text: string };
/** `r` = poloměr tam, kde leží šipka; `real` = skutečný poloměr geometrie (oblouk viděný výřezem na papíře) */
type Round = { id: string; c: Vec2; r: number; a0: number; sweep: number; real?: number };

const fmt = (v: number) => String(Math.round(v * 1e4) / 1e4).replace(".", ",");

function rounds(list: readonly DraftEntity[]): Round[] {
  const out: Round[] = [];
  for (const e of list) {
    if (e.type === "circle") out.push({ id: e.id, c: e.c, r: e.r, a0: 0, sweep: TAU });
    else if (e.type === "arc") out.push({ id: e.id, c: e.c, r: e.r, a0: normA(rad(e.a0)), sweep: normA(rad(e.a1 - e.a0)) || TAU });
    else if (e.type === "polyline") for (const k of polylineCurves(e as DPolyline)) if (k.k === "arc") out.push({ id: e.id, c: k.c, r: k.r, a0: k.a0, sweep: k.sweep });
  }
  return out;
}

/** oblouky přenesené shodností nebo podobností (nestejné měřítko dělá elipsu – ta poloměr nemá) */
function carried(rs: readonly Round[], x: Affine, real: boolean, id?: string): Round[] {
  const [sx, sy] = [Math.hypot(x[0], x[1]), Math.hypot(x[2], x[3])];
  if (Math.abs(sx - sy) > 1e-6 * sx || Math.abs(x[0] * x[2] + x[1] * x[3]) > 1e-6 * sx * sy || sx < 1e-12) return [];
  const flip = x[0] * x[3] - x[1] * x[2] < 0;
  const rot = Math.atan2(x[1], x[0]);
  return rs.map((q) => ({ id: id ?? q.id, c: [x[0] * q.c[0] + x[2] * q.c[1] + x[4], x[1] * q.c[0] + x[3] * q.c[1] + x[5]], r: q.r * sx, a0: normA(flip ? rot - q.a0 - q.sweep : rot + q.a0), sweep: q.sweep, ...(real ? { real: q.real ?? q.r } : {}) }));
}
/** oblouky seznamu včetně vložených bloků (i vnořených); poloměr = skutečný po měřítku vložení */
function allRounds(m: DraftModel, list: readonly DraftEntity[], depth = 0): Round[] {
  const out = rounds(list);
  if (depth > 8) return out;
  for (const e of list) {
    if (e.type !== "insert") continue;
    const ins = e as unknown as DInsert;
    const b = findBlock(m, ins.block);
    if (!b) continue;
    const inner = allRounds(m, b.entities, depth + 1);
    if (inner.length) for (const x of insertItemXfs(ins, b.base ?? [0, 0])) out.push(...carried(inner, x, false, e.id));
  }
  return out;
}

/** hodnota popisku: „R6“, „4× R6,5“, „Ø13 H7“, „%%c13“ → poloměr a dovolená odchylka poloměru */
export function radiusOfLabel(text: string): { r: number; tol: number; label: string } | null {
  const m = /^\s*(?:\d+\s*[×x]\s*)?(R|SR|Ø|ø|⌀|%%c)\s*(\d+(?:[.,](\d+))?)(?![\d,.])/iu.exec(text);
  if (!m) return null;
  const k = /r$/i.test(m[1]) ? 1 : 0.5;
  // celé číslo na výkrese znamená přesnou hodnotu (R6 není R6,19) – zaokrouhlení nejvýš na desetinu
  return { r: k * parseFloat(m[2].replace(",", ".")), tol: k * 0.5 * 10 ** -Math.max(1, m[3]?.length ?? 0) + 1e-9, label: m[0].trim() };
}

function checkSpace(list: readonly DraftEntity[], arcs: () => Round[], only?: string): RadiusMismatch[] {
  const labels = list.filter((e) => (!only || e.id === only) && e.type === "leader" && (e as unknown as { text?: string }).text);
  if (!labels.length) return [];
  const rs = arcs();
  const out: RadiusMismatch[] = [];
  for (const e of labels) {
    const l = e as unknown as { id: string; text: string; pts: Vec2[]; arrowSize?: number };
    const want = radiusOfLabel(mtextPlain(l.text).join(" "));
    if (!want) continue;
    const tip = l.pts[0];
    const hit = rs.filter((q) => {
      const near = Math.min(0.25 * (l.arrowSize ?? 2.5), 0.05 * q.r) + 1e-6;
      return Math.abs(dist(tip, q.c) - q.r) <= near && onSweep(angleOf(sub(tip, q.c)), q.a0, q.sweep, near / q.r);
    });
    // šipka v místě, kde se potkává víc oblouků: stačí, že popisek sedí na jeden z nich
    if (!hit.length || hit.some((q) => Math.abs((q.real ?? q.r) - want.r) <= want.tol)) continue;
    const q = hit.reduce((a, b) => (Math.abs(dist(tip, a.c) - a.r) <= Math.abs(dist(tip, b.c) - b.r) ? a : b));
    const dia = /^[^R]*[Øø⌀%]/u.test(want.label);
    out.push({ id: l.id, target: q.id, label: want.label, r: q.real ?? q.r, text: tr("odkaz {0} píše „{1}“, ale {2} má {3} – opravte popisek, nebo geometrii (poloměr změříte: 2d výpis {2}); hodnotu z geometrie píše sama kóta-poloměr {2}", l.id, want.label, q.id, dia ? `Ø${fmt(2 * (q.real ?? q.r))}` : `R${fmt(q.real ?? q.r)}`) });
  }
  return out;
}

/**
 * popisky poloměru / průměru, které neodpovídají oblouku pod šipkou – model, obsah bloků i listy rozvržení (`only` = jen tato
 * entita). Odkaz může mířit na oblouk vloženého bloku a z papíru na oblouk modelu ve výřezu (porovná se skutečný poloměr).
 */
export const radiusMismatches = (m: DraftModel, only?: string): RadiusMismatch[] => [
  ...checkSpace(m.entities, () => allRounds(m, m.entities), only),
  ...(m.blocks ?? []).flatMap((b) => checkSpace(b.entities, () => allRounds(m, b.entities), only)),
  ...(m.layouts ?? []).flatMap((l) =>
    checkSpace(
      l.entities,
      () => {
        const vps = l.entities.filter((e) => (e.type as string) === "viewport" && (e as unknown as DViewport).on !== false) as unknown as DViewport[];
        const model = vps.length ? allRounds(m, m.entities) : [];
        return [...allRounds(m, l.entities), ...vps.flatMap((v) => ((poly) => carried(model, vpXf(v), true).filter((q) => pointInPoly([q.c[0] + q.r * Math.cos(q.a0), q.c[1] + q.r * Math.sin(q.a0)], poly) || pointInPoly([q.c[0] + q.r * Math.cos(q.a0 + q.sweep / 2), q.c[1] + q.r * Math.sin(q.a0 + q.sweep / 2)], poly)))(vpPolygon(v)))];
      },
      only,
    ),
  ),
];

/** řádky do `2d stav` (bez ⚠ na začátku – výpis stavu není hláška běhu) */
export function radiusStatusLines(m: DraftModel, max = 10): string[] {
  const list = radiusMismatches(m);
  if (!list.length) return [];
  return [tr("Popisky poloměru mimo geometrii ({0}):", list.length), ...list.slice(0, max).map((x) => `  · ${x.text}`), ...(list.length > max ? [tr("  … a dalších {0}", list.length - max)] : [])];
}

const warnLine = (x: RadiusMismatch) => tr("⚠ Popisek poloměru: {0}", x.text);

/** hláška hned v příkazu odkazu – stejná v pásu i v textu */
export function logRadiusLabel(c: CmdCtx, id: string): void {
  const bad = radiusMismatches(c.tx.model, id)[0];
  if (!bad) return;
  const line = warnLine(bad);
  c.log(line);
  const codes = ((c as CmdCtx & { _logCodes?: Record<string, string> })._logCodes ??= {});
  codes[line] = "draft.radius-label";
  c.out("logCodes", codes);
}

/** nesoulady, které příkaz způsobil jinak než novým odkazem (změna textu, poloměru, posun) a ještě nejsou v protokolu */
export function newRadiusLines(before: DraftModel, after: DraftModel, log: readonly string[]): string[] {
  const now = radiusMismatches(after);
  if (!now.length) return [];
  const old = new Set(radiusMismatches(before).map((x) => x.text));
  return now.filter((x) => !old.has(x.text)).map(warnLine).filter((l) => !log.includes(l));
}
