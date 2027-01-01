/**
 * Automatizační rozhraní pro AI agenty – provedení se stavem aplikace (prohlížeč):
 *  - textové příkazy z agent-api.ts (řez, styl zobrazení, barva ploch, akce rozšíření, analýzy, formařské nástroje),
 *  - metody `window.mcad`: importFile, screenshot, compare, share, settings / setSettings, selection / select /
 *    clearSelection, action, export skici DXF (`exportFile("dxf")`) a save (projekt .mcad bez dialogu, agent-out-host.ts).
 * Aplikace (cad-app.tsx) předá přístup ke svému stavu objektem `ApiHost` (obnovuje se při každém vykreslení).
 */
import { ownExt } from "@/cad/w28jmeno/old-name";
import { findComp } from "@/cad/agent-asm";
import { isEmptyDoc } from "@/cad/engine/files";
import { lightView, setLightView } from "@/cad/w26vykon/light-view";
import { shareContent } from "@/cad/engine/share-content";
import { shareSnap } from "@/cad/share-stale";
import type { Dispatch, SetStateAction } from "react";
import { cad } from "@/cad/client";
import { cadLocale, tr } from "@/cad/i18n";
import { selectFaces, type McadApi } from "@/cad/agent";
import { pendingSelection } from "@/cad/agent-select";
import type { AppWhat } from "@/cad/agent-app";
import {
  applySettingsPatch,
  bytesToBase64,
  captureActionApi,
  checkScreenshotOptions,
  fileLine,
  parseSelectionId,
  resolveAction,
  apiActions,
  sectionReport,
  shotSize,
  type ApiCmd,
  type CapturedFile,
  type CompareApiOptions,
  type CompareApiResult,
  type ImportFileInput,
  type McadApiExt,
  type Screenshot,
  type ScreenshotOptions,
  type SelectionEntry,
  type ShareApiOptions,
  type ViewBg,
  type ViewMouse,
} from "@/cad/agent-api";
import { shrinkageStep } from "@/cad/mold";
import { moldBody, moldStep, moldWhat } from "@/cad/mold-step";
import { meshAnalysisLine } from "@/cad/analysis-report";
import { prepareImport } from "@/cad/formats/import";
import { b64ToBytes, dataBytes, internBlobs } from "@/cad/blobs";
import { stripModelRev } from "@/cad/engine/project-json";
import { appAttachments, attachBytes, type AttachInput } from "@/cad/engine/attachments";
import { referenceStore } from "@/cad/reference/store";
import { parseReferenceLine } from "@/cad/reference/parse";
import { createShareLink, shareMessage, SHARE_DEFAULT_DAYS, type ShareOptions } from "@/cad/share";
import { RIGHTS, type Right } from "@/cad/w28omezeni/rights";
import { booleansInexact, compareOk, compareReportCsv, compareReportText, regionHint, regionList } from "@/cad/compare-report";
import type { CompareOptions, ReferenceFile } from "@/cad/compare";
import { distanceColors } from "@/cad/mesh-distance";
import { projectionRange, type PlaneMesh, type SectionState } from "@/cad/section-plane";
import { capSummary } from "@/cad/section-cap";
import { sketchToDxf } from "@/cad/sketch";
import { loadSettings, type Settings } from "@/cad/settings";
import { uid, type AsmComponent, type BuildResult, type CadDoc, type Feature, type SketchEntity, type Vec3 } from "@/cad/types";
import { getExtUi, type ExtActionApi } from "./ext";
import { getSketchDrawOpts, getSketchSnaps, setSketchDrawOpt, setSketchSnap } from "./sketcher";
import { snapStateText, type SnapMode } from "@/cad/agent-sketch-tools";
import { isCrossingDrag } from "@/cad/box-select";
import { applyBoxSel, boxThrough, setBoxThrough } from "./box-pick-3d";
import { runCatalog } from "@/cad/agent-catalog";
import { deleteBySelection } from "@/cad/delete-selection";
import { viewStatusLine } from "@/cad/soft-view";
import { asmImportOutcome, partImportOutcome, subassemblyComponent, type PendingImport } from "./import-watch";
import { flattenLeaves } from "./asm-flatten";
import { paintDoc } from "@/cad/asm-color";
import { compRef, leafByRef } from "./leaf-ref";
import type { DraftSetup, SurfaceSetup } from "./mold-panel";
import { setSurfOverlay } from "./surf-overlay";
import { rememberLink, saveProjectFile } from "./agent-out-host";
import type { McadOutApi } from "@/cad/agent-out";
import type { DrawingExtras } from "@/cad/drawing-agent";
import type { CompareView } from "./compare-dialog";
import { FILTER_LABEL, type SelFilter, type SelItem } from "./selection";
import type { DisplayMode, Section, ViewName, ViewportHandle } from "./viewport";
import { quiet } from "@/cad/w28hlaseni/quiet";
import { readProjectText } from "@/cad/w28rychlost/pack-file";

type SketchFeature = Extract<Feature, { type: "sketch" }>;

/** Přístup ke stavu aplikace (cad-app.tsx). Funkce čtou vždy poslední vykreslený stav. */
export type ApiHost = {
  /** omezení příjemce sdíleného odkazu (SO28) */
  limitOf?: (d: CadDoc, r: readonly Right[]) => Pick<ShareOptions, "limit">;
  doc: () => CadDoc;
  /** výsledek stavby zobrazeného dílu (u sestavy null) */
  result: () => BuildResult | null;
  vp: () => ViewportHandle | null;
  /** otevřená skica ve skicáři */
  sketch: () => SketchFeature | null;
  openSketch: (id: string) => void;
  prefs: () => Settings;
  applySettings: (s: Settings) => void;
  /** styl 3D okna; `persist` = uložit do nastavení (jako Zobrazení ▸ styl), jinak jen dočasně (snímek) */
  setDisplay: (m: DisplayMode, persist: boolean) => void;
  /** CSS pozadí pracovní plochy (snímek s „background: current“) */
  bgCss: () => string;
  section: () => Section;
  setSection: (s: Section) => void;
  /** sítě pro rozsah řezu (díl nebo komponenty sestavy) */
  sectionItems: () => PlaneMesh[];
  explode: () => number;
  setExplode: (v: number) => void;
  hintsOn: () => boolean;
  setHints: (on: boolean) => void;
  selection: () => SelItem[];
  setSelection: (s: SelItem[]) => void;
  inspect: (it: SelItem | null) => void;
  setAsmSel: (id: string | null) => void;
  /** výsledek stavby listové komponenty sestavy (id jako u výběru, podsestavy „a/b“) */
  leafResult: (leafId: string) => BuildResult | undefined;
  setDraft: Dispatch<SetStateAction<DraftSetup>>;
  setSurface: Dispatch<SetStateAction<SurfaceSetup>>;
  setPartingZ: (p: { z: number; perimeter: number } | null) => void;
  /** mapa porovnání do 3D okna; `src` = dokument (klíč záložky + dokument), pro který porovnání vzniklo – jinde se nekreslí */
  setCmpView: (v: CompareView | null, src?: { key: string; doc: CadDoc }) => void;
  commit: (d: CadDoc) => void;
  openDocInTab: (d: CadDoc) => string;
  insertComponent: (c: AsmComponent) => void;
  insertPart: (d: CadDoc, group?: string) => void;
  docId: () => string;
  setPending: (p: PendingImport | null) => void;
  /** výsledky dílů otevřené sestavy, když jsou načtené všechny (jinak null) */
  asmParts: () => (BuildResult | undefined)[] | null;
  /** vlna 26 (B3): kolik dílů čeká, protože je plná paměť na zobrazení */
  asmHeld?: () => number;
  /** textový stav dokumentu (jako window.mcad.status) */
  status: () => Promise<string>;
  exportModel: (format: string) => Promise<void>;
  /** hmotnost, kusovník a balónky pro razítko výkresu (výstupy z konzole – agent-out-host.ts) */
  drawEnv?: () => DrawingExtras;
  /** projekt uložen (neuložené změny = žádné) */
  markSaved?: (d: CadDoc) => void;
  /** hotové tvary dílů sestavy do ukládaného souboru (VE28-08) */
  shapes?: import("./agent-out-host").OutHost["shapes"];
  /** a2 (kolo 4): zobrazení modelu (WebGL / softwarový náhled) – hláška `zobraz pravoúhlá|perspektiva` */
  viewEnv?: () => "webgl" | "soft" | "none";
  /** a2 (kolo 4, NA-003): filtr výběru 3D okna */
  pickFilter?: () => SelFilter;
  setPickFilter?: (f: SelFilter) => void;
  /** a2 (kolo 4, TV-035): prvek otevřený ve formuláři a komponenta vybraná ve stromu (tlačítko Smazat) */
  activeFeature?: () => string | null;
  asmSel?: () => string | null;
  /** vlna 24, kolo 4 (DA-028 až DA-031): okno programu – paleta (s hledaným textem), úvodní obrazovka, dokumentace / příručka
   *  v nové záložce prohlížeče; false = prohlížeč záložku zablokoval */
  openApp?: (what: AppWhat, query?: string) => boolean;
};

