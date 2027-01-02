/**
 * Protokol CAD jádra (CAD-HEADLESS-NAVRH.md kap. 2.3, balík B1): požadavky `KernelReq` (přesun unie `Req` z `cad.worker.ts`),
 * mapa výsledků `KernelResults` a zprávy jádra `KernelMsg`. Stejný protokol mluví klient jádra (`kernel-client.ts`) nad
 * každým transportem – Web Worker v prohlížeči (`client.ts` → `cad.worker.ts`) i in-process ve vlákně běhu CLI
 * (`kernel-inprocess.ts`) – a obsluha `handleKernel` (`kernel-ops.ts`). Jen typy: modul se do prohlížeče nenačítá.
 */
import type { ClashAdvice } from "./w28vazba/kolize-typ";
import type { ClashOpts } from "./w26pohyb/clash-opts";
import type { Look } from "./asm-color";
import type { CadLang } from "./i18n";
import type { BuildProgress } from "./build";
import type { EdgeLite, FaceLite } from "./agent";
import type { DrawingMeta, DrawingOptions, DrawingResult } from "./drawing";
import type { SmartDims } from "./drawing-dims";
import type { Interference, InterferenceStats, MateFaceInfo } from "./asm-kernel";
import type { CompareOptions, CompareResult, ReferenceFile } from "./compare";
import type { ClashDetail, ClashPair } from "./clash-class";
import type { ClrReq, ClrRes } from "./clearance-types";
import type { ProcReq, ProcRes } from "./process-types";
import type { EntRef, EntityInfo, MeasureResult, ShapeSrc } from "./inspect";
import type { FaceOwner } from "./face-owner";
import type { MeasureQuery, MeasureReport } from "./measure";
import type { SurfQuery, SurfQueryResult } from "./surf-query";
import type { DatumDisplay } from "./feat/refs-more";
import type { Geo, PlaneDef, Ref, ResolvedPlane, Sig } from "./refs";
import type { BodyInfo, BuildResult, CadDoc, ComponentSource, ExportFormat, FaceInfo, Feature, FeatureStatus, SketchPlane, Vec3 } from "./types";
import type { KnownPart } from "./w28rychlost/ready-body";
import type { ModelEdge } from "./w28nacrt/model-refs";
import type { SplitPart, StepSplit } from "./formats/step-assembly";
import type { KernelShapeStats } from "./export-verify";
import type { ValidityResult } from "./validity";
import type { FaceUnroll } from "./w27rozvin/face-flat";
import type { FlatLayout } from "./ext/sheetmetal-flat";
import type { DfmFacts } from "./w26vyroba/dfm-types";
import type { HeatOut, HeatReq } from "./w28teplo/job";
import type { StrengthOut, StrengthReq } from "./w28pevnost/job";
import type { PerfEntry } from "./perf-log";

