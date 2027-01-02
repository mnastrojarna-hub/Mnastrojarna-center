/**
 * Obsluha požadavků CAD jádra (CAD-HEADLESS-NAVRH.md kap. 2.3, balík B1): OpenCascade (WASM) + replicad. Přesun `switch`
 * z `cad.worker.ts` beze změny chování – `handleKernel(req, post)` volá Web Worker v prohlížeči (`cad.worker.ts`, obal) i
 * in-process transport ve vlákně běhu CLI (`kernel-inprocess.ts`). Stav jádra (poslední postavené těleso, těleso výkresu,
 * pád WASM) je modulový: jedna instance jádra na vlákno, stejně jako jeden worker na instanci.
 */
import { preciseVolume } from "./w28motor/volume";
import { packSheet } from "./w28rychlost/big-pack";
import { partsOf, takePart } from "./w28rychlost/doc-parts";
import { ownHandles } from "./w28rychlost/owned-handles";
import { loadLang, setLang, tr } from "./i18n";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc, buildShape, cachedSteps, carryBuildCache, clearBuildCache, faceInfo, settleFinal, type BuildProgress } from "./build";
import { faceOwner } from "./face-owner";
import { faceShape } from "./w28bezvykresu/face-shape";
import { resolveDoc } from "./params";
import type { DrawingMeta } from "./drawing";
import type { SmartDims } from "./drawing-dims";
import { entityInfo, measureEntities, shapeFor, vertexPositions, type ShapeSrc } from "./inspect";
import { rebaseRef, refInfo, resolvePlaneDef } from "./ref-resolve";
import { stampPicks } from "./pick-sigs";
import { datumDisplay, type DatumDisplay } from "./feat/refs-more";
import type { CadDoc, MeshData } from "./types";
import { blobId, missingBlobs, putBlobAs } from "./blobs";
import { fileSource, type ByteSource } from "./w26vykon/byte-source";
import { perfMark } from "./perf-log";
import { simplifyMesh } from "./w26vykon/mesh-lod";
import { isFatalKernelError, kernelLoadText } from "./kernel-errors";
import { kernelHeapMB, memoryFailure } from "./w25step19/kernel-memory";
import { gcFunction } from "./w25gui18/mem-relief";
import { RENEW_OPS, renewal } from "./w27hlaseni31/kernel-renew";
import type { KernelEnvelope, KernelPost, KernelReqOp, KernelResults } from "./kernel-protocol";
import { noteBug, quiet } from "./w28hlaseni/quiet";
import { wasmFetch } from "./w28rychlost/packed-wasm";
import { splitCore, type SplitCore } from "./w28start/core-parts";
import { partUrls } from "./w28start/part-urls";
import { firstPartOnly, firstProgramOnly } from "./w28start/first-ops";
import type { partGeom } from "./drawing-dims-geom";

/** Volby načtení jádra: `locateFile` = kde emscripten najde `replicad_single.wasm` (jinak vedle svého modulu / svazku). */
export type KernelInit = {
  locateFile?: (file: string, prefix: string) => string;
  /** vlna 26 (A5): čtení velkého souboru po blocích podle cesty (CLI); worker v prohlížeči čte přímo vybraný `Blob` */
  openFile?: (path: string) => ByteSource;
  /** VE28-11: jádro po dvou částech (zkouška) */
  split?: () => SplitCore;
};

/** výkresy, sestavy, kontroly, prvky rozšíření…: stáhnou se, až je chce první požadavek (VE28-11, w28start/kernel-late.ts) */
type Late = typeof import("./w28start/kernel-late");
let late: Late | null = null;
let lateRunning: Promise<void> | null = null;
const loadLate = (): Promise<void> =>
  (lateRunning ??= import("./w28start/kernel-late").then(
    (m) => void (late = m),
    (e) => {
      lateRunning = null; // výpadek sítě: příště znovu
      throw new Error(kernelLoadText(), { cause: e });
    },
  ));

let ready: Promise<void> | null = null;
let initOpts: KernelInit = {};
let body: r.Shape3D | null = null;
/** jádro po pádu WASM (nedostatek paměti, abort) – každý další požadavek se odmítne, klient spustí nové jádro */
let fatal: string | null = null;

/** Nastaví volby načtení jádra (platí pro příští načtení OCCT – první požadavek nebo nová instance po `resetKernel`). */
export function configureKernel(o: KernelInit): void {
  initOpts = { ...o };
}

/** Stahování jádra ve workeru prohlížeče (zabalená kopie, originál jako záloha); vrací přepnutí na celý originál. CLI čte z disku. */
let askWhole: (() => void) | null | undefined;
function webWasm(): (() => void) | null {
  if (askWhole !== undefined) return askWhole;
  const g = globalThis as { importScripts?: unknown; fetch: typeof fetch };
  if (typeof g.importScripts !== "function") return (askWhole = null);
  const f = wasmFetch(g.fetch.bind(globalThis), !!process.env.NEXT_PUBLIC_WASM_BR);
  g.fetch = f.fetch;
  return (askWhole = f.whole);
}

/** druhá část rozděleného jádra (VE28-11); null = jádro je celé */
let parts: SplitCore | null = null;

