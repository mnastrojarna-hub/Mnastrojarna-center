/**
 * OP28: co prvek bere z náčrtu (vysunutí, rotace, tažení, šablonování, žebro a stejné operace pro plochy) – jeden popis pro
 * klikání křivek v modelu, pro formulář i pro kontrolu uzavřenosti. Prvek bez vybraného náčrtu se neuloží, jen čeká na výběr.
 */
import { tr } from "../i18n";
import type { Feature, SketchEntity, Vec2 } from "../types";
import type { SketchF } from "./chosen";

export type SketchPick = { sketchId: string; curves?: string[] };
export type SketchRole = {
  id: "profile" | "path" | "sections";
  label: string;
  /** z těchto křivek vzniká těleso, obrys tedy musí být uzavřený */
  closed: boolean;
  /** jde vybrat jen část křivek náčrtu */
  partial: boolean;
};

const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x) : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** Které náčrty prvek potřebuje; prázdné = prvek z náčrtu nevzniká. */
export function sketchRoles(f: Feature): SketchRole[] {
  const profile = (closed: boolean, partial = true): SketchRole => ({ id: "profile", label: tr("Profil"), closed, partial });
  const path: SketchRole = { id: "path", label: tr("Dráha"), closed: false, partial: false };
  switch (f.type) {
    case "extrude":
    case "revolve":
      return [profile(!f.thin)];
    case "sweep":
      return f.circleRadius != null ? [path] : [profile(!f.thin), path];
    case "loft":
      return [{ id: "sections", label: tr("Profily (v pořadí)"), closed: !f.thin, partial: false }];
    case "rib":
      return [profile(false, false)];
    case "ext":
      if (f.ext === "surf.extrude" || f.ext === "surf.revolve") return [profile(false)];
      if (f.ext === "surf.sweep") return [profile(false), path];
      if (f.ext === "surf.planar") return [profile(true, false)];
      if (f.ext === "surf.loft") return [{ id: "sections", label: tr("Křivky (skici v pořadí)"), closed: false, partial: false }];
      return [];
    default:
      return [];
  }
}

const KEYS = { profile: ["sketchId", "profileId"], path: ["pathId"], sections: ["sketchIds"] } as const;
const bag = (f: Feature): Record<string, unknown> => (f.type === "ext" ? f.data : (f as unknown as Record<string, unknown>));
const keyOf = (f: Feature, role: SketchRole["id"]) => (role === "profile" && (f.type === "sweep" || (f.type === "ext" && f.ext === "surf.sweep")) ? KEYS.profile[1] : KEYS[role][0]);

export function picksOf(f: Feature, role: SketchRole["id"]): SketchPick[] {
  const d = bag(f);
  const v = d[keyOf(f, role)];
  if (role === "sections") return ids(v).map((sketchId) => ({ sketchId }));
  if (!str(v)) return [];
  const curves = role === "profile" ? ids(d.curves) : [];
  return [{ sketchId: str(v), ...(curves.length ? { curves } : {}) }];
}

export function patchPicks(f: Feature, role: SketchRole["id"], picks: SketchPick[]): Partial<Feature> {
  const key = keyOf(f, role);
  const p: Record<string, unknown> = role === "sections" ? { [key]: picks.map((x) => x.sketchId) } : { [key]: picks[0]?.sketchId ?? "" };
  if (role === "profile" && (picks[0]?.curves?.length || bag(f).curves)) p.curves = picks[0]?.curves?.length ? picks[0].curves : undefined;
  return (f.type === "ext" ? { data: { ...f.data, ...p } } : p) as Partial<Feature>;
}

/** Nový prvek bere jen to, co uživatel předem vybral; bez výběru zůstane pole prázdné a čeká na klepnutí. */
export function withPick(f: Feature, pick: SketchPick | null): Feature {
  let out = f;
  sketchRoles(f).forEach((r, i) => {
    const p = i === 0 && pick ? [r.partial ? pick : { sketchId: pick.sketchId }] : [];
    out = { ...out, ...patchPicks(out, r.id, p) } as Feature;
  });
  return out;
}

