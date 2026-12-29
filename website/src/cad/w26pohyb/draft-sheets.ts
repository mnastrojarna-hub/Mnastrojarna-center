/**
 * Vlna 26 N21-03: na kterých listech (rozvrženích) je text 2D dokumentu vidět. Limity poznámek (5 řádků) a odkazů s popisem (8)
 * platí pro LIST, ne pro celý projekt: výrobní sada se 7 formáty má na každém své poznámky. Text modelu se počítá na každém
 * rozvržení, jehož výřez ho ukazuje; text mimo všechny výřezy zůstává v prostoru modelu (vlastní „list“) – limit nejde obejít.
 */
import { pointInPoly, type Affine } from "../draft/geom";
import type { DraftEntity, DraftModel, Vec2 } from "../draft/model";
import type { DViewport } from "../draft/layout/types";
import { vpPolygon, vpXf } from "../draft/layout/util";

const at = (f: Affine, p: Vec2): Vec2 => [f[0] * p[0] + f[2] * p[1] + f[4], f[1] * p[0] + f[3] * p[1] + f[5]];

/** list → kolikrát je na něm prvek vidět */
export type OnSheets = Map<string, number>;
export const MODEL_SHEET = "model";

const anchor = (e: DraftEntity): Vec2 | null => {
  const x = e as { p?: Vec2; c?: Vec2; at?: Vec2; pts?: Vec2[]; a?: Vec2 };
  return x.p ?? x.at ?? x.pts?.[x.pts.length - 1] ?? x.c ?? x.a ?? null;
};

export function sheetsOfSpace(m: DraftModel): (space: string, e: DraftEntity) => OnSheets {
  const layouts = m.layouts ?? [];
  const vps = layouts.flatMap((l) => l.entities.filter((e): e is DraftEntity & DViewport => (e.type as string) === "viewport" && (e as unknown as DViewport).on !== false).map((v) => ({ sheet: l.id, xf: vpXf(v), poly: vpPolygon(v), frozen: new Set(v.frozenLayers ?? []) })));
  return (space, e) => {
    if (space.startsWith("layout:")) return new Map([[space.slice(7), 1]]);
    if (space !== "model") return new Map();
    const p = anchor(e);
    const on = new Set(vps.filter((v) => !v.frozen.has(e.layer ?? "0") && (!p || pointInPoly(at(v.xf, p), v.poly))).map((v) => v.sheet));
    return on.size ? new Map([...on].map((s) => [s, 1])) : new Map([[MODEL_SHEET, 1]]);
  };
}
/** součet dvou rozpisů s násobkem */
export function addSheets(into: OnSheets, add: OnSheets, k = 1): OnSheets {
  for (const [s, n] of add) into.set(s, (into.get(s) ?? 0) + n * k);
  return into;
}
export const sheetName = (m: DraftModel, key: string): string | null => m.layouts?.find((l) => l.id === key)?.name ?? null;