export function init() {
  if (!ready) {
    const { locateFile } = initOpts;
    const load = (more: object = {}) =>
      (opencascade as unknown as (o: object) => Promise<unknown>)({
        print: () => undefined,
        printErr: () => undefined,
        ...(locateFile ? { locateFile } : {}),
        ...more,
      });
    const whole = webWasm();
    const loadWhole = () => (whole ? load().catch(() => (whole(), load())) : load());
    const urls = whole && partUrls(process.env.NEXT_PUBLIC_WASM_DILY);
    const split = initOpts.split?.() ?? (urls ? splitCore(urls) : null);
    parts = split;
    const loaded = split
      ? new Promise<unknown>((ok, no) => void load({ instantiateWasm: (i: WebAssembly.Imports, done: (x: WebAssembly.Instance) => void) => (split.start(i, done, no), {}) }).then(ok, no)).catch((e) => {
          noteBug(e, "kernel-ops.part1");
          parts = null;
          return loadWhole();
        })
      : loadWhole();
    ready = loaded.then((oc) => {
      preciseVolume(oc);
      ownHandles(oc);
      r.setOC(oc as never);
      // mimo prohlížeč (CLI, testy) je program na disku – celý hned jako dřív
      if (!whole) return loadLate();
      // zbytek programu vlákna stránka stáhne sama hned po druhé části jádra – první výkres ani výpadek sítě na něj pak nečeká
      void (parts?.rest() ?? Promise.resolve()).then(loadLate).catch((bug0) => quiet(bug0, "kernel-ops.late", null));
    });
    ready.catch(() => (ready = null));
  }
  return ready;
}

/**
 * Nová instance jádra ve stejném vlákně (in-process transport po pádu): zahodí stav i mezipaměti s tělesy staré instance
 * OCCT a příští požadavek načte OCCT znovu. Tělesa staré instance se jen zapomenou (`delete` na spadlé haldě WASM by
 * mohl znovu spadnout). Web Worker to nepotřebuje – nová instance je nový worker s novými moduly.
 */
export function resetKernel(): void {
  body = null;
  bodyDoc = null;
  lostBody = false;
  fatal = null;
  late?.clearInterferenceCache();
  late?.clearClashDetailCache();
  late?.clearClearanceCache();
  dropInstance();
}

/** zapomene instanci OCCT a všechno, co drží její tvary; spočtené výsledky (čísla) zůstávají */
function dropInstance(keepKnown = false): void {
  ready = null;
  clearBuildCache();
  late?.clearPartCache(keepKnown);
  late?.clearProcessCache();
  late?.clearDrawingModels();
  freeGeoms.clear();
  try {
    late?.clearCompareCache();
  } catch (bug0) {
    noteBug(bug0, "kernel-ops.dropInstance");
    /* reference staré instance OCCT */
  }
}

/** dokument posledního postaveného tělesa `body`; po výměně jádra se těleso postaví znovu, až ho něco bude potřebovat */
let bodyDoc: CadDoc | null = null;
let lostBody = false;
/** právě obsluhované požadavky */
let active = 0;
/** požadavky čekající na druhou část jádra nebo programu vlákna */
let queue: Promise<void> | null = null;
/** operace, které těleso `body` nečtou */
const NO_BODY: ReadonlySet<string> = new Set(["init", "lang", "interference", "clearance", "clashDetail", "clashAdvice", "asmParts", "asmKnow", "partExact", "finalCheck", "asmBodies", "asmEnvelope", "process", "drawing", "check", "export", "exportStats", "validity", "asmPartJob", "stepStats"]);

/** výměna jádra uprostřed dlouhé kontroly (w27hlaseni31/kernel-renew.ts) */
async function renewKernel(): Promise<void> {
  lostBody ||= !!body;
  body = null;
  // rozestavěná práce jde s sebou (MO28-17); nepovede-li se zápis, díl se jen postaví znovu
  const carry = quiet0("kernel-ops.carry", carryBuildCache);
  dropInstance(true);
  r.setOC(null as never);
  renewal.done();
  // stará halda se uvolní až úklidem V8 – dřív, než poroste nová
  await new Promise<void>((ok) => setTimeout(ok, 0));
  gcFunction()?.();
  await new Promise<void>((ok) => setTimeout(ok, 0));
  if (!carry) return;
  await init();
  quiet0("kernel-ops.carry", carry);
}

function quiet0<T>(where: string, fn: () => T): T | null {
  try {
    return fn();
  } catch (bug0) {
    noteBug(bug0, where);
    return null;
  }
}

/** Kontext řešení odkazů nad posledním postaveným tělesem a aktuálním dokumentem. */
function refCtx(doc: CadDoc) {
  const sketches = new Map(doc.features.filter((f): f is Extract<typeof f, { type: "sketch" }> => f.type === "sketch").map((f) => [f.id, f]));
  return { body, sketches, features: doc.features };
}

/** odpověď na požadavek – typ výsledku hlídá mapa `KernelResults`; `at` = čas odeslání (měření přenosu v klientovi) */
function reply<K extends KernelReqOp>(post: KernelPost, m: { id: number; op: K }, result: KernelResults[K], transfer?: Transferable[], at?: number) {
  post(at === undefined ? { id: m.id, ok: true, result } : { id: m.id, ok: true, result, at }, transfer);
}

/** do kolika bajtů dílů si jádro po rozdělení sestavy STEP nechá jejich data */
export const KEEP_SPLIT = 64 * 1048576;

/**
 * Obslouží jeden požadavek a odpověď (průběh, výsledek, chybu) pošle přes `post`. Data importů (`blobs`) se uloží před
 * výpočtem. Pád WASM se zapamatuje: další požadavky se odmítnou s `fatal`, dokud klient nespustí novou instanci.
 */
