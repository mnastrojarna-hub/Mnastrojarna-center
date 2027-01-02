/**
 * Provedení příkazů sestavy textem (cad/agent-asm.ts): plochy komponent, vazby a jejich správa, komponenty, pole, zrcadlení,
 * šroubový spoj, podsestavy, úprava v kontextu, kusovník, rám formy a záložky dokumentů.
 *
 * Jádro a stav aplikace dodá volající přes `AsmEnv` (stavba dílů, geometrie ploch, záložky) – modul sám je bez prohlížeče,
 * takže ho lze testovat v Node s náhradním jádrem. Geometrie ploch a řešič vazeb jsou stejné jako v panelu sestavy
 * (seznam ploch: `faceRow` / `sortFaceRows`, vazby: `mateFromPending`, `measureMateIn`, `solveMates`).
 */
import { jobOf } from "./job";
import { DEFAULT_COLOR, recolor } from "./asm-color";
import { componentDoc } from "./w26vykon/sub-export";
import { posDesignations } from "./w26vystup/pos-designation";
import { shareNumber } from "./w25asm17/bom-number";
import { copiesText } from "./asm-bulk-text";
import {
  apply3,
  boltStack,
  bomCsv,
  composePlacement,
  computeBom,
  componentCopy,
  dissolveSubassembly,
  eulerXYZ,
  flattenAssembly,
  invertPlacement,
  makeSubassembly,
  mirrorComponent,
  mirrorPreviewBox,
  boxRangeText,
  moldBase,
  moldBaseNotes,
  partComponent,
  patternComponent,
  removeComponents,
  rotMatrix,
  rotationBetween,
  sourceKey,
  transformPoint,
  type BomRow,
  type FlatComponent,
  type HoleCyl,
  holePlan,
  embedded,
} from "./assembly";
import { derivedData, derivedPartDoc, isDerived, refreshDerived } from "./derived-part";
import {
  aliasProblem,
  renameProblem,
  bomPartInfo,
  bomText,
  bomWarnings,
  componentLines,
  faceLine,
  faceRefText,
  findComp,
  findMate,
  fmt,
  lostPrintText,
  materialId,
  mateLines,
  mateLostArgs,
  springLostDetail,
  mateText,
  refEntText,
  pickFace,
  pt,
  resolveTab,
  type AsmCmd,
  type CompFaceRow,
  type TabInfo,
} from "./agent-asm";
import { getLang, tr } from "./i18n";
import { bomCellIssue, type BomField } from "./drawing-notes-rules";
import { scopedError } from "./engine/codes";
import { csvCaption, supplyWord } from "./bom-model";
import { innerHide, innerMate } from "./w28rychlost/inner-ref";
import { copyFieldsText, linkForTab, refreshPlan, sameNameSub, staleCopies, staleCopyText, staleHints, type PartLookup } from "./asm-refresh";
import type { MotionSlot } from "./motion-cache";
import { assemblyFreedom, freedomKv, freedomLines } from "./w26m1/volnosti";
import { applyKinMate, applyMotionCmd, type MotionSignal } from "./asm-agent-kin";
import { applySpringCmd, refreshSprings } from "./asm-spring-agent";
import { applySpringNew, applySpringPattern, springHelpLines } from "./asm-spring-between";
import { applyAsmWeld } from "./asm-weld-apply";
import { springEffective } from "./asm-spring-geom";
import { springComps, springSeatMates } from "./asm-spring";
import { lostSpringComps, springLostSides } from "./spring-lost";
import { kinHasLimits, kinHasValue, kinLimitsIssue, kinRefIssue, kinValueIssue, mateHasFlip } from "./mate-spec";
import { ensureMateRefs, entKey, refGeo } from "./mate-geo";
import { entPrint, faceBoxes, facePrint, markLost, matchEnt, matchFace, matchLost, withFace, type EntCand, type RefPrint } from "./mate-remap";
import { isKinMate, poseOf, worldOf } from "./mates-kin";
import { conflictText, preferOutcome, solveStatic, type StaticConflict } from "./mates-static";
import { devOk, devText, isLimitMate, mateDev, mateName } from "./motion-quasi";
import { MATERIALS } from "@/lib/mesh-metrics";
import {
  MATE_LABEL,
  faceAreas,
  faceRow,
  hasFixedMate,
  kinCtx,
  lostSides,
  mateFromPending,
  mateLost,
  mateNeedsValue,
  measureMateIn,
  memoGeo,
  patchMate,
  releaseComponent,
  removeMate,
  solveMates,
  sortFaceRows,
  toggleFixedMate,
  type GeoProvider,
  type MateMode,
  type MateStatus,
  type PartFace,
} from "./mates";
import { uid, type AsmComponent, type BuildResult, type CadDoc, type ComponentSource, type LostRef, type Mate, type MateRef, type Vec3 } from "./types";
import { designationNote, materialConflictLines, noteText, withClass, withDesignation } from "./material-designation";
import { massSaid } from "./agent-mass";
import { massSource, withMass } from "./mass-model";
import { materialClass } from "./agent-strict";
import type { ClashDetail, ClashPair } from "./clash-class";
import type { ClrReq, ClrRes } from "./clearance-types";
import type { ProcReq, ProcRes } from "./process-types";
import { ENT_FIRST_LIMIT, FACE_SCAN_LIMIT } from "./w25vstup19/face-scan";
import { quiet } from "./w28hlaseni/quiet";
import { applyChain, chainLines } from "./w28pohyb/chain-cmd";
import { chainLinks } from "./w28pohyb/chain-follow";
import { gearSenses, senseCodes, senseKv, senseLine, senseLines, sensesOf, WHEELS_LABEL, wheelsOf } from "./w28pohyb/gear-sense";
import { moveNotes } from "./w28pohyb/move-report"; // KT28-07

/** Seznam ploch jednoho dílu (souřadnice dílu) – jako seznam ploch v panelu vazby. */
export type PartFaces = { faces: { face: number; info: PartFace; area?: number; box?: [Vec3, Vec3] }[]; truncated: boolean };

/** Jádro a stav aplikace pro příkazy sestavy. */
export type AsmEnv = {
  /** postaví díly v jádře (klíč = `sourceKey`) a vrátí výsledky stavby; potom fungují `mateFace` / `cylFace` */
  parts: (list: { key: string; source: ComponentSource }[]) => Promise<{ key: string; result: BuildResult | null }[]>;
  /** geometrie plochy dílu (souřadnice dílu) */
  mateFace: (key: string, index: number) => Promise<PartFace | null>;
  /** hrana / vrchol dílu nebo jemná síť plochy (vačka) – pokročilé vazby */
  mateEnt?: (key: string, index: number, ent: "edge" | "vertex" | "mesh") => Promise<PartFace | null>;
  /** index válcové plochy dílu s daným poloměrem (−1 = není) */
  cylFace: (key: string, radius: number) => Promise<number>;
  /** je válcová plocha ve skutečnosti kuželová? */
  isCone?: (key: string, index: number) => Promise<boolean>;
  /** mezipaměť geometrie ploch `klíč:index` (sdílená s aplikací) */
  geo: Map<string, PartFace>;
  /** mezipaměť seznamů ploch dílů podle klíče */
  faceLists?: Map<string, PartFaces>;
  /** zásobník úprav dílu v kontextu sestavy (jako v aplikaci) – mění ho `sestava upravit` / `sestava hotovo` */
  stack?: { asm: CadDoc; key: string }[];
  /** záložky dokumentů (jen v aplikaci) */
  tabs?: { list: () => TabInfo[]; activate: (id: string) => Promise<CadDoc>; close: (id: string) => Promise<CadDoc> };
  /** kontrola kolizí sestavy v jádře (pohybová studie s kolizemi) */
  interference?: (doc: CadDoc, opts?: { chainsOut?: boolean }) => Promise<{ a: string; b: string; volume: number; aPath?: string[]; bPath?: string[] }[]>;
  /** geometrické zařazení dvojic kolize v jádře (šroub × závit, kap. 6.3 – clash-class.ts) – v pohybu stejné jako `kolize` */
  clashDetail?: (doc: CadDoc, pairs: ClashPair[]) => Promise<ClashDetail[]>;
  /** vůle mezi komponentami a spojitá kontrola úseku pohybu v jádře (vlna 22, bod 6 – cad/clearance-kernel.ts) */
  clearance?: (req: ClrReq) => Promise<ClrRes>;
  /** procesní vrstva pohybové studie v jádře (vlna 22, bod 4 – střih / otisk, cad/process-kernel.ts) */
  process?: (req: ProcReq) => Promise<ProcRes>;
  /** díl má víc ploch, než se načte (`FACE_LIMIT`) – plochy navíc nejdou vybrat pro vazbu (⚠ asm.faces-truncated, 5.2 č. 30) */
  onFacesTruncated?: (key: string, limit: number) => void;
  /** průběh výpočtu pohybové studie (krok k z n) */
  onMotionStep?: (k: number, n: number, clash: boolean) => void;
  /** průběh kontroly mezi polohami (vlna 27) */
  onMotionRefine?: (p: import("./motion-clearance").RefineProgress) => void;
  /** výsledky pohybové studie podle dokumentu: úložiště pracovního prostoru a klíč dokumentu, se kterým prostředí pracuje (cad/motion-cache.ts) */
  motion?: MotionSlot;
  /** sestava otevřená v záložce podle názvu – odvozený díl ze sestavy (GUI-B09, `sestava odvozený obnovit`) */
  asmOf?: (name: string) => CadDoc | null;
  /** díl otevřený v záložce podle názvu (`Workspace.findPart`) – zastaralé kopie a `sestava obnovit` (asm-refresh.ts, bod 22g) */
  partOf?: PartLookup;
};

export type AsmResult = {
  doc: CadDoc;
  log: string[];
  changed: boolean;
  /** stav vazeb po přepočtu (pro seznam vazeb a textový stav) */
  mateStatus?: Record<string, MateStatus>;
  /**
   * sestava, kterou `mateStatus` popisuje, liší-li se od `doc`: výpis (`sestava vazby`, `sestava komponenty`) dokument nemění,
   * ale řešič by komponenty posunul – stav pak platí pro polohy po přepočtu, ne pro dokument (engine/result-key.ts)
   */
  mateDoc?: CadDoc;
  /** `doc` je nový dokument do nové záložky (rám formy, otevřená komponenta) */
  newTab?: boolean;
  /** sestava, která si pamatuje, z čeho karta vznikla (R26-05) – zapíše se před otevřením karty */
  linkedAsm?: CadDoc;
  /** přepnuto na jinou záložku – `doc` je dokument nově aktivní záložky */
  switched?: boolean;
  /** změnil se zásobník úprav v kontextu (`env.stack`) */
  stackChanged?: boolean;
  /** pohybová studie: pokyn pro panel v aplikaci (přehrát, zastavit, krok, export snímků) */
  motion?: MotionSignal;
  /** záznamy protokolu s kódem (engine/codes.ts) – kolize v pohybu podle tříd (ℹ clash.thread, ⚠ clash.real) */
  codes?: { code: string; args?: unknown[]; text?: string; data?: unknown }[];
  /**
   * Q26-11: kódy řádků ⚠ v `log` (přesný text řádku → kód z engine/codes.ts) – výpis vazeb nad nepřepočtenou sestavou
   * (`asm.unsolved`), vazba v konfliktu (`mate.in-conflict`), souhrn nesplněných vazeb studie (`motion.conflict-steps` …)
   */
  lineCodes?: Record<string, string>;
  /** strojová část výpisu (`= <loc> asm "<sestava>" <kv>`, engine/ops/util.ts `sayKv`) – souhrn pohybové studie na jeden řádek */
  kv?: string;
  /**
   * prvky dílu upraveného v kontextu, které při `sestava hotovo` selhaly (`doc` = název dílu) – engine je ohlásí jedním
   * ✗ feature.failed (ověření dílu na řádku prvku, jinak na řádku `sestava hotovo`), ne druhým obecným řádkem ✗
   */
  failures?: { doc: string; name: string; error: string }[];
};

/* ───────────────────────── díly, plochy, řešič ───────────────────────── */

export const leafId = (l: FlatComponent) => l.path.join("/");
/** názvy na cestě listu (komponenta nejvyšší úrovně › … › díl) */
export function pathNames(doc: CadDoc, path: string[]): string[] {
  const out: string[] = [];
  let comps = doc.components ?? [];
  for (const id of path) {
    const c = comps.find((x) => x.id === id);
    if (!c) break;
    out.push(c.name);
    comps = c.source.kind === "asm" ? (c.source.doc.components ?? []) : [];
  }
  return out;
}

/**
 * Názvy dílů uvnitř komponenty (cesta „Podsestava › Díl“) pro odkazy `F3@Díl`: díly s touž cestou dostanou pořadí v ní („Kostka#1“,
 * „Kostka#2“; „##“, když se tak už díl jmenuje) a `base` = cesta bez pořadí, kterou nesou starší skripty.
 */
export function partNames(doc: CadDoc, leaves: readonly FlatComponent[]): { part?: string; base?: string; aliases?: string[] }[] {
  const names = leaves.map((l) => (l.path.length > 1 ? pathNames(doc, l.path).slice(1).join(" › ") : undefined));
  // bez ohledu na velikost písmen a diakritiku – tak se odkaz i čte (`leafMatch`)
  const key = (n: string) => n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const count = new Map<string, number>();
  for (const n of names) if (n) count.set(key(n), (count.get(key(n)) ?? 0) + 1);
  const at = new Map<string, number>();
  // LT28-19: i přezdívka uvnitř podsestavy (`Ø50@"Čep dolní"`), vlastní i vnořené podsestavy nad dílem
  const aliases = leaves.map((l) => aliasPath(doc, l.path));
  return names.map((n, nth) => ({ ...label(n), ...(n && aliases[nth].length ? { aliases: aliases[nth] } : {}) }));
  function label(n: string | undefined): { part?: string; base?: string } {
    if (!n) return {};
    const k = key(n);
    if (count.get(k) === 1) return { part: n };
    const i = (at.get(k) ?? 0) + 1;
    at.set(k, i);
    let mark = "#";
    while (count.has(`${k}${mark}${i}`)) mark += "#";
    return { part: `${n}${mark}${i}`, base: n };
  }
}

/** přezdívky na cestě k dílu pod komponentou nejvyšší úrovně */
function aliasPath(doc: CadDoc, path: readonly string[]): string[] {
  const out: string[] = [];
  let comps = doc.components ?? [];
  for (const [i, id] of path.entries()) {
    const c = comps.find((x) => x.id === id);
    if (!c) break;
    if (i > 0 && c.alias) out.push(c.alias);
    comps = c.source.kind === "asm" ? (c.source.doc.components ?? []) : [];
  }
  return out;
}