/* ───────────────────────── pomocné ───────────────────────── */
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** počká na vykreslení změn stavu Reactu (dva snímky, nejvýš ~0,3 s i ve skryté kartě) */
async function settle(ms = 120) {
  for (let i = 0; i < 2; i++) await Promise.race([new Promise<void>((r) => requestAnimationFrame(() => r())), sleep(150)]);
  await sleep(ms);
}
async function waitFor(cond: () => boolean, timeoutMs: number, what: string) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > timeoutMs) throw new Error(tr("{0} – nedokončeno do {1} s", what, Math.round(timeoutMs / 1000)));
    await sleep(200);
  }
}
const safeName = (s: string) => (s || "model").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(0, 60);
function base64ToBytes(s: string): Uint8Array {
  const b = atob(s.replace(/^data:[^,]*,/, "").replace(/\s+/g, ""));
  const u8 = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i);
  return u8;
}
const extOf = (name: string) => ownExt((/\.([^.]+)$/.exec(name)?.[1] ?? "").toLowerCase());
const isPartDoc = (d: CadDoc) => d.kind !== "assembly";
const emptyDocLike = (d: CadDoc) => !d.features.length && !d.components?.length;
const BG_LABEL: Record<ViewBg, string> = { auto: "Podle motivu", blue: "Modrošedý přechod", light: "Světlý", dark: "Grafit", white: "Bílý (tisk)" };
const MOUSE_LABEL: Record<ViewMouse, string> = { zw3d: "ZW3D – pravé otáčí, prostřední posouvá", solidworks: "SolidWorks – prostřední otáčí, Ctrl+prostř. posouvá", simple: "Touchpad – levé otáčí, pravé posouvá" };
const DISPLAY_LABEL: Record<DisplayMode, string> = { shadedEdges: "Stínovaný s hranami", shaded: "Stínovaný", wireframe: "Drátový", hiddenLine: "Skryté hrany", xray: "Průhledný" };
const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** bod po umístění maticí 4×4 (po sloupcích) */
const place = (m: ArrayLike<number>, p: Vec3): Vec3 => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];

/** těleso dílu pro analýzy (síť a obálka) – z dokumentu, se kterým právě pracuje agent */
async function bodyOf(d: CadDoc, what: string): Promise<BuildResult & { mesh: NonNullable<BuildResult["mesh"]>; metrics: NonNullable<BuildResult["metrics"]> }> {
  if (!isPartDoc(d)) throw new Error(tr("{0}: otevřený dokument je sestava – formařské nástroje a analýzy pracují s dílem", what));
  const r = await cad.build(d);
  if (!r.mesh || !r.metrics || !r.mesh.triangles.length) throw new Error(tr("{0}: díl nemá těleso – nejdřív vytvořte tvar", what));
  return r as BuildResult & { mesh: NonNullable<BuildResult["mesh"]>; metrics: NonNullable<BuildResult["metrics"]> };
}

/* ───────────────────────── skica → DXF ───────────────────────── */
function sketchDxf(host: ApiHost, doc: CadDoc, name?: string): CapturedFile & { sketch: SketchFeature } {
  const sketches = doc.features.filter((f): f is SketchFeature => f.type === "sketch");
  let sk: SketchFeature | undefined;
  if (name) {
    sk = sketches.find((s) => s.id === name || s.name.toLowerCase() === name.toLowerCase());
    if (!sk) throw new Error(tr("skica „{0}“ v dokumentu není – skici: {1}", name, sketches.map((s) => s.name).join(", ") || "—"));
  } else {
    const open = host.sketch();
    sk = (open && sketches.find((s) => s.id === open.id)) || sketches[sketches.length - 1];
    if (!sk) throw new Error(tr("dokument nemá žádnou skicu k exportu DXF"));
  }
  if (!sk.entities.length) throw new Error(tr("skica „{0}“ je prázdná", sk.name));
  const u8 = new TextEncoder().encode(sketchToDxf(sk.entities));
  return { name: `${safeName(sk.name)}.dxf`, mime: "application/dxf", bytes: u8.length, base64: bytesToBase64(u8), sketch: sk };
}

/* ───────────────────────── akce rozšíření ───────────────────────── */
const FILE_ACTIONS = new Set(["sheet.dxf", "sheet.svg", "sketch.dxf"]);
/** Spustí akci rozšíření se zachytávacím API (bez okna a bez stažení). `d` = dokument, se kterým pracuje agent. */
async function runAction(host: ApiHost, id: string, d?: CadDoc, arg?: string): Promise<{ label: string; log: string; files: CapturedFile[] }> {
  const a = resolveAction(id);
  const doc = d ?? host.doc();
  if (a.id === "sketch.dxf") {
    const f = sketchDxf(host, doc);
    return { label: a.label, log: tr("Export skici „{0}“ ({1} entit) do DXF", f.sketch.name, f.sketch.entities.length), files: [{ name: f.name, mime: f.mime, bytes: f.bytes, base64: f.base64 }] };
  }
  const ui = getExtUi(a.id);
  if (!ui?.action) throw new Error(tr("akce „{0}“ nemá v této verzi provedení", a.label));
  const result = isPartDoc(doc) ? (d ? await cad.build(doc).catch((bug0) => quiet(bug0, "agent-api-host.result", null)) : (host.result() ?? (await cad.build(doc).catch((bug0) => quiet(bug0, "agent-api-host.result.2", null))))) : null;
  let notices = 0;
  const cap = captureActionApi<Omit<ExtActionApi, "flash" | "notice" | "download">>({ doc, result, selection: host.selection(), commit: host.commit, exportModel: host.exportModel, arg });
  const notice = cap.api.notice;
  cap.api.notice = (t, b) => {
    notices++;
    notice(t, b);
  };
  await ui.action(cap.api);
  const out = await cap.done();
  if (FILE_ACTIONS.has(a.id) ? !out.files.length : !notices) throw new Error(tr("akce „{0}“ nic nevytvořila: {1}", a.label, out.log || tr("bez hlášky")));
  return { label: a.label, ...out };
}

/* ───────────────────────── textové příkazy ───────────────────────── */
export type ApiRun = { log: string[]; doc?: CadDoc; added?: Feature[]; open?: CadDoc };

