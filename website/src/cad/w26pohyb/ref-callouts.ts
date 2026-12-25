/**
 * Vlna 26, N20-02: kóty předlohy bez entit kót (PDF), které nemají rovnoběžnou kótovací čáru – poloměr s odkazem („4× R8“),
 * úhel („30°“) a sražení („2×45°“). Dřív se buď ztratily, nebo se porovnaly s náhodnou čárou vedle textu.
 */
import type { GeomItem, TextItem } from "../reference/geom";
import type { RefDim } from "../reference/types";
import type { Vec2 } from "../draft/model";
import { parseDimText } from "../draft/io/dimtext";

const RADIUS = /^(?:\d+\s*[x×*]\s*)?R\s*\d+(?:[.,]\d+)?(?:\s*(?:[A-Za-z]{1,2}\d{1,2}|±\s*[\d.,]+|[+−-]\s*[\d.,]+(?:\s*\/?\s*[+−-]?\s*[\d.,]+)?))?$/;
const ANGLE = /^(?:\d+\s*[x×*]\s*)?\(?\d+(?:[.,]\d+)?\s*°(?:\s*±\s*[\d.,]+\s*°?)?\)?$/;
const CHAMFER = /^(?:\d+\s*[x×*]\s*)?\d+(?:[.,]\d+)?\s*[x×*]\s*\d+(?:[.,]\d+)?\s*°$/;

/** kóta poloměru má oblouk (odkazová čára od textu končí na něm); úhel a sražení se jen přečtou (měření „nekontroluje se“) */
export function leaderDims(texts: readonly TextItem[], geom: readonly GeomItem[], sheetOf: (p: Vec2) => number, skip: (t: TextItem) => boolean): { dim: RefDim; r?: number }[] {
  const lines = geom.flatMap((g) => (g.curve.k === "line" && g.lt !== "center" ? [g.curve] : []));
  const arcs = geom.flatMap((g) => (g.curve.k === "arc" && g.lt !== "center" ? [g.curve] : []));
  const out: { dim: RefDim; r?: number }[] = [];
  for (const t of texts) {
    if (t.attrib || t.acm || skip(t)) continue;
    const s = t.s.trim();
    const info = parseDimText(s);
    if (info.value === undefined) continue;
    const base = { id: t.top, sheet: sheetOf(t.p), text: info.text, value: info.value, decimals: info.decimals, ...(info.count && info.count > 1 ? { count: info.count } : {}), ...(info.tol ? { tol: info.tol } : {}), ...(info.fit ? { fit: info.fit } : {}), at: t.p, check: "none" as const };
    if (CHAMFER.test(s) && info.chamfer) out.push({ dim: { ...base, kind: "text", chamfer: info.chamfer } });
    else if (ANGLE.test(s)) out.push({ dim: { ...base, kind: "angular" } });
    else if (RADIUS.test(s)) {
      const a = (t.rot * Math.PI) / 180;
      const w = 0.7 * t.h * s.length;
      // text v souřadnicích podél čáry písma (odkaz může být šikmý i s textem)
      const near = (p: Vec2) => {
        const dx = p[0] - t.p[0];
        const dy = p[1] - t.p[1];
        const u = dx * Math.cos(a) + dy * Math.sin(a);
        const v = -dx * Math.sin(a) + dy * Math.cos(a);
        return u >= -2 * t.h && u <= w + 2 * t.h && v >= -1.5 * t.h && v <= 2 * t.h;
      };
      let hit: { c: Vec2; r: number; d: number } | undefined;
      for (const l of lines)
        for (const [p, q] of [[l.a, l.b], [l.b, l.a]] as [Vec2, Vec2][]) {
          if (!near(p)) continue;
          for (const k of arcs) {
            const d = Math.abs(Math.hypot(q[0] - k.c[0], q[1] - k.c[1]) - k.r);
            if (d <= Math.max(0.3, 0.03 * k.r) && (!hit || d < hit.d)) hit = { c: k.c, r: k.r, d };
          }
        }
      if (hit) out.push({ dim: { ...base, kind: "radius", radius: true, center: hit.c, p2: [hit.c[0] + hit.r, hit.c[1]], raw: hit.r }, r: hit.r });
    }
  }
  return out;
}