export async function handleKernel(m: KernelEnvelope, post: KernelPost): Promise<void> {
  /** průběh stavby: právě počítaný prvek (zpráva bez `ok` – odpověď na požadavek přijde až po dokončení) */
  const progressTo = (id: number) => (p: BuildProgress) => post({ id, progress: p });
  let offStep: (() => void) | undefined;
  // data importovaných souborů posílá klient jen poprvé (odkazy mnblob: v dokumentu)
  if (m.blobs) for (const [k, v] of Object.entries(m.blobs)) putBlobAs(k, v);
  if (m.op === "docPart") return takePart(m);
  if (fatal) return post({ id: m.id, ok: false, error: fatal, fatal: true });
  active++;
  try {
    if (m.op === "drawing" && m.pack !== undefined) m.doc.components = partsOf(m.pack); // hned, než přijde další balík
    if (active === 1 && RENEW_OPS.has(m.op) && renewal.due(kernelHeapMB())) await renewKernel();
    await init();
    const more = !late && !firstProgramOnly(m);
    const rest = parts && !firstPartOnly(m) ? parts.rest() : null;
    const free = late?.letGo(m.op) ?? null; // data, která potřebovala jen úloha jiného druhu (VE28-10)
    if (more || rest || free || queue) {
      // co se vejde do první části jádra, na druhou nečeká; po prvním čekajícím čekají i další – pořadí požadavků se nemění
      const turn = Promise.all([queue, more && loadLate(), rest, free]);
      const mine = (queue = Promise.allSettled([turn]).then(() => void (queue === mine && (queue = null)))); // chyba patří jen tomuto požadavku
      await turn;
    }
    // prvním požadavkům (init, jednoduchý díl) může chybět – ty nic z toho nevolají (firstProgramOnly)
    const { asmEnvelope, asmOpBegin, asmPartJob, assemblyGLB, assemblyStepNames, cachedBody, clashAdvice, clashDetail, clearance, compareTransferables, compareWithReference, curveFaces, dfmOfDoc, drawingBody, drawingDoc, drawingMeta, drawingModelShapes, dropPart, exactForMain, dropPartData, ensureBody, exportShape, exportStats, featureAnchors, featureNames, findCylFace, hasTubes, hasWelds, heatOfDoc, interference, kernelLayout, knowSource, makeDrawing, makeSmartDrawing, markCurveArcs, markFreeArcs, mateEdgeInfo, mateFaceInfo, mateFaceMesh, mateVertexInfo, measureQuery, modelEdges, nameStepProducts, onDrawStep, paintStepOf, partEntry, partExact, partGeom, prepareStruts, processOp, realPartGeom, setCurve, shapeOfDoc, sourceDoc, splitStepAssembly, springOnlyBodies, stepStageText, stepStats, strengthOfDoc, surfQuery, tapeBody, taped, tapeRecording, textFaces, tubeFaces, unrollOfDoc, validityOfDoc, warmViews, weldBodyNames, weldMarksOf, withAnchors, withExactProgress, withoutFaces, withSlantDims } = (late ?? {}) as Late;
    const own = (m as { doc?: CadDoc }).doc;
    if (["build", "topology", "faceOwner", "measure", "surfA"].includes(m.op) && own) [bodyDoc, lostBody] = [own, false];
    else if (lostBody && bodyDoc && !NO_BODY.has(m.op)) {
      lostBody = false;
      body = (await buildDoc(bodyDoc)).body;
    }
    asmOpBegin?.(); // díly sestavy použité touto operací se do jejího konce z mezipaměti nevyřadí (GW-01)
    switch (m.op) {
      case "init":
        reply(post, m, undefined);
        break;
      case "lang":
        await loadLang(m.lang); // hlášky jádra: slovník stáhne worker jen pro svůj jazyk (VE28-11)
        setLang(m.lang);
        reply(post, m, undefined);
        break;
      case "build": {
        const res = await buildDoc(m.doc, { onProgress: progressTo(m.id), quality: m.meshQuality, ...(m.light ? { light: true } : {}), ...(m.later ? {} : { exact: true }) });
        body?.delete?.();
        body = res.body;
        const { body: _b, ...plain } = res;
        void _b;
        if (!plain.vertices && body) {
          try {
            plain.vertices = vertexPositions(body);
          } catch (bug0) {
            noteBug(bug0, "kernel-ops.handleKernel");
            /* bez vrcholů */
          }
        }
        const t = plain.mesh ? [plain.mesh.vertices.buffer, plain.mesh.normals.buffer, plain.mesh.triangles.buffer, plain.mesh.faceGroups.buffer, plain.mesh.lines.buffer, plain.mesh.edgeGroups.buffer] : [];
        reply(post, m, plain, t as Transferable[], Date.now());
        break;
      }
      case "finalCheck": {
        const { body: b, status, metrics } = await buildDoc(m.doc, { quality: m.meshQuality, exact: true });
        b?.delete?.();
        reply(post, m, metrics?.validCheck === "exact" ? { status, valid: !!metrics.valid } : null);
        break;
      }
      case "face":
        reply(post, m, body ? faceInfo(body, m.index) : null);
        break;
      case "refInfo":
        reply(post, m, refInfo(refCtx(m.doc), m.ref));
        break;
      case "refRebase": {
        if (!body) {
          reply(post, m, { ref: m.ref });
          break;
        }
        const { bodies } = await buildShape(m.doc, Infinity, { preferActive: true });
        reply(post, m, rebaseRef(body, bodies[0]?.shape ?? null, m.ref, m.point));
        break;
      }
      case "datumGfx": {
        // pomocné osy / body / souřadné systémy k vykreslení (neřešitelné se přeskočí – chybu ukáže historie)
        const out: { id: string; gfx: DatumDisplay }[] = [];
        const rc = refCtx(m.doc);
        for (const f of m.doc.features) {
          if (f.suppressed || (f.type !== "datumAxis" && f.type !== "datumPoint" && f.type !== "csys")) continue;
          try {
            const g = datumDisplay(rc, f);
            if (g) out.push({ id: f.id, gfx: g });
          } catch (bug0) {
            noteBug(bug0, "kernel-ops.handleKernel.2");
            /* přeskočit */
          }
        }
        reply(post, m, out);
        break;
      }
      case "sketchEdges": {
        const { bodies } = await buildShape(m.doc, Infinity, { preferActive: true });
        reply(post, m, modelEdges(bodies.map((b, i) => ({ shape: b.shape, ...(i ? { body: b.name } : {}) })), m.plane));
        break;
      }
      case "pickSigs": {
        // výběr hran/ploch prvku nad tělesem PŘED prvkem (`doc` je oříznutý před prvek): znovunalezení podle otisků + otisky nových indexů
        const { bodies } = await buildShape(m.doc, Infinity, { preferActive: true });
        const b = bodies[0]?.shape;
        reply(post, m, b ? stampPicks(m.feature, b) : null);
        break;
      }
      case "planeDef": {
        try {
          reply(post, m, { plane: resolvePlaneDef(refCtx(m.doc), m.def) });
        } catch (e) {
          reply(post, m, { plane: null, error: e instanceof Error ? e.message : String(e) });
        }
        break;
      }
      case "stepSplit": {
        // sestava STEP → díly (každý svůj malý STEP); data dílů si jádro ponechá (klient je už nemusí posílat zpět)
        const t0 = Date.now();
        const src = m.file === undefined ? m.bytes : typeof m.file === "string" ? initOpts.openFile!(m.file) : fileSource(m.file);
        const MB = 1048576;
        const split = splitStepAssembly(
          src,
          (done, total) => post({ id: m.id, progress: { phase: "feature", index: done - 1, total, name: m.fileName } }),
          (done, total) => post({ id: m.id, progress: { phase: "feature", type: "index", index: Math.floor(done / MB) - 1, total: Math.ceil(total / MB), name: m.fileName } }),
        );
        if (!split) {
          reply(post, m, null);
          break;
        }
        perfMark("kernel.step.split", Date.now() - t0, { index: split.ms.index, tree: split.ms.tree, extract: split.ms.extract, parts: split.parts.length, instances: split.leafInstances });
        if (m.file !== undefined) {
          reply(post, m, { ...split, parts: split.parts.map((p) => ({ ...p, id: p.id! })), kept: false }, split.parts.map((p) => p.slices!.ranges.buffer as ArrayBuffer));
          break;
        }
        // kolo 17f: celý soubor už není potřeba (díly jsou samostatné kopie) – uvolnit ho dřív, než vzniknou kopie pro UI
        // (u souborů o stovkách MB to snižuje špičku paměti workeru o velikost souboru)
        (m as { bytes: Uint8Array | null }).bytes = null;
        const t: Transferable[] = [];
        // vlna 26 (B2): data velké sestavy si jádro nenechává (byla by v paměti dvakrát) – klient je pošle zpět jen s díly, které
        // hlavní jádro opravdu staví
        const kept = split.parts.reduce((s, p) => s + p.bytes.length, 0) <= KEEP_SPLIT;
        const parts = split.parts.map((p) => {
          const id = blobId(p.bytes);
          if (!kept && p.bytes.byteLength === p.bytes.buffer.byteLength) {
            t.push(p.bytes.buffer as ArrayBuffer);
            return { ...p, id };
          }
          if (kept) putBlobAs(id, p.bytes);
          const copy = p.bytes.slice();
          t.push(copy.buffer);
          return { ...p, id, bytes: copy };
        });
        reply(post, m, { ...split, parts, ...(kept ? {} : { kept }) }, t);
        break;
      }
      case "asmParts": {
        const out = [];
        const t: Transferable[] = [];
        for (const [i, p] of m.parts.entries()) {
          post({ id: m.id, progress: { phase: "feature", index: (m.offset ?? 0) + i, total: m.total ?? m.parts.length, name: p.source.kind === "file" ? p.source.fileName : p.source.doc.name } });
          const tp = Date.now();
          const e = await partEntry(p.key, p.source);
          if (Date.now() - tp > 50) perfMark("kernel.part", Date.now() - tp, { name: p.source.kind === "file" ? p.source.fileName : p.source.doc.name, triangles: (e.result.mesh?.triangles.length ?? 0) / 3 });
          if (m.drop) await exactForMain(e, p.source);
          if (!e.result.vertices && e.body) {
            try {
              e.result.vertices = vertexPositions(e.body);
            } catch (bug0) {
              noteBug(bug0, "kernel-ops.handleKernel.3");
              /* bez vrcholů */
            }
          }
          const res = { ...e.result, mesh: e.result.mesh ? copyMesh(e.result.mesh) : null, vertices: e.result.vertices?.slice() };
          if (m.lod && res.mesh) {
            const lod = simplifyMesh(res.mesh);
            if (lod) {
              res.mesh.lod = lod;
              t.push(lod.vertices.buffer, lod.normals.buffer, lod.triangles.buffer);
            }
          }
          if (res.mesh) t.push(res.mesh.vertices.buffer, res.mesh.normals.buffer, res.mesh.triangles.buffer, res.mesh.faceGroups.buffer, res.mesh.lines.buffer, res.mesh.edgeGroups.buffer);
          out.push({ key: p.key, result: res });
          if (m.drop) dropPart(p.key, p.source);
        }
        reply(post, m, out, t, Date.now());
        break;
      }
      case "asmKnow":
        for (const p of m.parts) knowSource(p.key, p.source, p.box, p.ready);
        reply(post, m, true);
        break;
      case "partExact":
        reply(post, m, await partExact(m.doc));
        break;
      case "asmPartJob": {
        const doc = m.source.kind === "asm" ? m.source.doc : sourceDoc(m.source);
        const res = await asmPartJob(doc, m, m.source);
        if (m.drop) dropPartData(m.source);
        reply(post, m, res, res?.step ? [...new Set([res.step, ...(res.steps ?? [])].map((x) => x.buffer as ArrayBuffer))] : []);
        break;
      }
      case "stepStats":
        reply(post, m, await stepStats(m.bytes, m.full, m.exactMax));
        break;
      case "asmBodies":
        reply(post, m, m.keys.filter((k) => !!cachedBody(k)));
        break;
      case "asmFace": {
        await ensureBody(m.key);
        const b = cachedBody(m.key);
        reply(post, m, b ? faceInfo(b, m.index) : null);
        break;
      }
      case "check": {
        // přísný režim: výsledek prvků bez sítě a bez metrik (řetěz mezipaměti stavby – přidaný prvek se počítá sám)
        const r = await buildShape(m.doc, Infinity, { preferActive: true, onProgress: progressTo(m.id) });
        const solid = !!r.body;
        // MT28-17: vada, kterou rychlá kontrola po prvku nevidí, zastaví přísný běh hned na řádku prvku
        const bad = r.status.some((s) => s.ok === false || s.body?.valid === false);
        const sure = r.body && !bad ? await settleFinal(m.doc, r.body, r.status, { faces: 0 }) : null;
        const status = sure && sure.exact !== null ? sure.status : r.status;
        for (const b of r.bodies) if (b.shape !== r.body) b.shape.delete?.();
        r.body?.delete?.();
        reply(post, m, { status, paramErrors: r.paramErrors, solid });
        break;
      }
      case "topology": {
        // sestavení + inspekce všech ploch a hran v jednom kroku: mezi sestavením a inspekcí nemůže přijít jiné sestavení (jiná záložka)
        const res = await buildDoc(m.doc, { onProgress: progressTo(m.id) });
        const sh = res.body;
        if (!sh || !res.metrics) {
          reply(post, m, null);
          break;
        }
        // Q-U12a: seznamy ploch a hran jednou (ne při každém dotazu – O(n²)); rám 1164 hran 11 s → zlomek sekundy
        const lists = { faces: sh.faces, edges: sh.edges };
        const faces = [];
        for (let i = 0; i < res.metrics.faces; i++) {
          try {
            const info = entityInfo(sh, { kind: "face", index: i }, undefined, lists);
            faces.push({ index: i, planar: info.surface === "PLANE", normal: info.normal, center: info.center, area: info.area, surface: info.surface, ...faceShape(lists.faces[i], info) });
          } catch {
            faces.push({ index: i, planar: false });
          }
        }
        const edges = [];
        for (let i = 0; i < res.metrics.edges; i++) {
          try {
            const info = entityInfo(sh, { kind: "edge", index: i }, undefined, lists);
            // RPL-05_telesa (kolo 6): hrana obecnou křivkou (B-spline zkrutu, šroubovice…) dřív neměla střed ani směr – pravidla
            // „horní“ / „rovné“ ji pak nikdy nevybrala. Střed = bod v polovině délky, směr jen u přímé křivky (tětiva = délka).
            let dir = info.dir;
            let center = info.center ?? info.mid ?? info.point;
            if (!center && info.length) {
              const e = lists.edges[i];
              const pa = e.startPoint;
              const pb = e.endPoint;
              const pm = e.pointAt(0.5);
              center = [pm.x, pm.y, pm.z];
              const ch = [pb.x - pa.x, pb.y - pa.y, pb.z - pa.z];
              const cl = Math.hypot(ch[0], ch[1], ch[2]);
              if (cl > 1e-9 && Math.abs(info.length - cl) <= 1e-6 * Math.max(1, info.length)) dir = [ch[0] / cl, ch[1] / cl, ch[2] / cl];
            }
            edges.push({ index: i, curve: info.curve ?? info.title, dir, center, radius: info.radius, length: info.length });
          } catch {
            edges.push({ index: i });
          }
        }
        // R4O1-20: víc těles – obálka aktivního tělesa (pravidla stran +X / horní… vybírají z jeho ploch, ne z obálky dílu)
        const act = res.bodies && res.bodies.length > 1 ? res.bodies[0] : null;
        let activeBbox: [[number, number, number], [number, number, number]] | undefined;
        if (act)
          for (let i = act.faceStart; i < act.faceStart + act.faceCount; i++) {
            const bb = lists.faces[i]?.boundingBox;
            if (!bb) continue;
            const [lo, hi] = bb.bounds;
            bb.delete?.();
            activeBbox = activeBbox ? [[0, 1, 2].map((k) => Math.min(activeBbox![0][k], lo[k])) as [number, number, number], [0, 1, 2].map((k) => Math.max(activeBbox![1][k], hi[k])) as [number, number, number]] : [[lo[0], lo[1], lo[2]], [hi[0], hi[1], hi[2]]];
          }
        body?.delete?.();
        body = sh;
        reply(post, m, { faces, edges, bbox: res.metrics.bbox, metrics: res.metrics, bodies: res.bodies, ...(activeBbox ? { activeBbox } : {}) });
        break;
      }
      case "inspect": {
        if (m.src.kind === "comp") await ensureBody(m.src.key);
        const sh = shapeFor(m.src, body, cachedBody);
        if (!sh) throw new Error(tr("Těleso není k dispozici."));
        const info = entityInfo(sh, m.ref, m.density);
        if (m.src.kind === "comp") sh.delete?.();
        reply(post, m, info);
        break;
      }
      case "faceOwner": {
        const res = await buildDoc(m.doc, { onProgress: progressTo(m.id) });
        body?.delete?.();
        body = res.body;
        let steps = cachedSteps(m.doc);
        if (!steps.length) {
          // řetěz mezipaměti dokumentu mezitím vypadl (jiný dokument, výkres) – obnovit ho stavbou (navazuje na uložené stavy)
          (await buildShape(m.doc, Infinity, { preferActive: true, steps: true })).body?.delete?.();
          steps = cachedSteps(m.doc);
        }
        reply(post, m, body ? faceOwner(body, m.index, m.point, steps, resolveDoc(m.doc).doc.features) : null);
        break;
      }
      case "measureEnt": {
        if (m.a.src.kind === "comp") await ensureBody(m.a.src.key);
        if (m.b?.src.kind === "comp") await ensureBody(m.b.src.key);
        const sa = shapeFor(m.a.src, body, cachedBody);
        const sb = m.b ? shapeFor(m.b.src, body, cachedBody) : null;
        if (!sa) throw new Error(tr("Těleso není k dispozici."));
        const res = measureEntities(sa, m.a.ref, sb, m.b?.ref ?? null);
        if (m.a.src.kind === "comp") sa.delete?.();
        if (sb && m.b?.src.kind === "comp") sb.delete?.();
        reply(post, m, res);
        break;
      }
      case "measure": {
        // příkaz „měřit“ / window.mcad.measure: díl se postaví (z mezipaměti) a změří atomicky – čísla F/E/V jako popisky pro výběr
        if (m.doc) {
          const res = await buildDoc(m.doc, { onProgress: progressTo(m.id) });
          body?.delete?.();
          body = res.body;
        }
        for (const s of m.sources ?? []) if (!cachedBody(s.key)) await partEntry(s.key, s.source);
        const made: r.Shape3D[] = [];
        const get = (src: ShapeSrc) => {
          const s = shapeFor(src, body, cachedBody);
          if (s && src.kind === "comp") made.push(s);
          return s;
        };
        try {
          reply(post, m, measureQuery(get, m.q, m.density));
        } finally {
          for (const s of made) s.delete?.();
        }
        break;
      }
      case "surfA": {
        if (m.doc) {
          const res = await buildDoc(m.doc, { onProgress: progressTo(m.id) });
          body?.delete?.();
          body = res.body;
        }
        reply(post, m, surfQuery(body, m.q));
        break;
      }
      case "interference":
        reply(
          post,
          m,
          // vlna 26 (N22-03): průběh po dvojicích, částečný výsledek po `opts.ms`
          await interference(m.doc, undefined, { ...m.opts, onProgress: (done, total) => post({ id: m.id, progress: { phase: "feature", index: done - 1, total, name: "" } }) }),
        );
        break;
      case "asmEnvelope":
        reply(post, m, await asmEnvelope(m.doc));
        break;
      case "clashDetail":
        reply(post, m, await clashDetail(m.doc, m.pairs, (done, total) => post({ id: m.id, progress: { phase: "feature", index: done - 1, total, name: "" } })));
        break;
      case "clashAdvice":
        reply(post, m, await clashAdvice(m.doc, m.pairs, m.known, m.ms, (done, total) => post({ id: m.id, progress: { phase: "feature", index: done, total, name: "" } })));
        break;
      case "clearance":
        reply(post, m, await clearance(m.req));
        break;
      case "process":
        reply(post, m, await processOp(m.req));
        break;
      case "compare": {
        // porovnání s referenčním modelem: těleso dokumentu (z mezipaměti stavby) proti souboru STEP / BREP / STL;
        // sestava = složené těleso viditelných komponent (jako export STEP sestavy)
        const model = m.doc.kind === "assembly" ? await shapeOfDoc(m.doc) : (await buildDoc(m.doc, { onProgress: progressTo(m.id) })).body;
        if (!model) throw new Error(tr("Model je prázdný."));
        try {
          const out = await compareWithReference(model, m.file, m.opts, (s) => post({ id: m.id, progress: { index: s.index, total: s.total, name: s.name, phase: "feature" } }));
          reply(post, m, out, compareTransferables(out));
        } finally {
          model.delete?.();
        }
        break;
      }
      case "mateFace":
        await ensureBody(m.key);
        reply(post, m, mateFaceInfo(m.key, m.index));
        break;
      case "mateEnt":
        // hrana / vrchol / jemná síť plochy pro pokročilé vazby sestavy (Dráha, Shodně, Vačka)
        await ensureBody(m.key);
        reply(post, m, m.ent === "edge" ? mateEdgeInfo(m.key, m.index) : m.ent === "vertex" ? mateVertexInfo(m.key, m.index) : mateFaceMesh(m.key, m.index));
        break;
      case "cylFace":
        await ensureBody(m.key);
        reply(post, m, findCylFace(m.key, m.radius));
        break;
      case "export": {
        // MT28-01: i samotný díl nese do GLB svou barvu (barvy ploch a těles), zapíše se jako sestava s jedním kusem
        const colored = m.doc.kind !== "assembly" && !!(m.doc.color || Object.keys(m.doc.faceColors ?? {}).length || m.doc.bodies?.some((b) => b.color));
        if (m.format === "glb" && (m.doc.kind === "assembly" || colored)) {
          const glb = (await assemblyGLB(m.doc)).buffer as ArrayBuffer;
          reply(post, m, glb, [glb]);
          break;
        }
        const b = await shapeOfDoc(m.doc);
        if (!b) throw new Error(tr("Model je prázdný."));
        // průběh uvnitř převodu STEP (bod 22h kolo 7): kroky přenos / zápis / čtení jako průběh operace export
        let buf: ArrayBuffer;
        try {
          buf = await exportShape(b, m.format, m.doc.name, (st, index, total, detail) => post({ id: m.id, progress: { phase: "feature", index, total, name: detail ? `${stepStageText(st)} – ${detail}` : stepStageText(st) } }));
          // MG27-10: barvy dílů, těles a ploch
          if (m.format === "step") {
            const painted = await paintStepOf(m.doc, new Uint8Array(buf), b);
            buf = painted.buffer.slice(painted.byteOffset, painted.byteOffset + painted.byteLength) as ArrayBuffer;
          }
        } finally {
          b.delete();
        }
        // Q-B07 (vlna 24): STEP sestavy nese názvy sestavy a komponent ve stromu výrobků (dřív „Open CASCADE STEP translator …“)
        if (m.format === "step" && m.doc.kind === "assembly") {
          const named = nameStepProducts(new Uint8Array(buf), await assemblyStepNames(m.doc));
          buf = named.buffer.slice(named.byteOffset, named.byteOffset + named.byteLength) as ArrayBuffer;
        }
        reply(post, m, buf, [buf]);
        break;
      }
      case "exportStats":
        reply(post, m, await withExactProgress((done, total) => post({ id: m.id, progress: { phase: "feature", index: done - 1, total, name: "" } }), () => exportStats(m.doc, m.bytes, m.format, m.full === true, m.exactMax)));
        break;
      case "validity":
        // vlna 26 N20-08: průběh po plochách (n z N) – dřív minuty beze změny
        reply(post, m, await withExactProgress((done, total) => post({ id: m.id, progress: { phase: "feature", index: done - 1, total, name: "" } }), () => validityOfDoc(m.doc, m.maxFaces !== undefined ? { maxFaces: m.maxFaces } : {})));
        break;
      case "sheetFlat":
        reply(post, m, await kernelLayout(m.doc));
        break;
      case "unroll":
        reply(post, m, await unrollOfDoc(m.doc, m.faces, m.opts));
        break;
      case "dfm":
        reply(post, m, await dfmOfDoc(m.doc, (done, total) => post({ id: m.id, progress: { phase: "feature", index: done, total, name: "" } })));
        break;
      case "strength":
        reply(post, m, await strengthOfDoc(m.doc, m.req, (done, total) => post({ id: m.id, progress: { phase: "feature", index: done, total, name: "" } })));
        break;
      case "heat":
        reply(post, m, await heatOfDoc(m.doc, m.req, (done, total) => post({ id: m.id, progress: { phase: "feature", index: done, total, name: "" } })));
        break;
      case "drawing": {
        // průběh velké sestavy (vlna 27): díly → promítání → řez → pozice; `type` = krok, text skládá ukazatel (w27velky/progress.ts)
        offStep = onDrawStep((type, index, total) => post({ id: m.id, progress: { phase: "feature", type, index, total } }));
        // těleso se přestaví jen při změně geometrie (razítko, název, materiál, poznámky těleso nemění – ty jsou rychlé)
        // závity se kreslí zjednodušeně (kružnice + označení) – modelované šroubovice se pro výkres potlačí (jejich přesná projekce trvá minuty);
        // pružiny zjednodušeně podle ISO 2162-1 (obal vinutí + osy drátu), volba listu „pružiny plně“ kreslí šroubovici
        const springs = m.opts?.springs === "full" ? "full" : "simple";
        const dd = drawingDoc(m.doc, springs);
        // další modely na listu (komponenty sestavy, vložené dokumenty) – vlastní tělesa z mezipaměti
        const extra = await drawingModelShapes(m.doc, m.opts?.models, springs);
        // tělesa posledních listů v mezipaměti (export všech listů sestavy a dílů nestaví ani nepromítá sestavu znovu)
        const body = await drawingBody(dd, shapeOfDoc);
        if (!body) throw new Error(tr("Model je prázdný."));
        // Chytré kóty: list bez zapečených kót (s místem navíc) + plán kót podle prvků jako upravitelné poznámky (cad/drawing-dims.ts)
        const smart = m.opts?.dimensions === "smart" && dd.kind !== "assembly";
        let meta: DrawingMeta = m.meta;
        // značky svarů ISO 2553 z 3D svarů (stav prvků po stavbě – mezipaměť stavby) – drawing-welds.ts
        if (!meta.welds && hasWelds(dd)) meta = { ...meta, welds: weldMarksOf(dd, (await buildShape(dd)).status) };
        // poznámky, svary sestavy, technické podmínky, tabulky a značky závitů z dokumentu (drawing-meta.ts)
        meta = drawingMeta(m.doc, dd, meta, m.opts);
        if (tapeRecording()) {
          tapeBody(body);
          for (const [id, s] of Object.entries(extra)) tapeBody(s, id);
          taped(body, "meta.marks", () => ({ springs: meta.springs, threadMarks: meta.threadMarks }));
        }
        // žebra a ramena se v podélném řezu nešrafují (ISO 128-3, vlny 26 a 28): druhé těleso bez nich jen pro list s řezem
        await prepareStruts(body, dd, m.opts, shapeOfDoc);
        // Chytré kóty čtou skutečný tvar dílu – obal zjednodušené pružiny by kótovaly jako díru (drawing-models.ts)
        const geom0 = smart ? curveFaces(await realPartGeom(m.doc, springs, shapeOfDoc), m.doc) : undefined;
        // výtah výsledného tělesa pro kontrolu úplnosti kót (R8, cad/dim-brep.ts) – jen díl; mezipaměť podle tělesa (partGeom)
        let brep = dd.kind !== "assembly" ? (geom0 ?? curveFaces(brepOf(body), m.doc)) : undefined;
        setCurve(m.opts?.models?.length ? undefined : brep?.curve); // spoje oblouků křivky se nekreslí
        // RES-INT4-SEDLO (vlna 24, kolo 8): těleso pružiny vedle desky („pružina … nové těleso“) – R8 i Chytré kóty berou obálku
        // dílu bez něj (výška desky 60, ne 66 přes vinutí); rozměry pružiny nese pružina (tabulka pružiny)
        const free = brep ? await springFreeGeom(m.doc, geom0 ? drawingDoc(m.doc, "full") : dd, brep) : undefined;
        if (free) brep = free;
        // KT28-10: písmena nápisu se nekótují – určuje je popis (text, výška, hloubka)
        const lettered = dd.kind !== "assembly" && m.doc.features.some((f) => f.type === "text" && !f.suppressed);
        if (lettered) brep = textFaces(brep, m.doc);
        // TR28-08: trubku celou určuje tabulka trubky na listu
        const tubes = dd.kind !== "assembly" && m.opts?.tubeTable !== false && hasTubes(m.doc);
        if (tubes) brep = tubeFaces(brep, m.doc);
        const geom = smart && (free || lettered || tubes) ? brep : geom0;
        // svarový kov určuje značka ISO 2553, ne kóty: plochy jeho těles (převýšení R…, boky) kontrola kót vynechá (dim-brep)
        // a oblouky jeho válců (převýšení housenky) nedostanou značku středu ani nejsou položkou kontroly R16 (drawing-centers)
        if (hasWelds(dd)) {
          const b = await buildShape(dd);
          const names = weldBodyNames(dd, b.status);
          const sub = b.bodies.filter((x) => names.has(x.name)).flatMap((x) => brepOf(x.shape as Parameters<typeof partGeom>[0]) ?? []);
          if (sub.length && brep) brep = withoutFaces(brep, sub);
          const arcs = sub.flatMap((g) => g.cyls.map((c) => ({ p: c.p, dir: c.dir, r: c.r })));
          if (arcs.length && (!meta.weldArcs || meta.tubes)) meta = { ...meta, weldArcs: [...(meta.weldArcs ?? []), ...arcs] };
        }
        await warmViews(body, m.opts, meta.components);
        const out0 = smart ? makeSmartDrawing(body, m.doc, meta, m.opts, extra, geom) : makeDrawing(body, meta, m.opts, extra);
        // R15b (vlna 24 kolo 6): kotvy prvků (středy děr / válců) v pohledech – ruční kóta na středu díry jde s dírou (drawing-anchors.ts)
        // vlna 25 (A15-R16): proložené oblouky obrysu ploch volného tvaru (lopatka) nejsou oblouky dílu – R16 je nekontroluje
        const out = { ...out0, views: markCurveArcs(markFreeArcs(withAnchors(out0.views, featureAnchors(m.doc)), brep), brep, featureNames(m.doc).teeth.flatMap((t) => t.side ?? [])) }; // vlna 25 kolo 6: i průsečnice ploch
        const full = smart ? withSlantDims(m.doc, out as typeof out & { smart?: SmartDims }, brep, m.opts ?? {}) : out;
        const sent = packSheet(full);
        reply(post, m, brep ? { ...sent.result, brep } : sent.result, sent.transfer);
        break;
      }
      default: {
        // každá operace protokolu má obsluhu (kontrola překladačem); neznámá operace zůstane bez odpovědi jako dřív ve workeru
        const none: never = m;
        void none;
      }
    }
  } catch (err) {
    // pád WASM (nedostatek paměti, abort, přístup mimo paměť): jádro je nepoužitelné – klient ho ukončí a spustí nové
    // N19-02: vyčerpaná paměť jádra (i průvodní „table index is out of bounds“ / „Unsupported topology type“ při plné haldě)
    const mem = memoryFailure(err);
    if (mem || isFatalKernelError(err)) {
      fatal = mem?.message ?? (err instanceof Error ? err.message : String(err));
      return post({ id: m.id, ok: false, error: fatal, fatal: true });
    }
    post({ id: m.id, ok: false, error: err instanceof Error ? err.message : tr("Chyba CAD jádra.") });
  } finally {
    active--;
    offStep?.();
  }
}

