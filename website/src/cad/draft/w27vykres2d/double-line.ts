/** Dvojitá čára: dvě rovnoběžné čáry v zadané šířce kolem kreslené osy (stěna, trubka, profil), konce uzavřené. */
import { tr } from "../../i18n";
import { kw, registerCommand, type CmdGen } from "../commands";
import { cross, dist, dot, sub, unit } from "../geom";
import type { NewEntity, Vec2 } from "../model";
import { axisLayer } from "./cmd-shape";
import { shopNumber } from "./measure";

/** lomená čára posunutá kolmo o `d` (vlevo +), v rozích na pokos */
export function offsetPath(pts: Vec2[], d: number, closed: boolean): Vec2[] {
  const n = pts.length;
  const dir = (i: number): Vec2 | null => (closed || (i >= 0 && i < n - 1) ? unit(sub(pts[(i + 1 + n) % n], pts[(i + n) % n])) : null);
  return pts.map((p, i) => {
    const a = dir(i - 1);
    const b = dir(i);
    const u = b ?? a!;
    if (!a || !b) return [p[0] - u[1] * d, p[1] + u[0] * d];
    // pokos: posun po ose úhlu; ostrý zpětný ohyb se zkrátí na trojnásobek šířky
    const k = d / Math.max(1 / 3, (1 + dot(a, b)) / 2);
    const m: Vec2 = [-(a[1] + b[1]) / 2, (a[0] + b[0]) / 2];
    return Math.abs(cross(a, b)) < 1e-12 && dot(a, b) > 0 ? [p[0] - b[1] * d, p[1] + b[0] * d] : [p[0] + m[0] * k, p[1] + m[1] * k];
  });
}
export function doubleLine(pts: Vec2[], w: number, closed: boolean): NewEntity[] {
  const l = offsetPath(pts, w / 2, closed);
  const r = offsetPath(pts, -w / 2, closed);
  if (closed) return [l, r].map((p) => ({ type: "polyline", pts: p, closed: true }) as NewEntity);
  return [{ type: "polyline", pts: [...l, ...r.reverse()], closed: true } as NewEntity];
}

const CLOSE = kw("close", "Uzavřít", "Close", "Schließen");
const UNDO = kw("undo", "Zpět", "Undo", "Zurück");
const AXIS = kw("axis", "S-osou", "With-axis", "Mit-Achse");
let lastW = 10;

registerCommand({
  id: "DLINE",
  names: { cs: ["dvojitá-čára"], en: ["dline", "mline"], de: ["doppellinie"] },
  alias: ["ML"],
  group: "draw",
  desc: () => tr("dvojitá čára (stěna, trubka, profil): šířka a body osy, konce se uzavřou; volby Uzavřít, Zpět, S-osou"),
  usage: () => tr("dvojitá-čára 20 0,0 100,0 100,60 | dvojitá-čára 20 s-osou 0,0 100,0 100,60 uzavřít"),
  run: function* (c): CmdGen {
    const w = yield { k: "dist", msg: tr("Vzdálenost obou čar"), def: lastW, min: 1e-6 };
    if (w.k !== "num") return;
    lastW = w.v;
    const pts: Vec2[] = [];
    let axis = false;
    let closed = false;
    for (;;) {
      const n = pts.length;
      const i = yield { k: "point", msg: n ? tr("Další bod osy") : tr("První bod osy"), ...(n ? { base: pts[n - 1] } : {}), none: n > 1, kw: [...(n > 2 ? [CLOSE] : []), ...(n ? [UNDO] : []), ...(axis ? [] : [AXIS])], preview: (q) => (n && dist(q, pts[n - 1]) > 1e-9 ? doubleLine([...pts, q], w.v, false) : []) };
      if (i.k === "point") {
        if (!n || dist(i.p, pts[n - 1]) > 1e-9) pts.push(i.p);
        continue;
      }
      if (i.k === "kw" && i.id === "undo") {
        pts.pop();
        continue;
      }
      if (i.k === "kw" && i.id === "axis") {
        axis = true;
        continue;
      }
      closed = i.k === "kw" && i.id === "close";
      break;
    }
    if (pts.length < 2) return c.reject(tr("dvojitá čára potřebuje aspoň dva body"));
    for (const e of doubleLine(pts, w.v, closed)) c.tx.add(e);
    if (axis) c.tx.add({ type: "polyline", pts, ...(closed ? { closed: true } : {}), layer: axisLayer(c) } as NewEntity);
    const L = pts.reduce((s, p, i) => s + (i ? dist(p, pts[i - 1]) : closed ? dist(p, pts[pts.length - 1]) : 0), 0);
    c.log(tr("✓ dvojitá čára {0} mm, délka osy {1}", shopNumber(w.v), shopNumber(L)));
  },
});
