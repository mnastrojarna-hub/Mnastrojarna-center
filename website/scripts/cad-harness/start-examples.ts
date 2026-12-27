/** Vlna 26 (UI26-09): sítě pro obrázky úvodní obrazovky přímo z jádra – pro scripts/cad-start-thumbs.mjs. */
import { readFileSync } from "node:fs";
import path from "node:path";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc, meshArrays, registerTextFont } from "@/cad/build";
import { EXAMPLES } from "@/cad/defaults";
import { flattenLeaves } from "@/cad/asm-flatten";
import { weldFaceColors } from "@/cad/ext/weld-colors";
import type { BuildResult, CadDoc, MeshData, Vec3 } from "@/cad/types";
import { examplePart, openExample } from "@/cad/w27ukazky/pack";

export { EXAMPLES };

export async function initKernel(web: string) {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.join(web, "node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
  const font = readFileSync(path.join(web, "public/fonts/Roboto-Bold.ttf"));
  await registerTextFont(font.buffer.slice(font.byteOffset, font.byteOffset + font.byteLength) as ArrayBuffer);
}

/** kosmetické závity dílu pro obrázek: bod, osa (0–2), poloměr, délka, stoupání */
const threadsOf = (doc: CadDoc) =>
  doc.features.flatMap((f) => {
    if (f.type !== "thread" || f.modeled) return [];
    const [d, pitch] = f.designation.slice(1).replace(",", ".").split("×").map(Number);
    return [{ p: f.position as Vec3, ax: "XYZ".indexOf(f.axis ?? "Z"), r: d / 2, len: f.length, pitch: Math.max(pitch || 2.5, 2) }];
  });

/** velká ukázka ze souboru .mnu: sítě dílů v jejich místě a barvě */
export async function fileExample(web: string, file: string) {
  const { doc, blocks } = await openExample(new Uint8Array(readFileSync(path.join(web, "public/cad/ukazky", `${file}.mnu`))));
  const mesh = new Map<string, MeshData>();
  let last: BuildResult | undefined;
  for (const b of blocks) {
    const p = await examplePart(b);
    if (p?.result.mesh) mesh.set(p.key, (last = p.result).mesh!);
  }
  const threads = threadsOf(doc);
  const colorOf = (d: CadDoc) => d.color ?? "#9DAAB8";
  if (doc.kind !== "assembly") return { doc, items: [...mesh.values()].map((m) => ({ mesh: m, threads, color: colorOf(doc), faceColors: weldFaceColors(doc, last?.bodies, doc.faceColors), name: doc.name, path: [doc.name], matrix: undefined as number[] | undefined })) };
  const items = flattenLeaves(doc).filter((l) => !l.hidden && mesh.has(l.key)).map((l) => ({ mesh: mesh.get(l.key)!, color: l.comp.color ?? (l.comp.source.kind === "part" ? colorOf(l.comp.source.doc) : "#9DAAB8"), name: l.comp.name, path: l.path, matrix: l.matrix }));
  return { doc, items };
}

/** malé ukázky tak, jak je po kliknutí postaví CAD */
export async function exampleMeshes() {
  const out = [];
  for (const ex of EXAMPLES) {
    if (!ex.make) continue; // soubor .mnu → fileExample
    const doc = ex.make();
    const res = await buildDoc(doc, { tolerance: 0.02 });
    const bad = res.status.filter((s) => !s.ok);
    if (!res.mesh || bad.length) throw new Error(`${ex.id}: model se nepostavil (${bad.map((b) => b.error).join("; ")})`);
out.push({ id: ex.id, mesh: res.mesh, threads: threadsOf(doc), color: doc.color ?? "#9DAAB8" });
  }
  return out;
}

// ---------- tělesa ilustrací (stejné jádro, stejný úhel pohledu) ----------
type S3 = r.Shape3D;
const cylZ = (d: number, h: number, p: Vec3 = [0, 0, 0]) => r.makeCylinder(d / 2, h, p, [0, 0, 1]) as unknown as S3;
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => r.makeBaseBox(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, z0) as unknown as S3;
const hex = (af: number, h: number, p: Vec3) => (r.drawPolysides(af / Math.sqrt(3), 6).sketchOnPlane("XY", p) as r.Sketch).extrude(h) as unknown as S3;
/** ozubené kolo: lichoběžníkové zuby (kresba), z zubů, modul m */
function gear(z: number, m: number, h: number, bore: number, p: Vec3, phase = 0): S3 {
  const ra = (m * z) / 2 + m, rf = (m * z) / 2 - 1.2 * m, st = (2 * Math.PI) / z;
  const pts: [number, number][] = [];
  for (let i = 0; i < z; i++) for (const [t, q] of [[-0.31, rf], [-0.14, ra], [0.14, ra], [0.31, rf]] as const) pts.push([q * Math.cos((i + t + phase) * st), q * Math.sin((i + t + phase) * st)]);
  const d = r.draw(pts[0]);
  pts.slice(1).forEach((x) => d.lineTo(x));
  return ((d.close().sketchOnPlane("XY", p) as r.Sketch).extrude(h) as unknown as S3).cut(cylZ(bore, h + 2, [p[0], p[1], p[2] - 1]));
}
const screw = (x: number, y: number, z: number, d = 9, l = 24) => cylZ(d, l, [x, y, z - l]).fuse(cylZ(d * 1.75, d, [x, y, z])).cut(hex(d * 0.9, d, [x, y, z + d * 0.45]));

export function sceneMeshes() {
  const m = (role: string, s: S3) => ({ role, mesh: meshArrays(s as never, 0.03, 0.12) });
  const corners: [number, number][] = [[-42, -26], [42, -26], [42, 26], [-42, 26]];
  let plate = box(-54, -38, 0, 54, 38, 16).fillet(9, (e) => e.inDirection("Z")) as unknown as S3;
  for (const [x, y] of corners) plate = plate.cut(cylZ(13, 40, [x, y, -5]));
  const boss = cylZ(50, 34, [0, 0, 16]).cut(cylZ(28, 90, [0, 0, -5]));
  const base = cylZ(92, 16).cut(cylZ(34, 40, [0, 0, -5]));
  const asmPts: [number, number][] = [[-34, 0], [0, -34], [34, 0], [0, 34]];
  let asmBase = base, cover = cylZ(92, 11, [0, 0, 112]).fuse(cylZ(44, 12, [0, 0, 123])).cut(cylZ(24, 60, [0, 0, 100]));
  for (const [x, y] of asmPts) { asmBase = asmBase.cut(cylZ(9, 40, [x, y, -5])); cover = cover.cut(cylZ(10, 60, [x, y, 90])); }
  const L = box(-34, -24, 0, 34, 24, 13).fuse(box(-34, -24, 0, -21, 24, 52)).cut(cylZ(17, 40, [12, 0, -5]));
  const cube = box(-24, -24, 0, 24, 24, 40).cut(cylZ(24, 60, [0, 0, 16]));
  const bolt = hex(34, 13, [0, 0, 52]).fuse(cylZ(20, 52, [0, 0, 0]).chamfer(2, (e) => e.inPlane("XY", 0)) as unknown as S3);
  const nut = hex(34, 15, [42, -20, 0]).cut(cylZ(20, 40, [42, -20, -5]));
  return {
    part: [m("steel", plate.cut(cylZ(28, 90, [0, 0, -5]))), m("add", boss)],
    asm: [m("steel", asmBase), m("brass", cylZ(34, 30, [0, 0, 50]).cut(cylZ(22, 80, [0, 0, 20]))), m("add", cover), ...[asmPts[0], asmPts[2]].map(([x, y]) => m("ref", screw(x, y, 184, 12, 30)))],
    bracket: [m("steel", L)],
    cube: [m("add", cube)],
    gears: [m("steel", gear(12, 6, 20, 26, [0, 0, 0])), m("add", gear(8, 6, 20, 18, [60, 0, 0], 0.5))],
    library: [m("steel", bolt), m("brass", nut)],
  };
}