/** postaví díly listů (jednou na klíč) a vrátí výsledky podle klíče */
export async function ensureBuilt(env: AsmEnv, leaves: FlatComponent[]): Promise<Map<string, BuildResult | null>> {
  const need = new Map<string, ComponentSource>();
  for (const l of leaves) need.set(l.key, l.comp.source);
  if (!need.size) return new Map();
  const res = await env.parts([...need].map(([key, source]) => ({ key, source })));
  return new Map(res.map((r) => [r.key, r.result]));
}

export async function faceInfo(env: AsmEnv, key: string, index: number): Promise<PartFace | null> {
  const k = `${key}:${index}`;
  const hit = env.geo.get(k);
  if (hit) return hit;
  const f = await env.mateFace(key, index).catch((bug0) => quiet(bug0, "asm-agent.f", null));
  if (f) env.geo.set(k, f);
  return f;
}

/**
 * Táž plocha v upraveném dílu (po přečíslování) – jen při skutečné geometrické shodě (cad/mate-remap.ts `matchFace`): přesná shoda,
 * nebo jediná plocha na téže rovině / ose; žádná nebo víc možností = null (ztracená reference – nikdy „nejbližší“ jiná plocha).
 */
export function sameFace(old: PartFace, faces: PartFaces["faces"], _tol = 1e-4, oldIndex = -1, area?: number, box?: [Vec3, Vec3]): number | null {
  void _tol;
  // „táž plocha, změnila velikost“ jen s překryvem s původní plochou (plocha mm² / obálka – vlna 22 kolo 6); bez nich null
  const m = matchFace(facePrint(old, area, box), faces, oldIndex);
  return m.state === "lost" ? null : m.face;
}

/** nejvýš tolik ploch jednoho dílu se načte – N19-09 (kolo 19): celý díl až do pojistky (dřív 400 jako seznam v panelu) */
const FACE_LIMIT = FACE_SCAN_LIMIT;

/** Plochy dílu použitelné pro vazby (rovinné, válcové, kuželové) v souřadnicích dílu. */
export async function partFaces(env: AsmEnv, key: string, result: BuildResult | null | undefined): Promise<PartFaces> {
  const hit = env.faceLists?.get(key);
  if (hit) return hit;
  const total = result?.metrics?.faces ?? 0;
  const n = Math.min(total, FACE_LIMIT);
  const areas = result?.mesh ? faceAreas(result.mesh) : [];
  const boxes = result?.mesh ? faceBoxes(result.mesh) : [];
  const faces: PartFaces["faces"] = [];
  for (let start = 0; start < n; start += 25) {
    const idx = Array.from({ length: Math.min(25, n - start) }, (_, k) => start + k);
    const infos = await Promise.all(idx.map((i) => faceInfo(env, key, i)));
    const cones = await Promise.all(infos.map((f, k) => (f?.kind === "cylinder" && !f.cone && !f.turned && env.isCone ? env.isCone(key, idx[k]).catch((bug0) => quiet(bug0, "asm-agent.cones", false)) : Promise.resolve(false))));
    infos.forEach((f, k) => {
      if (f && f.kind !== "other") faces.push({ face: idx[k], info: { ...f, cone: f.cone || cones[k] || undefined }, area: areas[idx[k]], ...(boxes[idx[k]] ? { box: boxes[idx[k]] } : {}) });
    });
  }
  const out = { faces, truncated: total > n };
  if (out.truncated) env.onFacesTruncated?.(key, FACE_LIMIT);
  if (result?.metrics) env.faceLists?.set(key, out);
  return out;
}

/** Q-U08: válcové plochy (ne kužely) listového dílu `leafKey` v souřadnicích dílu – pro rozpoznání stupňovité díry (`holePlan`). */
export async function leafHoleCyls(doc: CadDoc, leafKey: string, env: AsmEnv): Promise<HoleCyl[]> {
  const l = flattenAssembly(doc).find((x) => x.key === leafKey);
  if (!l) return [];
  const built = await ensureBuilt(env, [l]);
  const pf = await partFaces(env, leafKey, built.get(leafKey));
  return pf.faces.filter((f) => f.info.kind === "cylinder" && !f.info.cone && !f.info.turned && f.info.radius && f.info.extent).map((f) => ({ face: f.face, radius: f.info.radius!, origin: f.info.origin, normal: f.info.normal, extent: f.info.extent! }));
}

/** Plochy komponenty nejvyšší úrovně (u podsestavy plochy všech jejích dílů) ve světových souřadnicích sestavy. */
export async function compFaces(doc: CadDoc, compId: string, env: AsmEnv): Promise<{ rows: CompFaceRow[]; truncated: boolean; failed: string[] }> {
  const leaves = flattenAssembly(doc).filter((l) => l.path[0] === compId);
  const built = await ensureBuilt(env, leaves);
  const rows: CompFaceRow[] = [];
  let truncated = false;
  const failed: string[] = [];
  const names = partNames(doc, leaves);
  for (const [i, l] of leaves.entries()) {
    const r = built.get(l.key);
    if (!r?.metrics) failed.push(pathNames(doc, l.path).join(" › "));
    const pf = await partFaces(env, l.key, r);
    truncated ||= pf.truncated;
    for (const f of pf.faces) {
      const row = faceRow(f.face, f.info, l.placement, f.area);
      if (row) rows.push({ ...row, leafId: leafId(l), ...names[i] });
    }
  }
  return { rows, truncated, failed };
}

/** hrana / vrchol dílu ve výběru GUI (oprava ztracené reference vazby – vlna 22, bod 20); popis v souřadnicích dílu jako otisk */
export type CompEntRow = { leafId: string; index: number; ent: "edge" | "vertex"; ref: string; text: string };
/**
 * Hrany / vrcholy listového dílu `leaf` (id listu = `MateRef.leaf ?? compId`) pro nový výběr ztracené reference hrany / vrcholu
 * v aplikaci (mate-repick.tsx) – stejné entity, jaké přijme text `sestava vazba N plocha a E3` (jen týž díl jako původní reference).
 */
export async function compEnts(doc: CadDoc, leaf: string, ent: "edge" | "vertex", env: AsmEnv): Promise<CompEntRow[]> {
  const l = flattenAssembly(doc).find((x) => leafId(x) === leaf);
  if (!l) return [];
  const built = await ensureBuilt(env, [l]);
  const tag = ent === "edge" ? "E" : "V";
  return (await entList(env, l.key, built.get(l.key), ent)).map((c) => ({ leafId: leaf, index: c.index, ent, ref: `${tag}${c.index + 1}`, text: `${tag}${c.index + 1} · ${lostPrintText({ ...entPrint(c.info), why: "none" })}` }));
}

/* ───────────────────────── reference vazeb po změně dílu (vlna 22, bod 20) ───────────────────────── */

type Side = "a" | "b" | "c" | "d";
/** Změna jednoho odkazu vazby (nebo dosedací plochy pružiny) při návratu upraveného dílu – cad/mate-remap.ts. */
export type RefChange = { mate?: string; spring?: string; side: Side; from: number; to?: number; ent?: MateRef["ent"]; how?: "exact" | "surface"; lost?: LostRef };
export type RemapReport = { renumbered: RefChange[]; lost: RefChange[]; restored: RefChange[] };

/** geometrie hrany / vrcholu dílu (souřadnice dílu) přes mezipaměť `env.geo` */
async function entInfo(env: AsmEnv, key: string, index: number, ent: "edge" | "vertex"): Promise<PartFace | null> {
  const k = entKey(key, { face: index, ent });
  const hit = env.geo.get(k);
  if (hit) return hit;
  const f = env.mateEnt ? await env.mateEnt(key, index, ent).catch((bug0) => quiet(bug0, "asm-agent.f.2", null)) : null;
  if (f) env.geo.set(k, f);
  return f;
}

/** hrany / vrcholy dílu po úpravě (jen když je potřebuje odkaz vazby) – nejvýš FACE_LIMIT, vrcholů nejvýš 2× hran */
async function entList(env: AsmEnv, key: string, res: BuildResult | null | undefined, ent: "edge" | "vertex"): Promise<EntCand[]> {
  const edges = res?.metrics?.edges ?? 0;
  const n = Math.min(ENT_FIRST_LIMIT, ent === "edge" ? edges : edges * 2);
  const out: EntCand[] = [];
  for (let start = 0; start < n; start += 25) {
    const idx = Array.from({ length: Math.min(25, n - start) }, (_, k) => start + k);
    const infos = await Promise.all(idx.map((i) => entInfo(env, key, i, ent)));
    infos.forEach((info, k) => info && out.push({ index: idx[k], info }));
  }
  return out;
}

/**
 * Prověří reference vazeb a dosedacích ploch pružin sestavy `next` do listových dílů, které se oproti `prev` změnily (jiný klíč
 * dílu = jiná historie, nebo list zmizel): každá se porovná podle geometrie (cad/mate-remap.ts) – skutečná shoda = přečíslováno,
 * jinak ztracená reference (`MateRef.lost` s otiskem, vazba mimo řešení). Dříve ztracená reference se obnoví jen při přesné shodě.
 * Společné pro text `sestava hotovo` a GUI „Zpět do sestavy“ (`finishContextEdit`); nic jiného v sestavě nemění.
 */
export async function remapAsmRefs(prev: CadDoc, next: CadDoc, env: AsmEnv): Promise<{ doc: CadDoc; report: RemapReport }> {
  const report: RemapReport = { renumbered: [], lost: [], restored: [] };
  const before = new Map(flattenAssembly(prev).map((l) => [leafId(l), l]));
  const after = new Map(flattenAssembly(next).map((l) => [leafId(l), l]));
  type Job = { ref: MateRef; set: (r: MateRef) => void; side: Side; mate?: string; spring?: string; was: FlatComponent; now?: FlatComponent };
  const jobs: Job[] = [];
  const consider = (ref: MateRef | undefined, set: (r: MateRef) => void, side: Side, owner: { mate?: string; spring?: string }) => {
    if (!ref || (ref.face < 0 && !ref.lost)) return; // −1 = doplní se podle poloměru (normálie) / vazba Ukotvit
    const id = ref.leaf ?? ref.compId;
    const was = before.get(id);
    const now = after.get(id);
    if (!was || (now && now.key === was.key)) return; // díl beze změny
    jobs.push({ ref, set, side, ...owner, was, now });
  };
  const mates: Mate[] = (next.mates ?? []).map((m) => ({ ...m }));
  for (const m of mates) for (const k of ["a", "b", "c", "d"] as const) consider(m[k], (r) => (m[k] = r), k, { mate: m.id });
  const comps: AsmComponent[] = (next.components ?? []).map((c) => (c.spring ? { ...c, spring: { ...c.spring } } : c));
  for (const c of comps) if (c.spring) for (const k of ["a", "b"] as const) consider(c.spring[k], (r) => (c.spring![k] = r), k, { spring: c.id });
  if (!jobs.length) return { doc: next, report };
  const need = new Map<string, FlatComponent>();
  for (const j of jobs) for (const l of [j.was, j.now]) if (l) need.set(l.key, l);
  const built = await ensureBuilt(env, [...need.values()]);
  const ents = new Map<string, Promise<EntCand[]>>();
  const entsOf = (key: string, ent: "edge" | "vertex") => {
    const k = `${key}|${ent}`;
    if (!ents.has(k)) ents.set(k, entList(env, key, built.get(key), ent));
    return ents.get(k)!;
  };
  for (const j of jobs) {
    const { ref } = j;
    const change: RefChange = { side: j.side, from: ref.face, ...(ref.ent ? { ent: ref.ent } : {}), ...(j.mate ? { mate: j.mate } : {}), ...(j.spring ? { spring: j.spring } : {}) };
    // otisk původní entity: uložený u dříve ztracené reference, jinak z dílu před úpravou
    let print: RefPrint | null = null;
    if (!ref.lost) {
      if (ref.ent) {
        const info = await entInfo(env, j.was.key, ref.face, ref.ent);
        print = info ? entPrint(info) : null;
      } else {
        const info = await faceInfo(env, j.was.key, ref.face);
        const row = info ? (await partFaces(env, j.was.key, built.get(j.was.key))).faces.find((f) => f.face === ref.face) : undefined;
        print = info ? facePrint(info, row?.area, row?.box) : null;
      }
    }
    if (!j.now) {
      const r = ref.lost ? ref : markLost(ref, print, "gone");
      j.set(r);
      report.lost.push({ ...change, lost: r.lost });
      continue;
    }
    const faces = ref.ent ? [] : (await partFaces(env, j.now.key, built.get(j.now.key))).faces;
    const list = ref.ent ? await entsOf(j.now.key, ref.ent) : null;
    const m = ref.lost ? matchLost(ref.lost, faces, list, ref.face, ref.ent) : !print ? null : ref.ent ? matchEnt(print, list!, ref.face) : matchFace(print, faces, ref.face);
    if (m && m.state !== "lost") {
      j.set(withFace(ref, m.face));
      if (ref.lost) report.restored.push({ ...change, to: m.face, how: m.how });
      else if (m.state === "renumbered") report.renumbered.push({ ...change, to: m.face, how: m.how });
      continue;
    }
    if (ref.lost) {
      report.lost.push({ ...change, lost: ref.lost }); // zůstává ztracená
      continue;
    }
    const r = markLost(ref, print, m?.state === "lost" ? m.why : "unknown");
    j.set(r);
    report.lost.push({ ...change, lost: r.lost });
  }
  return { doc: { ...next, mates: next.mates ? mates : next.mates, components: comps }, report };
}

/** Výsledek návratu dílu / podsestavy upravené v kontextu do sestavy (text `sestava hotovo`, GUI „Zpět do sestavy“). */
export type ContextEditResult = {
  doc: CadDoc;
  status: Record<string, MateStatus>;
  moved: string[];
  /** komponent, které změnu převzaly */
  count: number;
  result: BuildResult | null;
  report: RemapReport;
  failures: { doc: string; name: string; error: string }[];
};

/** barva převzatá při vložení (= barva dílu před úpravou) se řídí novou barvou dílu; barva zvolená na kusu v sestavě zůstává */
function followColor(c: AsmComponent, d: CadDoc): Pick<AsmComponent, "color"> {
  if (c.source.kind !== "part" || !c.color || c.color.toLowerCase() !== (c.source.doc.color ?? DEFAULT_COLOR).toLowerCase()) return {};
  return { color: (d.color ?? DEFAULT_COLOR).toLowerCase() };
}

/**
 * Vrátí upravený díl `d` do sestavy `top.asm` (všechny komponenty se stejným zdrojem `top.key`), prověří reference vazeb
 * podle geometrie (`remapAsmRefs`) a vyřeší vazby – ztracená reference komponentou nepohne. Jedna funkce pro text i GUI.
 */