/** Klepnutí na křivku: celá skica, nebo přidat / odebrat jednu křivku. */
export function clickPick(role: SketchRole, picks: SketchPick[], hit: { sketch: SketchF; entity: string }, mode: "whole" | "curves", chain = false): SketchPick[] {
  const id = hit.sketch.id;
  if (role.id === "sections") return picks.some((p) => p.sketchId === id) ? picks.filter((p) => p.sketchId !== id) : [...picks, { sketchId: id }];
  if (mode === "whole" || !role.partial) return [{ sketchId: id }];
  const cur = picks[0]?.sketchId === id ? picks[0].curves : undefined;
  if (chain) return [{ sketchId: id, curves: [...new Set([...(cur ?? []), ...chainOf(hit.sketch.entities, hit.entity)])] }];
  if (!cur) return [{ sketchId: id, curves: [hit.entity] }];
  const next = cur.includes(hit.entity) ? cur.filter((x) => x !== hit.entity) : [...cur, hit.entity];
  return next.length ? [{ sketchId: id, curves: next }] : [];
}

const JOIN = 0.2;
export function curveEnds(e: SketchEntity): [Vec2, Vec2] | null {
  if (e.type === "line") return [e.a, e.b];
  if (e.type === "arc") return [e.a, e.c];
  if ((e.type === "polyline" || e.type === "spline") && !e.closed && e.points.length >= 2) return [e.points[0], e.points[e.points.length - 1]];
  return null;
}
/** Všechny křivky navazující na `id` (i přes drobnou mezeru, kterou jde dopojit). */
export function chainOf(entities: SketchEntity[], id: string, tol = JOIN): string[] {
  const list = entities.filter((e) => !e.construction && e.type !== "point");
  const out = new Set([id]);
  const todo = [id];
  while (todo.length) {
    const cur = list.find((e) => e.id === todo[todo.length - 1]);
    todo.pop();
    const a = cur && curveEnds(cur);
    if (!a) continue;
    for (const e of list) {
      const b = !out.has(e.id) && curveEnds(e);
      if (!b || !a.some((p) => b.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol))) continue;
      out.add(e.id);
      todo.push(e.id);
    }
  }
  return [...out];
}

/** Co prvku z náčrtu chybí (text pro formulář), jinak null. */
export function sketchMissing(f: Feature): string | null {
  for (const r of sketchRoles(f)) {
    const n = picksOf(f, r.id).length;
    if (r.id === "sections" && n < 2) return f.type === "loft" && (f.startPoint || f.endPoint) && n === 1 ? null : tr("Vyberte alespoň dvě skici, které se mají spojit.");
    if (n) continue;
    if (r.id === "path") return tr("Vyberte skicu s dráhou.");
    if (r.id === "profile") return r.partial ? tr("Vyberte skicu nebo její křivky.") : tr("Vyberte skicu.");
  }
  return null;
}

/** Totéž jen jako plocha (skořepina z neuzavřeného obrysu); null = pro tenhle prvek to nejde. */
export function asSurface(f: Feature): { ext: string; data: Record<string, unknown> } | null {
  const curves = "curves" in f && f.curves?.length ? { curves: f.curves } : {};
  switch (f.type) {
    case "extrude":
      return { ext: "surf.extrude", data: { sketchId: f.sketchId, ...curves, distance: f.distance, symmetric: !!f.symmetric, reverse: !!f.reverse, ...(f.dir && f.dir.kind !== "angle" ? { dir: f.dir } : {}) } };
    case "revolve":
      return { ext: "surf.revolve", data: { sketchId: f.sketchId, ...curves, angle: f.angle, axis: f.axisDef ?? { kind: f.axis === "x" ? "sketchX" : "sketchY" } } };
    case "sweep":
      return f.circleRadius != null ? null : { ext: "surf.sweep", data: { profileId: f.profileId, pathId: f.pathId, ...curves, frenet: !!f.frenet } };
    case "loft":
      return f.sketchIds.length < 2 ? null : { ext: "surf.loft", data: { sketchIds: f.sketchIds, ruled: !!f.ruled } };
    default:
      return null;
  }
}

/** Skici k výběru ze seznamu: před prvkem, nepotlačené; bez `all` jen ty, které ještě žádný jiný prvek nepoužil (a ty vybrané). */
export function sketchChoices(features: readonly Feature[], f: Feature, all: boolean): SketchF[] {
  const at = features.findIndex((x) => x.id === f.id);
  const before = at < 0 ? features : features.slice(0, at);
  const idsOf = (x: Feature) => sketchRoles(x).flatMap((r) => picksOf(x, r.id).map((p) => p.sketchId));
  const mine = new Set(idsOf(f));
  const used = new Set(all ? [] : features.filter((x) => x.id !== f.id).flatMap(idsOf));
  return before.filter((x): x is SketchF => x.type === "sketch" && !x.suppressed && (mine.has(x.id) || !used.has(x.id)));
}
