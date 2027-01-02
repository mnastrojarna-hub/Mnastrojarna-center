/**
 * Sestavy v jádře (worker): stavba komponent s mezipamětí podle obsahu (stejné díly se staví jen jednou),
 * složení sestavy do jednoho tělesa (compound) pro export/výkres a kontrola kolizí.
 */
import { drawStep } from "./w27velky/progress";
import { tr } from "./i18n";
import * as r from "replicad";
import { edgeAt, faceAt } from "./w28klikani/entity-at";
import { splineMass } from "./w28motor/spline-mass";
import { flattenAssembly, hashPair, MAX_DEPTH, rotMatrix, sourceKey, type KeyMemo, sourceName } from "./assembly";
import { componentPaint, needsBodies, partPaint } from "./asm-color";
import { faceCount } from "./formats/export";
import { paintStep, type PaintRun } from "./w27barvy/step-paint";
import { springEffective } from "./asm-spring-geom";
import { buildDoc, buildShape, lastStep, shapeResult } from "./build";
import { BIG_FACES } from "./mesh-budget";
import { countFaces } from "./formats/kernel-import";
import { compositionOf, isValidShape } from "./check";
import { blobRefsIn, forgetBlob, missingBlobs } from "./blobs";
import { subShapes } from "./fastbox";
import { setAsmShapeBuilder } from "./asm-shape-hook";
import { breatheAt } from "./kernel-breathe";
import type { BuildResult, CadDoc, ComponentSource, Placement, Vec3 } from "./types";
import { carryHealth } from "./shape-health";
import { faceAxis } from "./w28klikani/face-axis";
import { noteBug } from "./w28hlaseni/quiet";
import { placed } from "./w28start/placed";
import { EXACT_MS, packBody, unpackBody, unpackPart } from "./w28rychlost/exact-body";
import { openStep, packStep, readyStep } from "./w28rychlost/ready-step";
import { HEAVY_MS, type ReadyBody } from "./w28rychlost/ready-body";

export { placed };
export type { Interference, InterferenceStats } from "./asm-clash";

type Shape = r.Shape3D;
type Entry = { body: Shape | null; result: BuildResult; used: number; bytes: number };

const cache = new Map<string, Entry>();
/**
 * Zdroje dílů, které jádro zná (dostalo je v `asmParts` nebo v `asmKnow`): díl postavený v pomocném jádře při paralelním
 * načítání sestavy (import-watch.ts) nebo vypadlý z mezipaměti se tak dá postavit znovu, když ho chce vazba, měření nebo
 * Vlastnosti (`ensureBody`).
 */
const known = new Map<string, ComponentSource>();
/** díl s více plochami se po načtení ze souboru znovu nekontroluje (do souboru se dostalo jen platné těleso) */
const READY_CHECK_FACES = 2000;
/** hotová přesná tělesa ze souboru (VE28-09) – načtou se místo stavby, až je některá operace potřebuje */
const readyBodies = new Map<string, ReadyBody>();
/** `box` = přesná vlastní obálka dílu (hotový tvar ze souboru, VE28-08): obálka sestavy a hrubá fáze kolizí pak díl nestaví */
export function knowSource(key: string, s: ComponentSource, box?: [Vec3, Vec3], ready?: ReadyBody): void {
  known.set(key, s);
  if (ready) readyBodies.set(key, ready);
  if (box && !boxCache.has(key)) keepBox(key, box);
}
/** zajistí těleso dílu v mezipaměti (postaví ho ze známého zdroje, když chybí) */
export async function ensureBody(key: string | undefined): Promise<void> {
  if (!key || cache.has(key)) return;
  const s = known.get(key);
  if (s) await partEntry(key, s);
}
let tick = 0;
/**
 * Mezipaměť těles dílů – rozpočet podle paměti, ne podle počtu (audit GW-01, P0). Dřív to byla LRU na 400 položek: sestava
 * s víc než 400 různými díly (R10: 421) při každém průchodu (přestavba, krok pohybu s kolizemi, obálka) vyřadila právě díly,
 * které za chvíli potřebovala → každý krok stavěl celou sestavu znovu, halda WASM rostla až ke stropu 4 GB a jádro spadlo
 * („TopAbs_SHAPE“, „table index is out of bounds“); vyřazený díl navíc ztratil geometrii vazby.
 * Teď: (1) odhad velikosti každého tělesa (plochy, hrany, síť) a rozpočet v bajtech; (2) díly použité v právě běžící operaci
 * jádra (`asmOpBegin`) se nevyřazují; (3) vyřazuje se dávkově na 80 % rozpočtu; (4) hlídání haldy WASM – blízko stropu se
 * nejdřív uvolní vše nepoužívané, a když to nestačí, operace skončí srozumitelnou chybou o paměti (jádro se spustí znovu)
 * místo pádu s poškozenou haldou. Stejné díly (stejný obsah = stejný klíč) sdílejí jedno těleso.
 */
