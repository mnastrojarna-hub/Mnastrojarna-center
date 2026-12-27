/** Díry výkresu (DD27-11): zápis „9“, „9/15“, „M8“, „M8-průchozí“, „M8-imbus“, „M8-zapuštěný“ → kružnice, závit, osy. */
import { tr } from "../../i18n";
import { ISO10642, ISO4762, METRIC } from "../../library/tables";
import type { NewEntity, Vec2 } from "../model";
import { evalNumber } from "../units";
import { shopNumber } from "./measure";

/** průměr zahloubení pro šroub s válcovou hlavou (DIN 974-1, řada 1) */
const CBORE: Record<string, number> = { M3: 6.5, M4: 8, M5: 10, M6: 11, M8: 15, M10: 18, M12: 20, M14: 24, M16: 26, M18: 30, M20: 33, M22: 36, M24: 40, M27: 46, M30: 50, M36: 58 };

export type HoleSpec = {
  /** průměr díry (u závitu malý průměr) */
  d: number;
  /** závit: velký průměr */
  thread?: number;
  /** zahloubení nebo zapuštění (větší kružnice) */
  big?: number;
  label: string;
};
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** přečte zápis díry; chybný = výjimka s vysvětlením */
export function parseHole(s0: string): HoleSpec {
  const s = s0.trim().replace(/^[øØ⌀]\s*/, "");
  const m = /^m\s*(\d+(?:[.,]\d+)?)(?:\s*[x×]\s*(\d+(?:[.,]\d+)?))?(?:[\s-]+(.+))?$/i.exec(s);
  if (m) {
    const n = Number(m[1].replace(",", "."));
    const key = `M${n}`;
    const t = METRIC[key];
    const what = fold(m[3] ?? "");
    const p = m[2] ? Number(m[2].replace(",", ".")) : t?.p;
    if (!what || /^(zavit|thread|gewinde)/.test(what)) {
      if (!p) throw new Error(tr("závit {0}: chybí stoupání, napište například {0}x1", key));
      return { d: +(n - 1.0825 * p).toFixed(3), thread: n, label: m[2] ? `${key}×${shopNumber(p)}` : key };
    }
    if (!t) throw new Error(tr("šroub {0} v tabulce není – jsou: {1}", key, Object.keys(METRIC).join(", ")));
    if (/^(pruchozi|through|clear|durch)/.test(what)) return { d: t.dh, label: `Ø${shopNumber(t.dh)}` };
    if (/^(imbus|valcov|zahloub|cbore|counterbore|socket|zylinder|senkung)/.test(what)) return { d: t.dh, big: CBORE[key] ?? (ISO4762[key]?.dk ?? t.d * 1.5) + 2, label: tr("{0} imbus", key) };
    if (/^(zapust|csink|countersink|csunk|senk)/.test(what)) {
      const dk = ISO10642[key]?.dk;
      if (!dk) throw new Error(tr("zapuštěná hlava {0} v tabulce není", key));
      return { d: t.dh, big: +(dk * 1.05).toFixed(1), label: tr("{0} zapuštěný", key) };
    }
    throw new Error(tr("neznámý druh díry „{0}“ – závit, průchozí, imbus, zapuštěný", m[3]));
  }
  const [a, b] = s.split("/").map((x) => evalNumber(x.replace(",", ".")));
  if (!(a > 0) || (b !== undefined && !(b > 0))) throw new Error(tr("díra „{0}“: napište průměr (9), průměr a zahloubení (9/15) nebo závit (M8)", s0));
  if (b !== undefined && b <= a) throw new Error(tr("zahloubení musí být větší než díra"));
  return { d: a, ...(b !== undefined ? { big: b } : {}), label: b !== undefined ? `Ø${shopNumber(a)}/Ø${shopNumber(b)}` : `Ø${shopNumber(a)}` };
}

/** prvky jedné díry; `axes` = vrstva os (null = bez os), `ang` [°] = natočení os */
export function holeEntities(h: HoleSpec, c: Vec2, axes: string | null, ang = 0): NewEntity[] {
  const out: NewEntity[] = [{ type: "circle", c, r: h.d / 2 }];
  if (h.thread) out.push({ type: "arc", c, r: h.thread / 2, a0: 100, a1: 10, lineweight: 0.25 } as NewEntity);
  if (h.big) out.push({ type: "circle", c, r: h.big / 2 });
  if (axes !== null) {
    const r = Math.max(h.d, h.thread ?? 0, h.big ?? 0) / 2;
    const e = r + Math.max(1.5, Math.min(6, r * 0.3));
    const lt = { layer: axes, ltscale: Math.max(0.05, Math.min(1, (2 * e) / 60)) };
    for (const a of [ang, ang + 90]) {
      const u: Vec2 = [Math.cos((a * Math.PI) / 180) * e, Math.sin((a * Math.PI) / 180) * e];
      out.push({ type: "line", a: [c[0] - u[0], c[1] - u[1]], b: [c[0] + u[0], c[1] + u[1]], ...lt } as NewEntity);
    }
  }
  return out;
}

/** drážka se dvěma půlkruhy mezi středy a, b */
export function slotEntity(a: Vec2, b: Vec2, w: number): NewEntity {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const n: Vec2 = [(-(b[1] - a[1]) / d) * (w / 2), ((b[0] - a[0]) / d) * (w / 2)];
  return { type: "polyline", closed: true, pts: [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]], bulges: [0, 1, 0, 1] };
}

/** zalomená čára přerušení: přesah na obou stranách a „blesk“ uprostřed */
export function breakLine(a: Vec2, b: Vec2, size: number): NewEntity {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u: Vec2 = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  const at = (t: number, v: number): Vec2 => [a[0] + u[0] * t - u[1] * v, a[1] + u[1] * t + u[0] * v];
  const m = d / 2;
  return { type: "polyline", pts: [at(-size, 0), at(m - size / 2, 0), at(m - size / 6, size), at(m + size / 6, -size), at(m + size / 2, 0), at(d + size, 0)], lineweight: 0.25 } as NewEntity;
}