export async function finishContextEdit(top: { asm: CadDoc; key: string }, d: CadDoc, env: AsmEnv): Promise<ContextEditResult> {
  const sub = d.kind === "assembly";
  const src: ComponentSource = sub ? { kind: "asm", doc: embedded(d, "assembly", jobOf(top.asm)?.id) } : { kind: "part", doc: embedded(d, "part") };
  let count = 0;
  const comps = (top.asm.components ?? []).map((c) => {
    if (c.source.kind === "file" || sourceKey(c.source) !== top.key) return c;
    count++;
    // U113 (vlna 24): instance s výchozím názvem (= název zdroje před úpravou, např. „Nový díl“) převezme nový název dílu;
    // instanci, kterou uživatel přejmenoval, název zůstane
    const rename = !!d.name?.trim() && c.name === c.source.doc.name && d.name !== c.source.doc.name;
    return { ...c, source: src, ...(rename ? { name: d.name } : {}), ...followColor(c, d) };
  });
  // upravený díl: stavba (objem, chyby prvků); reference vazeb podle geometrie (úprava mohla plochy přečíslovat nebo odstranit)
  const newKey = sourceKey(src);
  const result = (await env.parts([{ key: newKey, source: src }]))[0]?.result ?? null;
  const { doc: next, report } = await remapAsmRefs(top.asm, { ...top.asm, components: comps }, env);
  const s = await solveAsm(next, env);
  const failures = (result?.status ?? []).filter((x) => x.ok === false).map((f) => ({ doc: d.name, name: d.features.find((x) => x.id === f.id)?.name ?? f.id, error: f.error ?? "?" }));
  return { doc: s.doc, status: s.status, moved: s.moved, count, result, report, failures };
}

/**
 * Text návratu do sestavy (protokol `sestava hotovo` i hláška GUI): souhrn s ✓ jen když jsou všechny vazby splněné, žádná reference
 * se neztratila a díl se postavil celý – jinak „→“ (přijato, stav níže); záznamy s kódem `mate.lost` (✗) / `mate.renumbered` /
 * `mate.restored` (ℹ) za každou dotčenou vazbu. Pružiny se ztracenou dosedací plochou: ✗ `mate.lost` s názvem pružiny.
 */
export function contextEditLines(r: ContextEditResult, d: CadDoc, asmName: string): { log: string[]; codes: { code: string; args?: unknown[]; text?: string }[] } {
  const doc = r.doc;
  const mates = doc.mates ?? [];
  const okN = mates.filter((m) => r.status[m.id] === "ok").length;
  const problem = mates.some((m) => mateLost(m) || r.status[m.id] === "conflict" || r.status[m.id] === "missing");
  // ztracené reference v sestavě (i dřívější, které úprava neobnovila) – strany vazeb i dosedací plochy pružin
  const lostN = lostRefCount(doc);
  const clean = !problem && !lostN && !r.failures.length;
  const vol = r.result?.metrics ? tr(" · objem dílu {0} cm³", fmt(r.result.metrics.volume / 1000, 2)) : "";
  const mv = mates.length ? tr(" · vazby {0}", `${okN}/${mates.length} ok`) : "";
  const log = [
    clean
      ? tr("✓ „{0}“ vrácen do sestavy „{1}“ (změnu převzalo komponent: {2}){3}{4}", d.name, asmName, r.count, vol, mv)
      : tr("→ „{0}“ vrácen do sestavy „{1}“ (změnu převzalo komponent: {2}){3}{4}{5} – stav vazeb níže", d.name, asmName, r.count, vol, mv, lostN ? tr(" · ztracené reference: {0}", lostN) : ""),
  ];
  if (mates.some((m) => r.status[m.id] === "conflict")) log.push(tr("⚠ v sestavě je konflikt vazeb – sestava vazby"));
  if (r.moved.length) log.push(tr("  vazby pohnuly: {0}", movedText(doc, r.moved)));
  return { log, codes: remapCodes(doc, r.report) };
}

/** ztracené reference sestavy: strany vazeb + dosedací plochy pružin (dokument, ne jen poslední úprava) */
export function lostRefCount(doc: CadDoc): number {
  return (doc.mates ?? []).filter(mateLost).reduce((n, m) => n + lostSides(m).length, 0) + lostSpringComps(doc).reduce((n, c) => n + springLostSides(c.spring).length, 0);
}

/**
 * Záznamy s kódem po prověření referencí (`remapAsmRefs`) – jedna funkce pro `sestava hotovo` / GUI „Zpět do sestavy“ i
 * `sestava obnovit` / GUI „Obnovit z dílu“: ✗ `mate.lost` za každou vazbu i pružinu se ztracenou referencí (i dřívější),
 * ℹ `mate.renumbered` / `mate.restored` za změny této úpravy.
 */
export function remapCodes(doc: CadDoc, report: RemapReport): { code: string; args?: unknown[]; text?: string }[] {
  const mates = doc.mates ?? [];
  const codes: { code: string; args?: unknown[]; text?: string }[] = [];
  const no = (id?: string) => mates.findIndex((m) => m.id === id) + 1;
  for (const m of mates.filter(mateLost)) codes.push({ code: "mate.lost", args: mateLostArgs(doc, m) });
  // dosedací plocha pružiny: délka pružiny se z ní nepočítá (geometrie ztracené reference se nenačítá); oprava = nové dosedací plochy
  for (const c of lostSpringComps(doc)) codes.push({ code: "mate.lost", text: tr("{0}; délka pružiny se z ní nepočítá", springLostDetail(doc, c)) });
  const ent = (c: RefChange, f: number) => refEntText({ compId: "", face: f, ...(c.ent ? { ent: c.ent } : {}) });
  for (const c of report.renumbered) codes.push({ code: "mate.renumbered", args: [c.mate ? no(c.mate) : tr("pružina „{0}“", doc.components?.find((x) => x.id === c.spring)?.name ?? "?"), `${c.side.toUpperCase()} ${ent(c, c.from)} → ${ent(c, c.to!)}`, c.how === "exact" ? tr("táž plocha, nové číslo") : tr("táž rovina / osa, plocha změnila velikost")] });
  for (const c of report.restored) codes.push({ code: "mate.restored", args: [c.mate ? no(c.mate) : tr("pružina „{0}“", doc.components?.find((x) => x.id === c.spring)?.name ?? "?"), `${c.side.toUpperCase()} ${ent(c, c.from)}`, ent(c, c.to!)] });
  return codes;
}

/** Geometrie ploch vazeb v souřadnicích komponenty nejvyšší úrovně (nezávislá na jejím umístění) – jako `geoProvider` v aplikaci. */
export function geoProvider(doc: CadDoc, env: AsmEnv): GeoProvider {
  const leaves = new Map(flattenAssembly(doc).map((l) => [leafId(l), l]));
  return (ref) => {
    const l = leaves.get(ref.leaf ?? ref.compId);
    if (!l || ref.face < 0 || ref.lost) return null; // ztracená reference: žádná geometrie – nikdy jiná plocha se starým číslem
    const top = doc.components?.find((c) => c.id === ref.compId);
    if (!top) return null;
    return refGeo(env.geo.get(entKey(l.key, ref)), composePlacement(invertPlacement(top.placement), l.placement));
  };
}

/**
 * Přepočet vazeb (jako „Přepočítat vazby“): doplní geometrii ploch (a indexy válcových ploch normálií podle poloměru),
 * vyřeší vazby a vrátí sestavu s novými polohami pohnutých komponent. `anchorId` = komponenta, kterou uživatel právě přesunul.
 * Řešič je společný s aplikací (cad/mates-static.ts `solveStatic`): při konfliktu se kompromis NEZAPÍŠE (`conflict` – vazby, odchylky,
 * nejbližší dosažitelná hodnota upravené vazby `o.focus`); `o.equilibrium` (úpravy, ne zjišťování stavu) = díly volné v mezi do
 * rovnováhy pružin a preferovaných stran mezí (`eqMoved`).
 */
export async function solveAsm(doc: CadDoc, env: AsmEnv, anchorId?: string | null, o: { equilibrium?: boolean; focus?: string } = {}): Promise<{ doc: CadDoc; status: Record<string, MateStatus>; moved: string[]; conflict?: StaticConflict; eqMoved?: string[] }> {
  if (doc.kind !== "assembly") return { doc, status: {}, moved: [] };
  // bez vazeb: jen délky pružin podle aktuálních poloh (přesun dosedací komponenty)
  if (!doc.mates?.length) return { doc: await refreshSprings(doc, env), status: {}, moved: [] };
  const flat = flattenAssembly(doc);
  const byLeaf = new Map(flat.map((l) => [leafId(l), l]));
  const used = new Map<string, FlatComponent>();
  for (const m of doc.mates) for (const r of [m.a, m.b, m.c, m.d]) {
    const l = r && byLeaf.get(r.leaf ?? r.compId);
    if (l) used.set(leafId(l), l);
  }
  await ensureBuilt(env, [...used.values()]);
  // plochy, hrany, vrcholy, sítě vaček a indexy válcových ploch normálií (cad/mate-geo.ts – stejně jako v aplikaci)
  const mates = await ensureMateRefs(doc.mates, (ref) => byLeaf.get(ref.leaf ?? ref.compId)?.key ?? null, env.geo, { face: env.mateFace, ent: env.mateEnt, cylFace: env.cylFace });
  let withMates = { ...doc, mates };
  // rovnováha pružin potřebuje i geometrii dosedacích ploch
  if (o.equilibrium && springSeatMates(withMates).length) await ensureSeatGeoOf(withMates, env);
  const r = solveStatic(withMates, geoProvider(withMates, env), anchorId, { equilibrium: o.equilibrium, ...(o.focus ? { focus: o.focus } : {}) });
  if (r.mates) withMates = { ...withMates, mates: r.mates }; // zachycený výchozí stav pokročilých vazeb
  const byId = new Map(r.components.map((c) => [c.id, c.placement]));
  const solved = { ...withMates, components: (doc.components ?? []).map((c) => (r.moved.includes(c.id) && byId.has(c.id) ? { ...c, placement: byId.get(c.id)! } : c)) };
  // pružiny: délka podle nových poloh dosedacích ploch (cad/asm-spring-agent.ts)
  return { doc: await refreshSprings(solved, env), status: r.status, moved: r.moved, ...(r.conflict ? { conflict: r.conflict } : {}), ...(r.eqMoved.length ? { eqMoved: r.eqMoved } : {}) };
}

/** geometrie dosedacích ploch pružin (pomocné „vazby“, do dokumentu se nevrací) – rovnováha pružin ve statickém přepočtu */
async function ensureSeatGeoOf(doc: CadDoc, env: AsmEnv): Promise<void> {
  const seats = springSeatMates(doc);
  const flat = flattenAssembly(doc);
  const byLeaf = new Map(flat.map((l) => [leafId(l), l]));
  const used = new Map<string, FlatComponent>();
  for (const m of seats) for (const r of [m.a, m.b]) {
    const l = byLeaf.get(r.leaf ?? r.compId);
    if (l) used.set(leafId(l), l);
  }
  await ensureBuilt(env, [...used.values()]);
  await ensureMateRefs(seats, (ref) => byLeaf.get(ref.leaf ?? ref.compId)?.key ?? null, env.geo, { face: env.mateFace, ent: env.mateEnt, cylFace: env.cylFace });
}

/**
 * Řádky protokolu statického přepočtu: konflikt (vazby, odchylky, nejbližší dosažitelná hodnota – polohy beze změny, žádný
 * kompromis) a díly, které posunula rovnováha pružin / preference.
 */
export function solveNotes(doc: CadDoc, s: { conflict?: StaticConflict; eqMoved?: string[] }): string[] {
  const out: string[] = [];
  if (s.eqMoved?.length) out.push(tr("  rovnováha pružin a preferovaných stran mezí posunula: {0}", movedText(doc, s.eqMoved)));
  return out;
}
/** záznam s kódem ⚠ mate.conflict (polohy beze změny) – AsmResult.codes */
export const conflictCode = (c: StaticConflict) => ({ code: "mate.conflict", args: [conflictText(c)], text: tr("vazby nelze splnit spolu – polohy komponent zůstaly beze změny (žádný kompromis); {0}", conflictText(c)) });

/** záznamy po změně vazby: konflikt a změna délky pružin (KT28-07) */
export const codesOf = (s: { conflict?: StaticConflict }, more: NonNullable<AsmResult["codes"]>): Pick<AsmResult, "codes"> => {
  const codes = [...(s.conflict ? [conflictCode(s.conflict)] : []), ...more];
  return codes.length ? { codes } : {};
};

/* ───────────────────────── provedení ───────────────────────── */

export const STATUS_WORD = (s?: MateStatus) => (s === "ok" ? "ok" : s === "conflict" ? tr("konflikt") : s === "missing" ? tr("chybí plocha") : s === "suppressed" ? tr("potlačeno") : s === "lost" ? tr("ztracená reference") : "?");

/**
 * `sestava vazba N plocha [a|b] <plocha>`: nová plocha strany vazby (oprava ztracené reference – vlna 22, bod 20). Bez strany =
 * ztracená strana. Plocha se vybírá jako u nové vazby (F-číslo, pravidlo, válcová Ø…); hrana / vrchol číslem E3 / V2.
 */