/** Požadavek na jádro (dřív `Req` v `cad.worker.ts`). `id` přidělí klient; odpověď nese totéž `id`. */
export type KernelReq =
  | { id: number; op: "init" }
  | { id: number; op: "build"; doc: CadDoc; meshQuality?: "draft" | "fine"; /** Q-X9 (w24r4): náhled – rychlá síť a metriky ze sítě (bez přesného objemu a kontroly platnosti) */ light?: boolean; /** MT28-17: na přesnou kontrolu se nečeká, těleso je „zběžně platné“ do `finalCheck` */ later?: boolean }
  /** přesná kontrola tělesa naposledy postaveného dokumentu (aplikace ji pouští v klidu po stavbě) */
  | { id: number; op: "finalCheck"; doc: CadDoc; meshQuality?: "draft" | "fine" }
  /** přísný režim (balík B4): stavba bez sítě – jen výsledek prvků (✓/⚠/✗) přes řetěz mezipaměti stavby */
  | { id: number; op: "check"; doc: CadDoc }
  | { id: number; op: "topology"; doc: CadDoc }
  | { id: number; op: "face"; index: number }
  | { id: number; op: "export"; format: ExportFormat; doc: CadDoc }
  /** kontrola exportu z konzole: soubor znovu načíst a změřit proti modelu (export-verify.ts) */
  | { id: number; op: "exportStats"; doc: CadDoc; bytes: Uint8Array; format: "step" | "brep"; full?: boolean; exactMax?: number }
  /** přesná kontrola platnosti tělesa dokumentu (BRepCheck přesnou metodou, vlna 22 bod 22a – validity-kernel.ts) */
  | { id: number; op: "validity"; doc: CadDoc; maxFaces?: number }
  /** vlna 26 (AU26-11): fakta o tělese pro kontrolu vyrobitelnosti (w26vyroba/dfm-kernel.ts) – na mezích nezávisí */
  | { id: number; op: "dfm"; doc: CadDoc }
  /** vlna 28 (MO28-08): výpočet pevnosti a vlastních kmitů dílu (w28pevnost/job.ts) */
  | { id: number; op: "strength"; doc: CadDoc; req: StrengthReq }
  /** vlna 28 (SI28-03): vedení tepla v dílu (w28teplo/job.ts) */
  | { id: number; op: "heat"; doc: CadDoc; req: HeatReq }
  /** vlna 27 (RZ27-04): rozvin vybraných ploch modelu (w27rozvin/face-kernel.ts) */
  | { id: number; op: "sheetFlat"; doc: CadDoc }
  | { id: number; op: "unroll"; doc: CadDoc; faces: number[]; opts?: { t?: number; k?: number; sheet?: [number, number] } }
  /** `offset`/`total` = pořadí dávky v celém načítání sestavy (průběh „díl k z n“) */
  | { id: number; op: "asmParts"; parts: { key: string; source: ComponentSource }[]; offset?: number; total?: number; /** přidat hrubší síť pro kreslení (A4) */ lod?: boolean; /** pomocné jádro (A8): těleso i data dílu hned po odeslání sítě zahodit */ drop?: boolean }
  | { id: number; op: "asmFace"; key: string; index: number }
  /** zdroje dílů postavených jinde (pomocná jádra paralelního načítání) – jádro je postaví samo, až je bude potřebovat */
  | { id: number; op: "asmKnow"; parts: KnownPart[] }
  | { id: number; op: "partExact"; doc: CadDoc }
  | { id: number; op: "lang"; lang: CadLang }
  /** vlna 26 (A2): které z dílů mají v jádře přesné těleso (ostatní jsou v odlehčeném režimu – jen síť) */
  | { id: number; op: "asmBodies"; keys: string[] }
  /** vlna 26 (A8): jeden díl velké sestavy v pomocném jádře – míry a / nebo jeho STEP; data dílu se pak zahodí */
  | { id: number; op: "asmPartJob"; source: ComponentSource; step?: boolean; /** barevná provedení dílu (MG27-10) */ looks?: Look[]; full?: boolean; exactMax?: number; drop?: boolean }
  | { id: number; op: "stepStats"; bytes: Uint8Array; full?: boolean; exactMax?: number }
  | { id: number; op: "interference"; doc: CadDoc; opts?: ClashOpts }
  /** přesná obálka sestavy z těles listových dílů (stav sestavy) */
  | { id: number; op: "asmEnvelope"; doc: CadDoc }
  /** zařazení dvojic kolizí šroub × závit geometricky (clash-detail.ts, kap. 6.3) */
  | { id: number; op: "clashDetail"; doc: CadDoc; pairs: ClashPair[] }
  /** proč se dvojice kříží a ověřená rada, jak kolizi odstranit (w28vazba/kolize-op.ts, ZV28-05) */
  | { id: number; op: "clashAdvice"; doc: CadDoc; pairs: ClashPair[]; known: ClashPair[]; ms?: number }
  /** vůle mezi komponentami a spojitá kontrola úseku pohybu (clearance-kernel.ts, vlna 22 bod 6) */
  | { id: number; op: "clearance"; req: ClrReq }
  /** procesní vrstva pohybové studie – střih / otisk jako booleovské odebrání (process-kernel.ts, vlna 22 bod 4) */
  | { id: number; op: "process"; req: ProcReq }
  | { id: number; op: "compare"; doc: CadDoc; file: ReferenceFile; opts?: CompareOptions }
  | { id: number; op: "mateFace"; key: string; index: number }
  | { id: number; op: "mateEnt"; key: string; index: number; ent: "edge" | "vertex" | "mesh" }
  | { id: number; op: "cylFace"; key: string; radius: number }
  | { id: number; op: "inspect"; src: ShapeSrc; ref: EntRef; density?: number | null }
  /** filtr výběru Prvek: prvek, který vytvořil plochu dílu, a jeho plochy (face-owner.ts) */
  | { id: number; op: "faceOwner"; doc: CadDoc; index: number; point?: [number, number, number] }
  | { id: number; op: "measureEnt"; a: { src: ShapeSrc; ref: EntRef }; b: { src: ShapeSrc; ref: EntRef } | null }
  | { id: number; op: "measure"; q: MeasureQuery; doc?: CadDoc; density?: number | null; sources?: { key: string; source: ComponentSource }[] }
  /** kousek součástí velké sestavy pro výkres (w28rychlost/doc-parts.ts) – bez odpovědi */
  | ({ id: number; op: "docPart" } & import("./w28rychlost/doc-parts").DocPart)
  /** `pack` = součásti dokumentu přišly předem po kouscích */
  | { id: number; op: "drawing"; doc: CadDoc; meta: DrawingMeta; opts?: Partial<DrawingOptions>; pack?: number }
  | { id: number; op: "refInfo"; doc: CadDoc; ref: Ref }
  /** odkaz vybraný v náhledu (poslední postavené těleso) převést na těleso před upravovaným prvkem (`doc` oříznutý před prvek) */
  | { id: number; op: "refRebase"; doc: CadDoc; ref: Ref; point?: [number, number, number] }
  | { id: number; op: "planeDef"; doc: CadDoc; def: PlaneDef }
  | { id: number; op: "datumGfx"; doc: CadDoc }
  | { id: number; op: "pickSigs"; doc: CadDoc; feature: Feature }
  | { id: number; op: "sketchEdges"; doc: CadDoc; plane: SketchPlane }
  | { id: number; op: "stepSplit"; bytes: Uint8Array; fileName: string; /** vlna 26 (A5): velký soubor se čte po blocích (Blob ve workeru, cesta v CLI) – `bytes` prázdné */ file?: Blob | string }
  /** plochy třídy A: návaznost hran, hřebeny křivosti, řídicí body (surf-query.ts); `doc` = postavit nejdřív tento díl */
  | { id: number; op: "surfA"; q: SurfQuery; doc?: CadDoc };

