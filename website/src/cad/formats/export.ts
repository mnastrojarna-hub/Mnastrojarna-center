/** Export tělesa do 3D formátů (běží ve workeru nebo v Node; předpokládá setOC). */
import { stepString } from "../w26vykon/step-string";
import { tr } from "../i18n";
import * as r from "replicad";
import type { ExportFormat } from "../types";
import { write3MF, writeBinarySTL, writeGLB, writeOBJ, writeWRL, type NormalMesh } from "./mesh-io";
import { markStepRefine, refinePcurves } from "./step-pcurves";
import { exactStepSurfaces } from "./step-surfaces";
import { reseamSpheres } from "./step-seams";
import { conditionCusps } from "./step-cusps";
import { exactFilletTori } from "./step-tori";
import { trimEdgePcurves } from "../w25step19/step-pcurve-trim";
import { compactStep } from "../w28rychlost/step-compact";
import { snapTouchPoints } from "../w28audit/step-snap";
import { reseamCylinders, SEAM_TRIES } from "../w28audit/step-cyl-seams";
import { exactCheck } from "../check";
import { importSTEPBody } from "./kernel-import";
import { noteBug } from "../w28hlaseni/quiet";

export const EXPORT_FORMATS: { id: ExportFormat; ext: string; mime: string; label: string; hint: string }[] = [
  { id: "step", ext: "step", mime: "application/step", label: tr("STEP AP214 (.step)"), hint: tr("CAD/CAM – SolidWorks, Inventor, ZW3D, CATIA, Fusion") },
  { id: "brep", ext: "brep", mime: "application/octet-stream", label: tr("BREP OpenCascade (.brep)"), hint: tr("Přesná geometrie pro FreeCAD/OCCT") },
  { id: "stl", ext: "stl", mime: "model/stl", label: tr("STL binární (.stl)"), hint: tr("3D tisk, CAM") },
  { id: "3mf", ext: "3mf", mime: "model/3mf", label: tr("3MF (.3mf)"), hint: tr("3D tisk – PrusaSlicer, Cura, Bambu") },
  { id: "obj", ext: "obj", mime: "model/obj", label: tr("OBJ (.obj)"), hint: tr("Vizualizace, Blender") },
  { id: "glb", ext: "glb", mime: "model/gltf-binary", label: tr("glTF binární (.glb)"), hint: tr("Web, AR, prezentace (metry, Y nahoru)") },
  { id: "wrl", ext: "wrl", mime: "model/vrml", label: tr("VRML 2.0 (.wrl)"), hint: tr("Starší prohlížeče a CAE") },
];

function bboxDiag(s: r.Shape3D) {
  const [[x0, y0, z0], [x1, y1, z1]] = s.boundingBox.bounds;
  return Math.hypot(x1 - x0, y1 - y0, z1 - z0) || 100;
}

/** Síť tělesa s normálami (jemnost podle velikosti). */
export function meshOf(shape: r.Shape3D, fine = 1): NormalMesh {
  const tol = Math.max(0.005, bboxDiag(shape) / (3000 * fine));
  const m = shape.mesh({ tolerance: tol, angularTolerance: 0.15 / fine });
  return { positions: new Float32Array(m.vertices), normals: new Float32Array(m.normals), indices: new Uint32Array(m.triangles) };
}

const toBuf = (u8: Uint8Array): ArrayBuffer => (u8.byteOffset === 0 && u8.byteLength === u8.buffer.byteLength ? (u8.buffer as ArrayBuffer) : (u8.slice().buffer as ArrayBuffer));

export function exportBREP(shape: r.Shape3D): string {
  const oc = r.getOC() as unknown as { BRepToolsWrapper: { Write: (s: unknown) => string } };
  return oc.BRepToolsWrapper.Write(shape.wrapped);
}

/** krok převodu do STEP (vlna 22 kolo 7, bod 22h): průběh uvnitř převodu – přenos tvaru, zápis textu, čtení souboru */
export type StepStage = "transfer" | "write" | "read";
export const STEP_STAGES: readonly StepStage[] = ["transfer", "write", "read"];
export const stepStageText = (s: StepStage): string => (s === "transfer" ? tr("přenos tvaru do STEP") : s === "write" ? tr("zápis textu STEP") : tr("čtení zapsaného souboru"));
export type StepStageFn = (stage: StepStage, index: number, total: number, detail: string) => void;

