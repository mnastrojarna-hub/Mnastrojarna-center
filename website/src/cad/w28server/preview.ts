/**
 * Obrázek modelu k výsledku úlohy výpočetního serveru (vlna 28, SV28-06). Zapíná ho jen proměnná MCAD_PREVIEW (složka), kterou
 * nastavuje server; ruční `mcad run`, místní MCP ani web ho nedělají. Síť modelu je z běhu hotová, obrázek tedy nic znovu nepočítá. Nesmí ležet
 * ve výstupní složce: soubor bez záznamu MCADu tam předání právem zablokuje.
 */
import fs from "node:fs";
import path from "node:path";
import { componentPaint } from "../asm-color";
import { flattenLeaves } from "../asm-flatten";
import { makeAsmEnv } from "../engine/asm-env";
import type { KernelApi } from "../engine/kernel";
import type { Workspace } from "../engine/workspace";
import { DEFAULT_COMP_HEX } from "../section-cap";
import { PREVIEW_FILE } from "./preview-name";
import { basisOf, fitCamera, hexToRgb, softRender, VIEW_ANGLES, type SoftItem } from "../soft-render";
import { encodePng } from "../title-logo";
import type { CadDoc, MeshData } from "../types";


const W = 960;
const H = 720;

const item = (m: MeshData, color: string, matrix?: ArrayLike<number>): SoftItem => ({ vertices: m.vertices, triangles: m.triangles, normals: m.normals, lines: m.lines, color: hexToRgb(color), ...(matrix ? { matrix } : {}) });

async function itemsOf(ws: Workspace, kernel: KernelApi, d: CadDoc): Promise<SoftItem[]> {
  if (d.kind === "draft") return [];
  if (d.kind !== "assembly") {
    const m = (await kernel.build(d)).mesh;
    return m?.triangles.length ? [item(m, "#b9c2cc")] : [];
  }
  const leaves = flattenLeaves(d, { springMesh: true }).filter((l) => !l.hidden);
  const list = [...new Map(leaves.filter((l) => l.comp.source.kind !== "asm").map((l) => [l.key, { key: l.key, source: l.comp.source }])).values()];
  const built = new Map((await makeAsmEnv(ws, kernel).parts(list)).map((b) => [b.key, b.result?.mesh ?? null]));
  return leaves.flatMap((l) => {
    const m = l.coil?.mesh ?? built.get(l.key);
    return m?.triangles.length ? [item(m, componentPaint(l.comp).color ?? DEFAULT_COMP_HEX, l.matrix)] : [];
  });
}

export async function writePreview(ws: Workspace, kernel: KernelApi, to: string, out: string): Promise<void> {
  // zkusmý model při hledání menšího zaoblení (w28agenti/task-run.ts) výsledkem není
  if (path.basename(out).startsWith("mcad-navrh-")) return;
  const d = ws.present();
  const items = d ? await itemsOf(ws, kernel, d) : [];
  if (!items.length) return;
  const r = softRender({ width: W, height: H, items, camera: fitCamera(items, basisOf(VIEW_ANGLES.iso), W, H), edgeColor: [39, 36, 37], background: [255, 255, 255] });
  const f = path.join(to, PREVIEW_FILE);
  fs.writeFileSync(`${f}.tmp`, await encodePng({ w: W, h: H, rgba: new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength) }));
  fs.renameSync(`${f}.tmp`, f);
}