async function repickMateRef(d: CadDoc, m: Mate, no: number, face: NonNullable<Extract<AsmCmd, { k: "mateEdit" }>["face"]>, env: AsmEnv, what: string[]): Promise<CadDoc> {
  const side = face.side ?? lostSides(m)[0];
  if (!side) throw new Error(tr("vazba {0}: žádná ztracená reference – zadejte stranu: sestava vazba {0} plocha a|b <plocha>", no));
  const old = m[side];
  if (!old || m.type === "fixed") throw new Error(tr("vazba {0} nemá stranu {1}", no, side.toUpperCase()));
  const comp = d.components?.find((c) => c.id === old.compId);
  if (!comp) throw new Error(tr("vazba {0}: komponenta strany {1} v sestavě není", no, side.toUpperCase()));
  let ref: MateRef;
  if (face.spec.ent || old.ent) {
    if (face.spec.index === undefined || face.spec.ent !== old.ent) throw new Error(tr("vazba {0}: strana {1} je {2} – zadejte ji číslem {3}", no, side.toUpperCase(), old.ent === "vertex" ? tr("vrchol") : old.ent === "edge" ? tr("hrana") : tr("plocha"), old.ent === "vertex" ? "V3" : old.ent === "edge" ? "E3" : "F3"));
    const leaf = flattenAssembly(d).find((l) => leafId(l) === (old.leaf ?? old.compId));
    const info = leaf ? await entInfo(env, leaf.key, face.spec.index, old.ent!) : null;
    if (!info) throw new Error(tr("vazba {0}: komponenta „{1}“ nemá {2}", no, comp.name, face.spec.raw));
    ref = { compId: old.compId, ...(old.leaf ? { leaf: old.leaf } : {}), face: face.spec.index, ent: old.ent };
  } else {
    const k = old.lost?.kind;
    const need = k === "cylinder" || k === "cone" || k === "turned" || (!k && m.type === "concentric") ? "cylinder" : k === "plane" || (!k && !isKinMate(m.type)) ? "plane" : null;
    const rows = (await compFaces(d, comp.id, env)).rows;
    const pick = pickFace(face.spec, rows, need, comp.name, `${side.toUpperCase()}: `);
    ref = { compId: comp.id, ...(pick.row.leafId !== comp.id ? { leaf: pick.row.leafId } : {}), face: pick.row.face };
  }
  what.push(tr("plocha {0} → {1}", `${side.toUpperCase()} ${refEntText(old)}`, refEntText(ref)));
  return { ...d, mates: (d.mates ?? []).map((x) => (x.id === m.id ? { ...x, [side]: ref } : x)) };
}
const posText = (c: AsmComponent) => `${tr("poloha {0}", pt(c.placement.position))}${c.placement.rotation.some((x) => Math.abs(x) > 1e-9) ? ` · ${tr("natočení {0}", pt(c.placement.rotation))}` : ""}`;
/** „„Čep“ poloha […] · „Deska“ …“ pro pohnuté komponenty */
export const movedText = (doc: CadDoc, ids: string[]) =>
  ids
    .map((id) => doc.components?.find((c) => c.id === id))
    .filter((c): c is AsmComponent => !!c)
    .map((c) => `„${c.name}“ ${posText(c)}`)
    .join(" · ");
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
/**
 * Vazby nesplněné v polohách DOKUMENTU (před přepočtem) s odchylkou v jednotkách vazby (VAZ-universal / REG4-1-1, vlna 24,
 * kolo 6): ⚠ „polohy neodpovídají“ jmenuje, co v uloženém stavu neplatí – např. vstup Kardanu ručně pootočený proti pevnému
 * výstupu (dokument uložený ve stavu konfliktu). `solved.mates` nesou zachycenou fázi pokročilých vazeb.
 */
function storedDevs(d: CadDoc, solved: CadDoc, env: AsmEnv): string[] {
  const ctx = kinCtx(new Map((d.components ?? []).map((c) => [c.id, poseOf(c.placement)] as const)), memoGeo(geoProvider(solved, env)));
  const nm = (id: string) => d.components?.find((c) => c.id === id)?.name ?? id;
  return (solved.mates ?? []).flatMap((m) => {
    if (m.type === "fixed" || m.suppressed || mateLost(m)) return [];
    const dv = mateDev(m, ctx, mateName(m, nm));
    return devOk(dv) ? [] : [devText(dv)];
  });
}
/** výpis vazeb nad dokumentem, jehož polohy vazbám neodpovídají: stav platí až pro polohy po přepočtu (žádné tiché „ok“) */
/** Q26-11: o kolik by přepočet komponentu posunul / pootočil – „„Čep“ o 12,5 mm · 3,2°“ (největší změna úhlu Eulerových složek) */
const shiftOf = (d: CadDoc, solved: CadDoc, id: string) => {
  const a = d.components?.find((c) => c.id === id);
  const b = solved.components?.find((c) => c.id === id);
  if (!a || !b) return null;
  const dp = Math.hypot(...b.placement.position.map((v, i) => v - a.placement.position[i]));
  const dr = Math.max(...b.placement.rotation.map((v, i) => Math.abs(((v - a.placement.rotation[i] + 540) % 360) - 180)));
  return { b, dp, dr };
};
/** komponenty, které by přepočet opravdu posunul; pod 0,0005 mm / 0,0005° jde o zaokrouhlení (dřív ⚠ „posun o 0 mm“ – UK27) */
const reallyMoved = (d: CadDoc, solved: CadDoc, ids: string[]) =>
  ids.filter((id) => {
    const x = shiftOf(d, solved, id);
    return !x || x.dp > 5e-4 || x.dr > 5e-4;
  });
const shiftText = (d: CadDoc, solved: CadDoc, ids: string[]): string =>
  ids
    .map((id) => {
      const x = shiftOf(d, solved, id);
      if (!x) return null;
      const { b, dp, dr } = x;
      const parts = [...(dp > 5e-4 || !(dr > 5e-4) ? [`${fmt(dp, 3)} mm`] : []), ...(dr > 5e-4 ? [`${fmt(dr, 3)}°`] : [])];
      return tr("„{0}“ o {1}", b.name, parts.join(" · "));
    })
    .filter((x): x is string => !!x)
    .join("; ");
const unsolvedNote = (d: CadDoc, solved: CadDoc, moved: string[], env: AsmEnv) => {
  const devs = storedDevs(d, solved, env);
  return `${tr("⚠ polohy v dokumentu vazbám neodpovídají – uvedený stav vazeb platí až po přepočtu, který by posunul: {0}", movedText(solved, moved))} – ${tr("velikost posunu: {0}", shiftText(d, solved, moved))} – ${tr("přepočet: sestava vazby přepočítat")}${devs.length ? ` · ${tr("v uložených polohách nesplněno: {0}", devs.join("; "))}` : ""}`;
};
/** Q26-11: kódy řádků ⚠ výpisu vazeb / komponent (nepřepočtená sestava, vazba v konfliktu) pro `AsmResult.lineCodes` */
const listLineCodes = (unsolved: string | null, conflicts: string[]): Record<string, string> => ({ ...(unsolved ? { [unsolved]: "asm.unsolved" } : {}), ...Object.fromEntries(conflicts.map((c) => [c, "mate.in-conflict"])) });
/**
 * RPL-VAZ-slot (vlna 24, kolo 6): vazba v konfliktu ve výpisu (`sestava`, `sestava vazby`) – ⚠ s důvodem. Vadné reference
 * (tatáž plocha na obou koncích drážky / stěnách šířky, nerovnoběžné stěny, kolmé osy Kardanu) = stejná hláška jako při
 * vytvoření (`kinRefIssue`, myš i text vazbu odmítnou); jinak odchylka v polohách dokumentu. Načtený starší model s takovou
 * vazbou tak nikdy neprojde mlčky jako OK.
 */
function conflictNotes(d: CadDoc, solved: CadDoc, status: Record<string, MateStatus>, env: AsmEnv): string[] {
  return conflictWhys(d, solved, status, env).map((x) => tr("⚠ vazba {0} {1} v konfliktu: {2} – sestava vazba {0} potlačit | smazat", x.no, x.mate, x.why));
}
/** vazba v konfliktu s důvodem: číslo (1…), text vazby, důvod – jedna funkce pro výpis, `stav`, `kontrola sestava` i načtení */
export type MateConflictWhy = { no: number; mate: string; why: string };
function conflictWhys(d: CadDoc, solved: CadDoc, status: Record<string, MateStatus>, env: AsmEnv): MateConflictWhy[] {
  const mates = solved.mates ?? [];
  const geo = memoGeo(geoProvider(solved, env));
  const nm = (id: string) => d.components?.find((c) => c.id === id)?.name ?? id;
  const ctx = kinCtx(new Map((d.components ?? []).map((c) => [c.id, poseOf(c.placement)] as const)), geo);
  const out: MateConflictWhy[] = [];
  mates.forEach((m, i) => {
    if (status[m.id] !== "conflict") return;
    const place = (r?: MateRef) => d.components?.find((c) => c.id === r?.compId)?.placement;
    const bad = isKinMate(m.type)
      ? kinRefIssue(m.type, m, (k) => {
          const g = m[k] ? geo(m[k]!) : null;
          const pl = place(m[k]);
          return g && pl ? worldOf(poseOf(pl), g) : g;
        })
      : null;
    const why = bad ?? devText(mateDev(m, ctx, mateName(m, nm)));
    out.push({ no: i + 1, mate: mateText(d, m), why });
  });
  return out;
}
/**
 * VER6-SLOT-NACTENI (vlna 24, kolo 10): vazby v konfliktu s důvodem pro `stav`, `kontrola sestava` a načtený dokument
 * (otevřít / --open / JSON řádek dokumentu / relace) – stejná funkce jako výpis `sestava vazby` (conflictWhys), takže uložená
 * Drážka F9+F9 (tatáž plocha) nikdy neprojde jako OK bez důvodu. `status` = stav vazeb dokumentu (ensureMateStatus); bez
 * vazby v konfliktu se nic nepočítá.
 */
export async function storedMateConflicts(d: CadDoc, env: AsmEnv, status?: Record<string, MateStatus>): Promise<MateConflictWhy[]> {
  if (d.kind !== "assembly" || !(d.mates ?? []).length) return [];
  if (status && !(d.mates ?? []).some((m) => status[m.id] === "conflict")) return [];
  const s = await solveAsm(d, env);
  return conflictWhys(d, s.doc, s.status, env);
}