/** název operace jádra */
export type KernelReqOp = KernelReq["op"];

/** zpráva požadavku: požadavek + data importů (`mnblob:`), která jádro ještě nemá (posílají se jen poprvé) */
export type KernelEnvelope = KernelReq & { blobs?: Record<string, Uint8Array> };

/** data požadavku bez `id` (doplní klient) */
export type KernelArgs<K extends KernelReqOp> = Omit<Extract<KernelReq, { op: K }>, "id">;

/** výsledek `topology`: plochy a hrany pro výběr pravidlem, obálka, míry a tělesa dílu */
export type TopologyResult = { faces: FaceLite[]; edges: EdgeLite[]; bbox: [Vec3, Vec3]; metrics: NonNullable<BuildResult["metrics"]>; /** tělesa dílu (aktivní první) s rozsahy indexů ploch a hran */ bodies?: BodyInfo[]; /** R4O1-20: víc těles – obálka aktivního tělesa (pravidla stran nad jeho plochami) */ activeBbox?: [Vec3, Vec3] };

/** výsledek `stepSplit`: díly sestavy STEP s otiskem dat (`id`); `null` = soubor není sestava */
export type StepSplitResult = (Omit<StepSplit, "parts"> & { parts: (SplitPart & { id: string })[]; /** false = jádro si data dílů nenechalo (velký soubor) */ kept?: boolean }) | null;

