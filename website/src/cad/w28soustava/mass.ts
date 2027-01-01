/** Vlna 28, LT28-06 – hmotnost a moment setrvačnosti tělesa přímo z otevřeného dílu nebo součásti sestavy. */
import { flattenAssembly, rotMatrix } from "../assembly";
import { ensureBuilt, type AsmEnv } from "../asm-agent";
import { compInertias } from "../asm-agent-dyn";
import { findComp } from "../agent-asm";
import { tr } from "../i18n";
import { effectiveDensity } from "../mass-model";
import { partMassProps, sumMass, transformMass, type MassProps } from "../motion-mass";
import type { AsmComponent, BuildResult, CadDoc } from "../types";
import { SysError, type BodyEl, type El } from "./model";

export const wantsPart = (els: readonly El[]): boolean => els.some((e) => e.k === "mass" && !!e.from);
const fold = (s: string) => s.trim().toLowerCase();
/** součást podle názvu, přezdívky nebo pořadí – stejně jako v příkazech sestavy */
function compOf(doc: CadDoc, name: string, who: string): AsmComponent {
  try {
    return findComp(doc, name);
  } catch (e) {
    throw new SysError(who, (e as Error).message);
  }
}

async function propsOf(doc: CadDoc, name: string, who: string, env: AsmEnv, build: (d: CadDoc) => Promise<BuildResult>): Promise<MassProps> {
  const unknown = (n: string) => new SysError(who, tr("hmotnost „{0}“ není známá", n), tr("doplň materiál nebo hmotnost dílu, nebo napiš číslo"));
  if (doc.kind === "assembly") {
    if (!name) {
      const all = flattenAssembly(doc);
      const built = await ensureBuilt(env, all);
      const inert = await compInertias(doc, env);
      if (inert.size !== (doc.components ?? []).length || !built.size) throw unknown(doc.name);
      // součásti → souřadnice sestavy
      return sumMass((doc.components ?? []).map((c) => transformMass(inert.get(c.id)!, rotMatrix(c.placement.rotation), c.placement.position)))!;
    }
    const c = compOf(doc, name, who);
    const mp = (await compInertias(doc, env)).get(c.id);
    if (!mp) throw unknown(name);
    return mp;
  }
  if (doc.kind === "draft") throw new SysError(who, tr("otevřený dokument je 2D výkres, hmotnost má jen díl nebo sestava"));
  if (name && fold(name) !== fold(doc.name)) throw new SysError(who, tr("otevřený díl je „{0}“, ne „{1}“", doc.name, name), tr("otevři díl nebo sestavu, ve které součást je, nebo napiš číslo"));
  const r = await build(doc);
  const mp = r.metrics && partMassProps({ volume: r.metrics.volume, density: effectiveDensity(doc, r.metrics.volume), bbox: r.metrics.bbox, inertia: r.metrics.inertia, vertices: r.mesh?.vertices, triangles: r.mesh?.triangles });
  if (!mp || !(mp.mass > 0)) throw unknown(doc.name);
  return mp;
}
/** doplní čísla; u rotoru moment k ose těžištěm rovnoběžné s osou dílu x, y nebo z */
export async function fillMasses(els: readonly El[], doc: CadDoc, env: AsmEnv, build: (d: CadDoc) => Promise<BuildResult>): Promise<{ els: El[]; notes: string[] }> {
  const notes: string[] = [];
  const out: El[] = [];
  for (const e of els) {
    if (e.k !== "mass" || !e.from) {
      out.push(e);
      continue;
    }
    const mp = await propsOf(doc, e.from.part, e.name, env, build);
    const who = e.from.part || doc.name;
    const axis = e.from.axis ?? "z";
    // tenzor je v kg·mm²
    const m = e.rot ? mp.I[{ x: 0, y: 4, z: 8 }[axis]] * 1e-6 : mp.mass;
    const n = (v: number) => String(Number(v.toPrecision(5)));
    notes.push(e.rot ? tr("{0}: moment setrvačnosti {1} kg·m² z „{2}“, osa {3} těžištěm", e.name, n(m), who, axis) : tr("{0}: hmotnost {1} kg z „{2}“", e.name, n(m), who));
    out.push({ ...(e as { name: string } & BodyEl), m });
  }
  return { els: out, notes };
}