/** Provede příkaz sestavy nad dokumentem `d` (kopie – nemění se); vrátí nový dokument, protokol a stav vazeb. */
export async function applyAsmCmd(d: CadDoc, cmd0: AsmCmd, env: AsmEnv): Promise<AsmResult> {
  const cmd = cmd0.k === "mate" ? innerMate(cmd0) : cmd0;
  const log: string[] = [];
  const done = (doc: CadDoc, changed: boolean, extra: Partial<AsmResult> = {}): AsmResult => {
    // Q26-11: souhrnný ⚠ „v sestavě je konflikt vazeb“ nese kód mate.conflict (dřív msg.warn bez kódu)
    const conflictLine = tr("⚠ v sestavě je konflikt vazeb – sestava vazby");
    const lineCodes = { ...(log.includes(conflictLine) ? { [conflictLine]: "mate.conflict" } : {}), ...extra.lineCodes };
    return { doc, log, changed, ...extra, ...(Object.keys(lineCodes).length ? { lineCodes } : {}) };
  };
  const asmOnly = () => {
    if (d.kind !== "assembly") throw new Error(tr("otevřený dokument „{0}“ není sestava – nejdřív „nová sestava“, „záložka \"…\"“ nebo „sestava hotovo“ (při úpravě dílu v kontextu)", d.name));
  };
  // zjišťování stavu (výpis vazeb / komponent): jen vazby; úpravy: navíc rovnováha pružin a preferencí (deterministický dokument,
  // vlna 22, bod 2) a u upravené vazby nejbližší dosažitelná hodnota při konfliktu (bod 8)
  const resolve = (doc: CadDoc, anchorId?: string | null) => solveAsm(doc, env, anchorId);
  const resolveEdit = (doc: CadDoc, anchorId?: string | null, focus?: string) => solveAsm(doc, env, anchorId, { equilibrium: true, ...(focus ? { focus } : {}) });
  switch (cmd.k) {
    case "list": {
      asmOnly();
      const s = d.mates?.length ? await resolve(d) : null;
      // KT28-18: články řetězu a řemenu jedním řádkem (sestava řetěz), ne po stovkách
      const links = chainLinks(d);
      log.push(...componentLines(d, s?.status).filter((_, i) => !i || !links.has(d.components?.[i - 1]?.id ?? "")));
      if (links.size) log.push(...chainLines(d).map((l) => ` ${l}`));
      const mv = s ? reallyMoved(d, s.doc, s.moved) : [];
      const un = s && mv.length ? unsolvedNote(d, s.doc, mv, env) : null;
      const cn = s ? conflictNotes(d, s.doc, s.status, env) : [];
      log.push(...(un ? [un] : []), ...cn);
      return done(d, false, s ? { mateStatus: s.status, ...(s.moved.length ? { mateDoc: s.doc } : {}), lineCodes: listLineCodes(un, cn) } : {});
    }
    case "faces": {
      asmOnly();
      const c = findComp(d, cmd.comp);
      const f = await compFaces(d, c.id, env);
      const rows = sortFaceRows(f.rows.filter((r) => !cmd.kind || r.kind === cmd.kind));
      const planes = f.rows.filter((r) => r.kind === "plane").length;
      log.push(tr("Plochy komponenty „{0}“ (souřadnice sestavy, {1}) – rovinné: {2}, válcové/kuželové: {3}{4}", c.name, posText(c), planes, f.rows.length - planes, cmd.kind ? tr(" – vypsány {0}", cmd.kind === "plane" ? tr("rovinné") : tr("válcové")) : ""));
      const MAX = 200;
      for (const r of rows.slice(0, MAX)) log.push(` ${faceLine(r)}`);
      if (rows.length > MAX) log.push(tr(" … dalších {0} – upřesněte: sestava plochy \"{1}\" rovinné|válcové", rows.length - MAX, c.name));
      if (f.truncated) log.push(tr(" (načteno prvních {0} ploch dílu)", FACE_LIMIT));
      if (f.failed.length) log.push(tr("⚠ díl se nepostavil (bez ploch): {0}", f.failed.join(", ")));
      if (!rows.length) log.push(tr(" (žádná plocha, kterou by vazby uměly použít)"));
      return done(d, false);
    }
    case "mate": {
      asmOnly();
      if (cmd.kind !== "center" && isKinMate(cmd.kind)) return applyKinMate(d, cmd, env);
      const A = findComp(d, cmd.a);
      if (cmd.kind === "fixed") {
        if (hasFixedMate(d, A.id)) {
          log.push(tr("✓ „{0}“ už má vazbu Ukotvit – beze změny", A.name));
          return done(d, false);
        }
        const s = await resolveEdit(toggleFixedMate(d, A.id, uid()));
        log.push(tr("✓ vazba Ukotvit „{0}“ – komponenta je ukotvená, ostatní vazby hýbou druhou komponentou", A.name));
        const mv = moveNotes(d, s.doc, env, s.eqMoved);
        log.push(...mv.lines, ...solveNotes(s.doc, s));
        return done(s.doc, true, { mateStatus: s.status, ...codesOf(s, mv.codes) });
      }
      const B = findComp(d, cmd.b!);
      if (A.id === B.id) throw new Error(tr("vazba potřebuje dvě různé komponenty – „{0}“ je A i B", A.name));
      const need = cmd.kind === "concentric" ? "cylinder" : "plane";
      const fa = pickFace(cmd.faceA, (await compFaces(d, A.id, env)).rows, need, A.name, "A: ");
      const fb = pickFace(cmd.faceB, (await compFaces(d, B.id, env)).rows, need, B.name, "B: ");
      const ref = (c: AsmComponent, r: CompFaceRow): MateRef => ({ compId: c.id, ...(r.leafId !== c.id ? { leaf: r.leafId } : {}), face: r.face });
      const a = ref(A, fa.row);
      const b = ref(B, fb.row);
      const mode: MateMode = cmd.kind as MateMode;
      let value: number | undefined;
      let flip = cmd.flip;
      if (mateNeedsValue(mode)) {
        // bez hodnoty = naměřená (komponenty zůstanou, kde jsou), jako předvyplněné pole v panelu; orientace podle naměření
        const meas = measureMateIn(d, geoProvider(d, env), mode, a, b);
        value = cmd.value ?? meas.value ?? 0;
        flip = !!meas.flip !== cmd.flip;
      }
      const m = mateFromPending({ mode, compId: A.id, a, b, value, flip }, uid())!;
      if (cmd.name) m.name = cmd.name;
      const s = await resolveEdit({ ...d, mates: [...(d.mates ?? []), m] }, null, m.id);
      const st = s.status[m.id];
      const picks = [fa.note, fb.note].filter(Boolean);
      log.push(
        tr("{0} vazba {1}: {2}{3} · {4}", st === "ok" ? "✓" : "⚠", mateText(s.doc, s.doc.mates!.find((x) => x.id === m.id)!), STATUS_WORD(st), picks.length ? tr(" (vybrána {0})", picks.join("; ")) : "", s.moved.length ? movedText(s.doc, s.moved) : tr("poloha beze změny")),
      );
      if (st === "conflict") log.push(tr("⚠ vazbu nelze splnit spolu s ostatními – sestava vazby (výpis), sestava vazba {0} potlačit|smazat|obráceně", s.doc.mates!.length));
      if (st === "missing") log.push(tr("⚠ plochu vazby se nepodařilo načíst z jádra – sestava vazby po dostavění dílů vazbu přepočítá"));
      const mv = moveNotes(d, s.doc, env, s.eqMoved);
      log.push(...mv.lines, ...solveNotes(s.doc, s));
      return done(s.doc, true, { mateStatus: s.status, ...codesOf(s, mv.codes) });
    }
    case "chain":
      asmOnly();
      // KT28-18: řetěz / řemen po dráze (w28pohyb/chain-cmd.ts); po založení se vyřeší vazby (zachytí se nový převod kol)
      return applyChain(d, cmd, { findComp, findMate, faces: async (x, id) => (await compFaces(x, id, env)).rows, solve: async (x) => (x.mates?.length ? (await resolve(x)).doc : x) });
    case "gearSense": {
      asmOnly();
      const list = await gearSenses(d, env);
      log.push(...senseLines(list));
      return done(d, false, { kv: senseKv(list), ...codesOf({}, senseCodes(list)) });
    }
    case "freedom": {
      asmOnly();
      if (!d.components?.length) throw new Error(tr("sestava nemá žádné komponenty – stupně volnosti není z čeho určit"));
      const f = await assemblyFreedom(d, env);
      log.push(...freedomLines(f));
      return done(d, false, { kv: freedomKv(f) });
    }
    case "mates": {
      asmOnly();
      if (cmd.resolve) {
        // = tlačítko Přepočítat vazby (cad-app.tsx resolveMates – týž solveStatic s rovnováhou): polohy podle vazeb se zapíší
        // do dokumentu; konflikt = polohy beze změny (kompromis se nezapisuje). Výpis vazeb pak už nehlásí „polohy neodpovídají“.
        if (!d.mates?.length) throw new Error(tr("sestava nemá žádné vazby – není co přepočítat (sestava vazba …)"));
        const s = await resolveEdit(d);
        log.push(s.conflict ? tr("⚠ vazby přepočítány: nelze je splnit spolu – polohy komponent beze změny") : tr("✓ vazby přepočítány: {0}", s.moved.length ? movedText(s.doc, s.moved) : tr("polohy už vazbám odpovídaly – beze změny")));
        const mv = moveNotes(d, s.doc, env, s.eqMoved);
        log.push(...mv.lines, ...solveNotes(s.doc, s));
        log.push(...mateLines(s.doc, s.status));
        return done(s.doc, s.moved.length > 0, { mateStatus: s.status, ...codesOf(s, mv.codes) });
      }
      const s = d.mates?.length ? await resolve(d) : null;
      log.push(...mateLines(d, s?.status));
      const mv = s ? reallyMoved(d, s.doc, s.moved) : [];
      const un = s && mv.length ? unsolvedNote(d, s.doc, mv, env) : null;
      const cn = s ? conflictNotes(d, s.doc, s.status, env) : [];
      log.push(...(un ? [un] : []), ...cn);
      return done(d, false, s ? { mateStatus: s.status, ...(s.moved.length ? { mateDoc: s.doc } : {}), lineCodes: listLineCodes(un, cn) } : {});
    }
    case "mateEdit": {
      asmOnly();
      const m = findMate(d, cmd.ref);
      const no = (d.mates ?? []).indexOf(m) + 1;
      let next: CadDoc;
      const what: string[] = [];
      if (cmd.del) {
        next = removeMate(d, m.id);
        what.push(tr("smazána"));
      } else {
        const patch: Partial<Pick<Mate, "value" | "flip" | "suppressed" | "name" | "min" | "max">> = {};
        if (cmd.value !== undefined) {
          if (!mateNeedsValue(m.type) && !kinHasValue(m.type) && m.type !== "slot") throw new Error(tr("vazba {0} ({1}) nemá hodnotu – hodnotu má Vzdálenost, Úhel, Ozubení (poměr), Šroub (stoupání), Hřeben (mm/ot) a Drážka (poloha)", no, tr(MATE_LABEL[m.type])));
          const badV = kinValueIssue(m.type, cmd.value); // B98 / B99: stejné pravidlo jako vytvoření a panel
          if (badV) throw new Error(badV);
          patch.value = cmd.value;
          what.push(tr("hodnota {0}", `${fmt(cmd.value, 4)}${m.type === "angle" ? "°" : m.type === "gear" ? "" : " mm"}`));
        }
        for (const k of ["min", "max"] as const)
          if (cmd[k] !== undefined) {
            if (!kinHasLimits(m.type)) throw new Error(tr("vazba {0} ({1}) nemá meze – meze má Mez vzdálenosti a Mez úhlu", no, tr(MATE_LABEL[m.type])));
            patch[k] = cmd[k];
            what.push(`${k} ${fmt(cmd[k]!)}`);
          }
        if (cmd.flip) {
          if (m.type === "fixed") throw new Error(tr("vazbu Ukotvit nelze otočit"));
          if (!mateHasFlip(m.type)) throw new Error(tr("vazba {0} ({1}) nemá co obrátit – orientaci určují vybrané plochy; obráceně má smysl u Vzdálenosti, Úhlu, Tečnosti, meze vzdálenosti rovin a převodů", no, tr(MATE_LABEL[m.type])));
          patch.flip = !m.flip;
          what.push(patch.flip ? tr("obráceně") : tr("původní orientace"));
        }
        if (cmd.suppress !== undefined) {
          patch.suppressed = cmd.suppress;
          what.push(cmd.suppress ? tr("potlačena") : tr("zapnuta"));
        }
        if (cmd.name !== undefined) {
          patch.name = cmd.name;
          what.push(tr("název „{0}“", cmd.name));
        }
        const badL = kinLimitsIssue(m.type, patch.min ?? m.min, patch.max ?? m.max); // U118 / U119
        if ((patch.min !== undefined || patch.max !== undefined) && badL) throw new Error(badL);
        next = patchMate(d, m.id, patch);
        if (cmd.wheels) {
          if (m.type !== "gear") throw new Error(tr("druh soukolí má jen vazba Ozubení – vazba {0} je {1}", no, tr(MATE_LABEL[m.type])));
          const now = await wheelsOf(next, m.id, cmd.wheels, env);
          next = patchMate(next, m.id, now);
          what.push(tr("druh soukolí: {0}", tr(WHEELS_LABEL[cmd.wheels])), ...(!!now.flip !== !!m.flip ? [tr("smysl otáčení obrácen podle skutečného směru os")] : []));
        }
        if (cmd.face) next = await repickMateRef(next, m, no, cmd.face, env, what);
        if (cmd.prefer !== undefined) {
          // preferovaná strana meze (vlna 22, bod 2): drží díl u meze, když ho vazby neurčují – nikdy proti pevné vazbě či motoru
          if (!isLimitMate(m)) throw new Error(tr("vazba {0} ({1}) není mez – preferovanou stranu má Mez vzdálenosti, Mez úhlu a Drážka bez polohy", no, tr(MATE_LABEL[m.type])));
          const pref = cmd.prefer;
          next = {
            ...next,
            mates: (next.mates ?? []).map((x) => {
              if (x.id !== m.id) return x;
              const y = { ...x };
              if (pref) y.prefer = pref;
              else delete y.prefer;
              return y;
            }),
          };
          what.push(cmd.prefer ? tr("preferovaná strana {0}", cmd.prefer) : tr("bez preferované strany"));
        }
      }
      const s = await resolveEdit(next, null, cmd.del ? undefined : m.id);
      const after = s.doc.mates?.find((x) => x.id === m.id);
      // ✓ jen pro vazbu, která po změně platí v geometrii (ztracená reference / konflikt = výsledek bez ✓ – vlna 22, bod 20 a 22i);
      // konflikt = ⚠ a polohy beze změny (žádný kompromis v dokumentu – bod 8)
      const okNow = !s.conflict && (!after || s.status[m.id] === "ok" || s.status[m.id] === "suppressed");
      // preferovaná strana, kterou rovnováha pružiny / vazby přebila: ne „✓ … preferovaná strana min · ok“, ale ⚠ s tím, kde díl je
      // (vlna 22, bod 2 – kolo 6); stejnou polohu pak kinematika začne skokem (⚠ motion.start-jump krok 0)
      const po = cmd.prefer && after && okNow ? preferOutcome(s.doc, geoProvider(s.doc, env), after) : null;
      if (po && !po.met) {
        const where = po.at ? tr("drží ji u {0}", po.at) : tr("hodnota {0}", String(Math.round(po.g * 1000) / 1000).replace(".", getLang() === "en" ? "." : ","));
        what.push(po.spring ? tr("preference se neuplatnila (pružina tlačí k {0}; {1})", po.side === "min" ? "max" : "min", where) : tr("preference se neuplatnila (jiné vazby; {0})", where));
      }
      log.push(tr("{0} vazba {1} ({2}): {3}{4}", okNow && !(po && !po.met) ? "✓" : "⚠", no, after ? mateText(s.doc, after) : tr(MATE_LABEL[m.type]), what.join(", "), after ? ` · ${STATUS_WORD(s.status[m.id])}` : ""));
      if (s.moved.length) log.push(tr("  pohnuto: {0}", movedText(s.doc, s.moved)));
      else if (s.conflict) log.push(tr("  polohy komponent beze změny – vazby nelze splnit spolu (kompromis se nezapisuje)"));
      const mv = moveNotes(d, s.doc, env, s.eqMoved);
      log.push(...mv.lines, ...solveNotes(s.doc, s));
      const turns = after?.type === "gear" ? sensesOf(s.doc, geoProvider(s.doc, env), new Set([m.id])) : [];
      log.push(...turns.map(senseLine));
      if (Object.values(s.status).some((x) => x === "conflict")) log.push(tr("⚠ v sestavě je konflikt vazeb – sestava vazby"));
      return done(s.doc, true, { mateStatus: s.status, ...codesOf(s, [...mv.codes, ...senseCodes(turns)]) });
    }
    case "weld":
    case "welds":
      // značka svaru ISO 2553 mezi dvěma komponentami (U12, cad/asm-weld-apply.ts)
      return applyAsmWeld(d, cmd, env);
    case "spring":
    case "springs":
      // nová pružina z tabulky / kopie do děr vzoru (vlna 21, cad/asm-spring-between.ts)
      if (cmd.k === "spring" && cmd.help) return { doc: d, log: springHelpLines(), changed: false };
      if (cmd.k === "spring" && cmd.create) return applySpringNew(d, cmd, env);
      if (cmd.k === "spring" && cmd.holes && !cmd.remove) return applySpringPattern(d, cmd, env);
      return applySpringCmd(d, cmd, env);
    case "comp": {
      asmOnly();
      const inner = innerHide(d, cmd);
      if (inner) {
        log.push(inner.line);
        return done(inner.doc, true);
      }
      const c0 = findComp(d, cmd.comp);
      const p = cmd.patch;
      if (!Object.keys(p).length) {
        const i = (d.components ?? []).indexOf(c0);
        log.push(componentLines(d).slice(1)[i].trim());
        return done(d, false);
      }
      // vlna 23, kolo 5 (bypass-F6 / correct-F2): buňky kusovníku z textové cesty = text agenta – věta, pokyn nebo tepelné
      // zpracování / tvrdost / povrch v materiálu = ✗ (sestava se nezmění); zapsané pole nese původ „agent“
      const cells: [BomField, string | undefined][] = [["name", p.name], ["number", p.number], ["group", p.group], ["material", p.material], ["alias", p.alias], ["catalog", p.supply?.catalog], ["vendor", p.supply?.vendor], ["size", p.supply?.size], ["grade", p.supply?.grade]];
      const positions = posDesignations(d.components, [p.alias]); // Q26-04: označení pozic sestavy nejsou údaj razítka
      for (const [f, v] of cells) {
        const bi = v ? bomCellIssue(f, v, positions) : null;
        if (bi) throw scopedError(bi.code, tr("komponenta „{0}“", c0.name), bi.text);
      }
      const textSet = cells.some(([, v]) => !!v?.trim());
      let doc = d;
      if (p.fixed === false) doc = releaseComponent(doc, c0.id); // uvolnit zruší i vazbu Ukotvit (jinak by komponentu dál držel řešič)
      let c: AsmComponent = { ...doc.components!.find((x) => x.id === c0.id)!, placement: { position: [...c0.placement.position] as Vec3, rotation: [...c0.placement.rotation] as Vec3 } };
      const what: string[] = [];
      /** ℹ material.class / ⚠ material.density-assumed k označení materiálu komponenty (jako příkaz dílu `materiál …`) */
      const matCodes: { code: string; args?: unknown[]; text?: string }[] = [];
      /** řádek „→ … uložen jako označení“ místo ✓, je-li hustota komponenty jen předpoklad */
      let assumed: string | undefined;
      /** označení komponenty, kterému zadaná třída hustoty odporuje (zůstává v razítku – ⚠) */
      let classConflict: string | undefined;
      const moved = !!(p.at || p.move || p.rotation || p.turn);
      if (p.at) c.placement.position = [...p.at] as Vec3;
      if (p.move) c.placement.position = c.placement.position.map((v, k) => Math.round((v + p.move![k]) * 1e6) / 1e6) as Vec3;
      if (p.rotation) c.placement.rotation = [...p.rotation] as Vec3;
      if (p.turn) c.placement.rotation[p.turn.axis] = (c.placement.rotation[p.turn.axis] + p.turn.deg) % 360; // jako tlačítka +90° v panelu
      if (moved) what.push(posText(c));
      if (p.fixed === true) {
        c.fixed = true;
        what.push(tr("ukotvená"));
      } else if (p.fixed === false) what.push(tr("uvolněná"));
      if (p.hidden !== undefined) {
        c.hidden = p.hidden || undefined;
        what.push(p.hidden ? tr("skrytá") : tr("zobrazená"));
      }
      if (p.section) {
        c.section = p.section === "auto" ? undefined : p.section;
        what.push(p.section === "cut" ? tr("v podélném řezu se řeže") : p.section === "whole" ? tr("v podélném řezu se neřeže") : tr("podélný řez podle druhu součásti (hřídele, čepy a spojovací díly se neřežou)"));
      }
      if (p.color) {
        Object.assign(c, recolor(c, p.color)); // podsestava: barvu mají i její díly, jinak by nebyla vidět
        what.push(tr("barva {0}", p.color));
      }
      if (p.name !== undefined) {
        if (!p.name) throw new Error(tr("název komponenty nesmí být prázdný"));
        const why = renameProblem(doc, p.name, c.id);
        if (why) throw new Error(why);
        c.name = p.name;
        what.push(tr("název „{0}“", p.name));
      }
      if (p.number !== undefined) {
        c.number = p.number || undefined;
        what.push(tr("číslo „{0}“", p.number));
      }
      if (p.group !== undefined) {
        c.group = p.group || undefined;
        what.push(tr("skupina „{0}“", p.group));
      }
      if (p.material !== undefined) {
        const id = materialId(p.material);
        if (c.source.kind === "asm") throw new Error(tr("materiál podsestavy nelze nastavit – nastavte ho jejím dílům (sestava upravit \"{0}\")", c.name));
        if (c.source.kind === "file") {
          if (!id) throw new Error(tr("materiál importované komponenty: jen třída hustoty – {0}", MATERIALS.map((m) => m.id).join(", ")));
          c.material = id;
          delete c.density;
        } else {
          // jedno pravidlo s příkazem dílu `materiál …` a polem označení v GUI (material-designation.ts, vlna 22 kolo 6):
          // známá třída = hustota; označení s rozpoznanou třídou (ČSN 11 423 → ocel) nastaví i třídu – ℹ material.class;
          // jiné označení = do razítka a kusovníku, hustota zůstává jako PŘEDPOKLAD – ⚠ material.density-assumed (ne ✓)
          // třída hustoty (`materiál "nerez"`) = jako příkaz dílu `materiál nerez` a nabídka Materiál v GUI: třída se změní, označení
          // v razítku ZŮSTÁVÁ; odporuje-li mu (ČSN 11 423 = ocel, třída nerez) → „→“ + ⚠, ne ✓ (vlna 22 kolo 7 – dřív komponenta
          // označení tiše smazala, díl ho nechal: dva výsledky téhož textu)
          const sd = id ? withClass(c.source.doc, id) : withDesignation({ ...c.source.doc }, p.material);
          c = { ...c, source: { kind: "part", doc: sd } };
          const n = sd.materialName?.trim();
          const of = n ? materialClass(n) : null;
          const note = designationNote(sd.materialName, sd.material);
          if (!id && note && !(sd.density && note.code === "material.density-assumed")) matCodes.push({ code: note.code, args: note.args, ...(note.unknown ? { text: noteText(note) } : {}) });
          else if (id && note && of && of !== id) {
            classConflict = n;
            matCodes.push({ code: note.code, args: note.args });
          }
        }
        const cls = MATERIALS.find((m) => m.id === (c.source.kind === "part" ? c.source.doc.material : id));
        if (classConflict) assumed = tr("→ komponenta „{0}“: materiál = {1} ({2} g/cm³) · označení „{3}“ v razítku zůstává – patří jiné třídě", c0.name, cls?.label ?? "?", cls?.density ?? "?", classConflict);
        else if (matCodes.some((x) => x.code === "material.density-assumed") && c.source.kind === "part") {
          // hustota je PŘEDPOKLAD → žádné ✓ pro materiál (jako příkaz dílu `materiál …` v engine/ops/meta.ts): vlastní řádek „→“
          // (ℹ msg.note) vedle ⚠ material.density-assumed; ostatní změny téhož příkazu (poloha, barva …) dál ✓ (vlna 22 kolo 6)
          assumed = matCodes.some((x) => x.text) ? tr("→ komponenta „{0}“: materiál „{1}“ uložen jako označení do razítka – hustotu z něj program nezná", c0.name, c.source.doc.materialName ?? p.material) : tr("→ komponenta „{0}“: materiál „{1}“ uložen jako označení do razítka – třída se z něj nepoznala, hustota zůstává podle třídy „{2}“ ({3} g/cm³); pro jinou hustotu zadejte: materiál {4}", c0.name, c.source.doc.materialName ?? p.material, cls?.label ?? "?", cls?.density ?? "?", MATERIALS.map((x) => x.id).join("|"));
        } else what.push(tr("materiál {0}", c.source.kind === "part" && c.source.doc.materialName ? tr("„{0}“ (hustota podle: {1})", c.source.doc.materialName, cls?.label ?? "?") : (cls?.label ?? id ?? p.material)));
      }
      if (p.density !== undefined || p.massEach !== undefined) {
        // MG27-04: vlastní hustota / hmotnost kusu – u dílu v jeho dokumentu, u importovaného souboru na komponentě
        if (c.source.kind === "asm") throw new Error(tr("hmotnost podsestavy je součet jejích dílů – zadejte ji dílům (sestava upravit \"{0}\")", c.name));
        const mp = { density: p.density, massEach: p.massEach };
        c = c.source.kind === "part" ? { ...c, source: { kind: "part", doc: withMass(c.source.doc, mp) } } : withMass(c, mp);
        for (const f of ["density", "massEach"] as const) if (p[f] !== undefined) what.push(massSaid(f, p[f]!, (n) => fmt(n, 6)));
      }
      if (p.supply) {
        // druh položky kusovníku na komponentě (přepis druhu dílu); kind null = zpět na výchozí druh (bom-model.ts)
        const sp = { ...(c.supply ?? {}) };
        if (p.supply.kind === null) delete sp.kind;
        else if (p.supply.kind) sp.kind = p.supply.kind;
        for (const k of ["catalog", "vendor", "size", "grade", "rev", "link"] as const) {
          const v = p.supply[k];
          if (v === undefined) continue;
          if (v.trim()) sp[k] = v.trim();
          else delete sp[k];
        }
        if (Object.keys(sp).length) c.supply = sp;
        else delete c.supply;
        if (p.supply.kind !== undefined) what.push(p.supply.kind ? tr("druh {0}", supplyWord(p.supply.kind)) : tr("druh výchozí"));
        if (p.supply.catalog !== undefined) what.push(tr("katalog „{0}“", p.supply.catalog));
        if (p.supply.vendor !== undefined) what.push(tr("výrobce „{0}“", p.supply.vendor));
        if (p.supply.size !== undefined) what.push(tr("rozměr „{0}“", p.supply.size));
        if (p.supply.grade !== undefined) what.push(tr("třída „{0}“", p.supply.grade));
        if (p.supply.rev !== undefined) what.push(tr("revize modelu „{0}“", p.supply.rev));
        if (p.supply.link !== undefined) what.push(tr("odkaz „{0}“", p.supply.link));
      }
      if (p.alias !== undefined) {
        // přezdívka instance: odkaz ve vazbách místo #k; kusovník ji nepoužívá
        if (!p.alias.trim()) {
          delete c.alias;
          what.push(tr("bez přezdívky"));
        } else {
          const why = aliasProblem(doc, p.alias, c.id);
          if (why) throw new Error(why);
          c.alias = p.alias.trim();
          what.push(tr("přezdívka „{0}“", c.alias));
        }
      }
      if (textSet) (c as AsmComponent & { textBy?: string }).textBy = "agent";
      doc = { ...doc, components: (doc.components ?? []).map((x) => (x.id === c.id ? c : x)) };
      // kolo 17 (asm, S17-05): číslo patří dílu – i další výskyty téhož dílu (w25asm17/bom-number.ts)
      const numShare = p.number !== undefined ? shareNumber(doc, c.id, c0.number, p.number || undefined) : null;
      if (numShare) doc = numShare.doc;
      let st: Record<string, MateStatus> | undefined;
      let movedOthers: string[] = [];
      let conflict: StaticConflict | undefined;
      if (moved && doc.mates?.length) {
        // jako v panelu: přesunutá komponenta je pro řešič pevná, vazby dorovnají ostatní
        const s = await resolveEdit(doc, c.id);
        doc = s.doc;
        st = s.status;
        movedOthers = s.moved.filter((id) => id !== c.id);
        conflict = s.conflict;
      } else if (moved) doc = await refreshSprings(doc, env); // bez vazeb: délka pružin podle nové polohy dosedací komponenty
      if (what.length) log.push(tr("✓ komponenta „{0}“: {1}", c0.name, what.join(" · ")));
      if (assumed) log.push(assumed);
      if (numShare?.shared.length) log.push(tr("  číslo patří dílu – i další výskyty „{0}“: {1}", c0.name, numShare.shared.join(", ")));
      if (numShare?.kept.length) log.push(tr("⚠ výskyty dílu „{0}“ mají různá čísla ({1} ponechány) – v kusovníku jsou jako různé položky", c0.name, numShare.kept.join(", ")));
      if (movedOthers.length) log.push(tr("  vazby pohnuly: {0}", movedText(doc, movedOthers)));
      if (st && Object.values(st).some((x) => x === "conflict")) log.push(tr("⚠ v sestavě je konflikt vazeb – sestava vazby"));
      const codes = [...matCodes, ...(conflict ? [conflictCode(conflict)] : [])];
      return done(doc, true, { ...(st ? { mateStatus: st } : {}), ...(codes.length ? { codes } : {}) });
    }
    case "remove": {
      asmOnly();
      let doc = d;
      const names: string[] = [];
      let lost = 0;
      const springs: string[] = [];
      for (const ref of cmd.comps) {
        const c = findComp(doc, ref);
        const before = doc.mates?.length ?? 0;
        // i definice pružin, které na komponentě dosedaly (pružina zůstane ve volné délce)
        const r = removeComponents(doc, [c.id]);
        springs.push(...r.springs);
        doc = r.doc;
        lost += before - (doc.mates?.length ?? 0);
        names.push(`„${c.name}“`);
      }
      log.push(tr("✓ odebráno ze sestavy: {0}{1} · zbývá komponent: {2}", names.join(", "), lost ? tr(" (a jejich vazby: {0})", lost) : "", doc.components?.length ?? 0));
      if (springs.length) log.push(tr("  pružiny bez dosedací komponenty (definice odebrána, tvar ve volné délce): {0}", [...new Set(springs)].map((n) => `„${n}“${springs.filter((x) => x === n).length > 1 ? ` (${springs.filter((x) => x === n).length}×)` : ""}`).join(", ")));
      return done(doc, true);
    }
    case "duplicate": {
      asmOnly();
      const c = findComp(d, cmd.comp);
      // stejný název jako v panelu (Duplikovat) – v kusovníku se kopie sečtou; textem ji lze zadat pořadím #N
      // kopie bez přezdívky (musí zůstat jednoznačná)
      const copy: AsmComponent = componentCopy(clone(c), { placement: { ...c.placement, position: c.placement.position.map((v, k) => Math.round((v + cmd.offset[k]) * 1e6) / 1e6) as Vec3 } });
      log.push(tr("✓ kopie „{0}“ → #{1} {2}", c.name, (d.components?.length ?? 0) + 1, posText(copy)));
      return done({ ...d, components: [...(d.components ?? []), copy] }, true);
    }
    case "isolate": {
      asmOnly();
      const c = findComp(d, cmd.comp);
      log.push(tr("✓ izolováno: zobrazena jen „{0}“ (ostatní skryté – sestava zobrazit vše)", c.name));
      return done({ ...d, components: (d.components ?? []).map((x) => ({ ...x, hidden: x.id !== c.id || undefined })) }, true);
    }
    case "showAll": {
      asmOnly();
      log.push(tr("✓ zobrazeny všechny komponenty ({0})", d.components?.length ?? 0));
      return done({ ...d, components: (d.components ?? []).map((x) => ({ ...x, hidden: undefined })) }, true);
    }
    case "pattern": {
      asmOnly();
      const c = findComp(d, cmd.comp);
      const doc = patternComponent(d, c.id, cmd.pattern);
      const i = (doc.components ?? []).findIndex((x) => x.id === c.id);
      const copies = (doc.components ?? []).slice(i + 1, i + cmd.pattern.count);
      const p = cmd.pattern;
      // souhrn místo polohy každé kopie (vlna 22, bod 15 – asm-bulk-text.ts); polohy všech vypíše „sestava komponenty“
      log.push(tr("✓ pole „{0}“: {1} ks ({2}) – kopie {3}", c.name, p.count, p.kind === "linear" ? tr("lineární, rozteč {0} mm, směr {1}", fmt(p.spacing), pt(p.direction, 3)) : tr("kruhové, úhel {0}°, osa {1}, střed {2}", fmt(p.angle), Array.isArray(p.axis) ? pt(p.axis, 3) : p.axis, pt(p.center)), copiesText(copies.map((x) => ({ name: x.name, pos: pt(x.placement.position) })))));
      return done(doc, true);
    }
    case "mirror": {
      asmOnly();
      const c = findComp(d, cmd.comp);
      const mode = cmd.mode ?? "position";
      const doc = mirrorComponent(d, c.id, cmd.plane, cmd.offset, mode);
      const copy = doc.components![(doc.components ?? []).findIndex((x) => x.id === c.id) + 1];
      // Q-U07: rozsah kopie v souřadnicích sestavy (obálka dílu) – výsledek je vidět i bez náhledu
      const bb = c.source.kind === "asm" ? null : ((await env.parts([{ key: sourceKey(c.source), source: c.source }]))[0]?.result?.metrics?.bbox ?? null);
      const range = bb ? ` · ${tr("rozsah {0}", boxRangeText(mirrorPreviewBox(bb as [Vec3, Vec3], c.placement, cmd.plane, cmd.offset, mode)))}` : "";
      if (mode === "geometry") log.push(tr("✓ zrcadlení „{0}“ podle {1}{2} → zrcadlový díl „{3}“ {4}{5} (přesný zrcadlový obraz; nový díl bez čísla výkresu)", c.name, cmd.plane, cmd.offset ? ` +${fmt(cmd.offset)}` : "", copy.name, posText(copy), range));
      else log.push(tr("✓ zrcadlení „{0}“ podle {1}{2} → „{3}“ {4}{5} (zrcadlí se poloha a natočení, tvar dílu se nezrcadlí – zrcadlový díl: volba tvar)", c.name, cmd.plane, cmd.offset ? ` +${fmt(cmd.offset)}` : "", copy.name, posText(copy), range));
      return done(doc, true);
    }
    case "bolt":
      return bolt(d, cmd, env, log, asmOnly);
    case "sub": {
      asmOnly();
      const ids = [...new Set(cmd.comps.map((r) => findComp(d, r).id))];
      const name = cmd.name ?? tr("Podsestava {0}", (d.components ?? []).filter((x) => x.source.kind === "asm").length + 1);
      const picked = new Set(ids);
      const wasFixed = (d.components ?? []).some((c) => picked.has(c.id) && c.fixed) || (d.mates ?? []).some((m) => m.type === "fixed" && picked.has(m.a.compId) && !m.suppressed);
      const made = makeSubassembly(d, ids, name);
      const subId = made.id;
      // vazby: obě plochy v podsestavě → do podsestavy (tuhá), jedna → odkaz přes cestu listu, Ukotvit → ukotví celou podsestavu
      const remap = (r: MateRef): MateRef => (picked.has(r.compId) ? { ...r, compId: subId, leaf: `${subId}/${r.leaf ?? r.compId}` } : r);
      const inner: Mate[] = [];
      const outer: Mate[] = [];
      for (const m of d.mates ?? []) {
        const inA = picked.has(m.a.compId);
        const inB = picked.has(m.b.compId);
        if (m.type === "fixed") {
          if (!inA) outer.push(m);
        } else if (inA && inB) inner.push(m);
        else outer.push(inA || inB ? { ...m, a: remap(m.a), b: remap(m.b) } : m);
      }
      // pružiny venku, které dosedají na komponentu v podsestavě: odkaz přes cestu listu (jako vazby)
      const comps = (made.doc.components ?? []).map((c) => (c.id === subId && c.source.kind === "asm" ? { ...c, ...(wasFixed ? { fixed: true } : {}), source: { kind: "asm" as const, doc: { ...c.source.doc, mates: inner } } } : c.spring ? { ...c, spring: { ...c.spring, a: remap(c.spring.a), b: remap(c.spring.b) } } : c));
      const doc = { ...made.doc, components: comps, mates: outer };
      const s = await resolve(doc);
      log.push(tr("✓ podsestava „{0}“: {1}{2}{3}", name, ids.map((id) => `„${d.components!.find((c) => c.id === id)!.name}“`).join(", "), inner.length ? tr(" · vazby uvnitř: {0}", inner.length) : "", wasFixed ? tr(" · ukotvená") : ""));
      return done(s.doc, true, s.doc.mates?.length ? { mateStatus: s.status } : {});
    }
    case "dissolve": {
      asmOnly();
      const P = findComp(d, cmd.comp);
      if (P.source.kind !== "asm") throw new Error(tr("„{0}“ není podsestava – rozpustit lze jen podsestavu", P.name));
      const innerComps = P.source.doc.components ?? [];
      const i = (d.components ?? []).indexOf(P);
      const next = dissolveSubassembly(d, P.id);
      const kids = (next.components ?? []).slice(i, i + innerComps.length);
      const idMap = new Map(innerComps.map((c, k) => [c.id, kids[k]?.id ?? c.id]));
      const fixed = !!P.fixed || hasFixedMate(d, P.id);
      /** cesta listu uvnitř podsestavy („dítě/…“) → odkaz v sestavě o úroveň výš */
      const lift = (r: MateRef, path: string): MateRef => {
        const [first, ...rest] = path.split("/");
        const id = idMap.get(first) ?? first;
        const out: MateRef = { ...r, compId: id };
        if (rest.length) out.leaf = [id, ...rest].join("/");
        else delete out.leaf;
        return out;
      };
      const mates: Mate[] = [];
      let dropped = 0;
      for (const m of d.mates ?? []) {
        if (m.type === "fixed" && m.a.compId === P.id) continue;
        const fix = (r: MateRef): MateRef | null => (r.compId !== P.id ? r : r.leaf?.startsWith(`${P.id}/`) ? lift(r, r.leaf.slice(P.id.length + 1)) : null);
        const a = fix(m.a);
        const b = fix(m.b);
        if (!a || !b) dropped++;
        else mates.push({ ...m, a, b });
      }
      for (const m of P.source.doc.mates ?? []) mates.push({ ...m, a: lift(m.a, m.a.leaf ?? m.a.compId), b: lift(m.b, m.b.leaf ?? m.b.compId) });
      // pružiny, které dosedaly na díl v podsestavě: odkaz o úroveň výš (jako vazby); bez převodu definice zmizí
      const liftSpring = (c: AsmComponent): AsmComponent => {
        if (!c.spring || (c.spring.a.compId !== P.id && c.spring.b.compId !== P.id)) return c;
        const fx = (r: MateRef): MateRef | null => (r.compId !== P.id ? r : r.leaf?.startsWith(`${P.id}/`) ? lift(r, r.leaf.slice(P.id.length + 1)) : null);
        const a = fx(c.spring.a);
        const b = fx(c.spring.b);
        if (a && b) return { ...c, spring: { ...c.spring, a, b } };
        const { spring: _s, ...rest } = c;
        void _s;
        return rest;
      };
      const doc = { ...next, mates, components: (next.components ?? []).map((c) => liftSpring(fixed && kids.includes(c) ? { ...c, fixed: true } : c)) };
      const s = await resolve(doc);
      log.push(tr("✓ podsestava „{0}“ rozpuštěna – o úroveň výš: {1}{2}", P.name, kids.map((c) => `„${c.name}“`).join(", "), dropped ? tr(" · vazby, které nešlo převést (odebrány): {0}", dropped) : ""));
      return done(s.doc, true, s.doc.mates?.length ? { mateStatus: s.status } : {});
    }
    case "edit": {
      asmOnly();
      if (!env.stack) throw new Error(tr("úprava v kontextu je dostupná jen v aplikaci"));
      const c = findComp(d, cmd.comp);
      if (c.source.kind === "file") throw new Error(tr("„{0}“ je importovaný soubor – otevřete ho jako díl: sestava otevřít \"{0}\" (přesné těleso v nové záložce)", c.name));
      const key = sourceKey(c.source);
      const n = (d.components ?? []).filter((x) => x.source.kind !== "file" && sourceKey(x.source) === key).length;
      env.stack.push({ asm: d, key });
      const doc: CadDoc = c.source.kind === "asm" ? { ...clone(c.source.doc), kind: "assembly" } : { ...clone(c.source.doc), kind: "part" };
      log.push(tr("✓ úprava {0} „{1}“ v kontextu sestavy „{2}“{3} – další příkazy pracují s ním; návrat: sestava hotovo", c.source.kind === "asm" ? tr("podsestavy") : tr("dílu"), c.name, d.name, n > 1 ? tr(" (změna platí pro všechny stejné komponenty: {0})", n) : ""));
      return done(doc, true, { stackChanged: true });
    }
    case "done": {
      const top = env.stack?.[env.stack.length - 1];
      if (!top || !env.stack) throw new Error(tr("sestava hotovo: žádná rozpracovaná úprava dílu v kontextu – začněte příkazem sestava upravit \"…\""));
      env.stack.pop();
      // návrat + prověření referencí vazeb podle geometrie (vlna 22, bod 20) – táž funkce jako GUI „Zpět do sestavy“
      const r = await finishContextEdit(top, d, env);
      const t = contextEditLines(r, d, top.asm.name);
      log.push(...t.log);
      const mateStatus = r.doc.mates?.length ? { mateStatus: r.status } : {};
      return done(r.doc, true, { stackChanged: true, ...mateStatus, ...(r.failures.length ? { failures: r.failures } : {}), ...(t.codes.length ? { codes: t.codes } : {}) });
    }
    case "open": {
      asmOnly();
      const c = findComp(d, cmd.comp);
      const s = c.source;
      const link = linkForTab(d, c.id);
      const doc = link?.doc ?? componentDoc(c);
      log.push(s.kind === "file" ? tr("✓ komponenta „{0}“ otevřena jako díl v nové záložce (přesné těleso k modelování)", c.name) : tr("✓ komponenta „{0}“ otevřena ve vlastní kartě – změny pak převezme sestava příkazem sestava obnovit vše (úprava přímo v sestavě: sestava upravit \"{0}\")", c.name));
      // díl z karty se mezitím mohl změnit: otevírá se podoba ze sestavy, na kartu vede rodina přejít (R26)
      if (s.kind === "part" && env.partOf?.(doc.name)) log.push(tr("ℹ díl „{0}“ už svou kartu má; tahle ukazuje podobu ze sestavy, na původní kartu: rodina přejít \"{0}\"", doc.name));
      return done(doc, true, { newTab: true, ...(link && !c.origin ? { linkedAsm: link.asm } : {}) });
    }
    case "bom": {
      asmOnly();
      const b = await bomData(d, env, cmd.structured);
      log.push(b.text);
      if (cmd.csv) log.push(csvCaption(), b.csv.replace(/^﻿/, "").trimEnd());
      // kusovník nikdy tiše neukáže údaje kopie, když díl v záložce má jiné (⚠ asm.stale-copy s příkazem obnovy, bod 22g),
      // a řekne, co vyráběným dílům chybí (⚠ bom.make-incomplete – číslo, označení materiálu)
      return done(d, false, { codes: bomCodes(d, b.rows, env) });
    }
    case "refresh":
      asmOnly();
      return refreshCmd(d, cmd, env, log, (doc) => resolve(doc));
    case "sameParts": {
      // vlna 26 (N22-09): stejný díl ve více polohách → jeden díl a jeden list
      asmOnly();
      const sp = await import("./w26vykres/same-parts");
      const found = await sp.findSameParts(d, env);
      log.push(...sp.samePartsLines(found, cmd.unify));
      if (!cmd.unify) return done(d, false);
      const u = sp.unifySameParts(d, found);
      log.push(...(u.done.length || u.kept.length ? sp.unifyLines(u) : [tr("✓ není co sjednotit – každý díl je v sestavě jen jednou nebo už z jednoho dílu")]));
      if (u.doc === d) return done(d, false);
      if (!u.refs) return done(u.doc, true);
      const s = await resolve(u.doc);
      return done(s.doc, true, { mateStatus: s.status });
    }
    case "derive": {
      // GUI-B09: svařenec / odvozený díl ze sestavy – nový díl v záložce; v odvozeném dílu `obnovit` převezme stav sestavy
      const asmOf = env.asmOf ?? (() => null);
      if (cmd.refresh || d.kind !== "assembly") {
        if (!d.features.some(isDerived)) throw new Error(tr("sestava odvozený obnovit: díl „{0}“ nemá prvek Odvozený díl ze sestavy – odvozený díl vznikne v sestavě: sestava odvozený díl", d.name));
        const r = refreshDerived(d, asmOf);
        for (const n of r.missing) log.push(tr("ℹ sestava „{0}“ není otevřená – odvozený díl zůstává ze stavu převzetí (otevřete sestavu a obnovte)", n));
        for (const n of r.current) log.push(tr("✓ odvozený díl už odpovídá sestavě „{0}“", n));
        for (const n of r.refreshed) log.push(tr("✓ odvozený díl obnoven ze sestavy „{0}“ ({1} komponent)", n, derivedData(asmOf(n)!).count));
        return done(r.doc, r.refreshed.length > 0);
      }
      const part = derivedPartDoc(d, { name: cmd.name, join: cmd.join });
      const data = part.features[0].type === "ext" ? (part.features[0].data as { count: number }) : { count: 0 };
      log.push(tr("✓ odvozený díl „{0}“ ze sestavy „{1}“ v nové záložce: {2} komponent {3} – vazba na sestavu: po změně sestavy „Obnovit ze sestavy“ (text sestava odvozený obnovit)", part.name, d.name, data.count, cmd.join === "fuse" ? tr("sloučeno do jednoho tělesa (svařenec)") : tr("jako oddělené objemy")));
      return done(part, true, { newTab: true });
    }
    case "moldbase": {
      const p = cmd.params;
      const doc = moldBase(p, cmd.name ?? tr("Rám formy {0}×{1}", p.width, p.length));
      const height = 2 * p.clamp + p.spacer + p.support + p.aPlate + p.bPlate + 10;
      log.push(tr("✓ rám formy „{0}“ – nová záložka: komponent {1}, {2}×{3} mm, výška {4} mm (se středicím kroužkem), dutina {5}, materiál {6}", doc.name, doc.components?.length ?? 0, p.width, p.length, height, p.cavity ? `${p.cavity.w}×${p.cavity.l}×${p.cavity.depth}` : tr("ne"), MATERIALS.find((m) => m.id === p.material)?.label ?? p.material));
      for (const n of moldBaseNotes(p)) log.push(`ℹ ${n}`);
      return done(doc, true, { newTab: true });
    }
    case "tabs": {
      const t = needTabs(env);
      const list = t.list();
      log.push(tr("Záložky ({0}):", list.length));
      list.forEach((x, i) => log.push(` ${i + 1}. ${x.title} · ${tabKind(x.kind)}${x.active ? tr(" · aktivní") : ""}`));
      return done(d, false);
    }
    case "tab": {
      const t = needTabs(env);
      const hit = resolveTab(t.list(), cmd.target);
      if (hit.active) {
        log.push(tr("✓ záložka „{0}“ už je aktivní", hit.title));
        return done(d, false);
      }
      const doc = await t.activate(hit.id);
      log.push(tr("✓ záložka „{0}“ ({1}) je aktivní – další příkazy pracují s ní", hit.title, tabKind(hit.kind)));
      return done(doc, false, { switched: true });
    }
    case "closeTab": {
      const t = needTabs(env);
      const list = t.list();
      const hit = cmd.target === undefined ? list.find((x) => x.active) : resolveTab(list, cmd.target);
      if (!hit) throw new Error(tr("není aktivní záložka"));
      const doc = await t.close(hit.id);
      const now = t.list().find((x) => x.active);
      log.push(tr("✓ záložka „{0}“ zavřena – aktivní je „{1}“", hit.title, now?.title ?? doc.name));
      return done(doc, false, { switched: true });
    }
    case "motion":
      asmOnly();
      return applyMotionCmd(d, cmd.cmd, env);
  }
}