export const PART_BUDGET = 1536 * 1048576;
let budget = PART_BUDGET;
let cacheBytes = 0;
/** tick, od kterého jsou díly „používané běžící operací“ (Infinity = žádná operace, nic není chráněno) */
let opStart = Infinity;
/** začátek operace jádra: díly, které operace použije, se do jejího konce nevyřadí */
export function asmOpBegin(): void {
  opStart = tick + 1;
  trim(); // díly minulé operace už nejsou chráněné – mezipaměť zpět do rozpočtu
}
/** testy: jiný rozpočet (bajty); bez argumentu výchozí */
export function setPartBudget(bytes = PART_BUDGET): void {
  budget = bytes;
  trim();
}
export const partCacheStats = () => ({ entries: cache.size, bytes: cacheBytes, budget, builds, evicted });
let builds = 0;
let evicted = 0;

/** odhad paměti tělesa v jádře + jeho sítě (B-rep: plochy, hrany, triangulace v OCCT; síť ve workeru) */
function entryBytes(res: BuildResult): number {
  const m = res.mesh;
  const mesh = m ? m.vertices.byteLength + m.normals.byteLength + m.triangles.byteLength + m.faceGroups.byteLength + m.lines.byteLength + m.edgeGroups.byteLength : 0;
  return 65536 + (res.metrics?.faces ?? 0) * 8192 + (res.metrics?.edges ?? 0) * 2048 + mesh * 2;
}

function evict(k: string, e: Entry) {
  e.body?.delete?.();
  cache.delete(k);
  cacheBytes -= e.bytes;
  evicted++;
}

/** vyřadí nejdéle nepoužité díly mimo běžící operaci, až je obsazeno nejvýš `target` bajtů */
function evictTo(target: number) {
  if (cacheBytes <= target) return;
  const old = [...cache.entries()].filter(([, e]) => e.used < opStart).sort((a, b) => a[1].used - b[1].used);
  for (const [k, e] of old) {
    if (cacheBytes <= target) break;
    evict(k, e);
  }
}

function trim() {
  if (cacheBytes > budget) evictTo(budget * 0.8);
}

/** halda WASM (bajty) – roste, nikdy se nezmenšuje; strop wasm32 = 4 GB */
function wasmHeap(): number {
  try {
    const oc = r.getOC() as unknown as { HEAPU8?: Uint8Array; wasmMemory?: { buffer: ArrayBuffer } } | undefined;
    return oc?.HEAPU8?.length ?? oc?.wasmMemory?.buffer.byteLength ?? 0;
  } catch (bug0) {
    noteBug(bug0, "asm-kernel.wasmHeap");
    return 0;
  }
}
const HEAP_SOFT = 3.2 * 1073741824;
const HEAP_HARD = 3.9 * 1073741824;
let heapAtFlush = 0;
/** co dalšího uvolnit, když dochází paměť jádra (dvojice kolizí – asm-clash.ts) */
export const onLowHeap = new Set<() => void>();
let heapProbe: (() => number) | null = null;
/** testy: náhrada měření haldy */
export const setHeapProbe = (f: (() => number) | null) => void (heapProbe = f);

/**
 * Před stavbou dalšího dílu: halda blízko stropu → uvolnit všechny díly mimo běžící operaci (a mezipaměti dvojic kolizí);
 * roste-li i potom dál a není co uvolnit, skončit chybou „out of memory“ (jádro se spustí znovu se srozumitelnou hláškou)
 * dřív, než OCCT dostane z `malloc` nulu a poškodí haldu.
 */
function heapGuard() {
  const h = heapProbe ? heapProbe() : wasmHeap();
  if (h < HEAP_SOFT) return;
  if (h <= heapAtFlush + 64 * 1048576 && h < HEAP_HARD) return; // od posledního uvolnění halda nevyrostla – uvolněné místo se znovu používá
  const before = cache.size;
  evictTo(0);
  for (const f of onLowHeap) f();
  boxCache.clear();
  heapAtFlush = h;
  if (h >= HEAP_HARD && cache.size === before)
    throw new Error(`out of memory: CAD kernel heap ${Math.round(h / 1048576)} MB of 4096 MB (${cache.size} parts in use by this operation)`);
  // rozpočet se zmenší, aby se halda dál nezvětšovala (hrubší režim: díly se častěji staví znovu, ale jádro nespadne)
  budget = Math.max(64 * 1048576, Math.min(budget, cacheBytes || budget) * 0.5);
}

/** oddech uvnitř dlouhého požadavku (kernel-breathe.ts) */
export const breathe = () => breatheAt(heapProbe ? heapProbe() : wasmHeap());

export function sourceDoc(s: Exclude<ComponentSource, { kind: "asm" }>): CadDoc {
  if (s.kind === "part") return s.doc;
  return { app: "mnastrojarna-cad", version: 2, name: s.fileName, material: "ocel", features: [{ id: "imp", name: s.fileName, type: "import", fileName: s.fileName, format: s.format, data: s.data }] };
}

/** zahodí díl: těleso, výsledek i data importu (pomocné jádro A8 – paměť pak neroste s počtem dílů) */
export function dropPart(key: string, s: ComponentSource) {
  const e = cache.get(key);
  if (e) evict(key, e);
  known.delete(key);
  readyBodies.delete(key);
  dropPartData(s);
}
/** zahodí data importů dílu (klient je při dalším požadavku pošle znovu) */
export function dropPartData(s: ComponentSource) {
  for (const ref of blobRefsIn(s)) forgetBlob(ref);
}

/** rozestavěné díly: souběžné požadavky na stejný díl čekají na jednu stavbu */
const building = new Map<string, Promise<Entry>>();

