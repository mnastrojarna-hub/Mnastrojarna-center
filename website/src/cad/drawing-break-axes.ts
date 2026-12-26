/**
 * Přerušení pohledu přes osu díry (vlna 25, kolo 3 – A15 / nález opravné stopy u W7). Čistá funkce bez jádra.
 *
 * Přerušený pohled vynechá úsek `od…do`; osa díry, která v úseku (nebo na jeho kraji) leží, v pohledu není – Chytré kóty
 * kótu polohy k ní v přerušeném pohledu (a v pohledech v téže promítací čáře) nepřegenerují a poloha díry pak zůstane
 * jen v tabulce děr nebo v jiném pohledu. Dřív se to stalo tiše. Podle ISO 128-30 se přerušuje úsek stálého průřezu mezi
 * prvky – příkaz proto vydá ⚠ s osami, které úsek zasáhl, a navrhne nejdelší volný úsek mezi nimi.
 */
import type { DrawingResult, PlacedView } from "./drawing";
import { tr } from "./i18n";
import type { Vec3 } from "./types";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const fmt = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",").replace(/^-/, "−");

/** díry (vnitřní celé válce) s osou napříč směrem přerušení, jejichž průřez zasahuje do úseku od…do (souřadnice pohledu) */
export function breakHoleAxes(res: Pick<DrawingResult, "brep">, v: Pick<PlacedView, "cam">, axis: "x" | "y", from: number, to: number): { c: number; r: number; n: number }[] {
  const g = res.brep;
  if (!g || !v.cam) return [];
  const dir = axis === "x" ? v.cam.x : cross(v.cam.d, v.cam.x);
  const out: { c: number; r: number; n: number }[] = [];
  for (const c of g.cyls) {
    if (c.ext || (c.sweep ?? 2 * Math.PI) < 1.5 * Math.PI || Math.abs(dot(c.dir, dir)) > 1e-3) continue;
    const k = dot(c.p, dir);
    if (k + c.r < from - 1e-6 || k - c.r > to + 1e-6) continue;
    const e = out.find((x) => Math.abs(x.c - k) < 1e-3 && Math.abs(x.r - c.r) < 1e-3);
    if (e) e.n++;
    else out.push({ c: k, r: c.r, n: 1 });
  }
  return out.sort((a, b) => a.c - b.c);
}

/** nejdelší volný úsek mezi průřezy děr uvnitř od…do (okraj 1 mm), nebo null */
export function freeStretch(holes: readonly { c: number; r: number }[], from: number, to: number): [number, number] | null {
  const busy = holes.map((h) => [h.c - h.r - 1, h.c + h.r + 1] as [number, number]).sort((a, b) => a[0] - b[0]);
  let best: [number, number] | null = null;
  let at = from;
  for (const [a, b] of [...busy, [to, to] as [number, number]]) {
    const lo = at;
    const hi = Math.min(a, to);
    if (hi - lo > 1 && (!best || hi - lo > best[1] - best[0])) best = [lo, hi];
    at = Math.max(at, b);
  }
  return best;
}

/** ⚠ řádek protokolu příkazu `výkres přerušení`, nebo null (úsek neprochází žádnou osou díry) */
export function breakAxisWarning(res: Pick<DrawingResult, "brep">, v: Pick<PlacedView, "cam" | "key">, cmd: { axis: "x" | "y"; from: number; to: number }, n: number, viewName: string): string | null {
  const hs = breakHoleAxes(res, v, cmd.axis, cmd.from, cmd.to);
  if (!hs.length) return null;
  const list = hs.map((h) => `${h.n > 1 ? `${h.n}× ` : ""}Ø${fmt(2 * h.r)} (${cmd.axis} ${fmt(h.c)})`).join(", ");
  const free = freeStretch(hs, cmd.from, cmd.to);
  const fix = free
    ? tr("výkres přerušení smazat {0} a výkres přerušení {1} {2} od {3} do {4}", n, viewName, cmd.axis, fmt(Math.ceil(free[0])), fmt(Math.floor(free[1])))
    : tr("výkres přerušení smazat {0} a přerušení v úseku bez děr", n);
  return tr("⚠ přerušení {0} vede osou díry {1} – kóty polohy k těmto osám v přerušeném pohledu (a v pohledech v téže promítací čáře) Chytré kóty nepřegenerují; polohu pak určuje jen tabulka děr nebo jiný pohled. Přerušte úsek stálého průřezu mezi prvky (ISO 128-30): {2}", n, list, fix);
}