const tabKind = (k: TabInfo["kind"]) => (k === "assembly" ? tr("sestava") : k === "drawing" ? tr("výkres") : tr("díl"));
function needTabs(env: AsmEnv) {
  if (!env.tabs) throw new Error(tr("záložky jsou dostupné jen v aplikaci"));
  return env.tabs;
}

/** Kusovník sestavy (plochý / strukturovaný) – řádky, textová tabulka a CSV jako „Export CSV (Excel)“. */
export async function bomData(d: CadDoc, env: AsmEnv, structured: boolean): Promise<{ rows: BomRow[]; text: string; csv: string }> {
  const built = await ensureBuilt(env, flattenAssembly(d));
  // řádky podle zdroje (pružina = jedna položka v jakékoli délce), hmotnost z tělesa v sestavě (pružina v aktuální délce, jako stav)
  const rows = computeBom(d, (c) => bomPartInfo(c, built.get(sourceKey(springEffective(c).source)) ?? built.get(sourceKey(c.source))), { structured });
  return { rows, text: bomText(rows, d.name, structured), csv: bomCsv(rows) };
}

/**
 * Záznamy ⚠ ke kusovníku (text, CLI, `window.mcad.bom`): zastaralé kopie dílů (díl v záložce se od vložení změnil –
 * `asm.stale-copy` s příkazem `sestava obnovit`) a vyráběné díly bez čísla / bez označení materiálu (`bom.make-incomplete`).
 */