export async function partEntry(key: string, s: ComponentSource, depth = 0): Promise<Entry> {
  known.set(key, s);
  const hit = cache.get(key);
  if (hit) {
    hit.used = ++tick;
    return hit;
  }
  // vlna 27: 25 stejných šroubů v podsestavě = 25 souběžných požadavků; dřív se díl na zatíženém počítači stavěl 25× a halda
  // jádra došla ke stropu 4 GB
  const now = building.get(key);
  if (now) return now;
  const p = buildEntry(key, s, depth).finally(() => building.delete(key));
  building.set(key, p);
  return p;
}

/**
 * Díl z hotového tělesa v souboru; null = není, nebo nesouhlasí (díl se postaví z postupu). Síť a míry (u velké skříně sekundy) se
 * počítají, až když si o výsledek někdo řekne – kolize, měření a export potřebují jen těleso.
 */
async function readyEntry(key: string): Promise<Entry | null> {
  const x = readyBodies.get(key);
  if (!x) return null;
  try {
    const body = await unpackBody(x);
    if (compositionOf(body).solids && (x.faces > READY_CHECK_FACES || isValidShape(body))) {
      let res: BuildResult | null = null;
      const e: Entry = {
        body,
        used: ++tick,
        bytes: 65536 + x.faces * 6000 + x.exact.length * 20,
        get result() {
          if (!res) {
            const { body: _b, ...r0 } = shapeResult(body, { exactBox: true });
            void _b;
            res = { ...r0, status: x.status, exact: x.exact, ...(x.bodies ? { bodies: x.bodies } : {}), ...(x.resolved ? { resolved: x.resolved } : {}) };
            const now = entryBytes(res);
            if (cache.get(key) === e) cacheBytes += now - e.bytes;
            e.bytes = now;
          }
          return res;
        },
      };
      return e;
    }
    body.delete();
  } catch (bug0) {
    noteBug(bug0, "asm-kernel.readyEntry");
  }
  readyBodies.delete(key);
  return null;
}

/** těleso dílu z hotového tvaru, který jádro dostalo (`asmKnow`); null = žádný nemá, díl se postaví. Těleso patří volajícímu. */
export async function readyShape(s: ComponentSource): Promise<Shape | null> {
  const key = sourceKey(s);
  if (!readyBodies.has(key)) return null;
  const e = await readyEntry(key);
  readyBodies.delete(key);
  return e?.body ?? null;
}

/** samostatně otevřený těžký díl: konec stavby ze souboru místo celé stavby; cokoli nesouhlasí = staví se z postupu */
readyStep.of = async (input, docKey, keys, features) => {
  const x = readyBodies.size && input.kind !== "assembly" ? readyBodies.get(sourceKey({ kind: "part", doc: input })) : undefined;
  if (!x) return null;
  try {
    const { body, step } = await unpackPart(x);
    const point = step && compositionOf(body).solids && (x.faces > READY_CHECK_FACES || isValidShape(body)) ? openStep(step, docKey, keys, features, body) : null;
    if (!point) body.delete();
    return point;
  } catch (bug0) {
    noteBug(bug0, "asm-kernel.readyStep");
    return null;
  }
};
/** přesné těleso samostatného dílu do souboru – jen když ho má jádro právě postavené; nic se kvůli tomu nestaví */
export async function partExact(doc: CadDoc, minMs = HEAVY_MS): Promise<Uint8Array | null> {
  const { docKey, keys, point } = lastStep(doc);
  if (!point || keys.length !== doc.features.length || point.status.reduce((ms, s) => ms + (s.ms ?? 0), 0) < minMs) return null;
  if (point.ready) {
    const x = readyBodies.get(sourceKey({ kind: "part", doc }));
    if (x) return x.exact;
  }
  const step = packStep(docKey, keys, point);
  return step ? packBody(point!.body!, step) : null;
}

/** ke stavbě, která trvala dlouho a skončila bez chyby, přidá sbalené přesné těleso pro soubor */
async function addExact(res: BuildResult & { body: Shape | null }, minMs = EXACT_MS): Promise<void> {
  if (!res.body || res.paramErrors?.length || res.metrics?.refMesh || res.metrics?.valid === false || res.status.some((x) => !x.ok)) return;
  if (Math.max(res.ms, res.status.reduce((ms, x) => ms + (x.ms ?? 0), 0)) < minMs) return;
  try {
    const b = await packBody(res.body);
    if (b) res.exact = b;
  } catch (bug0) {
    noteBug(bug0, "asm-kernel.addExact"); // bez uloženého tělesa se díl příště postaví z postupu
  }
}

/** pomocné jádro díl hned zahodí: hlavní jádro dostane i těleso rychlejšího dílu, ať ho nestaví znovu (3470b995) */
export async function exactForMain(e: Entry, s: ComponentSource): Promise<void> {
  if (s.kind !== "part" || e.result.exact || !e.body) return;
  const res = { ...e.result, body: e.body };
  await addExact(res, EXACT_MS / 10);
  if (res.exact) e.result.exact = res.exact;
}

async function builtEntry(key: string, s: ComponentSource, depth: number): Promise<Entry> {
  const res = s.kind === "asm" ? shapeResult(await assemblyShape(s.doc, depth + 1)) : await buildDoc(sourceDoc(s), s.kind === "file" ? { light: true } : { exact: true });
  if (s.kind === "part" && !res.exact) await addExact(res);
  const { body, ...result } = res;
  return { body, result, used: ++tick, bytes: entryBytes(result) };
}

