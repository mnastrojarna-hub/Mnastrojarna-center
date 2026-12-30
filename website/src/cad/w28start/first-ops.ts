/**
 * Co zvládne první část jádra (VE28-11): díl s jedním jednoduchým tělesem. Ostatní požadavky počkají na druhou část. Seznam
 * funkcí první části se podle toho sestavuje a zkouší v profil.test.ts – rozšíření tady znamená sestavit seznam znovu.
 */
import type { KernelReq } from "../kernel-protocol";
import type { CadDoc, Feature } from "../types";

const OPS: ReadonlySet<string> = new Set(["build", "topology", "check", "validity", "datumGfx", "face"]);
const SOLID: Record<string, readonly string[]> = {
  box: ["size", "position", "centered"],
  cylinder: ["radius", "height", "position", "axis"],
  sphere: ["radius", "position"],
  cone: ["radius1", "radius2", "height", "position", "axis"],
  extrude: ["sketchId", "distance", "symmetric", "reverse"],
};
const BASE = ["id", "name", "type", "mode"];
const CURVES: ReadonlySet<string> = new Set(["line", "rect", "circle"]);

/** pole, která nic nemění, nevadí */
const only = (f: Feature, known: readonly string[]) => Object.entries(f).every(([k, v]) => v === undefined || v === false || BASE.includes(k) || known.includes(k));

function simple(f: Feature): boolean {
  if (f.type === "sketch") return only(f, ["plane", "entities", "constraints", "dims"]) && f.entities.every((e) => CURVES.has(e.type));
  return f.type in SOLID && only(f, SOLID[f.type]) && (f as { mode?: string }).mode === "new";
}

export const simplePart = (d: CadDoc) => (d.kind ?? "part") === "part" && !d.components?.length && !d.configs?.length && d.features.every(simple) && d.features.filter((f) => f.type !== "sketch").length <= 1;

export function firstPartOnly(m: KernelReq): boolean {
  if (m.op === "init" || m.op === "lang") return true;
  if (!OPS.has(m.op)) return false;
  const doc = (m as { doc?: CadDoc }).doc;
  return m.op === "face" || (!!doc && simplePart(doc));
}

/** ze stejných požadavků ty, kterým stačí i první část programu vlákna (kernel-ops.ts, kernel-late.ts) */
export const firstProgramOnly = (m: KernelReq): boolean => m.op !== "validity" && firstPartOnly(m);