export function bomCodes(d: CadDoc, rows: BomRow[], env: Pick<AsmEnv, "partOf" | "asmOf">): { code: string; text: string }[] {
  const out: { code: string; text: string }[] = [];
  for (const s of staleCopies(d, env.partOf, env.asmOf)) out.push({ code: "asm.stale-copy", text: staleCopyText(s) });
  for (const w of bomWarnings(rows, staleHints(d, env.partOf))) out.push({ code: "bom.make-incomplete", text: w });
  // díl s označením materiálu jiné třídy, než podle které se počítá hmotnost v kusovníku (22g, kolo 7b)
  for (const x of materialConflictLines(d)) out.push({ code: "material.class-conflict", text: x.text });
  return out;
}

/**
 * `sestava obnovit "Deska A" | vše [údaje]` – komponenty převezmou díl ze záložky (asm-refresh.ts `refreshPlan`, jedna funkce
 * i pro GUI „Obnovit z dílu“). Změněná geometrie: reference vazeb i dosedacích ploch pružin se prověří jako po `sestava hotovo`
 * (`remapAsmRefs`), plocha, kterou nejde jednoznačně najít, je ztracená reference (✗ mate.lost), a vazby se přepočítají.
 */
async function refreshCmd(d: CadDoc, cmd: Extract<AsmCmd, { k: "refresh" }>, env: AsmEnv, log: string[], resolve: (doc: CadDoc) => ReturnType<typeof solveAsm>): Promise<AsmResult> {
  const done = (doc: CadDoc, changed: boolean, extra: Partial<AsmResult> = {}): AsmResult => {
    // Q26-11: souhrnný ⚠ „v sestavě je konflikt vazeb“ nese kód mate.conflict (dřív msg.warn bez kódu)
    const conflictLine = tr("⚠ v sestavě je konflikt vazeb – sestava vazby");
    const lineCodes = { ...(log.includes(conflictLine) ? { [conflictLine]: "mate.conflict" } : {}), ...extra.lineCodes };
    return { doc, log, changed, ...extra, ...(Object.keys(lineCodes).length ? { lineCodes } : {}) };
  };
  if (cmd.auto !== undefined) {
    // vlna 27 (MG27-05): volba patří sestavě (uloží se s ní); výchozí stav = jen upozornit
    log.push(cmd.auto ? tr("✓ sestava „{0}“ převezme změny otevřených dílů a podsestav sama – jen u kopií, které nejsou upravené v sestavě", d.name) : tr("✓ sestava „{0}“ na změny dílů a podsestav jen upozorní (sestava obnovit vše je převezme)", d.name));
    const { autoRefresh: _a, ...rest } = d;
    void _a;
    d = cmd.auto ? { ...rest, autoRefresh: true } : rest;
    if (!cmd.auto) return done(d, true);
    const own = env.partOf ? staleCopies(d, env.partOf, env.asmOf).filter((x) => !x.local.length && !x.legacy).map((x) => `#${x.index + 1}`) : [];
    if (!own.length) return done(d, true);
    cmd = { ...cmd, comps: own };
  }
  if (!env.partOf) throw new Error(tr("sestava obnovit: díly v záložkách nejsou dostupné"));
  const comps = d.components ?? [];
  // R26-05: „vše“ zahrnuje i podsestavy změněné ve své kartě nebo se změněným dílem uvnitř
  const subs = new Set(cmd.comps === "all" && env.asmOf && !cmd.metaOnly ? staleCopies(d, env.partOf, env.asmOf).filter((x) => x.comp.source.kind === "asm").map((x) => x.comp.id) : []);
  const ids = cmd.comps === "all" ? comps.filter((c) => c.source.kind === "part" || subs.has(c.id)).map((c) => c.id) : cmd.comps.map((r) => findComp(d, r).id);
  const plan = refreshPlan(d, ids, env.partOf, { metaOnly: cmd.metaOnly, named: cmd.comps !== "all" && cmd.auto === undefined, ...(env.asmOf ? { asmOf: env.asmOf } : {}) });
  for (const x of plan.skipped) log.push(tr("ℹ „{0}“ se neobnovuje: {1}", x.name, x.why));
  if (cmd.comps === "all" && env.asmOf)
    for (const [i, c] of comps.entries()) if (!cmd.metaOnly && sameNameSub(c, env.asmOf)) log.push(tr("ℹ podsestava „{0}“ nemá záznam, ze které sestavy vznikla (starší soubor); otevřená sestava stejného názvu se liší – převzít ji: sestava obnovit {1}", c.name, c.alias ? `"${c.alias}"` : `#${i + 1}`));
  const changed = plan.done.filter((x) => x.fields.length || x.geometry);
  for (const x of plan.done) {
    if (!x.fields.length && !x.geometry) log.push(tr("✓ komponenta „{0}“ už odpovídá dílu v záložce", x.name));
    else log.push(tr("✓ komponenta „{0}“ obnovena z dílu ({1}){2}", x.name, copyFieldsText(x.fields) || tr("geometrie"), x.local.length ? tr(" – přepsány úpravy v sestavě: {0}", copyFieldsText(x.local)) : ""));
    if (x.keptNumber) log.push(tr("  číslo komponenty „{0}“ zadané v sestavě zůstává (sestava komponenta \"{1}\" číslo \"\" ho zruší)", x.keptNumber, x.name));
  }
  // AU28-31: list nebo tolerance dítěte se změní i bez geometrie – převezmou se i uvnitř podsestav, do všech výskytů
  let doc = changed.length ? plan.doc : d;
  let sheets = 0;
  if (cmd.comps === "all" && !cmd.metaOnly && env.asmOf && comps.some((c) => c.source.kind === "asm")) {
    const { attachPartSheets } = await import("./w26vykres/attach");
    const { attachSubSheets } = await import("./w26podsestavy/sub-sheets");
    const subOf = (name: string) => env.asmOf!(name) ?? null;
    const a = attachPartSheets(doc, env.partOf, subOf);
    const b = attachSubSheets({ ...doc, components: a.components }, subOf);
    if (a.attached.length) log.push(tr("✓ připojeny výkresy dílů: {0}", a.attached.join(", ")));
    if (b.attached.length) log.push(tr("✓ připojeny výkresy podsestav: {0}", b.attached.join(", ")));
    sheets = a.attached.length + b.attached.length;
    if (sheets) doc = { ...doc, components: b.components };
  }
  if (!changed.length) return done(doc, sheets > 0);
  // geometrie: reference vazeb (a, b, c, d) i dosedacích ploch pružin podle geometrie – TÁŽ funkce jako sestava hotovo
  // (`remapAsmRefs`: přečíslovat jen při skutečné shodě, jinak ztracená reference ✗ mate.lost; dřív se zde plocha vazby
  // brala „nejbližší“ a pružiny se neprověřovaly vůbec – vazba i pružina se tiše přichytily na jinou plochu, vlna 22 bod 20 kolo 4)
  const geo = changed.filter((x) => x.geometry).map((x) => x.id);
  if (geo.length && (doc.mates?.length || springComps(doc).length)) {
    const { doc: next, report } = await remapAsmRefs(d, doc, env);
    const s = await resolve(next);
    const codes = remapCodes(s.doc, report);
    return done(s.doc, true, { mateStatus: s.status, ...(codes.length ? { codes } : {}) });
  }
  return done(doc, true);
}