async function buildEntry(key: string, s: ComponentSource, depth: number): Promise<Entry> {
  // podsestava = složené těleso z jejích komponent (jedna tuhá síť)
  // importované soubory = lehké komponenty (hrubší síť, objem ze sítě) – díly velkých sestav STEP se tak zobrazí rychle
  await breathe();
  heapGuard();
  const ready = s.kind === "part" ? await readyEntry(key) : null;
  builds++;
  const e: Entry = ready ?? (await builtEntry(key, s, depth));
  // bez dat importu (dorazí s dalším požadavkem) se selhaný díl nezapamatuje
  if (missingBlobs(s.kind === "asm" ? s.doc : sourceDoc(s)).length) return e;
  const prev = cache.get(key); // souběžná stavba stejného dílu – starší kopii může ještě používat volající, jen se zapomene
  if (prev) cacheBytes -= prev.bytes;
  cache.set(key, e);
  cacheBytes += e.bytes;
  trim();
  return e;
}

/** přímé volání OCCT (řízené uvolňování paměti – objekty se mažou hned, ne až po GC) */
type Oc = any;

/**
 * Compound z těles; vstupní tvary se smažou (jako `r.makeCompound`). Na rozdíl od replicadu se smaže i builder a původní objekt
 * compoundu (replicad ho po `cast` nechá žít – i s odkazem na všechny vložené tvary, tj. celé těleso sestavy na každé volání).
 */
function compoundOf(shapes: Shape[]): Shape {
  const oc = r.getOC() as Oc;
  const builder = new oc.TopoDS_Builder();
  const comp = new oc.TopoDS_Compound();
  try {
    builder.MakeCompound(comp);
    for (const s of shapes) builder.Add(comp, s.wrapped);
    return r.cast(comp) as Shape;
  } finally {
    for (const s of shapes) s.delete();
    comp.delete();
    builder.delete();
  }
}

/** Sestava → jedno těleso (compound) se všemi viditelnými komponentami na svých místech. */
export async function assemblyShape(doc: CadDoc, depth = 0): Promise<Shape | null> {
  if (depth > MAX_DEPTH) throw new Error(tr("Sestava je zanořená příliš hluboko (nebo obsahuje sama sebe)."));
  const shapes: Shape[] = [];
  const keys: KeyMemo = new Map(); // tisíc výskytů téhož dílu: otisk jeho postupu stačí jednou
  let i = 0;
  for (const c0 of doc.components ?? []) {
    if (!depth) drawStep("parts", i++, doc.components!.length);
    if (c0.hidden) continue;
    const c = springEffective(c0); // pružina v aktuální délce – přesný díl pro STEP, výkres, objem
    const e = await partEntry(sourceKey(c.source, 0, keys), c.source, depth);
    if (e.body) shapes.push(placed(e.body, c.placement));
  }
  if (!shapes.length) return null;
  return compoundOf(shapes);
}

// odvozený díl ze sestavy (GUI-B09): prvek dílu staví sestavu toutéž funkcí jako export
setAsmShapeBuilder((d) => assemblyShape(d));

/**
 * Q-B07 (vlna 24): názvy výrobků STEP sestavy podle komponent. OCCT zapíše compound sestavy jako strom výrobků s výchozími
 * názvy „Open CASCADE STEP translator 8.0 1.k[.j]“ – `k` = pořadí tvaru v compoundu (stejné pořadí a vynechání jako
 * `assemblyShape`: skryté komponenty a komponenty bez tělesa se přeskočí). Vrací cestu „1“, „1.k“, „1.k.j“ → název.
 */
export async function assemblyStepNames(doc: CadDoc, prefix = "1", depth = 0, out = new Map<string, string>()): Promise<Map<string, string>> {
  if (depth > MAX_DEPTH) return out;
  if (depth === 0 && doc.name?.trim()) out.set(prefix, doc.name.trim());
  let k = 0;
  for (const c0 of doc.components ?? []) {
    if (c0.hidden) continue;
    const c = springEffective(c0);
    const e = await partEntry(sourceKey(c.source), c.source, depth);
    if (!e.body) continue;
    const path = `${prefix}.${++k}`;
    out.set(path, c.name?.trim() || sourceName(c.source));
    if (c.source.kind === "asm") await assemblyStepNames(c.source.doc, path, depth + 1, out);
  }
  return out;
}

/** barvy listových dílů sestavy v pořadí tvarů v compoundu (MG27-10) – stejné vynechání jako `assemblyShape` */
export async function assemblyPaint(doc: CadDoc, depth = 0, out: PaintRun[] = []): Promise<PaintRun[]> {
  if (depth > MAX_DEPTH) return out;
  for (const c0 of doc.components ?? []) {
    if (c0.hidden) continue;
    const c = springEffective(c0);
    const e = await partEntry(sourceKey(c.source), c.source, depth);
    if (!e.body) continue;
    if (c.source.kind === "asm") await assemblyPaint(c.source.doc, depth + 1, out);
    else out.push({ ...componentPaint(c, e.result.bodies), n: faceCount(e.body) });
  }
  return out;
}