/** Mapa výsledků: operace → `result` v odpovědi jádra. Typy hlídá obsluha (`kernel-ops.ts` `reply`) i klient (`call<op>`). */
export interface KernelResults {
  init: void;
  lang: void;
  build: BuildResult;
  /** null = přesná kontrola neproběhla (velké nebo náročné těleso) – platí rychlá */
  finalCheck: { status: FeatureStatus[]; valid: boolean } | null;
  check: { status: FeatureStatus[]; paramErrors: string[]; solid: boolean };
  topology: TopologyResult | null;
  face: FaceInfo | null;
  export: ArrayBuffer;
  exportStats: { model: KernelShapeStats; file: KernelShapeStats; pmi?: import("./w28bezvykresu/pmi-check").PmiStats };
  validity: ValidityResult;
  dfm: DfmFacts;
  strength: StrengthOut;
  heat: HeatOut;
  unroll: FaceUnroll;
  sheetFlat: FlatLayout;
  asmParts: { key: string; result: BuildResult }[];
  asmFace: FaceInfo | null;
  asmKnow: boolean;
  partExact: Uint8Array | null;
  asmBodies: string[];
  asmPartJob: { step: Uint8Array | null; steps?: Uint8Array[]; stats: KernelShapeStats } | null;
  stepStats: KernelShapeStats;
  interference: Interference[] & { stats?: InterferenceStats };
  asmEnvelope: { bbox: [Vec3, Vec3] | null; leaves: number; turned: number; approx: number };
  clashDetail: ClashDetail[];
  clashAdvice: ClashAdvice[];
  clearance: ClrRes;
  process: ProcRes;
  compare: CompareResult;
  mateFace: MateFaceInfo | null;
  mateEnt: MateFaceInfo | null;
  cylFace: number;
  inspect: EntityInfo;
  faceOwner: FaceOwner | null;
  measureEnt: MeasureResult;
  measure: MeasureReport;
  /** `pack` = hrany velkého listu v přenosných polích (w28rychlost/big-pack.ts), klient je hned rozbalí */
  docPart: undefined;
  drawing: DrawingResult & { smart?: SmartDims; pack?: import("./w28rychlost/big-pack").SheetPack };
  refInfo: { geo: Geo | null; sig: Sig | null; error?: string };
  refRebase: { ref: Ref } | { error: string };
  planeDef: { plane: ResolvedPlane | null; error?: string };
  datumGfx: { id: string; gfx: DatumDisplay }[];
  sketchEdges: ModelEdge[];
  pickSigs: { feature: Feature; changed: boolean; warnings: string[] } | null;
  stepSplit: StepSplitResult;
  surfA: SurfQueryResult;
}

/** typovaná operace jádra: `call({ op: "build", doc })` → `Promise<BuildResult>` */
export type KernelCall = <K extends KernelReqOp>(req: KernelArgs<K> & { op: K }) => Promise<KernelResults[K]>;

/**
 * Zpráva jádra klientovi: odpověď (`ok` + `result` / `error`, `fatal` = pád WASM – instance je nepoužitelná), průběh
 * dlouhé operace (`progress`, bez `ok`), nebo záznam měření (`perf`, bez `id`). `at` = čas odeslání výsledku (měření přenosu).
 */
export type KernelMsg = { /** chyba, kterou kód ve vlákně zahodil (w28hlaseni/quiet.ts) */ note?: { op: string; text: string }; id?: number; ok?: boolean; result?: unknown; error?: string; progress?: BuildProgress; perf?: PerfEntry; fatal?: boolean; at?: number };

/** odeslání zprávy jádra (Web Worker: `postMessage`; in-process: kopie `structuredClone` s přenosem bufferů) */
export type KernelPost = (m: KernelMsg, transfer?: Transferable[]) => void;

/* kontrola úplnosti: každá operace z `KernelReq` má výsledek v `KernelResults` a naopak */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;
export type KernelResultsComplete = Assert<Same<keyof KernelResults, KernelReqOp>>;
