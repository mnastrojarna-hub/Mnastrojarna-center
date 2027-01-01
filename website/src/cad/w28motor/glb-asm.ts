/** KT28-09: strom sestavy pro GLB z dílů postavených v jádře (skryté komponenty se vynechají jako ve STEP) */
import { componentPaint } from "../asm-color";
import { springEffective } from "../asm-spring-geom";
import { partEntry } from "../asm-kernel";
import { placementMatrix, sourceKey } from "../assembly";
import { meshOf } from "../formats/export";
import { tr } from "../i18n";
import { emptyDoc, type CadDoc } from "../types";
import { colorRuns, writeGLBTree, type GlbNode, type GlbPart } from "./glb-tree";

const MAX_DEPTH = 8;

export async function assemblyGLB(doc: CadDoc): Promise<Uint8Array> {
  const parts = new Map<string, GlbPart>();
  const walk = async (d: CadDoc, depth: number): Promise<GlbNode[]> => {
    if (depth > MAX_DEPTH) throw new Error(tr("Sestava je zanořená příliš hluboko (nebo obsahuje sama sebe)."));
    const out: GlbNode[] = [];
    for (const c0 of d.components ?? []) {
      if (c0.hidden) continue;
      const c = springEffective(c0);
      // MT28-12: číslo zapsané v dílu nebo podsestavě platí i pro kus (jako v kusovníku)
      const number = c.number?.trim() || ("doc" in c.source ? c.source.doc.props?.number?.trim() : "");
      const extras = { ...(number ? { number } : {}), ...(c.alias ? { alias: c.alias } : {}) };
      const node: GlbNode = { name: c.name?.trim() || c.id, matrix: placementMatrix(c.placement), extras };
      if (c.source.kind === "asm") {
        const children = await walk(c.source.doc, depth + 1);
        if (children.length) out.push({ ...node, children });
        continue;
      }
      const e = await partEntry(sourceKey(c.source), c.source, depth);
      if (!e.body) continue;
      const paint = componentPaint(c, e.result.bodies);
      // týž díl v jiné barvě = vlastní síť s jiným materiálem
      const key = `${sourceKey(c.source)}|${paint.color ?? ""}|${paint.faces ? JSON.stringify(paint.faces) : ""}`;
      if (!parts.has(key)) {
        const m = e.result.mesh;
        if (paint.faces && m) {
          const { indices, runs } = colorRuns(m.triangles, m.faceGroups, paint.faces);
          parts.set(key, { mesh: { positions: m.vertices, normals: m.normals, indices }, color: paint.color, runs });
        } else parts.set(key, { mesh: meshOf(e.body), color: paint.color });
      }
      out.push({ ...node, part: key });
    }
    return out;
  };
  const children = await walk(doc.kind === "assembly" ? doc : singlePart(doc), 0);
  if (!children.length) throw new Error(tr("Model je prázdný."));
  return writeGLBTree({ name: doc.name?.trim() || "MCAD", children }, parts);
}

/** MT28-01: samotný díl jako sestava s jedním kusem v počátku – v GLB tak zůstane název i barva dílu, těles a ploch */
const singlePart = (doc: CadDoc): CadDoc =>
  ({ ...emptyDoc(doc.name), kind: "assembly", components: [{ id: "dil", name: doc.name, source: { kind: "part", doc }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] }, ...(doc.props?.number ? { number: doc.props.number } : {}) }] }) as CadDoc;