/** BD28-06: tolerance, základny a drsnost ploch; díl bez údajů zůstane beze změny */
const withPmiOf = async (doc: CadDoc, bytes: Uint8Array, body: Shape): Promise<Uint8Array> =>
  doc.functional?.length || doc.mbd ? (await import("./w28bezvykresu/pmi-kernel")).stepWithPmi(doc, bytes, body) : bytes;

/** STEP s barvami dokumentu (díl i sestava v jednom jádře); barvy se nezapíšou, jen když pořadí ploch v souboru nesedí */
export async function paintStepOf(doc: CadDoc, bytes: Uint8Array, body: Shape): Promise<Uint8Array> {
  const runs = doc.kind === "assembly" ? await assemblyPaint(doc) : [{ ...partPaint(doc, needsBodies(doc) ? (await buildDoc(doc)).bodies : undefined), n: faceCount(body) }];
  if (doc.kind !== "assembly" && doc.mbd?.on) {
    const { stepWithLegend } = await import("./w28bezvykresu/legend-out");
    const out = await withPmiOf(doc, stepWithLegend(doc, bytes, runs), body);
    return (await import("./w28bezvykresu/legend-out")).legendInStep(doc, out, body.boundingBox.bounds);
  }
  return withPmiOf(doc, paintStep(bytes, runs).bytes, body);
}

/**
 * Těleso dílu, které už drží sestava (VE28-13): výkresy a export dvaceti dílů turbíny je stavěly pokaždé znovu, protože mezipaměť
 * stavby pamatuje jen tři dokumenty. Aktivní těleso mění pořadí ploch a materiál může měnit stavbu – takový díl se postaví.
 */
function placedPart(doc: CadDoc): Shape | null {
  if (!cache.size || doc.activeBody) return null;
  const key = sourceKey({ kind: "part", doc });
  const [hit, of] = [cache.get(key), known.get(key)];
  if (!hit?.body || of?.kind !== "part" || of.doc.activeBody || of.doc.material !== doc.material) return null;
  hit.used = ++tick;
  return carryHealth(hit.body, hit.body.clone() as Shape);
}

/** Díl nebo sestava → výsledné těleso (pro export a výkresy). */
export async function shapeOfDoc(doc: CadDoc): Promise<Shape | null> {
  if (doc.kind === "assembly") return assemblyShape(doc);
  const ready = placedPart(doc);
  if (ready) return ready;
  const { body, bodies } = await buildShape(doc);
  for (const { shape } of bodies) if (shape !== body) shape.delete();
  return body;
}

/** Kolize dvou listových dílů. `a`/`b` = id komponent nejvyšší úrovně (pro zvýraznění), `aPath`/`bPath` = celé cesty. */
/* ───── přírůstková kontrola kolizí: mezipaměť dvojic (stav modulu ve vlákně jádra) ───── */

/** Poloha listu jako R (po řádcích) a posun – shodná s `trsfOf` (R = Rx·Ry·Rz). */
export type Rt = { R: number[]; t: Vec3 };
export const rtOf = (p: Placement): Rt => ({ R: rotMatrix(p.rotation), t: [p.position[0], p.position[1], p.position[2]] });
/**
 * Vzájemná poloha A⁻¹·B (B v souřadnicích A) zaokrouhlená na mřížku 1e-7: `q` = celá čísla (klíč), `m` = zaokrouhlené hodnoty
 * [R po řádcích, t]. Přesný průnik se počítá právě s `m`, takže objem je funkcí klíče (plná a přírůstková kontrola dávají totéž)
 * a šum poloh z řešiče (1e-9 mm) nerozbije souosé plochy: OCCT u šroubu posunutého o 1e-9 mm vůči ose závitové díry vrátí
 * prázdný průnik (ověřeno i dřívějším algoritmem: 515,736 mm³ → 0).
 */
export function relOf(A: Rt, B: Rt): { key: string; m: number[] } {
  const a = A.R;
  const R = new Array<number>(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i * 3 + j] = a[i] * B.R[j] + a[3 + i] * B.R[3 + j] + a[6 + i] * B.R[6 + j];
  const d = [B.t[0] - A.t[0], B.t[1] - A.t[1], B.t[2] - A.t[2]];
  const t = [0, 1, 2].map((i) => a[i] * d[0] + a[3 + i] * d[1] + a[6 + i] * d[2]);
  const q = [...R, ...t].map((v) => Math.round(v * 1e7) || 0);
  return { key: q.join(","), m: q.map((v) => v / 1e7) };
}
/** Světová obálka z lokální obálky dílu a umístění (8 rohů, bez OCCT); vždy obsahuje skutečnou obálku. */
export function worldBox([lo, hi]: [Vec3, Vec3], m: Rt): [Vec3, Vec3] {
  const out: [Vec3, Vec3] = [
    [Infinity, Infinity, Infinity],
    [-Infinity, -Infinity, -Infinity],
  ];
  for (let c = 0; c < 8; c++) {
    const v = [c & 1 ? hi[0] : lo[0], c & 2 ? hi[1] : lo[1], c & 4 ? hi[2] : lo[2]];
    for (let i = 0; i < 3; i++) {
      const w = m.R[i * 3] * v[0] + m.R[i * 3 + 1] * v[1] + m.R[i * 3 + 2] * v[2] + m.t[i];
      if (w < out[0][i]) out[0][i] = w;
      if (w > out[1][i]) out[1][i] = w;
    }
  }
  return out;
}

