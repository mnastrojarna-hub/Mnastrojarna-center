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
    // tatáž strana dílu, jinak pohled na ni zezadu (zrcadlený obraz týchž hran)
    const seen = (g: number) => [a.view as ViewKey, ...KEYS].find((k) => views?.[k] && dot(camOf(k, to).d, old.d) * g > 0.999);
    const key = seen(1) ?? seen(-1);
    if (!key) return a;
    const now = camOf(key, to);
    // obraz otočený v rovině o násobek 90°, popř. zrcadlený (svislá osa listu míří dolů)
    const [ou, nu] = [up(old), up(now)];
    const M = [dot(old.x, now.x), -dot(ou, now.x), -dot(old.x, nu), dot(ou, nu)].map((v) => Math.round(v) || 0);
    if (Math.abs(M[0]) + Math.abs(M[1]) !== 1) return a;
    const at = (p: Vec2): Vec2 => [M[0] * p[0] + M[1] * p[1], M[2] * p[0] + M[3] * p[1]];
    /** směr odkazu / polohy oblouku ve stupních */
    const turn = (ang: number) => {
      const [x, y] = at([Math.cos((ang * Math.PI) / 180), Math.sin((ang * Math.PI) / 180)]);
      return (Math.atan2(y, x) * 180) / Math.PI;
    };
    const view = key as DrawingAnnotation["view"];
    if (a.type === "callout") return { ...a, view, tip: at(a.tip), at: at(a.at) } as DrawingAnnotation;
    if (a.kind === "diameter" || a.kind === "radius") return { ...a, view, c: at(a.c), ang: turn(a.ang) } as DrawingAnnotation;
    if (a.kind === "angle") {
      const q = a as unknown as Record<"a" | "b" | "a2" | "b2", Vec2> & { ang: number };
      return { ...a, view, a: at(q.a), b: at(q.b), a2: at(q.a2), b2: at(q.b2), ang: turn(q.ang) } as DrawingAnnotation;
    }
    const l = a as unknown as { a: Vec2; b: Vec2; offset: number };
    const p = { ...a, view, a: at(l.a), b: at(l.b) } as Extract<DrawingAnnotation, { type: "dim"; kind: "aligned" | "horizontal" | "vertical" }>;
    if (a.kind === "aligned") return p;
    // odsazení míří kolmo ke kótě: vodorovná dolů (+y), svislá doprava (+x)
    const [ox, oy] = at(a.kind === "horizontal" ? [0, l.offset] : [l.offset, 0]);
    const flip = M[0] === 0;
    return { ...p, kind: flip ? (a.kind === "horizontal" ? "vertical" : "horizontal") : a.kind, offset: Math.abs(ox) > Math.abs(oy) ? ox : oy } as DrawingAnnotation;
  });
}