type StepOC = {
  STEPControl_Writer: new () => { Transfer(s: unknown, mode: unknown, compgraph: boolean, p: unknown): unknown; Write(f: string): unknown; delete(): void };
  Interface_Static: { SetIVal(k: string, v: number): boolean };
  Message_ProgressRange: new () => { delete(): void };
  STEPControl_StepModelType: Record<string, unknown>;
  IFSelect_ReturnStatus: Record<string, unknown>;
  BRepCheck_Analyzer: new (s: unknown, geom: boolean, parallel?: boolean, exact?: boolean) => { IsValid(s?: unknown): boolean; delete(): void };
  TopExp_Explorer: new () => { Init(s: unknown, kind: unknown, avoid: unknown): void; More(): boolean; Next(): void; Current(): unknown; delete(): void };
  TopAbs_ShapeEnum: Record<string, unknown>;
  FS: { readFile(f: string): Uint8Array; unlink(f: string): void };
};

/** jméno stavu zapisovače (IFSelect_RetDone / RetVoid / RetError / RetFail / RetStop) – text pro diagnostiku */
function retName(oc: StepOC, v: unknown): string {
  for (const [k, x] of Object.entries(oc.IFSelect_ReturnStatus)) if (x === v && k.startsWith("IFSelect_")) return k;
  return String((v as { value?: unknown })?.value ?? v);
}