/** lokální obálky dílů (klíč dílu = obsah, takže platí trvale) */
export const boxCache = new Map<string, [Vec3, Vec3]>();
const BOX_MAX = 4000;
export function localBox(key: string, body: Shape): [Vec3, Vec3] {
  let b = boxCache.get(key);
  if (!b) {
    const bb = body.boundingBox;
    b = bb.bounds as [Vec3, Vec3];
    bb.delete();
    keepBox(key, b);
  }
  return b;
}
function keepBox(key: string, b: [Vec3, Vec3]): void {
  if (boxCache.size >= BOX_MAX) boxCache.delete(boxCache.keys().next().value!);
  boxCache.set(key, b);
}

/** otočení je jen záměna os se znaménkem (násobky 90°) – rohy lokální obálky pak dávají přesnou světovou obálku */
const axisAligned = (R: number[]) => R.every((v) => Math.abs(v) < 1e-9 || Math.abs(Math.abs(v) - 1) < 1e-9);
/** světové obálky natočených listů (klíč dílu + umístění) – stav modulu ve vlákně jádra */
const turnedBoxCache = new Map<string, [Vec3, Vec3]>();
const TURNED_MAX = 4000;

/**
 * Přesná obálka sestavy (stav sestavy, B10): sjednocení přesných obálek všech viditelných listových dílů v jejich umístění –
 * jen tělesa (bez skic a pomocné geometrie), OCCT přes fastbox (ne síť). Listy natočené po násobcích 90° se přenesou rohy přesné
 * lokální obálky (přesné); obecně natočené (např. otočení 0 0 20) se změří v umístění – rohy lokální obálky by obálku zvětšily
 * (válec Ø72,5 natočený o 45° kolem Z: o 15 mm). Pružiny v aktuální délce (springEffective ve flattenAssembly).
 */
export async function asmEnvelope(doc: CadDoc): Promise<{ bbox: [Vec3, Vec3] | null; leaves: number; turned: number; approx: number }> {
  let bbox: [Vec3, Vec3] | null = null;
  let leaves = 0;
  let turned = 0;
  let approx = 0;
  const grow = (b: [Vec3, Vec3]) => {
    if (!bbox) bbox = [[...b[0]] as Vec3, [...b[1]] as Vec3];
    else
      for (let i = 0; i < 3; i++) {
        bbox[0][i] = Math.min(bbox[0][i], b[0][i]);
        bbox[1][i] = Math.max(bbox[1][i], b[1][i]);
      }
  };
  // VE28-13: natočené listy až nakonec, od největších – list, jehož volnější obálka z rohů už leží uvnitř, se neměří
  type Turned = { f: ReturnType<typeof flattenAssembly>[number]; out: [Vec3, Vec3] };
  const place = (f: Turned["f"], m: Rt, box: [Vec3, Vec3]) => {
    if (axisAligned(m.R)) return grow(worldBox(box, m));
    turned++;
    later.push({ f, out: worldBox(box, m) });
  };
  const later: Turned[] = [];
  const inside = (b: [Vec3, Vec3]) => !!bbox && [0, 1, 2].every((i) => b[0][i] >= bbox![0][i] && b[1][i] <= bbox![1][i]);
  for (const f of flattenAssembly(doc)) {
    if (f.hidden) continue;
    const m = rtOf(f.placement);
    const ready = !cache.has(f.key) && known.has(f.key) && boxCache.get(f.key);
    if (ready) {
      leaves++;
      place(f, m, ready);
      continue;
    }
    const e = await partEntry(f.key, f.comp.source);
    if (!e.body) continue;
    leaves++;
    // velké importy (soubor s > BIG_FACES ploch, jinak > 20 × BIG_FACES): přesný kvádr by trval desítky sekund (46 MB STEP: 104 s)
    // – obálka ze sítě dílu (vrcholy leží na tělese, odchylka ≤ tolerance sítě); počet takových listů vrací `approx`
    const most = f.comp.source.kind === "file" ? BIG_FACES : 20 * BIG_FACES;
    const mesh = countFaces(e.body.wrapped, most + 1) > most ? e.result.mesh : null; // síť se počítá, jen když je potřeba
    if (mesh?.vertices.length) {
      approx++;
      const v = mesh.vertices;
      const b: [Vec3, Vec3] = [
        [Infinity, Infinity, Infinity],
        [-Infinity, -Infinity, -Infinity],
      ];
      for (let i = 0; i + 2 < v.length; i += 3)
        for (let k = 0; k < 3; k++) {
          const w = m.R[k * 3] * v[i] + m.R[k * 3 + 1] * v[i + 1] + m.R[k * 3 + 2] * v[i + 2] + m.t[k];
          if (w < b[0][k]) b[0][k] = w;
          if (w > b[1][k]) b[1][k] = w;
        }
      grow(b);
      continue;
    }
    place(f, m, localBox(f.key, e.body));
  }
  const reach = (b: [Vec3, Vec3]) => Math.max(...b[0].map((v) => -v), ...b[1]);
  later.sort((a, b) => reach(b.out) - reach(a.out));
  for (const { f, out } of later) {
    if (inside(out)) continue;
    const m = rtOf(f.placement);
    const ck = `${f.key}|${m.R.map((v) => v.toFixed(12)).join(",")}|${m.t.map((v) => v.toFixed(9)).join(",")}`;
    let b = turnedBoxCache.get(ck);
    if (!b) {
      const { body } = await partEntry(f.key, f.comp.source); // znovu z mezipaměti – mezitím mohla těleso uvolnit
      if (!body) continue;
      const s = placed(body, f.placement);
      try {
        const bb = s.boundingBox;
        b = bb.bounds as [Vec3, Vec3];
        bb.delete();
      } finally {
        s.delete();
      }
      if (turnedBoxCache.size >= TURNED_MAX) turnedBoxCache.delete(turnedBoxCache.keys().next().value!);
      turnedBoxCache.set(ck, b);
    }
    grow(b);
  }
  return { bbox, leaves, turned, approx };
}