/**
 * RES-INT4-SEDLO: výtah tělesa dílu bez těles, která tvoří jen pružina kreslená zjednodušeně (`springOnlyBodies`), když díl má
 * i jiné těleso s materiálem. Plochy pružiny se z celého výtahu `full` odeberou (čísla ploch F… zůstanou jako u celého
 * tělesa), obálka = obálka ostatních těles. `built` = dokument, ze kterého je `full` (skutečná pružina, nebo obal vinutí).
 * `undefined` = díl takové těleso nemá (jen pružina, pružina na desce, sestava) nebo se tělesa nepodařilo rozlišit.
 */
const freeGeoms = new Map<string, ReturnType<typeof partGeom> | null>();
async function springFreeGeom(doc: CadDoc, built: CadDoc, full: ReturnType<typeof partGeom>): Promise<ReturnType<typeof partGeom> | undefined> {
  if (doc.kind === "assembly") return undefined;
  const { partGeom, springOnlyBodies, withoutFaces } = late!;
  const sb = springOnlyBodies(doc);
  if (!sb.bodies.length || !sb.other) return undefined;
  const key = JSON.stringify({ f: built.features, v: built.variables, c: built.configs, a: built.activeConfig, b: built.bodies, faces: full.faces });
  if (freeGeoms.has(key)) return freeGeoms.get(key) ?? undefined;
  let out: ReturnType<typeof partGeom> | null = null;
  try {
    const all = (await buildShape(built)).bodies;
    const spring = all.filter((b) => sb.bodies.includes(b.name));
    const rest = all.filter((b) => !sb.bodies.includes(b.name));
    if (spring.length && rest.length) {
      const sub = spring.flatMap((b) => brepOf(b.shape as Parameters<typeof partGeom>[0]) ?? []);
      const boxes = rest.map((b) => (b.shape as Parameters<typeof partGeom>[0]).boundingBox.bounds as [number[], number[]]);
      const lo = [0, 1, 2].map((k) => Math.min(...boxes.map((x) => x[0][k]))) as [number, number, number];
      const hi = [0, 1, 2].map((k) => Math.max(...boxes.map((x) => x[1][k]))) as [number, number, number];
      if (sub.length === spring.length) out = { ...withoutFaces(full, sub), bbox: [lo, hi], springFree: spring.map((b) => b.name) };
    }
  } catch {
    out = null; // tělesa nejdou rozlišit – kontrola jede s celým tělesem jako dřív
  }
  freeGeoms.set(key, out);
  for (const k of [...freeGeoms.keys()]) {
    if (freeGeoms.size <= 8) break;
    freeGeoms.delete(k);
  }
  return out ?? undefined;
}

/** výtah tělesa pro kontrolu kót; selhání výtahu výkres neshodí (kontrola pak jede z historie prvků) */
function brepOf(body: Parameters<typeof partGeom>[0]): ReturnType<typeof partGeom> | undefined {
  try {
    return late!.partGeom(body);
  } catch (bug0) {
    noteBug(bug0, "kernel-ops.brepOf");
    return undefined;
  }
}

/** kopie sítě – originál zůstává v mezipaměti jádra, kopie se předá (transfer) klientovi */
function copyMesh(m: MeshData): MeshData {
  return {
    vertices: m.vertices.slice(),
    normals: m.normals.slice(),
    triangles: m.triangles.slice(),
    faceGroups: m.faceGroups.slice(),
    lines: m.lines.slice(),
    edgeGroups: m.edgeGroups.slice(),
    ...(m.open ? { open: true } : {}),
  };
}
