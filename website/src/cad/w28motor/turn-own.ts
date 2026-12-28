/**
 * Vlna 28 (KT28-10): vlastní kóty a popisy uživatele při otočení hlavního pohledu (`výkres auto`). Poloha poznámky je v mm pohledu;
 * po otočení ukazuje tentýž bod dílu jinam (a tatáž strana dílu může být v jiném pohledu). Poznámka proto jde s dílem – dřív zůstala
 * na místě, ztratila geometrii a zablokovala export.
 */
import { camOf, type DrawingOptions, type ViewKey, type ViewRotation } from "../drawing";
import type { DrawingAnnotation, Vec2, Vec3 } from "../types";

const KEYS: ViewKey[] = ["front", "top", "left", "right", "back", "bottom"];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const up = (c: { d: Vec3; x: Vec3 }): Vec3 => [c.d[1] * c.x[2] - c.d[2] * c.x[1], c.d[2] * c.x[0] - c.d[0] * c.x[2], c.d[0] * c.x[1] - c.d[1] * c.x[0]];

export function turnOwn(anns: DrawingAnnotation[], from: ViewRotation, to: ViewRotation, views: DrawingOptions["views"]): DrawingAnnotation[] {
  if (from === to) return anns;
  return anns.map((a) => {
    if (a.auto || (a.type !== "dim" && a.type !== "callout") || !KEYS.includes(a.view as ViewKey)) return a;
    const old = camOf(a.view as ViewKey, from);
    const key = [a.view as ViewKey, ...KEYS].find((k) => views?.[k] && dot(camOf(k, to).d, old.d) > 0.999);
    if (!key) return a;
    const now = camOf(key, to);
    // obraz otočený v rovině: násobek 90° (svislá osa listu míří dolů)
    const c = Math.round(dot(old.x, now.x));
    const s = Math.round(-dot(old.x, up(now)));
    if (Math.abs(c) + Math.abs(s) !== 1) return a;
    const at = (p: Vec2): Vec2 => [c * p[0] - s * p[1], s * p[0] + c * p[1]];
    const view = key as DrawingAnnotation["view"];
    if (a.type === "callout") return { ...a, view, tip: at(a.tip), at: at(a.at) } as DrawingAnnotation;
    const deg = (Math.atan2(s, c) * 180) / Math.PI;
    if (a.kind === "diameter" || a.kind === "radius") return { ...a, view, c: at(a.c), ang: a.ang + deg } as DrawingAnnotation;
    if (a.kind === "angle") {
      const q = a as unknown as Record<"a" | "b" | "a2" | "b2", Vec2> & { ang: number };
      return { ...a, view, a: at(q.a), b: at(q.b), a2: at(q.a2), b2: at(q.b2), ang: q.ang + deg } as DrawingAnnotation;
    }
    const l = a as unknown as { a: Vec2; b: Vec2; offset: number };
    const p = { ...a, view, a: at(l.a), b: at(l.b) } as Extract<DrawingAnnotation, { type: "dim"; kind: "aligned" | "horizontal" | "vertical" }>;
    if (a.kind === "aligned") return p;
    // odsazení míří kolmo ke kótě: vodorovná dolů (+y), svislá doprava (+x)
    const [ox, oy] = at(a.kind === "horizontal" ? [0, l.offset] : [l.offset, 0]);
    const flip = s !== 0;
    return { ...p, kind: flip ? (a.kind === "horizontal" ? "vertical" : "horizontal") : a.kind, offset: Math.abs(ox) > Math.abs(oy) ? ox : oy } as DrawingAnnotation;
  });
}