export function cachedBody(key: string): Shape | null {
  return cache.get(key)?.body ?? null;
}

/**
 * Zapomene díly v mezipaměti (nová instance jádra ve stejném vlákně – `kernel-ops.ts` `resetKernel`). Tělesa se nemažou:
 * patří staré, možná spadlé instanci OCCT.
 */
export function clearPartCache(keepKnown = false): void {
  cache.clear();
  building.clear();
  if (!keepKnown) {
    known.clear();
    readyBodies.clear();
  }
  cacheBytes = 0;
  budget = PART_BUDGET;
  heapAtFlush = 0;
  opStart = Infinity;
  builds = 0;
  evicted = 0;
}

// ---------------- geometrie ploch pro vazby ----------------

/** Geometrie plochy dílu (lokální souřadnice dílu) pro trvalé vazby: rovina (normála) nebo válec/kužel (osa). */
export type MateFaceInfo = {
  /** plocha: rovina / válec (kužel) / koule / jiná; hrana (mateEdgeInfo): úsečka / kružnice / křivka; vrchol: bod */
  kind: "plane" | "cylinder" | "other" | "sphere" | "line" | "circle" | "curve" | "point";
  origin: Vec3;
  normal: Vec3;
  radius?: number;
  /** rozsah válce podél osy (parametr t od origin) */
  extent?: [number, number];
  /** „cylinder“ je ve skutečnosti kužel / jiná rotační plocha (anuloid, rotace křivky): platí jen osa, poloměr je orientační */
  cone?: true;
  turned?: true;
  /** body hrany (úsečka: začátek a konec; křivka: lomená čára) nebo vrcholy sítě plochy (mateFaceMesh) */
  pts?: Vec3[];
  /** síť plochy: trojúhelníky (indexy do pts) a normály ve vrcholech */
  tris?: number[];
  nrm?: Vec3[];
  /** délka hrany */
  length?: number;
};

type OcAny = Record<string, new (...a: unknown[]) => Record<string, (...a: unknown[]) => unknown>>;
const P3 = (p: { X(): number; Y(): number; Z(): number }): Vec3 => [p.X(), p.Y(), p.Z()];

export function mateFaceInfoOf(body: Shape, index: number): MateFaceInfo | null {
  const face = faceAt(body, index);
  if (!face) return null;
  const type = face.geomType as string;
  const c = face.center;
  const origin: Vec3 = [c.x, c.y, c.z];
  if (type === "PLANE") {
    const n = face.normalAt(c);
    return { kind: "plane", origin, normal: [n.x, n.y, n.z] };
  }
  if (type === "SPHERE") {
    try {
      const oc = r.getOC() as unknown as OcAny;
      const ad = new oc.BRepAdaptor_Surface(face.wrapped);
      const sp = ad.Sphere() as { Location(): { X(): number; Y(): number; Z(): number }; Radius(): number };
      const out: MateFaceInfo = { kind: "sphere", origin: P3(sp.Location()), normal: [0, 0, 1], radius: sp.Radius() };
      (ad as unknown as { delete(): void }).delete();
      return out;
    } catch {
      return { kind: "other", origin, normal: [0, 0, 1] };
    }
  }
  if (type === "CYLINDRE" || type === "CONE" || type === "TORUS" || type === "REVOLUTION_SURFACE") {
    try {
      let o: Vec3;
      let d: Vec3;
      let radius: number;
      if (type === "CYLINDRE") {
        const oc = r.getOC() as unknown as OcAny;
        const ad = new oc.BRepAdaptor_Surface(face.wrapped);
        const g = ad.Cylinder() as { Radius(): number; Axis(): { Location(): { X(): number; Y(): number; Z(): number }; Direction(): { X(): number; Y(): number; Z(): number } } };
        const ax = g.Axis();
        o = P3(ax.Location());
        d = P3(ax.Direction());
        radius = g.Radius();
        (ad as unknown as { delete(): void }).delete();
      } else {
        // MO28-97: gp_Cone / gp_Torus jádro pro web nevydá – osa z geometrie plochy (dřív „other“, plocha nešla vybrat pro Souosost)
        const ax = faceAxis(face as unknown as r.Face);
        if (!ax) return { kind: "other", origin, normal: [0, 0, 1] };
        o = ax.origin;
        d = ax.dir;
        radius = ax.radius;
      }
      // rozsah podél osy z obalového kvádru plochy
      const [[x0, y0, z0], [x1, y1, z1]] = face.boundingBox.bounds as [Vec3, Vec3];
      let tmin = Infinity;
      let tmax = -Infinity;
      for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) {
        const t = (x - o[0]) * d[0] + (y - o[1]) * d[1] + (z - o[2]) * d[2];
        tmin = Math.min(tmin, t);
        tmax = Math.max(tmax, t);
      }
      return { kind: "cylinder", origin: o, normal: d, radius, extent: [tmin, tmax], ...(type === "CONE" ? { cone: true as const } : type === "CYLINDRE" ? {} : { turned: true as const }) };
    } catch {
      return { kind: "other", origin, normal: [0, 0, 1] };
    }
  }
  return { kind: "other", origin, normal: [0, 0, 1] };
}

