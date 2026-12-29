/**
 * Sestavy v jádře (worker): stavba komponent s mezipamětí podle obsahu (stejné díly se staví jen jednou),
 * složení sestavy do jednoho tělesa (compound) pro export/výkres a kontrola kolizí.
 */
import { drawStep } from "./w27velky/progress";
import { stablePartKey } from "./w26pohyb/part-key";
import { notScrewDoc } from "./w27hlaseni31/not-screw";
import { partSymmetry, symmetricKey, type PartSymmetry } from "./w28rychlost/part-symmetry";
import { OPEN_MAX, type ClashOpts, type OpenPair, type PairRecord } from "./w26pohyb/clash-opts";
import { tr } from "./i18n";
import * as r from "replicad";
import { splineMass } from "./w28motor/spline-mass";
import { flattenAssembly, hashPair, MAX_DEPTH, rotMatrix, sourceKey, sourceName } from "./assembly";
import { componentPaint, needsBodies, partPaint } from "./asm-color";
import { faceCount } from "./formats/export";
import { paintStep, type PaintRun } from "./w27barvy/step-paint";
import { springEffective } from "./asm-spring-geom";
import { buildDoc, buildShape, shapeResult } from "./build";
import { BIG_FACES } from "./mesh-budget";
import { blobRefsIn, forgetBlob, missingBlobs } from "./blobs";
import { subShapes } from "./fastbox";
import { setAsmShapeBuilder } from "./asm-shape-hook";
import { pairGap } from "./pair-gap";
import { missedOverlap } from "./pair-overlap";
import { solidArgs } from "./w28jadro/solid-args";
import { breatheAt } from "./kernel-breathe";
import type { BuildResult, CadDoc, ComponentSource, Placement, Vec3 } from "./types";
import { noteBug } from "./w28hlaseni/quiet";
import { shareOf } from "./w28rychlost/clash-pool";
import { EXACT_MS, packBody, unpackBody } from "./w28rychlost/exact-body";
import type { ReadyBody } from "./w28rychlost/ready-body";

type Shape = r.Shape3D;
type Entry = { body: Shape | null; result: BuildResult; used: number; bytes: number };

const cache = new Map<string, Entry>();
/**
 * Zdroje dílů, které jádro zná (dostalo je v `asmParts` nebo v `asmKnow`): díl postavený v pomocném jádře při paralelním
 * načítání sestavy (import-watch.ts) nebo vypadlý z mezipaměti se tak dá postavit znovu, když ho chce vazba, měření nebo
 * Vlastnosti (`ensureBody`).
 */
const known = new Map<string, ComponentSource>();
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
  pairCache.clear();
  boxCache.clear();
  heapAtFlush = h;
  if (h >= HEAP_HARD && cache.size === before)
    throw new Error(`out of memory: CAD kernel heap ${Math.round(h / 1048576)} MB of 4096 MB (${cache.size} parts in use by this operation)`);
  // rozpočet se zmenší, aby se halda dál nezvětšovala (hrubší režim: díly se častěji staví znovu, ale jádro nespadne)
  budget = Math.max(64 * 1048576, Math.min(budget, cacheBytes || budget) * 0.5);
}

/** oddech uvnitř dlouhého požadavku (kernel-breathe.ts) */
const breathe = () => breatheAt(heapProbe ? heapProbe() : wasmHeap());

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

/** díl z hotového tělesa v souboru; null = není, nebo nesouhlasí (díl se postaví z postupu) */
async function readyEntry(key: string): Promise<(BuildResult & { body: Shape | null }) | null> {
  const x = readyBodies.get(key);
  if (!x) return null;
  try {
    const body = await unpackBody(x);
    const res = shapeResult(body, { exactBox: true });
    if (res.metrics?.valid !== false && res.metrics?.solids) return { ...res, status: x.status, exact: x.exact, ...(x.bodies ? { bodies: x.bodies } : {}), ...(x.resolved ? { resolved: x.resolved } : {}) };
    body.delete();
  } catch (bug0) {
    noteBug(bug0, "asm-kernel.readyEntry");
  }
  readyBodies.delete(key);
  return null;
}

/** ke stavbě, která trvala dlouho a skončila bez výhrad, přidá sbalené přesné těleso pro soubor */
async function addExact(res: BuildResult & { body: Shape | null }): Promise<void> {
  if (!res.body || res.paramErrors?.length || res.metrics?.refMesh || res.metrics?.valid === false || res.status.some((x) => !x.ok || x.warning)) return;
  if (Math.max(res.ms, res.status.reduce((ms, x) => ms + (x.ms ?? 0), 0)) < EXACT_MS) return;
  try {
    const b = await packBody(res.body);
    if (b) res.exact = b;
  } catch (bug0) {
    noteBug(bug0, "asm-kernel.addExact"); // bez uloženého tělesa se díl příště postaví z postupu
  }
}

