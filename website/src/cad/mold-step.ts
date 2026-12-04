/**
 * Formařské nástroje textem – dělicí rovina, vyhazovače, chlazení (R4O2-14, vlna 24 kolo 6).
 * Výpočet je čistě geometrický (síť a obálka dílu z jádra), proto ho dělá jedna funkce pro aplikaci (agent-api-host.ts)
 * i pro engine bez aplikace (engine/ops/api.ts – CLI, HTTP, JSON). Aplikace navíc ukáže řez dělicí rovinou ve 3D okně;
 * v CLI je to ℹ ui.no-view, ne ✗ host.app-only.
 */
import { coolingReport, ejectorsReport, partingPlane, partingReport, type ApiCmd } from "./agent-api";
import { emptyAssembly, partComponent } from "./assembly";
import { tr } from "./i18n";
import { coolingCircuit, defaultCooling, ejectorHoles, ejectorLength, ejectorPinComponents, suggestEjectors } from "./mold";
import type { SectionState } from "./section-plane";
import { uid, type BuildResult, type CadDoc, type Feature, type MeshData, type Vec3 } from "./types";

export type MoldCmd = Extract<ApiCmd, { kind: "parting" | "ejectors" | "cooling" }>;
export const isMoldCmd = (c: ApiCmd): c is MoldCmd => c.kind === "parting" || c.kind === "ejectors" || c.kind === "cooling";
export type MoldBody = { mesh: MeshData; bbox: [Vec3, Vec3] };
export type MoldStepResult = {
  log: string[];
  doc?: CadDoc;
  added?: Feature[];
  open?: CadDoc;
  /** dělicí rovina: řez, který ji ve 3D okně ukáže, a poloha pro značku (jen +Z) */
  section?: SectionState;
  partingZ?: { z: number; perimeter: number } | null;
};

/** těleso dílu pro formařský nástroj – stejné hlášky v aplikaci i v CLI */
export async function moldBody(d: CadDoc, what: string, build: (d: CadDoc) => Promise<BuildResult>): Promise<BuildResult & { mesh: MeshData; metrics: NonNullable<BuildResult["metrics"]> }> {
  if (d.kind === "assembly") throw new Error(tr("{0}: otevřený dokument je sestava – formařské nástroje a analýzy pracují s dílem", what));
  const r = await build(d);
  if (!r.mesh || !r.metrics || !r.mesh.triangles.length) throw new Error(tr("{0}: díl nemá těleso – nejdřív vytvořte tvar", what));
  return r as BuildResult & { mesh: MeshData; metrics: NonNullable<BuildResult["metrics"]> };
}

export const moldWhat = (c: MoldCmd): string => (c.kind === "parting" ? tr("dělicí rovina") : c.kind === "ejectors" ? tr("vyhazovače") : tr("chlazení"));

/** Jeden krok formařského nástroje nad tělesem dílu `d` (bez 3D okna – to řeší volající podle `section`). */
export function moldStep(cmd: MoldCmd, d: CadDoc, body: MoldBody, view: boolean): MoldStepResult {
  if (cmd.kind === "parting") {
    const p = partingPlane(body.mesh, cmd.dir);
    if (!(p.perimeter > 0)) throw new Error(partingReport(p, cmd.dir));
    const plusZ = cmd.dir[0] === 0 && cmd.dir[1] === 0 && cmd.dir[2] > 0;
    return { log: ["✓ " + partingReport(p, cmd.dir, view)], section: p.section, partingZ: plusZ ? { z: p.offset, perimeter: p.perimeter } : null };
  }
  const bbox = body.bbox;
  if (cmd.kind === "ejectors") {
    const list = suggestEjectors(bbox, { dir: cmd.dir, ...(cmd.d !== undefined ? { diameter: cmd.d } : {}), ...(cmd.spacing !== undefined ? { maxSpacing: cmd.spacing } : {}) });
    const log = ["✓ " + ejectorsReport(list, cmd.dir)];
    if (cmd.mode === "holes") {
      const fs = ejectorHoles(list, bbox[1][2]);
      log.push(tr("→ {0} děr pro vyhazovače přidáno do historie (Vyhazovač 1…) – výsledek po výpočtu níže", fs.length));
      return { log, doc: { ...d, features: [...d.features, ...fs] }, added: fs };
    }
    if (cmd.mode === "assembly") {
      const len = ejectorLength(bbox, cmd.dir);
      const a = emptyAssembly(tr("Sestava – {0}", d.name));
      a.components = [partComponent(d, {}, { group: "Díly", fixed: true, color: d.color ?? "#b9c2cc" }), ...ejectorPinComponents(list, bbox, len)];
      log.push(tr("✓ sestava „{0}“: díl + {1} vyhazovačů Ø{2} × {3} mm – nová záložka", a.name, list.length, list[0]?.d ?? 0, len));
      return { log, open: a };
    }
    return { log };
  }
  const p = { ...defaultCooling(bbox), dir: cmd.dir };
  if (cmd.d !== undefined) p.diameter = cmd.d;
  if (cmd.depth !== undefined) p.depth = cmd.depth;
  if (cmd.rows !== undefined) p.rows = cmd.rows;
  if (cmd.overhang !== undefined) p.overhang = cmd.overhang;
  const c = coolingCircuit(p);
  const log = ["✓ " + coolingReport(p, c)];
  if (cmd.mode === "part") {
    const fs = c.features.map((f) => ({ ...f, id: uid(), ...(f.type === "cylinder" ? { mode: "cut" as const } : {}) })) as Feature[];
    log.push(tr("→ chladicí kanály vyvrtány do dílu ({0} prvků Kanál / Propojka) – výsledek po výpočtu níže", fs.length));
    return { log, doc: { ...d, features: [...d.features, ...fs] }, added: fs };
  }
  if (cmd.mode === "assembly") {
    const a = emptyAssembly(tr("Sestava – {0}", d.name));
    a.components = [partComponent(d, {}, { group: "Díly", fixed: true, color: d.color ?? "#b9c2cc" }), partComponent(c, {}, { group: "Chlazení", color: "#1c7ed6" })];
    log.push(tr("✓ sestava „{0}“: díl + chladicí okruh – nová záložka", a.name));
    return { log, open: a };
  }
  return { log };
}