export function mateFaceInfo(key: string, index: number): MateFaceInfo | null {
  const b = cachedBody(key);
  return b ? mateFaceInfoOf(b, index) : null;
}

/** Geometrie hrany dílu pro vazby (Dráha, Shodně, Hřeben): úsečka (začátek, směr), kružnice (střed, osa, poloměr), jiná křivka (body). */
export function mateEdgeInfoOf(body: Shape, index: number): MateFaceInfo | null {
  const edge = edgeAt(body, index);
  if (!edge) return null;
  const type = edge.geomType as string;
  const V = (v: { x: number; y: number; z: number }): Vec3 => [v.x, v.y, v.z];
  const a = V(edge.startPoint);
  const b = V(edge.endPoint);
  const length = edge.length;
  if (type === "LINE") {
    const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...d) || 1;
    return { kind: "line", origin: a, normal: [d[0] / l, d[1] / l, d[2] / l], pts: [a, b], length };
  }
  const N = Math.max(16, Math.min(400, Math.ceil(length / 0.5)));
  const pts: Vec3[] = [];
  for (let i = 0; i <= N; i++) pts.push(V(edge.pointAt(i / N)));
  if (type === "CIRCLE") {
    try {
      const oc = r.getOC() as unknown as OcAny;
      const ad = new oc.BRepAdaptor_Curve(edge.wrapped);
      const c = ad.Circle() as { Axis(): { Location(): { X(): number; Y(): number; Z(): number }; Direction(): { X(): number; Y(): number; Z(): number } }; Radius(): number };
      const ax = c.Axis();
      const out: MateFaceInfo = { kind: "circle", origin: P3(ax.Location()), normal: P3(ax.Direction()), radius: c.Radius(), pts, length };
      (ad as unknown as { delete(): void }).delete();
      return out;
    } catch (bug0) {
      noteBug(bug0, "asm-kernel.mateEdgeInfoOf");
      /* jako obecná křivka */
    }
  }
  return { kind: "curve", origin: a, normal: [0, 0, 1], pts, length };
}

export function mateEdgeInfo(key: string, index: number): MateFaceInfo | null {
  const b = cachedBody(key);
  return b ? mateEdgeInfoOf(b, index) : null;
}

/** Poloha vrcholu dílu (přesně z jádra) jako geometrie „point“. */
export function mateVertexInfo(key: string, index: number): MateFaceInfo | null {
  const b = cachedBody(key);
  if (!b) return null;
  const oc = r.getOC() as unknown as { BRep_Tool: { Pnt(v: unknown): { X(): number; Y(): number; Z(): number; delete(): void } } };
  let i = 0;
  let out: MateFaceInfo | null = null;
  for (const v of subShapes(b, "VERTEX")) {
    if (i++ === index) {
      const p = oc.BRep_Tool.Pnt(v);
      out = { kind: "point", origin: [p.X(), p.Y(), p.Z()], normal: [0, 0, 1] };
      p.delete();
    }
    (v as { delete(): void }).delete();
  }
  return out;
}

/** Jemná síť jedné plochy dílu (vačka): vrcholy, trojúhelníky a normály; `tol` = odchylka tětivy [mm]. */
export function mateFaceMesh(key: string, index: number, tol = 0.002): MateFaceInfo | null {
  const b = cachedBody(key);
  const face = b?.faces[index];
  if (!face) return null;
  const info = mateFaceInfoOf(b!, index);
  const m = face.mesh({ tolerance: tol, angularTolerance: 0.05 });
  const pts: Vec3[] = [];
  const nrm: Vec3[] = [];
  for (let i = 0; i + 2 < m.vertices.length; i += 3) {
    pts.push([m.vertices[i], m.vertices[i + 1], m.vertices[i + 2]]);
    nrm.push([m.normals[i] ?? 0, m.normals[i + 1] ?? 0, m.normals[i + 2] ?? 1]);
  }
  return { ...(info ?? { kind: "other", origin: pts[0] ?? [0, 0, 0], normal: [0, 0, 1] }), pts, tris: [...m.triangles], nrm };
}

/** Index válcové plochy dílu s daným poloměrem (největší plocha) – pro automatické vazby normálií (šroub v díře). */
export function findCylFace(key: string, radius: number, tol = 0.05): number {
  const b = cachedBody(key);
  if (!b) return -1;
  let best = -1;
  let bestArea = -1;
  b.faces.forEach((f, i) => {
    if (f.geomType !== "CYLINDRE") return;
    const info = mateFaceInfoOf(b, i);
    if (!info?.radius || Math.abs(info.radius - radius) > tol) return;
    let area = 0;
    try {
      area = r.measureArea(f);
    } catch {
      area = 0;
    }
    if (area > bestArea) {
      bestArea = area;
      best = i;
    }
  });
  return best;
}