async function buildEntry(key: string, s: ComponentSource, depth: number): Promise<Entry> {
  // podsestava = složené těleso z jejích komponent (jedna tuhá síť)
  // importované soubory = lehké komponenty (hrubší síť, objem ze sítě) – díly velkých sestav STEP se tak zobrazí rychle
  await breathe();
  heapGuard();
  const res = (s.kind === "part" && (await readyEntry(key))) || (s.kind === "asm" ? shapeResult(await assemblyShape(s.doc, depth + 1)) : await buildDoc(sourceDoc(s), { light: s.kind === "file" }));
  if (s.kind === "part" && !res.exact) await addExact(res);
  builds++;
  const { body, ...result } = res;
  const e: Entry = { body, result, used: ++tick, bytes: entryBytes(result) };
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
type Trsf = { delete(): void; PreMultiply(t: Trsf): void };

/**
 * Transformace umístění komponenty v OCCT: nejdřív natočení kolem Z, pak Y, pak X (počátek), nakonec posun – stejné pořadí jako
 * dřívější řetěz `rotate`/`translate` z replicadu, ale jako jedna `gp_Trsf` (volající ji smaže).
 */
function trsfOf(p: Placement): Trsf {
  const oc = r.getOC() as Oc;
  const t = new oc.gp_Trsf() as Trsf;
  const [rx, ry, rz] = p.rotation;
  const rot = (deg: number, d: [number, number, number]) => {
    if (!deg) return;
    const o = new oc.gp_Pnt(0, 0, 0);
    const dir = new oc.gp_Dir(d[0], d[1], d[2]);
    const ax = new oc.gp_Ax1(o, dir);
    const q = new oc.gp_Trsf();
    q.SetRotation(ax, (deg * Math.PI) / 180);
    t.PreMultiply(q);
    q.delete();
    ax.delete();
    dir.delete();
    o.delete();
  };
  rot(rz, [0, 0, 1]);
  rot(ry, [0, 1, 0]);
  rot(rx, [1, 0, 0]);
  if (p.position.some((v) => v)) {
    const v = new oc.gp_Vec(p.position[0], p.position[1], p.position[2]);
    const q = new oc.gp_Trsf();
    q.SetTranslation(v);
    t.PreMultiply(q);
    q.delete();
    v.delete();
  }
  return t;
}

/**
 * Těleso komponenty v jejím umístění: tatáž geometrie jako díl, jen s polohou (TopLoc_Location), volající výsledek smaže.
 * Bez kopie geometrie: kopie přes BRepBuilderAPI_Transform (dřívější replicad `rotate`/`translate`, i vlastní se smazáním builderu)
 * nechává v haldě WASM ~60–90 kB na kopii (sonda: 5 000 kopií šroubu M10 → +435 MB živé haldy, s polohou beze změny v mezích měření) – export sestavy,
 * výkres a měření v sestavě by v dlouhém sezení (serve) rostly s každým voláním. Sdílení geometrie s dílem je totéž, co dřív dělala
 * nulová poloha (`clone()`); OCCT (síť, STEP, HLR, booleovské operace, GProp) polohu tvarů respektuje.
 */
export function placed(s: Shape, p: Placement): Shape {
  const [rx, ry, rz] = p.rotation;
  if (!rx && !ry && !rz && !p.position.some((v) => v)) return s.clone() as Shape;
  const oc = r.getOC() as Oc;
  const t = trsfOf(p);
  const loc = new oc.TopLoc_Location(t);
  const moved = s.wrapped.Moved(loc, false);
  try {
    return r.cast(moved) as Shape;
  } finally {
    moved.delete();
    loc.delete();
    t.delete();
  }
}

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
  let i = 0;
  for (const c0 of doc.components ?? []) {
    if (!depth) drawStep("parts", i++, doc.components!.length);
    if (c0.hidden) continue;
    const c = springEffective(c0); // pružina v aktuální délce – přesný díl pro STEP, výkres, objem
    const e = await partEntry(sourceKey(c.source), c.source, depth);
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

/** STEP s barvami dokumentu (díl i sestava v jednom jádře); barvy se nezapíšou, jen když pořadí ploch v souboru nesedí */
export async function paintStepOf(doc: CadDoc, bytes: Uint8Array, body: Shape): Promise<Uint8Array> {
  const runs = doc.kind === "assembly" ? await assemblyPaint(doc) : [{ ...partPaint(doc, needsBodies(doc) ? (await buildDoc(doc)).bodies : undefined), n: faceCount(body) }];
  return paintStep(bytes, runs).bytes;
}

/** Díl nebo sestava → výsledné těleso (pro export a výkresy). */
export async function shapeOfDoc(doc: CadDoc): Promise<Shape | null> {
  if (doc.kind === "assembly") return assemblyShape(doc);
  const { body, bodies } = await buildShape(doc);
  for (const { shape } of bodies) if (shape !== body) shape.delete();
  return body;
}

/** Kolize dvou listových dílů. `a`/`b` = id komponent nejvyšší úrovně (pro zvýraznění), `aPath`/`bPath` = celé cesty. */
/**
 * Dvojice kolize: komponenty nejvyšší úrovně, objem průniku, cesty listů; místo průniku ve světových souřadnicích (vlna 22, bod 5):
 * `at` = těžiště, `box` = obálka, `depth` = tloušťka průniku 2·V/S nejtlustšího kusu (tenký plátek pod tolerancí = dotyk).
 */
export type Interference = {
  a: string;
  b: string;
  volume: number;
  aPath?: string[];
  bPath?: string[];
  at?: Vec3;
  box?: [Vec3, Vec3];
  depth?: number;
  /** vlna 25 (A12): přesný průnik jádra vyšel prázdný, sítě dílů ale průnik prokázaly – `volume` je odhad ze sítí (NEOVĚŘENO) */
  mesh?: true;
};
/**
 * Počty jedné kontroly: dvojice listů, odfiltrované obálkou, přesné průniky, znovupoužité z mezipaměti dvojic, nevyhodnotitelné
 * (booleovská operace selhala – dvojice se jako dřív nehlásí).
 */
export type InterferenceStats = {
  pairs: number;
  culled: number;
  exact: number;
  reused: number;
  undetermined: number;
  /** RES8-XB-VYKON: dvojice, jejichž prázdný průnik prokázala hrubá fáze (sítě s mezí odchylky – pair-gap.ts) bez přesného průniku */
  meshed?: number;
  /** vlna 25 (A12): dvojice, kde přesný průnik jádra vyšel prázdný a průnik prokázaly sítě (pair-overlap.ts) */
  missed?: number;
  /** vlna 26 (N22-03): dvojice bez výsledku (nestihly se v čase, jádro selhalo) – nejvýš OPEN_MAX; `openCount` = nestihnuté celkem */
  open?: OpenPair[];
  openCount?: number;
  /** z `reused`: převzaté z dřívějšího běhu (`ClashOpts.seed`) */
  seeded?: number;
  /** nově spočtené dvojice k uložení mezi běhy (`ClashOpts.fresh`) */
  fresh?: Record<string, PairRecord>;
  /** klíče nalezených dvojic (pořadí výsledku), pod kterými si volající uloží jejich zařazení (vlna 27) */
  keys?: string[];
};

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
/** poloha B vůči A bez zaokrouhlení (klíč souměrného dílu ji ještě otáčí) */
function relExact(A: Rt, B: Rt): number[] {
  const a = A.R;
  const d = [B.t[0] - A.t[0], B.t[1] - A.t[1], B.t[2] - A.t[2]];
  const R = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => a[i] * B.R[j] + a[3 + i] * B.R[3 + j] + a[6 + i] * B.R[6 + j]));
  return [...R, ...[0, 1, 2].map((i) => a[i] * d[0] + a[3 + i] * d[1] + a[6 + i] * d[2])];
}
/** Světová obálka z lokální obálky dílu a umístění (8 rohů, bez OCCT); vždy obsahuje skutečnou obálku. */
function worldBox([lo, hi]: [Vec3, Vec3], m: Rt): [Vec3, Vec3] {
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
const boxCache = new Map<string, [Vec3, Vec3]>();
/** průnik dvojice v souřadnicích dílu A: objem (NaN = nevyhodnotitelné), těžiště, obálka a tloušťka (vlna 22, bod 5) */
type PairHit = { v: number; c?: Vec3; b?: [Vec3, Vec3]; d?: number; mesh?: true };
/** (díl A, díl B, vzájemná poloha) → průnik */
const pairCache = new Map<string, PairHit>();
/** vlna 26 (N22-03): sestava se 422 díly má přes 88 tisíc dvojic – paměť drží i neprotínající se, jinak „pokračovat“ počítá znovu */
const PAIR_MAX = 200_000;
/** od kolika nerozhodnutých dvojic se hrubá fáze použije i na díly jen z rovin a válců (sítě se zaplatí mnoha dvojicemi) */
const WIDE_FROM = 40;
const BOX_MAX = 4000;
/** uložené dvojice dřívějších běhů a klíče obsahu dílů, které běh přežijí – jádro si je drží, kroky pohybu je neposílají znovu */
const seeds = new Map<string, PairRecord>();
const longKeys = new Map<string, string>();
let lastStats: InterferenceStats = { pairs: 0, culled: 0, exact: 0, reused: 0, undetermined: 0 };

function localBox(key: string, body: Shape): [Vec3, Vec3] {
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

/**
 * Objem průniku A ∩ B s B převedeným do souřadnic A (`m` = zaokrouhlená A⁻¹·B z `relOf`). Výsledek závisí jen na dílech a klíči
 * vzájemné polohy, proto ho plná i přírůstková kontrola počítají stejně. Booleovská operace nemění vstupy (díl A je těleso z mezipaměti), všechny objekty OCCT
 * se hned mažou (replicad `intersect` nechává `BRepAlgoAPI_Common` na úklid GC, nevolá Clear() a staví průnik dvakrát – konstruktor
 * se dvěma tělesy už staví a pak ještě Build()).
 */
function pairVolume(a: Shape, b: Shape, m: number[], tolerance = 1e-3): PairHit {
  return (
    pairCommon(a, b, m, (res) => {
      const oc = r.getOC() as Oc;
      const props = new oc.GProp_GProps();
      let v: number;
      let c: Vec3 | undefined;
      try {
        const fine = splineMass({ wrapped: res }); // plochy z hladkých křivek (MO28-15)
        if (!fine) oc.BRepGProp.VolumeProperties(res, props, false, false, false);
        v = fine ? fine.volume : (props.Mass() as number);
        if (fine) c = v > tolerance ? fine.com : undefined;
        else if (v > tolerance) {
          const g = props.CentreOfMass();
          c = [g.X(), g.Y(), g.Z()];
          g.delete();
        }
      } finally {
        props.delete();
      }
      if (!(v > tolerance) || !c) return { v };
      // místo průniku: obálka a tloušťka (jen u hlášené kolize – dvojice pod prahem se nepočítají)
      return { v, c, ...pieceGeometry(res) };
    }) ?? { v: NaN }
  );
}

/**
 * Obálka průniku a jeho tloušťka (vlna 22, bod 5): tloušťka kusu = 2·V/S (plátek tloušťky t a plochy A: 2·A·t / 2·A = t;
 * krychle a: a/3), z kusů se bere NEJTLUSTŠÍ – dvojice je numerický dotyk, jen když je tenký každý kus průniku (tenký plátek
 * vedle skutečného nárazu ho neschová). Selhání měření = bez údaje (dvojice se pak jako dotyk nikdy nezařadí).
 */
function pieceGeometry(res: unknown): { b?: [Vec3, Vec3]; d?: number } {
  const oc = r.getOC() as Oc;
  const out: { b?: [Vec3, Vec3]; d?: number } = {};
  try {
    const box = new oc.Bnd_Box();
    try {
      oc.BRepBndLib.Add(res, box, false);
      if (!box.IsVoid()) {
        const lo = box.CornerMin();
        const hi = box.CornerMax();
        out.b = [
          [lo.X(), lo.Y(), lo.Z()],
          [hi.X(), hi.Y(), hi.Z()],
        ];
        lo.delete();
        hi.delete();
      }
    } finally {
      box.delete();
    }
  } catch (bug0) {
    noteBug(bug0, "asm-kernel.pieceGeometry");
    /* obálka je jen údaj o místě */
  }
  try {
    const exp = new oc.TopExp_Explorer(res, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    let d = 0;
    let n = 0;
    try {
      for (; exp.More(); exp.Next()) {
        const s = exp.Current();
        const vp = new oc.GProp_GProps();
        const sp = new oc.GProp_GProps();
        try {
          const fine = splineMass({ wrapped: s });
          if (!fine) {
            oc.BRepGProp.VolumeProperties(s, vp, false, false, false);
            oc.BRepGProp.SurfaceProperties(s, sp, false, false);
          }
          const v = fine ? fine.volume : (vp.Mass() as number);
          const a = fine ? fine.area : (sp.Mass() as number);
          if (v > 1e-9 && a > 1e-9) {
            d = Math.max(d, (2 * v) / a);
            n++;
          }
        } finally {
          vp.delete();
          sp.delete();
        }
      }
    } finally {
      exp.delete();
    }
    if (n) out.d = d;
  } catch (bug0) {
    noteBug(bug0, "asm-kernel.pieceGeometry.2");
    /* bez tloušťky = nikdy dotyk */
  }
  return out;
}

/** bod z lokálních souřadnic listu do světa (R po řádcích, posun) */
const toWorldPt = (m: Rt, p: Vec3): Vec3 => [0, 1, 2].map((i) => m.R[i * 3] * p[0] + m.R[i * 3 + 1] * p[1] + m.R[i * 3 + 2] * p[2] + m.t[i]) as Vec3;

/**
 * Průnik A ∩ B jako těleso v souřadnicích A (`m` = zaokrouhlená A⁻¹·B z `relOf`) – stejný výpočet jako objem kolize, pro
 * zařazení dvojice (clash-detail.ts). Volající výsledek smaže; selhání booleovské operace → null.
 */
export function pairIntersection(a: Shape, b: Shape, m: number[]): Shape | null {
  return pairCommon(a, b, m, (res) => r.cast(res as Parameters<typeof r.cast>[0]) as Shape);
}

/** A ∩ B (B s polohou `m` v souřadnicích A): `take` dostane výsledek OCCT před úklidem (výsledek se pak smaže); selhání → null */
function pairCommon<T>(a: Shape, b: Shape, m: number[], take: (res: unknown) => T): T | null {
  const oc = r.getOC() as Oc;
  const rel = new oc.gp_Trsf();
  rel.SetValues(m[0], m[1], m[2], m[9], m[3], m[4], m[5], m[10], m[6], m[7], m[8], m[11]);
  rel.SetScaleFactor(1); // zaokrouhlená matice → OCCT ji ortogonalizuje; měřítko přesně 1 (tuhá transformace)
  // B jen s polohou (TopLoc_Location), bez kopie geometrie: kopie přes BRepBuilderAPI_Transform nechává po delete() v haldě
  // ~50–80 kB na kopii (sonda: 1000 kopií šroubu M10 → +84 MB), poloha nic nealokuje
  const loc = new oc.TopLoc_Location(rel);
  const moved = b.wrapped.Moved(loc, false);
  loc.delete();
  rel.delete();
  const args = new oc.NCollection_List_TopoDS_Shape();
  const tools = new oc.NCollection_List_TopoDS_Shape();
  const op = new oc.BRepAlgoAPI_Common();
  try {
    solidArgs(a.wrapped, args);
    solidArgs(moved, tools);
    op.SetArguments(args);
    op.SetTools(tools);
    op.SetNonDestructive(true);
    op.Build();
    if (op.HasErrors() || !op.IsDone()) return null;
    const res = op.Shape();
    try {
      return take(res);
    } finally {
      res.delete();
    }
  } catch (bug0) {
    noteBug(bug0, "asm-kernel.pairCommon");
    return null;
  } finally {
    // Clear() uvolní data průniku (PaveFiller, DS, historie): samotné delete() z vazby WASM je neuvolní – bez Clear() roste halda
    // o ~0,6–1 MB na každý přesný průnik (P7; ověřeno sondou: 200× Common + delete → +139 MB, s Clear() → +0 MB)
    op.Clear();
    op.delete();
    tools.delete();
    args.delete();
    moved.delete();
  }
}

/**
 * Kontrola kolizí listových dílů (i uvnitř podsestav), přírůstkově: světové obálky analyticky z lokální obálky dílu (bez kopií
 * těles), síto obálek, přesný průnik jen pro dvojici (díl A, díl B, vzájemná poloha zaokrouhlená na 1e-7), která ještě nebyla
 * spočtená – opakovaná `kolize` a kroky pohybu s tuhými skupinami tak počítají jen dvojice, jejichž vzájemná poloha se změnila.
 * Dvojici s překrytými obálkami nejdřív rozhodne hrubá fáze (pair-gap.ts – sítě s mezí odchylky): prokazatelně oddělená tělesa
 * mají průnik prázdný a přesný průnik se nepočítá (RES8-XB-VYKON: šnek × šnekové kolo 25 s → 0,1 s na polohu); co hrubá fáze
 * nerozhodne, spočítá jádro přesně jako dřív. `full` = bez mezipaměti a bez hrubé fáze (kontrolní plný výpočet – samé přesné
 * průniky). Výsledek nese `stats` (počty dvojic).
 */
export async function interference(doc: CadDoc, tolerance = 1e-3, opts: { full?: boolean; onProgress?: (done: number, total: number) => void } & ClashOpts = {}): Promise<Interference[] & { stats: InterferenceStats }> {
  const t0 = Date.now();
  const st: InterferenceStats = { pairs: 0, culled: 0, exact: 0, reused: 0, undetermined: 0 };
  type Item = { key: string; source: ComponentSource; path: string[]; body: Shape | null; m: Rt; box: [Vec3, Vec3] };
  const items: Item[] = [];
  // vlastní odkaz na tělesa dílů po dobu kontroly (mezipaměť dílů by je jinak mohla uvolnit uprostřed)
  const held = new Map<string, Shape>();
  const out = [] as unknown as Interference[] & { stats: InterferenceStats };
  /** těleso dílu – jen pro dvojice s překrytými obálkami (kolo 17f: obří sestava nedrží B-rep všech dílů) */
  const bodyOf = async (it: Item): Promise<Shape | null> => {
    if (it.body) return it.body;
    let b = held.get(it.key);
    if (!b) {
      const e = await partEntry(it.key, it.source);
      if (!e.body) return null;
      b = e.body.clone() as Shape;
      held.set(it.key, b);
    }
    it.body = b;
    return b;
  };
  try {
    for (const f of flattenAssembly(doc)) {
      if (f.hidden) continue;
      let lb = boxCache.get(f.key);
      if (!lb) {
        const e = await partEntry(f.key, f.comp.source);
        if (!e.body) continue;
        lb = localBox(f.key, e.body);
      }
      const m = rtOf(f.placement);
      items.push({ key: f.key, source: f.comp.source, path: f.path, body: null, m, box: worldBox(lb, m) });
    }
    const EPS = 1e-6;
    // hrubá fáze řazením a průchodem po ose X (sweep and prune): u 20 000 listů 2·10⁸ dvojic → jen dvojice s překrytím v X;
    // dvojice se pak zpracují ve stejném pořadí (i < j) jako dřív – výsledky i počty `pairs` / `culled` beze změny
    const n = items.length;
    st.pairs = (n * (n - 1)) / 2;
    const order = items.map((_, k) => k).sort((a, b) => items[a].box[0][0] - items[b].box[0][0]);
    const cand: number[] = [];
    for (let x = 0; x < n; x++) {
      const ia = order[x];
      const [a0, a1] = items[ia].box;
      for (let y = x + 1; y < n; y++) {
        const ib = order[y];
        const [b0, b1] = items[ib].box;
        if (b0[0] > a1[0] + EPS) break;
        if (a1[1] + EPS < b0[1] || b1[1] + EPS < a0[1] || a1[2] + EPS < b0[2] || b1[2] + EPS < a0[2] || b1[0] + EPS < a0[0]) continue;
        cand.push(Math.min(ia, ib) * n + Math.max(ia, ib));
      }
    }
    cand.sort((a, b) => a - b);
    st.culled = st.pairs - cand.length;
    type Cand = { i: number; j: number; key: string; m: number[]; hit?: PairHit };
    const cands: Cand[] = [];
    const queue: Cand[] = [];
    const remember = (key: string, hit: PairHit) => {
      if (pairCache.size >= PAIR_MAX) pairCache.delete(pairCache.keys().next().value!);
      pairCache.set(key, hit);
    };
    // trvalý klíč: soubor (STEP…) má v klíči dílu jen délku a kraje dat – mezi běhy rozhoduje otisk celého obsahu
    if (opts.seed) for (const k in opts.seed) seeds.set(k, opts.seed[k]);
    const long = longKeys;
    if (long.size > PAIR_MAX) long.clear();
    const persist = !!(opts.seed || opts.fresh);
    const longKey = (c: Cand) => `${long.get(items[c.i].key)}|${long.get(items[c.j].key)}|${c.key.slice(c.key.lastIndexOf("|") + 1)}`;
    if (persist)
      for (const f of flattenAssembly(doc))
        if (!long.has(f.key)) long.set(f.key, f.comp.source.kind === "file" ? `${f.key}.${hashPair(f.comp.source.data).map((v) => v.toString(36)).join("")}` : f.comp.source.kind === "part" ? stablePartKey(f.comp.source.doc) : f.key);
    for (const c0 of cand) {
      const i = Math.floor(c0 / n);
      const j = c0 - i * n;
      const rel = relOf(items[i].m, items[j].m);
      const c: Cand = { i, j, key: `${items[i].key}|${items[j].key}|${rel.key}`, m: rel.m };
      cands.push(c);
      if (!opts.full) {
        c.hit = pairCache.get(c.key);
        if (!c.hit && persist && seeds.size) {
          const s = seeds.get(longKey(c));
          if (s) {
            remember(c.key, (c.hit = { ...s, v: s.v ?? NaN } as PairHit));
            st.seeded = (st.seeded ?? 0) + 1;
          }
        }
      }
      if (c.hit) st.reused++;
      else queue.push(c);
    }
    const spent = () => opts.ms !== undefined && Date.now() - t0 >= opts.ms;
    const wide = !opts.full && queue.length >= WIDE_FROM;
    let done = 0;
    let told = Date.now();
    // VE28-09: lopatka v kterékoli drážce souměrného disku = tatáž dvojice, jen pootočená
    const symmetries = new Map<string, PartSymmetry | null>();
    const symmetryOf = (it: Item) => {
      let s = symmetries.get(it.key);
      if (s === undefined) symmetries.set(it.key, (s = it.source.kind === "part" ? partSymmetry(it.source.doc) : null));
      return s;
    };
    const twins = new Map<string, PairHit>();
    /** klíč výseče; `all` = platí i místo kolize (v souřadnicích A se otočením B o výseč nic nemění), jinak jen „bez kolize“ */
    const twinOf = (c: Cand): { key: string; all: boolean } | null => {
      const [a, b] = [items[c.i], items[c.j]];
      const sb = symmetryOf(b);
      const s = sb ?? symmetryOf(a);
      const k = s && symmetricKey(relExact(a.m, b.m), s, !!sb);
      return k ? { key: `${a.key}|${b.key}|${k}`, all: !!sb } : null;
    };
    if (opts.share && opts.share.of > 1) {
      // dělí se VŠECHNY dvojice, ne jen zbývající: rozdělení je pak stejné v každém jádře i v každé další dávce
      const { i, of } = opts.share;
      const unit = cands.map((c) => ({ pair: `${items[c.i].key}|${items[c.j].key}`, unit: twinOf(c)?.key ?? c.key }));
      const share = shareOf(unit, of);
      const mine = cands.filter((_, k) => share.get(unit[k].unit) === i);
      cands.splice(0, cands.length, ...mine);
      queue.splice(0, queue.length, ...mine.filter((c) => !c.hit));
    }
    const settle = (c: Cand, hit: PairHit) => {
      c.hit = hit;
      remember(c.key, hit);
      if (!opts.full && !Number.isNaN(hit.v)) {
        const t = twinOf(c);
        if (t && (t.all || hit.v <= tolerance)) twins.set(t.key, hit);
      }
      if (opts.fresh) (st.fresh ??= {})[longKey(c)] = { ...hit, v: Number.isNaN(hit.v) ? null : hit.v };
      done++;
      if (opts.onProgress && Date.now() - told >= 1000) {
        told = Date.now();
        opts.onProgress(done, queue.length);
      }
    };
    // stejná dvojice (díl, díl, vzájemná poloha) se v jednom běhu počítá jednou
    const settled = (c: Cand) => {
      if (opts.full) return false;
      const h = pairCache.get(c.key);
      if (h) {
        c.hit = h;
        done++;
      } else {
        const t = twinOf(c);
        const w = t && twins.get(t.key);
        if (!w) return false;
        settle(c, w);
      }
      st.reused++;
      return true;
    };
    /** tělesa dvojice – jen když je ji opravdu třeba počítat; bez tělesa je dvojice nerozhodnutá (přiznaná, ne tiše vynechaná) */
    const bodies = async (c: Cand): Promise<[Shape, Shape] | null> => {
      await breathe();
      const A = await bodyOf(items[c.i]);
      const B = await bodyOf(items[c.j]);
      if (A && B) return [A, B];
      c.hit = { v: NaN };
      done++;
      return null;
    };
    // 1. hrubá fáze všech dvojic (sítě s mezí odchylky prokázaly prázdný průnik – RES8-XB-VYKON), 2. přesný průnik zbytku
    for (const c of queue) {
      if (opts.full || spent()) break;
      if (settled(c)) continue;
      const ab = await bodies(c);
      if (ab && pairGap(items[c.i].key, ab[0], items[c.j].key, ab[1], c.m, wide)?.separated) {
        st.meshed = (st.meshed ?? 0) + 1;
        settle(c, { v: 0 });
      }
    }
    for (const c of queue) {
      if (c.hit) continue;
      if (spent() && done > 0) break; // aspoň jedna dvojice na volání – „pokračovat“ se vždy posune
      if (settled(c)) continue;
      const ab = await bodies(c);
      if (!ab) continue;
      let hit = pairVolume(ab[0], ab[1], c.m, tolerance);
      if (pairVolumeHook) hit = pairVolumeHook(hit);
      st.exact++;
      // vlna 25 (A12): prázdný přesný průnik u překrytých obálek ověřit sítěmi (jádro průnik ploch volného tvaru někdy mine)
      if (!(hit.v > tolerance) && !Number.isNaN(hit.v)) {
        const x = missedOverlap(items[c.i].key, ab[0], items[c.j].key, ab[1], c.m, tolerance);
        if (x) {
          hit = x;
          st.missed = (st.missed ?? 0) + 1;
        }
      }
      settle(c, hit);
    }
    const open = (c: Cand, why: OpenPair["why"]) => {
      const l = (st.open ??= []);
      if (l.length < OPEN_MAX) l.push({ aPath: items[c.i].path, bPath: items[c.j].path, why });
    };
    for (const c of cands) {
      if (!c.hit) {
        st.openCount = (st.openCount ?? 0) + 1;
        open(c, "time");
        continue;
      }
      const hit = c.hit;
      const v = hit.v;
      if (Number.isNaN(v)) {
        st.undetermined++;
        open(c, "kernel");
      } else if (v > tolerance) {
        // zařazení dvojice závisí i na názvu (vodicí sloupek, kolík… není šroub)
        if (persist) (st.keys ??= []).push(longKey(c) + ([c.i, c.j].some((k) => items[k].source.kind === "part" && notScrewDoc((items[k].source as { doc: CadDoc }).doc)) ? "n" : ""));
        out.push({
          a: items[c.i].path[0],
          b: items[c.j].path[0],
          volume: v,
          aPath: items[c.i].path,
          bPath: items[c.j].path,
          // místo průniku ve světě (průnik je v souřadnicích listu A): těžiště, obálka, tloušťka
          ...(hit.c ? { at: toWorldPt(items[c.i].m, hit.c) } : {}),
          ...(hit.b ? { box: worldBox(hit.b, items[c.i].m) } : {}),
          ...(hit.d !== undefined ? { depth: hit.d } : {}),
          ...(hit.mesh ? { mesh: true as const } : {}),
        });
      }
    }
  } finally {
    for (const b of held.values()) b.delete();
  }
  lastStats = st;
  out.stats = st;
  return out;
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
    const mesh = e.result.mesh;
    const nf = e.result.metrics?.faces ?? 0;
    if ((f.comp.source.kind === "file" ? nf > BIG_FACES : nf > 20 * BIG_FACES) && mesh?.vertices.length) {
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

/** vlna 25 (A12), jen testy: náhrada výsledku přesného průniku dvojice (simulace jádra, které průnik mine); null = vypnuto */
let pairVolumeHook: ((h: { v: number }) => { v: number }) | null = null;
export const setPairVolumeHook = (f: ((h: { v: number }) => { v: number }) | null): void => {
  pairVolumeHook = f;
};

/** Počty poslední kontroly kolizí (in-process volající; přes worker nesou počty pole výsledku `stats`). */
export const interferenceStats = (): InterferenceStats => ({ ...lastStats });
/** Vyprázdní mezipaměť dvojic a obálek (testy; po restartu jádra je modul nový). */
export function clearInterferenceCache(): void {
  pairCache.clear();
  boxCache.clear();
  seeds.clear();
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
  const face = body.faces[index];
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
  if (type === "CYLINDRE" || type === "CONE") {
    try {
      const oc = r.getOC() as unknown as OcAny;
      const ad = new oc.BRepAdaptor_Surface(face.wrapped);
      const g = (type === "CYLINDRE" ? ad.Cylinder() : ad.Cone()) as { Radius?(): number; RefRadius?(): number; Axis(): { Location(): { X(): number; Y(): number; Z(): number }; Direction(): { X(): number; Y(): number; Z(): number } } };
      const ax = g.Axis();
      const o = P3(ax.Location());
      const d = P3(ax.Direction());
      const radius = type === "CYLINDRE" ? g.Radius!() : g.RefRadius!();
      (ad as unknown as { delete(): void }).delete();
      // rozsah podél osy z obalového kvádru plochy
      const [[x0, y0, z0], [x1, y1, z1]] = face.boundingBox.bounds as [Vec3, Vec3];
      let tmin = Infinity;
      let tmax = -Infinity;
      for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) {
        const t = (x - o[0]) * d[0] + (y - o[1]) * d[1] + (z - o[2]) * d[2];
        tmin = Math.min(tmin, t);
        tmax = Math.max(tmax, t);
      }
      return { kind: "cylinder", origin: o, normal: d, radius, extent: [tmin, tmax] };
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
  const edge = body.edges[index];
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