/** Šroubový spoj do válcové plochy díry: šroub ISO 4762 + podložka ISO 7089 (+ matice ISO 4032), vazba Souosost – jako v panelu. */
async function bolt(d: CadDoc, cmd: Extract<AsmCmd, { k: "bolt" }>, env: AsmEnv, log: string[], asmOnly: () => void): Promise<AsmResult> {
  asmOnly();
  const C = findComp(d, cmd.comp);
  const { rows } = await compFaces(d, C.id, env);
  const { row, note } = pickFace(cmd.face, rows, "cylinder", C.name, tr("díra: "));
  const leaf = flattenAssembly(d).find((l) => leafId(l) === row.leafId)!;
  const info = env.geo.get(`${leaf.key}:${row.face}`);
  if (!info || info.kind !== "cylinder" || info.cone || info.turned || !info.extent || !info.radius) throw new Error(tr("plocha {0} není válcová plocha díry", faceRefText(row)));
  const wp = leaf.placement;
  const n0 = apply3(rotMatrix(wp.rotation), info.normal);
  const l0 = Math.hypot(...n0) || 1;
  const dir: Vec3 = [n0[0] / l0, n0[1] / l0, n0[2] / l0];
  const o = transformPoint(wp, info.origin);
  const [t0, t1] = info.extent;
  const e0: Vec3 = [o[0] + dir[0] * t0, o[1] + dir[1] * t0, o[2] + dir[2] * t0];
  const e1: Vec3 = [o[0] + dir[0] * t1, o[1] + dir[1] * t1, o[2] + dir[2] * t1];
  // hlava „nahoře“: na konci díry dál ve směru kladné hlavní osy (svislá díra → nahoře); obráceně = druhý konec
  const k = [0, 1, 2].reduce((a, b) => (Math.abs(dir[b]) > Math.abs(dir[a]) ? b : a), 0);
  const upper = dir[k] * (t1 - t0) >= 0 ? e1 : e0;
  let head = cmd.flip ? (upper === e1 ? e0 : e1) : upper;
  let bottom = head === e0 ? e1 : e0;
  // Q-U08 (vlna 24): stupňovitá díra – šroub podle průvrtu, hlava v zahloubení (stejně jako panel)
  const plan = holePlan({ face: row.face, radius: info.radius, origin: info.origin, normal: info.normal, extent: info.extent }, await leafHoleCyls(d, leaf.key, env), null, { washer: cmd.washer, nut: cmd.nut });
  if (plan.cbore || plan.bore.face !== row.face) {
    head = transformPoint(wp, plan.head);
    bottom = transformPoint(wp, plan.bottom);
  }
  const ol = Math.hypot(head[0] - bottom[0], head[1] - bottom[1], head[2] - bottom[2]) || 1;
  const out: Vec3 = [(head[0] - bottom[0]) / ol, (head[1] - bottom[1]) / ol, (head[2] - bottom[2]) / ol];
  const stack = plan.cbore || plan.bore.face !== row.face ? plan.stack : boltStack(info.radius * 2, Math.abs(t1 - t0), { washer: cmd.washer, nut: cmd.nut });
  for (const x of plan.issues) log.push(`⚠ ${x}`);
  const rotUp = eulerXYZ(rotationBetween([0, 0, 1], out));
  const rotDown = eulerXYZ(rotationBetween([0, 0, 1], [-out[0], -out[1], -out[2]]));
  const at = (p: Vec3, s: number): Vec3 => [p[0] + out[0] * s, p[1] + out[1] * s, p[2] + out[2] * s].map((v) => Math.round(v * 1e6) / 1e6) as Vec3;
  const holeRef: MateRef = { compId: C.id, ...(row.leafId !== C.id ? { leaf: row.leafId } : {}), face: row.face };
  const comps: AsmComponent[] = [];
  const mates: Mate[] = [];
  const dn = Number(stack.size.replace(/\D/g, "")) || 8;
  if (stack.washer) comps.push(partComponent(stack.washer, { position: at(head, 0), rotation: rotUp }, { group: "Normálie", number: stack.washer.props?.number, color: "#9aa7b5" }));
  const screw = partComponent(stack.screw, { position: at(head, stack.washerH), rotation: rotUp }, { group: "Normálie", number: stack.screw.props?.number, color: "#3a3f45" });
  comps.push(screw);
  const mScrew: Mate = { id: uid(), type: "concentric", name: `Souosost ${stack.size}`, a: { compId: screw.id, face: -1, radius: dn / 2 }, b: holeRef };
  mates.push(mScrew);
  if (stack.nut) {
    if (stack.washer) comps.push(partComponent(stack.washer, { position: at(bottom, 0), rotation: rotDown }, { group: "Normálie", number: stack.washer.props?.number, color: "#9aa7b5" }));
    const nut = partComponent(stack.nut, { position: at(bottom, -stack.washerH), rotation: rotDown }, { group: "Normálie", number: stack.nut.props?.number, color: "#3a3f45" });
    comps.push(nut);
    mates.push({ id: uid(), type: "concentric", name: `Souosost matice ${stack.size}`, a: { compId: nut.id, face: -1, radius: (dn * 0.85) / 2 }, b: holeRef });
  }
  const s = await solveAsm({ ...d, components: [...(d.components ?? []), ...comps], mates: [...(d.mates ?? []), ...mates] }, env);
  const st = s.status[mScrew.id];
  const sc = s.doc.components!.find((c) => c.id === screw.id)!;
  log.push(
    tr("{0} šroub „{1}“ ({2}) do díry {3} komponenty „{4}“ (Ø{5}, délka díry {6} mm){7}{8} · vazba Souosost: {9} · {10}{11}", st === "ok" ? "✓" : "⚠", sc.name, stack.screw.props?.number ?? `${stack.size}×${stack.length}`, faceRefText(row), C.name, fmt(info.radius * 2), fmt(Math.abs(t1 - t0)), stack.washer ? tr(" + podložka") : "", stack.nut ? tr(" + matice") : "", STATUS_WORD(st), posText(sc), note ? tr(" (vybrána {0})", note) : ""),
  );
  return { doc: s.doc, log, changed: true, mateStatus: s.status };
}