/** Provede příkaz z agent-api.ts nad dokumentem `d`, se kterým pracuje běh textových příkazů. */
export async function runApiCmd(cmd: ApiCmd, d: CadDoc, host: ApiHost): Promise<ApiRun> {
  switch (cmd.kind) {
    case "section": {
      let items = host.sectionItems();
      let bbox: [Vec3, Vec3] | null = null;
      if (isPartDoc(d)) {
        const r = await cad.build(d);
        if (!r.mesh || !r.metrics) throw new Error(tr("řez: díl nemá těleso"));
        items = [r.mesh];
        bbox = r.metrics.bbox;
      }
      if (!items.length) throw new Error(tr("řez: v okně není žádný model"));
      const av: Vec3 = cmd.axis === "X" ? [1, 0, 0] : cmd.axis === "Y" ? [0, 1, 0] : [0, 0, 1];
      const range = projectionRange(items, av);
      const offset = cmd.offset ?? (range ? Math.round(((range[0] + range[1]) / 2) * 100) / 100 : 0);
      const s: SectionState = { axis: cmd.axis, offset, flip: cmd.flip };
      host.setSection(s);
      const out = sectionReport(s, bbox ?? (range ? ([av.map((c) => c * range[0]), av.map((c) => c * range[1])] as [Vec3, Vec3]) : null));
      // vlna 22: v sestavě věta o čelech řezu (stejné pravidlo jako 3D okno, @/cad/section-cap)
      const caps = isPartDoc(d) ? "" : capSummary(items.length, host.prefs().display);
      const line = caps ? `${out} · ${caps}` : out;
      return { log: [range && (offset < range[0] - 1e-6 || offset > range[1] + 1e-6) ? line + tr(" – ⚠ poloha je mimo model, řez nic neukáže") : line] };
    }
    case "sectionOff":
      host.setSection(null);
      return { log: [sectionReport(null)] };
    case "display":
      host.setDisplay(cmd.mode, true);
      return { log: [tr("✓ styl zobrazení: {0}", tr(DISPLAY_LABEL[cmd.mode]))] };
    case "fit":
      host.vp()?.fit();
      return { log: [tr("✓ pohled přizpůsoben modelu")] };
    case "viewPref": {
      // a2 (kolo 4, ZO-015/018/019): tytéž volby jako tlačítka karty Zobrazení – uloží se do Nastavení (platí i pro další díly)
      host.applySettings(applySettingsPatch(host.prefs(), cmd.patch));
      const p = cmd.patch;
      const out: string[] = [];
      if (p.ortho !== undefined) out.push(tr("✓ promítání: {0}", p.ortho ? tr("pravoúhlá") : tr("perspektiva")), viewStatusLine(host.viewEnv?.() ?? "webgl", { ortho: p.ortho }));
      if (p.bg) out.push(tr("✓ pozadí 3D okna: {0}", tr(BG_LABEL[p.bg])));
      if (p.mouse) out.push(tr("✓ ovládání myši: {0}", tr(MOUSE_LABEL[p.mouse])));
      return { log: out };
    }
    case "lightView": {
      // vlna 27 (VS27-03): tytéž volby jako Zobrazení → Odlehčit; mění jen 3D okno
      const c = cmd.cmd;
      if (c.on !== undefined && c.what === "motion") setLightView({ motion: c.on });
      if (d.kind !== "assembly" && (c.what === "std" || c.what === "focus")) throw new Error(tr("zobraz odlehčit: normálie a podsestavu jde skrýt jen v sestavě"));
      const here = lightView().doc === host.docId();
      if (c.what === "std" && c.on !== undefined) setLightView({ doc: host.docId(), std: c.on, ...(here ? {} : { focus: null }) });
      if (c.what === "focus") {
        setLightView({ doc: host.docId(), focus: findComp(d, c.name ?? "").id, ...(here ? {} : { std: false }) });
      }
      if (c.what === "off") setLightView({ motion: false, std: false, focus: null });
      const v = lightView();
      const mine = v.doc === host.docId();
      const name = mine && v.focus ? (d.components?.find((x) => x.id === v.focus)?.name ?? "") : "";
      return { log: [`lightview motion=${v.motion ? "on" : "off"} std=${mine && v.std ? "hidden" : "shown"} only=${name ? JSON.stringify(name) : "all"}`, tr("✓ odlehčení: při otáčení {0}, normálie {1}, {2}", v.motion ? tr("jen velké díly") : tr("všechny díly"), mine && v.std ? tr("skryté") : tr("vidět"), name ? tr("jen „{0}“", name) : tr("celá sestava"))] };
    }
    case "pickFilter": {
      // a2 (kolo 4, NA-003): filtr výběru (co se vybírá kliknutím) a „Okno vybírá i skryté“ – jako nabídka Filtr
      const isAsm = d.kind === "assembly";
      if (cmd.filter) {
        if (isAsm && cmd.filter === "feature") throw new Error(tr("filtr prvek je jen v dílu – v sestavě: vše | plocha | hrana | bod | těleso | komponenta | podsestava"));
        if (!isAsm && (cmd.filter === "component" || cmd.filter === "subasm")) throw new Error(tr("filtr {0} je jen v sestavě – v dílu: vše | prvek | plocha | hrana | bod | těleso", tr(FILTER_LABEL[cmd.filter]).toLowerCase()));
        if (!host.setPickFilter) throw new Error(tr("filtr výběru: tato verze aplikace ho textem nastavit neumí"));
        host.setPickFilter(cmd.filter);
      }
      if (cmd.through !== undefined) setBoxThrough(cmd.through);
      const f = cmd.filter ?? host.pickFilter?.() ?? "all";
      const th = cmd.through ?? boxThrough();
      return { log: [tr("{0} filtr výběru: {1} · okno vybírá i skryté: {2}", cmd.filter || cmd.through !== undefined ? "✓" : "=", tr(FILTER_LABEL[f]), th ? tr("ano") : tr("ne"))] };
    }
    case "deleteSel": {
      // a2 (kolo 4, TV-035): tlačítko Smazat nad aktuálním výběrem (stejné větve jako deleteSelection v cad-app.tsx)
      const r = deleteBySelection(d, currentSel(host), { active: host.activeFeature?.() ?? null, asmSel: host.asmSel?.() ?? null });
      setSel(host, []);
      host.inspect(null);
      return { doc: r.doc, added: r.added, log: r.log };
    }
    case "select": {
      // výběr textem (jako klik): indexy se ověří proti dokumentu tohoto běhu (díl se mohl právě změnit)
      const res = isPartDoc(d) ? await cad.build(d).catch((bug0) => quiet(bug0, "agent-api-host.res", null)) : null;
      select(host, cmd.ids, { additive: cmd.additive }, res);
      const list = selectionOf(host);
      const ids = list.map((x) => x.id);
      // textové příkazy výběr nečtou (zaoblit 3 = všechny hrany) – návod, jak vybrané entity zadat čísly
      const edges = list.filter((x) => x.kind === "edge" && !x.compId).map((x) => x.id);
      const faces = list.filter((x) => x.kind === "face" && !x.compId).map((x) => x.id);
      const ex = [...(edges.length ? [tr("zaoblit {0} hrany {1}", 2, edges.join(";"))] : []), ...(faces.length ? [tr("skica plocha {0}", faces[0])] : [])];
      return { log: [tr("✓ výběr: {0} ({1}) – převezmou ho tlačítka Zaoblit / Sražení / Skica na pásu karet a „+ aktuální výběr“ ve formulářích; textové příkazy výběr nečtou{2}", ids.join(", "), ids.length, ex.length ? tr(" – textem: {0}", ex.join(" · ")) : "")] };
    }
    case "selectClear":
      setSel(host, []);
      host.inspect(null);
      return { log: [tr("✓ výběr zrušen")] };
    case "selectShow": {
      const list = selectionOf(host).map((x) => (x.title && x.kind === "vertex" ? `${x.id} ${x.title}` : x.id));
      return { log: [list.length ? tr("Výběr: {0}", list.join(", ")) : tr("Výběr je prázdný – klik do modelu, vyber F3 E2 nebo window.mcad.select([…])")] };
    }
    case "faceColor": {
      if (!isPartDoc(d)) throw new Error(tr("barva plochy: otevřený dokument je sestava – barvu ploch lze měnit v dílu"));
      const t = await cad.topology(d);
      if (!t) throw new Error(tr("barva plochy: díl nemá těleso"));
      let faces = cmd.faces;
      if (cmd.rule.length) {
        faces = selectFaces(cmd.rule, t.faces, t.bbox);
        if (!faces.length) throw new Error(tr("žádná plocha neodpovídá pravidlu „{0}“ (ploch celkem {1})", cmd.rule.join(" "), t.faces.length));
      }
      const bad = faces.filter((i) => i >= t.faces.length);
      if (bad.length) throw new Error(tr("plocha F{0} v tělese není – plochy F1 až F{1} (popisky pro výběr / window.mcad.hints())", bad[0] + 1, t.faces.length));
      const fc = { ...(d.faceColors ?? {}) };
      for (const i of faces) {
        if (cmd.color) fc[i] = cmd.color;
        else delete fc[i];
      }
      const ids = faces.map((i) => `F${i + 1}`).join(", ");
      return { doc: { ...d, faceColors: fc }, log: [cmd.color ? tr("✓ barva ploch {0} = {1} ({2} ploch)", ids, cmd.color, faces.length) : tr("✓ barva ploch {0} – výchozí (barva tělesa)", ids), ...(d.mbd?.on ? [tr("Barvy podle tolerancí jsou zapnuté – ruční barva se ukáže až po jejich vypnutí (okno Bez výkresu).")] : [])] };
    }
    case "action": {
      if (!cmd.id) return { log: [tr("Akce: {0}", apiActions().map((a) => `${a.id} (${a.label})`).join(", "))] };
      const r = await runAction(host, cmd.id, d, cmd.arg);
      return { log: [tr("✓ akce {0}", r.label), ...(r.log ? r.log.split("\n") : []), ...r.files.map(fileLine)] };
    }
    case "analyze": {
      if (cmd.what === "off") {
        host.setDraft((x) => ({ ...x, on: false }));
        host.setSurface((x) => ({ ...x, mode: "none" }));
        host.setCmpView(null);
        return { log: [tr("✓ barevné analýzy vypnuty")] };
      }
      if (cmd.what === "hide") {
        // SURF-39 (vlna 24 r4): totéž jako tlačítko „Skrýt barvy a hřebeny“ – mapa ploch (zebra / křivost) zůstává
        setSurfOverlay(null);
        return { log: [tr("✓ barvy hran a hřebeny křivosti skryté – mapa ploch zůstává (vypne ji analýza vyp)")] };
      }
      if (cmd.what === "zebra") {
        if (!isPartDoc(d)) throw new Error(tr("analýza: otevřený dokument je sestava – formařské nástroje a analýzy pracují s dílem"));
        host.setDraft((x) => ({ ...x, on: false }));
        host.setSurface((x) => ({ ...x, mode: "zebra" }));
        return { log: [tr("✓ zebra pruhy zapnuty (návaznost ploch) – analýza vyp je vypne")] };
      }
      const r = await bodyOf(d, tr("analýza"));
      const shown = tr(" – barevná mapa zapnuta (analýza vyp ji vypne)");
      // text výsledku je společný s CLI (analysis-report.ts, TXT-09)
      const line = meshAnalysisLine(cmd, r.mesh) + (cmd.show ? shown : "");
      if (cmd.show && cmd.what === "draft") {
        host.setSurface((x) => ({ ...x, mode: "none" }));
        host.setDraft((x) => ({ ...x, on: true, pull: unit(cmd.dir), minDeg: cmd.min, pullDef: undefined, pullFlip: undefined, pullRaw: undefined }));
      } else if (cmd.show && cmd.what === "thickness") {
        host.setDraft((x) => ({ ...x, on: false }));
        host.setSurface({ mode: "thickness", limit: cmd.limit });
      } else if (cmd.show) {
        host.setDraft((x) => ({ ...x, on: false }));
        host.setSurface((x) => ({ ...x, mode: "curvature" }));
      }
      return { log: [line] };
    }
    case "parting":
    case "ejectors":
    case "cooling": {
      // R4O2-14: výpočet sdílí engine bez aplikace (mold-step.ts) – aplikace navíc ukáže řez dělicí rovinou
      const r = await moldBody(d, moldWhat(cmd), (x) => cad.build(x));
      const res = moldStep(cmd, d, { mesh: r.mesh, bbox: r.metrics.bbox }, true);
      if (res.section) host.setSection(res.section);
      if (res.partingZ !== undefined) host.setPartingZ(res.partingZ);
      return { log: res.log, ...(res.doc ? { doc: res.doc } : {}), ...(res.added ? { added: res.added } : {}), ...(res.open ? { open: res.open } : {}) };
    }
    case "shrinkage": {
      // jen dokument – stejný krok jako CLI (mold.ts shrinkageStep, TXT-02)
      return shrinkageStep(d, cmd.pct, cmd.label);
    }
    case "snap": {
      // přepínače skicáře: panel uchopení, ⋯ vodítka, AV (= Nastavení „Automatické vazby“), Kóty, Přichytit k mřížce (Nastavení) –
      // tentýž stav jako tlačítka, pamatuje se jako klik (vlna 24, kolo 4 – SK-051, SK-056 až SK-067)
      const p0 = host.prefs();
      const s0 = getSketchSnaps();
      const before: Record<SnapMode, boolean> = { end: s0.end, mid: s0.mid, center: s0.center, quad: s0.quad, int: s0.int, near: s0.near, perp: s0.perp, tan: s0.tan, origin: s0.origin, grid: p0.snapGrid && s0.grid, infer: s0.infer, auto: s0.auto, dims: getSketchDrawOpts().autoDim };
      if (!cmd.modes.length) return { log: [`= ${tr("uchopení")}: ${snapStateText(before)}`] };
      const after = { ...before };
      let prefs = p0;
      for (const m of cmd.modes) {
        const v = cmd.on ?? !before[m];
        after[m] = v;
        if (m === "grid") {
          prefs = { ...prefs, snapGrid: v };
          if (v && !s0.grid) setSketchSnap("grid", true);
        } else if (m === "auto") prefs = { ...prefs, autoConstraints: v };
        else if (m === "dims") setSketchDrawOpt("autoDim", v);
        else setSketchSnap(m, v);
      }
      if (prefs !== p0) host.applySettings(prefs);
      return { log: [`✓ ${tr("uchopení")}: ${snapStateText(after, cmd.modes)}${cmd.on === null ? tr(" (přepnuto)") : ""}`] };
    }
    case "catalog":
      // a2 (kolo 4): provádí engine (engine/ops/api.ts) – sem se dostane jen při přímém volání hostitele
      return { log: runCatalog(cmd.cmd) };
    case "example":
      return { log: [] }; // ukázku otevře engine sám (engine/ops/app.ts)
    case "explode": {
      // ASM-VIEW-001: totéž jako tlačítko Rozložit / Složit a posuvník panelu Rozložený pohled (0–300 %)
      if (isPartDoc(d)) throw new Error(tr("rozložený pohled má jen sestava"));
      host.setExplode(cmd.pct / 100);
      return { log: [cmd.pct ? tr("✓ rozložený pohled {0} % (posuvník 0–300 %; sestava složit = zpět)", cmd.pct) : tr("✓ sestava složena (rozložení 0 %)")] };
    }
    case "app": {
      // vlna 24, kolo 4 (DA-028 až DA-031): Data › Program textem
      if (!cmd.what) return { log: [] };
      const ok = host.openApp?.(cmd.what, cmd.query) ?? false;
      if (cmd.what === "palette") return { log: [ok ? (cmd.query ? tr("✓ paleta příkazů otevřena – hledá „{0}“", cmd.query) : tr("✓ paleta příkazů otevřena (Ctrl+K)")) : tr("ℹ paletu příkazů se nepodařilo otevřít")] };
      if (cmd.what === "start") return { log: [ok ? tr("✓ úvodní obrazovka otevřena") : tr("ℹ úvodní obrazovku se nepodařilo otevřít")] };
      const what = cmd.what === "docs" ? tr("dokumentace") : cmd.what === "assistants" ? tr("stránka MCAD pro AI asistenty") : tr("příručka PDF");
      return { log: [ok ? tr("✓ {0} otevřena v nové záložce prohlížeče", what) : tr("ℹ prohlížeč novou záložku zablokoval ({0}) – adresa je výše", what)] };
    }
    case "settings":
      // `nastavení …` provádí engine (engine/ops/settings.ts) a aplikace jen použije výsledek (háček settings)
      throw new Error(tr("nastavení: příkaz provádí běh textových příkazů"));
  }
}