function subShapes(oc: StepOC, wrapped: unknown, kind: "SOLID" | "SHELL" | "FACE"): unknown[] {
  const ex = new oc.TopExp_Explorer();
  const out: unknown[] = [];
  try {
    ex.Init(wrapped, oc.TopAbs_ShapeEnum[`TopAbs_${kind}`], oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    for (; ex.More(); ex.Next()) out.push(ex.Current());
  } finally {
    ex.delete();
  }
  return out;
}

/** počet ploch tvaru v pořadí zápisu do STEP */
export const faceCount = (shape: r.AnyShape): number => subShapes(r.getOC() as unknown as StepOC, shape.wrapped, "FACE").length;

/** Chyba zapisovače STEP s příčinou: krok (přenos / zápis / čtení), stav jádra a složení tvaru (vlna 22 kolo 7, bod 22h). */
export class StepWriteError extends Error {
  constructor(
    message: string,
    readonly stage: StepStage,
    readonly status: string,
    readonly shape: { solids: number; shells: number; faces: number; valid: boolean; failedSolids: number[] },
  ) {
    super(message);
    this.name = "StepWriteError";
  }
}

/**
 * Zápis STEP AP214 po krocích s kontrolou stavu jádra. replicad (`blobSTEP`) stav přenosu (`Transfer`) zahazuje a při
 * chybě zápisu hlásí jen „WRITE STEP FILE FAILED.“ – tady se zkontroluje stav každého kroku, krok se ohlásí (`onStage`,
 * průběh uvnitř převodu) a chyba nese příčinu: krok, stav jádra (IFSelect_…), složení tvaru, platnost (BRepCheck) a při
 * selhání přenosu i pořadí těles, která samostatně přenést nejdou.
 */
/** schéma zápisu OCCT (write.step.schema): 4 = AP214 IS – položka se jmenuje „STEP AP214“, hlavička to musí říkat také
 * (dřív 5 = AP242 DIS jako replicad, B122) */
const STEP_SCHEMA_AP214IS = 4;

/**
 * `refine` (výchozí ano, vlna 24 kolo 4 x2): p-křivky hran, které čtečka STEP po načtení přesnou kontrolou nepřijme
 * (závit šroubovicí, šnekové kolo, průnik kopule…), se před zápisem zpřesní průmětem 3D křivky na plochu, hrany průsečnic
 * s geometrickou mezerou dostanou novou 3D křivku z přesných bodů průsečnice (formats/step-pcurves.ts) a hlavička souboru to uvede (FILE_DESCRIPTION, kontrola exportu to vypíše). Jedno místo pro
 * všechny cesty exportu STEP (text, CLI, HTTP, JSON, window.mcad, menu). Díly bez té vady se nemění.
 * Vlna 24 kolo 8 (xa): před zpřesněním se vřetenový anuloid (zaoblení u špičky kužele) předá zapisovači jako rotační
 * plocha s přesnou tvořicí kružnicí – jinak ji zapisovač aproximuje B-splajnem a soubor po načtení přesnou kontrolou
 * neprojde (formats/step-surfaces.ts); geometrie ani topologie se nemění.
 * Vlna 24 kolo 9 (xc): zaoblení mezi souosými rotačními plochami (rovina/válec/koule), které jádro nese jako B-splajn
 * s mezerou k sousedům, se zapíše jako přesný anuloid (formats/step-tori.ts); kulové plochy s otvorem přes šev dostanou
 * šev mimo otvory (formats/step-seams.ts – jinak čtečka výběžky k pólům zahodí); dvě p-křivky tečné ve vrcholu (hrot) se
 * těsně u vrcholu odkloní o 2e-3 rad, aby je zaokrouhlení souboru nepřekřížilo (formats/step-cusps.ts). Každá úprava se
 * použije, jen když výsledek projde přesnou kontrolou a objem se nezmění; jinak se zapíše tvar bez ní.
 */
export function writeStepFile(shape: r.AnyShape, onStage?: StepStageFn, opts: { refine?: boolean } = {}): Uint8Array {
  const first = writeOnce(shape, onStage, opts, 0);
  if (!first.reseamed) return first.bytes;
  // KT28-24: který okraj příjemce po přesunu švu nepřijme, z tvaru v paměti poznat nejde – soubor se proto načte zpět a při vadě
  // se zkusí jiná poloha švu a nakonec zápis bez přesunu. Když nevyjde nic, zůstane první zápis.
  for (let k = 0, now: StepBytes = first; ; now = writeOnce(shape, undefined, opts, k)) {
    if (readsBack(now.bytes)) return now.bytes;
    if (++k > SEAM_TRIES) return first.bytes;
  }
}

type StepBytes = { bytes: Uint8Array; /** šev některého válce byl přesunut */ reseamed: boolean };

/** Projde soubor po načtení přesnou kontrolou? */
function readsBack(bytes: Uint8Array): boolean {
  let back: r.AnyShape | null = null;
  try {
    back = importSTEPBody(bytes);
    return exactCheck(back).valid;
  } catch (bug) {
    noteBug(bug, "export.readsBack");
    return false;
  } finally {
    (back as { delete?: () => void } | null)?.delete?.();
  }
}

function writeOnce(shape: r.AnyShape, onStage: StepStageFn | undefined, opts: { refine?: boolean }, attempt: number): StepBytes {
  const oc = r.getOC() as unknown as StepOC;
  let ref: ReturnType<typeof refinePcurves> = null;
  let surf: ReturnType<typeof exactStepSurfaces> = null;
  let seam: ReturnType<typeof reseamSpheres> = null;
  let again: ReturnType<typeof refinePcurves> = null;
  let cusp: ReturnType<typeof conditionCusps> = null;
  let tori: ReturnType<typeof exactFilletTori> = null;
  let trim: ReturnType<typeof trimEdgePcurves> = null;
  let snap: r.AnyShape | null = null;
  let cyl: r.AnyShape | null = null;
  if (opts.refine !== false) {
    try {
      surf = exactStepSurfaces(shape);
    } catch {
      surf = null;
    }
    try {
      tori = exactFilletTori(surf?.shape ?? shape);
    } catch {
      tori = null;
    }
    // AU28-27: dotyk dvou ploch v jednom bodě – konce průsečnic přesně do společného vrcholu
    // KT28-24: průsečnice tečná ke švu válce – šev jinam, než se cokoli zpřesňuje
    cyl = attempt < SEAM_TRIES ? reseamCylinders(tori?.shape ?? surf?.shape ?? shape, undefined, attempt) : null;
    snap = snapTouchPoints(cyl ?? tori?.shape ?? surf?.shape ?? shape).shape;
    const base = snap ?? cyl ?? tori?.shape ?? surf?.shape ?? shape;
    try {
      ref = refinePcurves(base, undefined, { touch: true });
    } catch {
      ref = null; // zpřesnění je jen vylepšení – zápis jde dál s původním tvarem
    }
    try {
      seam = reseamSpheres(ref?.shape ?? base);
    } catch {
      seam = null;
    }
    try {
      // W27: průsečnice, která vedla pólem koule, jde zpřesnit až s natočenou osou
      if (seam?.turned) again = refinePcurves(seam.shape, undefined, { touch: true });
    } catch {
      again = null;
    }
    try {
      cusp = conditionCusps(again?.shape ?? seam?.shape ?? ref?.shape ?? base);
    } catch {
      cusp = null;
    }
    try {
      // N19-03 (vlna 25 kolo 19): sdílená p-křivka delší než hrana → oříznout, jinak ji čtečka nahradí hrubým průmětem
      trim = trimEdgePcurves(cusp?.shape ?? again?.shape ?? seam?.shape ?? ref?.shape ?? base);
    } catch {
      trim = null;
    }
  }
  try {
    // VE28-15: shodné body a křivky jen jednou, bez zbytečných mezer – obsah se nemění
    const bytes = compactStep(writeStepRaw(oc, shape, trim?.shape ?? cusp?.shape ?? again?.shape ?? seam?.shape ?? ref?.shape ?? snap ?? cyl ?? tori?.shape ?? surf?.shape ?? shape, onStage));
    return { bytes: (again ?? ref) ? markStepRefine(bytes, (again ?? ref)!) : bytes, reseamed: !!cyl };
  } finally {
    (trim?.shape as { delete?: () => void } | undefined)?.delete?.();
    (cusp?.shape as { delete?: () => void } | undefined)?.delete?.();
    (again?.shape as { delete?: () => void } | undefined)?.delete?.();
    (seam?.shape as { delete?: () => void } | undefined)?.delete?.();
    (ref?.shape as { delete?: () => void } | undefined)?.delete?.();
    (snap as { delete?: () => void } | null)?.delete?.();
    (cyl as { delete?: () => void } | null)?.delete?.();
    (tori?.shape as { delete?: () => void } | undefined)?.delete?.();
    (surf?.shape as { delete?: () => void } | undefined)?.delete?.();
  }
}

function writeStepRaw(oc: StepOC, shape: r.AnyShape, src: r.AnyShape, onStage?: StepStageFn): Uint8Array {
  const solids = subShapes(oc, shape.wrapped, "SOLID");
  const shells = subShapes(oc, shape.wrapped, "SHELL").length;
  const faces = subShapes(oc, shape.wrapped, "FACE").length;
  const comp = tr("tělesa {0}, skořepiny {1}, plochy {2}", solids.length, shells, faces);
  const done = oc.IFSelect_ReturnStatus.IFSelect_RetDone;
  const fail = (stage: StepStage, status: string, failedSolids: number[] = []): StepWriteError => {
    let valid = false;
    try {
      const chk = new oc.BRepCheck_Analyzer(shape.wrapped, true, false);
      try {
        valid = chk.IsValid();
      } finally {
        chk.delete();
      }
    } catch (bug0) {
      noteBug(bug0, "export.fail");
      /* nulový tvar – analyzátor ho nepřijme */
    }
    const parts = [
      tr("tvar: {0}", comp),
      valid ? tr("tvar je platný (BRepCheck)") : tr("tvar je NEPLATNÝ (BRepCheck)"),
      ...(failedSolids.length ? [tr("samostatně nejdou přenést tělesa {0} z {1}", failedSolids.join(", "), solids.length)] : []),
    ];
    const msg = tr("zapisovač STEP: krok „{0}“ skončil stavem {1} · {2}", stepStageText(stage), status, parts.join(" · "));
    return new StepWriteError(msg, stage, status, { solids: solids.length, shells, faces, valid, failedSolids });
  };
  const transfer = (s: unknown): unknown => {
    const w = new oc.STEPControl_Writer();
    const p = new oc.Message_ProgressRange();
    try {
      oc.Interface_Static.SetIVal("write.step.schema", STEP_SCHEMA_AP214IS);
      return w.Transfer(s, oc.STEPControl_StepModelType.STEPControl_AsIs, true, p);
    } finally {
      w.delete();
      p.delete();
    }
  };
  const writer = new oc.STEPControl_Writer();
  const progress = new oc.Message_ProgressRange();
  // stejné jméno jako replicad (`blobSTEP`)
  const file = "blob.step";
  try {
    oc.Interface_Static.SetIVal("write.step.schema", STEP_SCHEMA_AP214IS);
    onStage?.("transfer", 0, STEP_STAGES.length, comp);
    const ts = writer.Transfer(src.wrapped, oc.STEPControl_StepModelType.STEPControl_AsIs, true, progress);
    if (ts !== done) {
      // které těleso přenést nejde (jen při chybě – běžný export nic navíc nedělá)
      const bad = solids.length > 1 ? solids.map((x, i) => (transfer(x) === done ? 0 : i + 1)).filter((i) => i > 0) : [];
      throw fail("transfer", retName(oc, ts), bad);
    }
    onStage?.("write", 1, STEP_STAGES.length, "");
    const ws = writer.Write(file);
    if (ws !== done) throw fail("write", retName(oc, ws));
    onStage?.("read", 2, STEP_STAGES.length, "");
    try {
      return oc.FS.readFile(`/${file}`);
    } catch (e) {
      throw fail("read", e instanceof Error ? e.message : String(e));
    } finally {
      try {
        oc.FS.unlink(`/${file}`);
      } catch (bug0) {
        noteBug(bug0, "export.writeStepRaw");
        /* soubor nevznikl */
      }
    }
  } finally {
    writer.delete();
    progress.delete();
  }
}

export { stepString };

/**
 * Q-B07 (vlna 24): názvy výrobků ve STEP sestavy. Zapisovač OCCT pojmenuje každý výrobek stromu „Open CASCADE STEP translator
 * 8.0 <export>.<k>[.<j>]“ (cesta = pořadí tvaru v compoundu). `names` (cesta „1“, „1.k“… → název, `assemblyStepNames`) je
 * přepíše na názvy sestavy a komponent – jiný CAD tak ukáže strom s díly místo anonymních těles. Cesty bez názvu zůstanou.
 */
export function nameStepProducts(bytes: Uint8Array, names: Map<string, string>): Uint8Array {
  if (!names.size) return bytes;
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const out = text.replace(/PRODUCT\(\s*'Open CASCADE STEP translator \d+\.\d+ \d+((?:\.\d+)*)'\s*,\s*'Open CASCADE STEP translator \d+\.\d+ \d+(?:\.\d+)*'/g, (m, sub: string) => {
    const nm = names.get(`1${sub}`);
    if (!nm) return m;
    const q = stepString(nm);
    return `PRODUCT('${q}','${q}'`;
  });
  if (out === text) return bytes;
  const u8 = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) u8[i] = out.charCodeAt(i);
  return u8;
}

export async function exportShape(shape: r.Shape3D, format: ExportFormat, name: string, onStage?: StepStageFn): Promise<ArrayBuffer> {
  const enc = new TextEncoder();
  switch (format) {
    case "step":
      return toBuf(writeStepFile(shape, onStage));
    case "stl":
      return toBuf(writeBinarySTL(meshOf(shape), `Mnastrojarna CAD ${name}`.normalize("NFD").replace(/[^\x20-\x7e]/g, "")));
    case "brep":
      return toBuf(enc.encode(exportBREP(shape)));
    case "obj":
      return toBuf(enc.encode(writeOBJ(meshOf(shape), name)));
    case "glb":
      return toBuf(writeGLB(meshOf(shape), name));
    case "3mf":
      return toBuf(write3MF(meshOf(shape), name));
    case "wrl":
      return toBuf(enc.encode(writeWRL(meshOf(shape), name)));
    default:
      throw new Error(tr("Neznámý formát exportu: {0}", String(format)));
  }
}