/* ───────────────────────── snímek ───────────────────────── */
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error(tr("snímek se nepodařilo načíst jako obrázek")));
    img.src = src;
  });
}
/** pozadí podle CSS pracovní plochy (lineární / radiální přechod nebo barva) */
function paintBackground(ctx: CanvasRenderingContext2D, css: string, w: number, h: number) {
  const stops = [...css.matchAll(/(#[0-9a-f]{3,8})\s*(\d+(?:\.\d+)?)?%?/gi)].map((m, i, all) => ({ c: m[1], at: m[2] !== undefined ? Number(m[2]) / 100 : i / Math.max(1, all.length - 1) }));
  if (stops.length < 2) {
    ctx.fillStyle = stops[0]?.c ?? "#ffffff";
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const g = /radial/.test(css) ? ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2) : ctx.createLinearGradient(0, 0, 0, h);
  for (const s of stops) g.addColorStop(Math.min(1, Math.max(0, s.at)), s.c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}
/** složí snímek: pozadí, obrázek „contain“, popisky entit; vrátí PNG base64 */
async function compose(src: string, o: ScreenshotOptions, bg: string, hints: { id: string; x: number; y: number }[], hintScale: number): Promise<Screenshot> {
  const img = await loadImage(src);
  const { width, height } = shotSize(img.naturalWidth || img.width, img.naturalHeight || img.height, o);
  const cv = document.createElement("canvas");
  cv.width = width;
  cv.height = height;
  const ctx = cv.getContext("2d");
  if (!ctx) throw new Error(tr("snímek: prohlížeč nedovolil kreslit do plátna"));
  if (o.background === "current") paintBackground(ctx, bg, width, height);
  else {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  const k = Math.min(width / sw, height / sh);
  const dx = (width - sw * k) / 2;
  const dy = (height - sh * k) / 2;
  ctx.drawImage(img, dx, dy, sw * k, sh * k);
  if (hints.length) {
    const fs = Math.max(9, Math.round(10 * k * hintScale));
    ctx.font = `600 ${fs}px sans-serif`;
    ctx.textBaseline = "middle";
    for (const hh of hints) {
      const x = dx + hh.x * hintScale * k;
      const y = dy + hh.y * hintScale * k;
      const tw = ctx.measureText(hh.id).width + 6;
      ctx.fillStyle = hh.id.startsWith("F") ? "rgba(37,99,235,0.92)" : hh.id.startsWith("E") ? "rgba(224,57,48,0.92)" : "rgba(31,41,51,0.92)";
      ctx.fillRect(x - tw / 2, y - fs * 0.65, tw, fs * 1.3);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(hh.id, x - tw / 2 + 3, y);
    }
  }
  const url = cv.toDataURL("image/png");
  return { mime: "image/png", width, height, base64: url.slice(url.indexOf(",") + 1) };
}
/** snímek skicáře: SVG plátna skici → PNG */
async function sketchShot(o: ScreenshotOptions): Promise<Screenshot> {
  const svg = document.querySelector("svg[data-sketch-canvas]") as SVGSVGElement | null;
  if (!svg) throw new Error(tr("screenshot: skicář není zobrazený"));
  const r = svg.getBoundingClientRect();
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(Math.round(r.width)));
  clone.setAttribute("height", String(Math.round(r.height)));
  if (!clone.getAttribute("viewBox")) clone.setAttribute("viewBox", `0 0 ${Math.round(r.width)} ${Math.round(r.height)}`);
  // podklad (obrázek z paměti prohlížeče) se do snímku nevloží – obrázek SVG nesmí načítat cizí zdroje
  clone.querySelectorAll("image").forEach((x) => x.remove());
  const xml = new XMLSerializer().serializeToString(clone);
  return compose("data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml), { ...o, background: o.background ?? "white" }, "#fbfcfd", [], 1);
}

async function screenshot(h: () => ApiHost, o0?: ScreenshotOptions): Promise<Screenshot> {
  const o = checkScreenshotOptions(o0);
  const target = o.target ?? "auto";
  if (target === "sketch" || (target === "auto" && h().sketch())) {
    if (!h().sketch()) throw new Error(tr("screenshot: není otevřená skica (target: \"sketch\")"));
    return sketchShot(o);
  }
  const vp = h().vp();
  if (!vp) throw new Error(tr("screenshot: 3D okno není připravené"));
  const saved = { display: h().prefs().display, section: h().section(), explode: h().explode(), hints: h().hintsOn(), cam: vp.camera?.() ?? null };
  const changed = { display: false, section: false, explode: false, hints: false };
  try {
    if (o.display && o.display !== saved.display) {
      h().setDisplay(o.display, false);
      changed.display = true;
    }
    if (o.section !== undefined) {
      h().setSection(o.section ? { axis: o.section.axis, offset: o.section.offset, flip: !!o.section.flip } : null);
      changed.section = true;
    }
    if (o.explode !== undefined && !isPartDoc(h().doc())) {
      h().setExplode(o.explode);
      changed.explode = true;
    }
    if (o.hints && !saved.hints) {
      h().setHints(true);
      changed.hints = true;
    }
    if (changed.display || changed.section || changed.explode || changed.hints) await settle(250);
    const v = o.view ?? "current";
    if (v !== "current") h().vp()?.setView(v as ViewName);
    else if (o.fit) h().vp()?.fit();
    if (v !== "current" || o.fit || o.hints) await settle(o.hints ? 450 : 120);
    const cur = h().vp();
    const src = cur?.snapshot() ?? null;
    if (!src) throw new Error(tr("screenshot: 3D okno nemá co vyfotit (žádný model nebo okno ještě není připravené)"));
    const hints = o.hints ? (cur?.hintList() ?? []) : [];
    return await compose(src, o, h().bgCss(), hints, Math.min(window.devicePixelRatio || 1, 2));
  } finally {
    if (changed.display) h().setDisplay(saved.display, false);
    if (changed.section) h().setSection(saved.section);
    if (changed.explode) h().setExplode(saved.explode);
    if (changed.hints) h().setHints(false);
    if (saved.cam) h().vp()?.setCamera?.(saved.cam);
  }
}

/* ───────────────────────── import souboru ───────────────────────── */
function toFile(f: ImportFileInput): File {
  if (typeof File !== "undefined" && f instanceof File) return f;
  const o = f as { name?: unknown; base64?: unknown; text?: unknown } | null;
  if (!o || typeof o.name !== "string" || !o.name.trim()) throw new Error(tr("importFile potřebuje {0}, {1} nebo File", "{ name, base64 }", "{ name, text }"));
  if (typeof o.base64 === "string") return new File([base64ToBytes(o.base64) as BlobPart], o.name);
  if (typeof o.text === "string") return new File([o.text], o.name);
  throw new Error(tr("importFile: chybí obsah souboru – {0} nebo {1}", "base64", "text"));
}

async function importFile(h: () => ApiHost, input: ImportFileInput, opts?: { as?: "auto" | "tab" | "component" | "sketch" | "draft" }): Promise<string> {
  const as = opts?.as ?? "auto";
  if (!["auto", "tab", "component", "sketch", "draft"].includes(as)) throw new Error(tr("importFile: volba as je {0}", "auto | tab | component | sketch | draft"));
  let file = toFile(input);
  if (as === "draft" && !/\.(dxf|dwg)$/i.test(file.name)) throw new Error(tr("importFile: as \"draft\" (2D výkres) je jen pro DXF / DWG – {0} otevřete s as auto | tab | component", file.name));
  // DXF / DWG: jako Otevřít = 2D výkres v nové záložce (auto | tab | draft); do 3D skici (sketch) se DWG převede na DXF
  if (/\.(dxf|dwg)$/i.test(file.name)) {
    const io = await import("./draft/ui-io");
    if (as === "auto" || as === "tab" || as === "draft") return io.importDraftForAgent(file, (d) => void h().openDocInTab(d), () => h().doc());
    if (/\.dwg$/i.test(file.name)) file = (await io.dwgAsDxf(file)) ?? file;
  }
  const ext = extOf(file.name);
  const cur = h().doc();
  const asm = !isPartDoc(cur);
  const t0 = Date.now();
  const needAsm = () => {
    if (!asm) throw new Error(tr("{0}: vložit jako komponentu lze jen do otevřené sestavy – nejdřív „nová sestava“ (otevřený dokument je díl)", file.name));
  };
  let line = "";
  let wait: "part" | "asm" | "none" = "part";
  /** čekající import pro hlášku o výsledku; `announce` = předat ho i aplikaci (průběh a hláška jako u Otevřít) */
  let pending: PendingImport | null = null;
  let announce = true;

  if (ext === "mcad" || ext === "json") {
    let d: CadDoc;
    try {
      d = internBlobs(stripModelRev(JSON.parse(await readProjectText(file)) as CadDoc));
    } catch {
      throw new Error(tr("{0}: soubor není platný projekt Mnástrojárna CAD (JSON).", file.name));
    }
    if (d?.app !== "mnastrojarna-cad" || !Array.isArray(d.features)) throw new Error(tr("{0}: soubor není platný projekt Mnástrojárna CAD (JSON).", file.name));
    if (as === "sketch") throw new Error(tr("{0}: do skici lze vložit jen 2D výkres DXF", file.name));
    if (as === "component" || (as === "auto" && asm && isPartDoc(d))) {
      needAsm();
      if (isPartDoc(d)) h().insertPart(d, "Díly");
      else h().insertComponent(subassemblyComponent(d));
      line = tr("✓ {0} „{1}“ vložen do sestavy jako komponenta", isPartDoc(d) ? tr("díl") : tr("podsestava"), d.name);
      wait = "asm";
    } else {
      h().openDocInTab(d);
      line = tr("✓ otevřeno: „{0}“ ({1})", d.name, isPartDoc(d) ? tr("díl") : tr("sestava"));
      wait = isPartDoc(d) ? "part" : "asm";
    }
    pending = { docId: h().docId(), name: d.name, t0, kind: wait === "asm" ? "asm" : "part", bytes: file.size };
    announce = file.size > 2 * 1048576; // jako Otevřít: projekt .mcad hlásí průběh jen u velkých souborů
  } else {
    const res = await prepareImport(file);
    if (res.kind === "unsupported") throw new Error(res.title ? `${res.title}: ${res.message}` : res.message);
    if (res.kind === "sketch") {
      if (as === "component") throw new Error(tr("{0}: 2D výkres DXF nelze vložit jako komponentu – použijte as: \"sketch\"", file.name));
      const ents: SketchEntity[] = res.entities.map((e) => ({ ...e, id: uid() }));
      const open = h().sketch();
      const now = h().doc(); // dokument mohl během čtení souboru změnit
      if (as === "sketch" && open) {
        h().commit({ ...now, features: now.features.map((f) => (f.id === open.id && f.type === "sketch" ? { ...f, entities: [...f.entities, ...ents] } : f)) });
        line = tr("✓ DXF {0}: {1} entit vloženo do otevřené skice „{2}“", file.name, ents.length, open.name);
      } else {
        if (as === "sketch" && asm) throw new Error(tr("{0}: skica patří do dílu – otevřený dokument je sestava", file.name));
        const f: SketchFeature = { id: uid(), name: res.name, type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: ents };
        const here = now.kind !== "draft" && (as === "sketch" || (as === "auto" && !asm && emptyDocLike(now)));
        if (here) h().commit({ ...now, ...(emptyDocLike(now) && now.name === tr("Nový díl") ? { name: res.name } : {}), features: [...now.features, f] });
        else h().openDocInTab({ app: "mnastrojarna-cad", version: 2, name: res.name, material: "ocel", kind: "part", features: [f] });
        h().openSketch(f.id);
        line = tr("✓ DXF {0}: nová skica „{1}“ ({2} entit, rovina XY){3}", file.name, f.name, ents.length, here ? "" : tr(" – nová záložka"));
      }
      if (res.note) line += ` · ${res.note}`;
      wait = "none";
    } else if (res.kind === "assembly") {
      if (as === "sketch") throw new Error(tr("{0}: 3D model nelze vložit do skici", file.name));
      if (as === "component" || (as === "auto" && asm)) {
        needAsm();
        h().insertComponent(subassemblyComponent(res.doc));
        line = tr("✓ sestava {0} vložena jako podsestava", file.name);
      } else {
        h().openDocInTab(res.doc);
        line = tr("✓ sestava {0} otevřena ({1} komponent)", file.name, res.doc.components?.length ?? 0);
      }
      if (res.note) line += ` · ${res.note}`;
      wait = "asm";
      pending = { docId: h().docId(), name: file.name, t0, kind: "asm", bytes: file.size };
    } else {
      if (as === "sketch") throw new Error(tr("{0}: 3D model nelze vložit do skici", file.name));
      if (as === "component" || (as === "auto" && asm)) {
        needAsm();
        h().insertComponent({ id: uid(), name: res.fileName.replace(/\.[^.]+$/, ""), source: { kind: "file", fileName: res.fileName, format: res.format, data: res.data }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] }, group: "Díly", color: "#9fb4c8", ...paintDoc(res.paint) });
        line = tr("✓ model {0} vložen do sestavy jako komponenta", file.name);
        wait = "asm";
        pending = { docId: h().docId(), name: file.name, t0, kind: "asm", bytes: file.size };
      } else {
        const name = file.name.replace(/\.[^.]+$/, "");
        const f: Feature = { id: uid(), name: `Import ${res.fileName}`, type: "import", fileName: res.fileName, format: res.format, data: res.data, ...(res.ref ? { ref: true } : {}) };
        const base = as === "tab" || !emptyDocLike(cur) || asm ? { app: "mnastrojarna-cad" as const, version: 2 as const, name, material: "ocel" } : { ...cur, name: cur.name === tr("Nový díl") ? name : cur.name };
        h().openDocInTab({ ...base, kind: "part", ...paintDoc(res.paint), features: [f] });
        pending = { docId: h().docId(), name: file.name, t0, kind: "part", featureId: f.id, bytes: file.size };
        line = tr("✓ model {0} otevřen (prvek Import)", file.name);
      }
      if (res.note) line += ` · ${res.note}`;
    }
  }
  if (pending && announce) h().setPending(pending);
  await settle(200);
  if (wait === "asm") {
    await waitFor(() => !!h().asmParts(), 15 * 60_000, tr("Načítání sestavy {0}", file.name));
    await settle(200);
    if (pending) {
      const out = asmImportOutcome(h().asmParts() ?? [], pending, h().asmHeld?.() ?? 0);
      if (!out.ok) throw new Error(`${out.title}: ${out.body}`);
      line += ` · ${out.text}`;
    }
  } else if (wait === "part") {
    const res = await cad.build(h().doc());
    if (pending?.featureId) {
      const out = partImportOutcome(res, pending);
      if (!out.ok) throw new Error(`${out.title}: ${out.body}`);
      line += ` · ${out.text}`;
    }
  }
  return [line, "", await h().status()].join("\n");
}

/* ───────────────────────── porovnání, sdílení ───────────────────────── */
async function compare(host: ApiHost, ref: { name: string; base64: string }, o: CompareApiOptions = {}): Promise<CompareApiResult> {
  if (!ref || typeof ref.name !== "string" || typeof ref.base64 !== "string") throw new Error(tr("compare potřebuje referenci {0}", "{ name, base64 }"));
  const doc = host.doc();
  if (!isPartDoc(doc)) throw new Error(tr("porovnání s referencí pracuje s dílem – otevřený dokument je sestava"));
  if (!doc.features.length) throw new Error(tr("porovnání: díl nemá těleso"));
  if (o.align !== undefined && !["none", "center", "auto"].includes(o.align)) throw new Error(tr("compare: align je none | center | auto"));
  if (o.booleans !== undefined && !["auto", "always", "never"].includes(o.booleans)) throw new Error(tr("compare: booleans je auto | always | never"));
  const tol = o.tolerance ?? 0.1;
  if (!(tol > 0)) throw new Error(tr("compare: tolerance musí být kladná (mm)"));
  // reference = vždy jedno těleso: velkou sestavu STEP nerozkládat na komponenty (stejně jako dialog)
  const r = await prepareImport(new File([base64ToBytes(ref.base64) as BlobPart], ref.name), async () => null);
  if (r.kind !== "body") throw new Error(r.kind === "unsupported" ? r.message : tr("{0}: soubor obsahuje jen 2D výkres – jako referenci použijte 3D model (STEP).", ref.name));
  const file: ReferenceFile = { data: dataBytes(r.data, ref.name), format: r.format, fileName: ref.name };
  const opts: CompareOptions = { align: { mode: o.align ?? "none", rotate: o.rotate, offset: o.offset }, tolerance: tol, booleans: o.booleans ?? "auto", map: o.map ?? true };
  const src = { key: host.docId(), doc }; // mapa patří tomuto dokumentu a geometrii – po přepnutí záložky / změně modelu se nekreslí
  const res = await cad.compare(doc, file, opts);
  const meta = { model: doc.name, tolerance: tol, date: new Date().toLocaleString(cadLocale()) };
  const list = booleansInexact(res) ? [] : regionList(res);
  if (o.show && res.map) {
    const c = distanceColors(res.map.distances, tol, Math.max(1, tol * 1.0001));
    for (let i = 0; i < c.length; i++) c[i] = c[i] ** 2.2; // sRGB → lineární (jako dialog)
    host.setCmpView({ mesh: res.map.mesh, colors: c, ghosts: [] }, src);
  } else if (o.show === false) host.setCmpView(null);
  return {
    ok: compareOk(res, tol),
    text: compareReportText(res, meta),
    csv: compareReportCsv(res, meta),
    regions: list.map((g) => ({ n: g.n, side: g.side, volume: g.volume, center: g.center, hint: regionHint(g) })),
  };
}

async function share(host: ApiHost, o: ShareApiOptions = {}) {
  const doc = host.doc();
  // stejné pravidlo jako tlačítko Sdílet: 2D výkres s entitami není prázdný (dřív odmítnut – kolo 2, stopa v)
  if (isEmptyDoc(doc)) throw new Error(tr("Prázdný dokument nelze sdílet – nejdřív vytvořte nebo otevřete díl."));
  if (o.view !== undefined && o.view !== "model" && o.view !== "drawing") throw new Error(tr("share: view je model | drawing"));
  if (o.mode !== undefined && o.mode !== "link" && o.mode !== "store" && o.mode !== "self") throw new Error(tr("share: mode je link | store | self"));
  if (o.days !== undefined && o.days !== null && !(typeof o.days === "number" && o.days > 0)) throw new Error(tr("share: days je počet dní (např. 10) nebo null = bez omezení"));
  if (o.rights !== undefined && !(Array.isArray(o.rights) && o.rights.every((x) => RIGHTS.includes(x)))) throw new Error(tr("share: rights je seznam z {0}; prázdný = jen prohlížení", RIGHTS.join(", ")));
  const r = await createShareLink(doc, { ...(host.limitOf?.(doc, o.rights ?? RIGHTS) ?? {}), days: o.days === undefined ? SHARE_DEFAULT_DAYS : o.days, password: o.password || undefined, from: o.from || undefined, view: o.view ?? "model", mode: o.mode, ...(host.shapes ? { shapes: async () => host.shapes!(doc) } : {}) }); // VE28-17: příjemce díly nestaví
  rememberLink({ url: r.url, mode: r.mode, bytes: r.bytes, exp: r.exp, name: doc.name, view: o.view ?? "model", password: r.password, content: shareContent(doc), snap: shareSnap(doc), ...(r.code ? { code: r.code } : {}), ...(r.id ? { id: r.id } : {}), ...(r.del ? { del: r.del } : {}), ...(r.rights ? { rights: r.rights } : {}) }); // příkaz „odkaz“ (s obsahem odkazu – bod 16)
  return { url: r.url, mode: r.mode, bytes: r.bytes, exp: r.exp, message: shareMessage(doc.name, r), chars: r.url.length, ...(r.code ? { code: r.code } : {}), ...(r.note ? { note: r.note } : {}) };
}

/* ───────────────────────── výběr ───────────────────────── */
/**
 * Výběr nastavený přes API, dokud ho aplikace nevykreslí – selection() hned po select() tak vrátí nový výběr; jakmile
 * se stav aplikace změní (vykreslení, novější klik do modelu, Esc), platí zase on (pendingSelection, agent-select.ts).
 */
const pendingSel = pendingSelection<SelItem[]>();
function currentSel(host: ApiHost): SelItem[] {
  return pendingSel.current(host.selection());
}
function setSel(host: ApiHost, items: SelItem[]) {
  pendingSel.set(host.selection(), items);
  host.setSelection(items);
}
function selectionOf(host: ApiHost): SelectionEntry[] {
  const doc = host.doc();
  const leaves = !isPartDoc(doc) ? flattenLeaves(doc) : [];
  const compName = (id?: string) => (id ? (leaves.find((l) => l.id === id)?.comp.name ?? doc.components?.find((c) => c.id === id)?.name ?? id) : "");
  // id komponenty, které `select` přečte zpět na tutéž instanci (u stejně pojmenovaných #2 – leaf-ref.ts)
  const ref = (id?: string) => (id ? compRef(doc, leaves, id) : "");
  return currentSel(host).map((s): SelectionEntry => {
    if (s.kind === "feature") {
      const f = doc.features.find((x) => x.id === s.featureId);
      return { id: `feature:${f?.name ?? s.featureId}`, kind: "feature", title: f ? `${f.name} (${f.type})` : undefined };
    }
    if (s.kind === "component") return { id: `comp:${ref(s.compId)}`, kind: "component", compId: s.compId, title: compName(s.compId) };
    const pre = s.compId ? `${ref(s.compId)}:` : "";
    if (s.kind === "body") return { id: `${pre}${tr("těleso")}`, kind: "body", ...(s.compId ? { compId: s.compId } : {}) };
    const L = s.kind === "face" ? "F" : s.kind === "edge" ? "E" : "V";
    return { id: `${pre}${L}${s.index + 1}`, kind: s.kind, index: s.index, ...(s.compId ? { compId: s.compId } : {}), title: s.kind === "vertex" ? `[${s.point.map((v) => Math.round(v * 1000) / 1000).join("; ")}]` : undefined };
  });
}

function select(host: ApiHost, ids: string[], o: { additive?: boolean } = {}, partResult?: BuildResult | null): number {
  if (!Array.isArray(ids)) throw new Error(tr("select potřebuje pole id, např. {0}", '["F3", "E2"]'));
  const doc = host.doc();
  const asm = !isPartDoc(doc);
  const leaves = asm ? flattenLeaves(doc) : [];
  // název, cesta nebo pořadí #2; víceznačný název je chyba (ne tiše první instance) – leaf-ref.ts
  const leafBy = (name: string) => leafByRef(doc, leaves, name);
  const items: SelItem[] = ids.map((raw) => {
    const s = parseSelectionId(raw);
    if (s.kind === "feature") {
      const f = [...doc.features].reverse().find((x) => x.name.toLowerCase() === s.name.toLowerCase() || x.id === s.name);
      if (!f) throw new Error(tr("prvek „{0}“ v historii není – prvky: {1}", s.name, doc.features.map((x) => x.name).join(", ") || "—"));
      return { kind: "feature", featureId: f.id };
    }
    if (s.kind === "component") {
      if (!asm) throw new Error(tr("comp:… vybírá komponentu sestavy – otevřený dokument je díl"));
      const comps = doc.components ?? [];
      const nth = /^#(\d+)$/.exec(s.name.trim());
      const named = nth ? [comps[Number(nth[1]) - 1]].filter(Boolean) : comps.filter((c) => c.name.toLowerCase() === s.name.trim().toLowerCase());
      if (named.length > 1) throw new Error(tr("„{0}“ je v sestavě {1}× – zadejte pořadí: {2}", s.name, named.length, named.map((c) => `comp:#${comps.indexOf(c) + 1}`).join(", ")));
      const top = named[0];
      if (top) return { kind: "component", compId: top.id, topId: top.id };
      const l = leafBy(s.name);
      return { kind: "component", compId: l.id, topId: l.topId };
    }
    let res: BuildResult | null | undefined = partResult ?? host.result();
    let compId: string | undefined;
    let topId: string | undefined;
    let matrix: ArrayLike<number> | null = null;
    if (s.comp) {
      if (!asm) throw new Error(tr("„{0}“: v dílu se komponenta nepíše – jen F3, E2, V5", raw));
      const l = leafBy(s.comp);
      compId = l.id;
      topId = l.topId;
      res = host.leafResult(l.id);
      matrix = l.matrix;
      if (!res) throw new Error(tr("komponenta „{0}“ se ještě načítá", s.comp));
    } else if (asm && s.kind !== "body") throw new Error(tr("v sestavě pište komponentu: Komponenta:F3 (nebo comp:Název)"));
    if (s.kind === "body") return { kind: "body", ...(compId ? { compId, topId } : {}) };
    const m = res?.metrics;
    if (!m) throw new Error(tr("výběr: díl nemá těleso"));
    const count = s.kind === "face" ? m.faces : s.kind === "edge" ? m.edges : Math.floor((res?.vertices?.length ?? 0) / 3);
    const L = s.kind === "face" ? "F" : s.kind === "edge" ? "E" : "V";
    if (s.index >= count) throw new Error(tr("{0}{1} v tělese není – {2}1 až {3}{4}", L, s.index + 1, L, L, count));
    if (s.kind === "vertex") {
      const v = res!.vertices!;
      const p: Vec3 = [v[s.index * 3], v[s.index * 3 + 1], v[s.index * 3 + 2]];
      return { kind: "vertex", index: s.index, point: matrix ? place(matrix, p) : p, ...(compId ? { compId, topId } : {}) };
    }
    return { kind: s.kind, index: s.index, ...(compId ? { compId, topId } : {}) } as SelItem;
  });
  const key = (x: SelItem) => JSON.stringify([x.kind, "index" in x ? x.index : null, "compId" in x ? x.compId : null, x.kind === "feature" ? x.featureId : null]);
  const cur = o.additive ? currentSel(host) : [];
  const next = [...cur, ...items.filter((x) => !cur.some((c) => key(c) === key(x)))].filter((x, i, a) => a.findIndex((y) => key(y) === key(x)) === i);
  setSel(host, next);
  host.inspect(next.length === 1 ? next[0] : null);
  const top = next.find((x) => x.kind !== "feature" && "topId" in x && x.topId);
  if (asm && top && "topId" in top && top.topId) host.setAsmSel(top.topId.split("/")[0]);
  return next.length;
}

/** window.mcad.selectBox: výběr oknem / křížením jako tažení myší (obdélník v px 3D okna) – box-pick-3d.ts */
function selectBox(host: ApiHost, o: { x0: number; y0: number; x1: number; y1: number; crossing?: boolean; mode?: "replace" | "add" | "remove" }): SelectionEntry[] {
  if (!o || typeof o !== "object" || !["x0", "y0", "x1", "y1"].every((k) => Number.isFinite((o as Record<string, unknown>)[k])))
    throw new Error(tr("selectBox potřebuje obdélník v px 3D okna, např. {0}", "{ x0: 40, y0: 60, x1: 700, y1: 500 }"));
  const mode = o.mode ?? "replace";
  if (mode !== "replace" && mode !== "add" && mode !== "remove") throw new Error(tr("selectBox: mode je replace | add | remove – zadáno {0}", JSON.stringify(o.mode)));
  const pick = host.vp()?.boxPick;
  const items = pick ? pick({ x0: o.x0, y0: o.y0, x1: o.x1, y1: o.y1 }, o.crossing ?? isCrossingDrag(o.x0, o.x1)) : null;
  if (!items) throw new Error(tr("selectBox: v tomto režimu 3D okna se oknem nevybírá (otevřená skica, výkres nebo výběr plochy pro skicu)"));
  const next = applyBoxSel(currentSel(host), items, mode);
  setSel(host, next);
  host.inspect(next[0] ?? null);
  const top = [...next].reverse().find((x) => x.kind !== "feature" && "topId" in x && x.topId);
  if (!isPartDoc(host.doc()) && top && "topId" in top && top.topId) host.setAsmSel(top.topId.split("/")[0]);
  return selectionOf(host);
}

/**
 * Textové zaoblení / sražení bez `hrany` zpracuje všechny hrany – výběr (klik, `vyber`) textové příkazy nečtou. Je-li
 * vybraná nějaká hrana, protokol to řekne a ukáže zápis jen pro vybrané hrany (žádná tichá změna geometrie).
 */
export function textSelectionNote(f: Feature, host: ApiHost | null): string | null {
  if (!host || (f.type !== "fillet" && f.type !== "chamfer") || f.edges !== "all") return null;
  if (f.type === "fillet" && f.kind && f.kind !== "constant") return null;
  const edges = selectionOf(host).filter((x) => x.kind === "edge" && !x.compId).map((x) => x.id);
  if (!edges.length) return null;
  const how = f.type === "fillet" ? tr("zaoblit {0} hrany {1}", f.radius, edges.join(";")) : tr("srazit {0} hrany {1}", f.distance, edges.join(";"));
  return tr("! {0}: zpracují se všechny hrany – vybrané hrany ({1}) textové příkazy nečtou; jen vybrané: {2}", f.name, edges.join(", "), how);
}

/* ───────────────────────── window.mcad ───────────────────────── */
/**
 * Doplní `window.mcad` o metody tohoto modulu a export skici DXF (`exportFile("dxf", { sketch })`).
 * `getHost` vrací aktuální přístup ke stavu aplikace (obnovuje se při každém vykreslení).
 */
export function extendMcad(core: Omit<McadApi, keyof McadApiExt | keyof McadOutApi>, getHost: () => ApiHost | null): McadApi {
  const host = () => {
    const h = getHost();
    if (!h) throw new Error(tr("CAD ještě není připravený"));
    return h;
  };
  const baseExport = core.exportFile;
  return {
    ...core,
    exportFile: async (format, opts) => {
      if (format !== "dxf") return baseExport(format, opts);
      const h = host();
      const f = sketchDxf(h, h.doc(), opts?.sketch);
      return { name: f.name, mime: f.mime, bytes: f.bytes, base64: f.base64 };
    },
    importFile: (file, opts) => importFile(host, file, opts),
    screenshot: (opts) => screenshot(host, opts),
    compare: (ref, opts) => compare(host(), ref, opts),
    // připojené soubory textových příkazů (jedno úložiště engine/attachments.ts: porovnat, otevřít, předloha, logo razítka):
    // attach({ name, base64 | text | data }) → seznam připojených; attach("název", base64 | data URL | bajty, mime?) → soubor
    attach: ((a: AttachInput | string, data?: string | Uint8Array, mime?: string) => {
      if (typeof a !== "string") {
        appAttachments.add(a?.name, attachBytes(a), "base64" in a ? /^data:([^;,]+)/.exec(a.base64)?.[1] : undefined);
        return appAttachments.entries();
      }
      const bytes = typeof data === "string" ? b64ToBytes(data.replace(/^data:[^,]*,/, "")) : (data ?? new Uint8Array(0));
      const m = mime || (typeof data === "string" ? /^data:([^;,]+)/.exec(data)?.[1] : undefined) || "application/octet-stream";
      return appAttachments.add(a, bytes, m);
    }) as McadApi["attach"],
    attachments: () => appAttachments.entries(),
    detach: (name) => {
      if (name === undefined) appAttachments.clear();
      else appAttachments.remove(name);
      return appAttachments.entries();
    },
    share: (opts) => share(host(), opts),
    // uložené nastavení (loadSettings drží poslední uložené hned, bez čekání na vykreslení; dočasný styl snímku se neuloží)
    settings: () => ({ ...loadSettings() }),
    setSettings: (patch) => {
      const next = applySettingsPatch(loadSettings(), patch);
      host().applySettings(next);
      return { ...next };
    },
    selection: () => selectionOf(host()),
    select: (ids, opts) => select(host(), ids, opts),
    selectBox: (box) => selectBox(host(), box),
    clearSelection: () => {
      const h = host();
      setSel(h, []);
      h.inspect(null);
    },
    action: async (id) => {
      const r = await runAction(host(), id);
      return { log: r.log, files: r.files };
    },
    save: (name) => {
      const h = host();
      return saveProjectFile(h.doc(), name, h);
    },
    script: async (opts) => (await (await import("./doc-script-host")).scriptOfDoc(host().doc(), opts, host().drawEnv?.())).text,
    reference: async (cmd) => {
      const c = (cmd ?? "").trim();
      // celý příkaz předlohy (i „kontrola kót“, „porovnat s předlohou …“, „Maßprüfung“) beze změny, jinak za slovo předloha
      let whole = false;
      try {
        whole = !!c && parseReferenceLine(c) !== null;
      } catch {
        whole = true; // příkaz předlohy s chybou zápisu – chybu vypíše provedení
      }
      const text = whole ? c : `předloha ${c || "stav"}`;
      referenceStore.setLast(null);
      const log = await core.run(text);
      return { log, data: referenceStore.last() };
    },
  };
}
