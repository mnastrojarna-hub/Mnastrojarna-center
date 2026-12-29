"use client";

/**
 * Pracovní plocha 2D výkresu (jako AutoCAD LT / DraftSight): pás karet Kreslení · Úpravy · Hladiny · Poznámky · Bloky ·
 * Rozvržení · Výstup, plátno modelového prostoru, příkazový řádek, panel Vlastnosti / Hladiny a stavový řádek
 * (souřadnice, MŘÍŽKA F7, KROK F9, ORTHO F8, POLÁRNÍ F10, UCHOP F3, TLOUŠŤKY). Psaní kamkoli jde do příkazového řádku.
 * Každý dokončený příkaz = jeden krok historie (Ctrl+Z / Ctrl+Y). Balíky fáze B přidávají své prvky přes UI_EXTS.
 */
import { BarMore, BarTools, useBar } from "../w28mobil/phone-bar";
import { filesUi } from "@/cad/draft/w27vykres2d/attach-files";
import { attachImage, fileToJpeg, imageUi } from "@/cad/draft/w27vykres2d/image";
import { DraftTx } from "@/cad/draft/tx";
import { getLang, tr } from "@/cad/i18n";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import "@/cad/draft";
import { cmdName, CmdRun, findCommand, runCommandLineAsync, syncModel, tokenize, type DraftPart, type DraftUiHooks, type Prompt } from "@/cad/draft/commands";
import { angleOf, dist, sub } from "@/cad/draft/geom";
import { kindOf, type SnapKind } from "@/cad/draft/kinds";
import { findLayer, setCurrentLayer } from "@/cad/draft/layers";
import { entityById, spaceEntities, type DraftEntity, type DraftModel, type DraftSpace, type Vec2 } from "@/cad/draft/model";
import { pruneSelection, pushHist, sessionFor, setSelection, subscribe, type DraftCmdResult } from "@/cad/draft/session";
import { SNAP_KINDS } from "@/cad/draft/snap";
import { attachDraftView, DEFAULT_DRAFT_PREFS, draftPrefs, setDraftPrefs, subscribeDraftPrefs } from "@/cad/draft/ui-state";
import { normalizeDraftDoc, emptyDraftDoc } from "@/cad/draft/doc";
import { displayHex } from "@/cad/draft/colors";
import { DRAFT_IMPORT_ACCEPT, draftImport } from "@/cad/draft/io";
import { windowWord } from "@/cad/draft/select";
import { parsePoint } from "@/cad/draft/coords";
import { mergeSelection, type ClickMode } from "@/cad/box-select-2d";
import type { CadDoc } from "@/cad/types";
import { saveFile } from "@/lib/save-file";
import { cn } from "@/lib/cn";
import { CadIcon, type CadIconName } from "../cad-icons";
import { flushPending, registerFlush } from "../flush-barrier";
import { ContextMenu, Dropdown, Ribbon, type RGroup, type RMenuEntry } from "../ribbon";
import { DraftCanvas, SNAP_LABEL, type DraftCanvasHandle, type DraftNav, type DraftPrefs } from "./draft-canvas";
import { DraftCmdLine, type CmdLineHandle } from "./draft-cmdline";
import { draftCoreRibbon } from "./draft-ribbon";
import { LayerPanel, PropsPanel } from "./draft-panels";
import { UI_EXTS } from "./ui-exts";
import type { DraftRibbonTab, DraftUiApi } from "./ui-ext";
import type { Measurement } from "@/cad/draft/w27vykres2d/measure";
import type { ScaleRef } from "@/cad/draft/w27vykres2d/rescale";
import { composeHome } from "./w27vykres2d/home-ribbon";
import { ConvertWin } from "./w27vykres2d/convert-win";
import { HintBar } from "./w27vykres2d/hint-bar";
import { drawMeasured, MeasureCard, placeCard } from "./w27vykres2d/measure-card";
import { PdfWin } from "./w27vykres2d/pdf-win";
import { dismissDone, DraftOpened, openDraftFile } from "./ui-io";
import { tableOf } from "@/cad/draft/w27vykres2d/table";
import { DimTolWin } from "./w27vykres2d/dimtol-win";
import { TableWin } from "./w27vykres2d/table-win";
import { CountCard } from "./w27vykres2d/count-card";
import { withGroups } from "@/cad/draft/w27vykres2d/cmd-pick";
import { clipOf } from "@/cad/draft/w27vykres2d/cmd-clip";
import { setDraftDocs } from "@/cad/draft/w27vykres2d/compare";
import { SketchWin } from "./w27vykres2d/sketch-win";
import { ScaleWin } from "./w27vykres2d/scale-win";
import { ZoomBar } from "./w27vykres2d/zoom-bar";
import { takeDraftExport } from "../w27oznameni/draft-save";
import { reportGuiError } from "../gui-error-report"; // vlna 25 kolo 4 (gui, A19): chyby akcí GUI → hlášení

type Props = {
  doc: CadDoc;
  onCommit: (d: CadDoc) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onOpenDoc: (d: CadDoc) => void;
  onSave: () => void;
  onShare: () => void;
  onFlash: (m: string) => void;
  /** zahozená úprava bloku: výsledek nahradí kroky historie od stavu `anchor` (B82) */
  onSquash?: (d: CadDoc, anchor: CadDoc) => void;
  /** otevřené dokumenty – porovnání revize zdrojového modelu (N20-10) */
  models?: () => CadDoc[];
  /** skica z výkresu do nového nebo otevřeného dílu (DD27-10) */
  onPart?: (p: DraftPart) => void;
};

/** přepínače stavového řádku: jeden stav pro tlačítka, klávesy F i text `2d režimy …` (cad/draft/ui-state.ts) */
const serverPrefs = (): DraftPrefs => DEFAULT_DRAFT_PREFS;

type HistLine = { text: string; kind?: "ok" | "err" | "cmd" | "info" };

const TABS: [DraftRibbonTab, string][] = [
  ["home", tr("Výkres")],
  ["draw", tr("Kreslení")],
  ["modify", tr("Úpravy")],
  ["layers", tr("Hladiny")],
  ["annotate", tr("Poznámky")],
  ["blocks", tr("Bloky")],
  ["layout", tr("Rozvržení")],
  ["output", tr("Výstup")],
];

export function DraftWorkspace({ doc, onCommit, onUndo, onRedo, canUndo, canRedo, onOpenDoc, onSave, onShare, onFlash, onSquash, models, onPart }: Props) {
  const bar = useBar();
  const model0 = doc.draft!;
  const session = sessionFor(model0);
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => subscribe(force), []);
  const [tab, setTab] = useState<DraftRibbonTab>("home");
  const [panel, setPanel] = useState<string | null>(null);
  const prefs = useSyncExternalStore(subscribeDraftPrefs, draftPrefs, serverPrefs);
  const setPrefs = (p: Partial<DraftPrefs>) => void setDraftPrefs(p);
  const [history, setHistory] = useState<HistLine[]>(() => [{ text: tr("2D výkres – napište příkaz (čára, kružnice, hladina…, zkratky L, C, PL…) nebo vyberte nástroj na pásu karet."), kind: "info" }]);
  const log = useCallback((...lines: HistLine[]) => setHistory((h) => [...h, ...lines].slice(-500)), []);
  const runRef = useRef<CmdRun | null>(null);
  const [, setRunVer] = useState(0);
  const canvas = useRef<DraftCanvasHandle>(null);
  const cmdline = useRef<CmdLineHandle>(null);
  // textové příkazy okna (`2d panel …`, `2d historie`) ze všech cest agenta – cad/draft/ui-state.ts (2DP-011, 2DP-030)
  useEffect(() => attachDraftView((r) => ("panel" in r ? setPanel(r.panel) : cmdline.current?.history(r.history))), []);
  const fileInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  // nabídka uchopení: pevná poloha nad tlačítkem – stavový řádek má overflow-x-auto a absolutní nabídku by ořízl (B91)
  const pendingWin = useRef<{ word: string; first?: string } | null>(null);
  const [snapMenu, setSnapMenu] = useState<{ left: number; bottom: number } | null>(null);
  const [layerMenu, setLayerMenu] = useState(false);
  const coordsRef = useRef<HTMLSpanElement>(null);
  // DD27: výsledek měření, okna (měřítko, PDF, převod), náhled opravy měřítka, režim posunu a lupy
  const [measured, setMeasured] = useState<Measurement | null>(null);
  const [counted, setCounted] = useState<{ title: string; rows: { label: string; n: number }[] } | null>(null);
  // ostatní otevřené výkresy pro porovnání
  useEffect(() => setDraftDocs(models ?? null), [models]);
  const card = useRef<HTMLDivElement>(null);
  const [win, setWin] = useState<{ k: "scale"; ref: ScaleRef | null } | { k: "pdf"; window: [Vec2, Vec2] | null } | { k: "convert"; to?: "dxf" | "dwg" | "pdf" } | { k: "sketch" } | { k: "table"; id?: string } | { k: "dimtol" } | null>(null);
  const [preview, setPreview] = useState<DraftModel | null>(null);
  const [nav, setNavState] = useState<DraftNav>(null);
  const [fileMenu, setFileMenu] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!fileMenu) return;
    const off = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t?.closest?.("[data-cad-menu],[data-draft-file-menu]")) setFileMenu(null);
    };
    window.addEventListener("pointerdown", off, true);
    return () => window.removeEventListener("pointerdown", off, true);
  }, [fileMenu]);
  /** běží výběr oblasti PDF – okno PDF je na tu chvíli schované */
  const picking = useRef(false);
  /** tlačítko kóty: po umístění hned další, dokud uživatel neskončí (Esc, Hotovo) */
  const repeat = useRef<string | null>(null);
  /** první bod vzdálenosti / úhlu bez základního bodu (dva kliky) */
  const twoClick = useRef<Vec2 | null>(null);
  const beditAnchor = useRef<CadDoc | null>(null);

  const run = runRef.current && !runRef.current.done ? runRef.current : null;
  const busy = !!run || !!nav || !!win;
  useEffect(() => {
    if (busy) dismissDone();
  }, [busy]);
  const model = run ? run.tx.model : model0;
  const space: DraftSpace = session.space;
  const list = spaceEntities(model, space) ?? model.entities;
  const prompt: Prompt | null = run?.prompt ?? null;

  /**
   * Poslední zapsaný dokument. Zápis (konec příkazu) ho přepíše hned – příkaz spuštěný ve stejné obsluze události
   * (tlačítko pásu během běžícího příkazu, Esc a nový příkaz) tak pracuje s novým výkresem, ne se starým z props.
   */
  const docRef = useRef(doc);
  const docProp = useRef(doc);
  if (docProp.current !== doc) {
    docProp.current = doc;
    docRef.current = doc;
  }
  const commitModel = useCallback(
    (m0: DraftModel) => {
      // asociativní šrafy sledují změnu zdrojové hranice (B72)
      const prev = docRef.current.draft;
      const m = prev ? syncModel(prev, m0) : m0;
      const d = { ...docRef.current, draft: m };
      docRef.current = d;
      onCommit(d);
    },
    [onCommit],
  );

  // změna výkresu zvenku (textové příkazy, zpět / znovu): rozpracovaný příkaz se přeruší, výběr pročistí
  useEffect(() => {
    const r = runRef.current;
    if (r && !r.done && r.tx.original !== model0) {
      r.cancel();
      runRef.current = null;
      log({ text: tr("příkaz přerušen – výkres se mezitím změnil"), kind: "info" });
      setRunVer((v) => v + 1);
    }
    pruneSelection(session, model0);
    if (session.zoom) applyZoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model0]);

  // požadavek na pohled z textového příkazu (zoom …) – i z příkazu, který výkres nezmění
  useEffect(() => {
    if (session.zoom) applyZoom();
  });
  const applyZoom = () => {
    const z = session.zoom;
    session.zoom = null;
    const c = canvas.current;
    if (!z || !c) return;
    if (z.kind === "extents") c.zoomExtents();
    else if (z.kind === "previous") c.zoomPrevious();
    // uložený pohled až po zavření výzvy: na telefonu ubírá plátnu výšku
    else if (z.kind === "window" && z.exact) setTimeout(() => canvas.current?.zoomWindow(z.box, true), 80);
    else if (z.kind === "window") c.zoomWindow(z.box);
    else if (z.kind === "center") {
      const v = c.getView();
      if (v) c.setView({ cx: z.c[0], cy: z.c[1], scale: v.h / z.h });
    } else if (z.kind === "scale") {
      const v = c.getView();
      if (v) c.setView({ scale: v.scale * z.k });
    }
  };

  const partRef = useRef(onPart);
  partRef.current = onPart;
  const hooks: DraftUiHooks = useMemo(
    () => ({
      openPanel: (p) => setPanel(p),
      flash: onFlash,
      // U104: výsledek dialogu uložení – „připraveno“ z příkazu doplní potvrzení uložení, nebo zpráva o zrušení
      download: (name, data, mime) => {
        // vlna 27 (N19-20): soubor uložený klikáním nese týž štítek původu jako z textové cesty
        const make = async () => {
          const st = await (await import("@/cad/w26vyroba/draft-origin")).stampDraftFile(docRef.current, name, data);
          if (st.note) log({ text: `ℹ ${st.note}` });
          return st.data as BlobPart;
        };
        if (takeDraftExport(make)) return; // export z karty Výstup: cíl už je vybraný a průběh má svůj řádek
        void saveFile(name, make, mime)
          .then((f) => log(f ? { text: tr("✓ soubor „{0}“ uložen", f.name || name), kind: "ok" } : { text: tr("✗ uložení „{0}“ zrušeno – soubor nevznikl", name), kind: "err" }))
          .catch((e) => log({ text: tr("✗ uložení „{0}“ selhalo: {1}", name, (e as Error)?.message ?? String(e)), kind: "err" }));
      },
      pickFile: () => fileInput.current?.click(),
      docName: () => docRef.current.name,
      measured: (m) => setMeasured(m),
      scaleRef: (r) => setWin({ k: "scale", ref: r }),
      openPart: (p) => partRef.current?.(p),
      viewBox: () => {
        const v = canvas.current?.getView();
        return v ? { x0: v.cx - v.w / 2 / v.scale, y0: v.cy - v.h / 2 / v.scale, x1: v.cx + v.w / 2 / v.scale, y1: v.cy + v.h / 2 / v.scale } : null;
      },
      counted: (title, rows) => setCounted({ title, rows }),
      plotArea: (w) => {
        picking.current = false;
        setWin({ k: "pdf", window: w });
      },
    }),
    [onFlash, log],
  );

  const resultLines = (r: DraftCmdResult): HistLine[] => (r.ok ? r.log.map((t) => ({ text: t, kind: t.startsWith("✓") ? ("ok" as const) : undefined })) : [{ text: `✗ ${r.error}`, kind: "err" as const }]);

  /** dokončený příkaz: protokol, zápis do historie dokumentu, poslední vytvořené */
  /** průběžný protokol běžícího příkazu: odmítnutá zadání a nové řádky hned u kroku (U56, U73) */
  const flushRun = (r: CmdRun) => {
    const lines: HistLine[] = r.rejects.splice(0).map((t) => ({ text: `✗ ${t}`, kind: "err" as const }));
    for (; r.shown < r.logLines.length; r.shown++) {
      const t = r.logLines[r.shown];
      lines.push({ text: t, kind: t.startsWith("✓") ? "ok" : undefined });
    }
    if (lines.length) log(...lines);
  };
  const finishRun = (r: CmdRun) => {
    const res = r.result("");
    flushRun(r);
    log(...resultLines({ ...res, log: res.log.slice(r.shown) }));
    // zrušený příkaz (Esc) nevypíše souhrn – nakreslené entity zůstávají, ohlásit je
    if (res.ok && !res.log.length && res.created.length) log({ text: `✓ ${res.created.join(", ")}`, kind: "ok" });
    // úprava bloku: stav dokumentu na začátku relace; Zahodit ho obnoví jako jediný krok historie (B82)
    const discard = !r.error && r.def.id === "BCLOSE" && r.data.discarded === true && beditAnchor.current && onSquash;
    if (discard) {
      const prev = docRef.current.draft;
      const m = prev ? syncModel(prev, r.tx.model) : r.tx.model;
      const d = { ...docRef.current, draft: m };
      docRef.current = d;
      onSquash(d, beditAnchor.current!);
    } else {
      if (!r.error && r.def.id === "BEDIT" && session.space.startsWith("block:")) beditAnchor.current = docRef.current;
      if (!r.error && !r.def.readonly && r.tx.dirty) commitModel(r.tx.model);
      // výsledek v novém výkresu (porovnání)
      const nm = r.error ? undefined : (r.data.newModel as DraftModel | undefined);
      if (nm) onOpenDoc(normalizeDraftDoc({ ...emptyDraftDoc(String(r.data.name ?? tr("Výkres"))), draft: nm }));
    }
    if (!r.error && r.def.id === "BCLOSE" && !session.space.startsWith("block:")) beditAnchor.current = null;
    if (res.created.length) session.lastCreated = res.created;
    runRef.current = null;
    twoClick.current = null;
    if (session.zoom) setTimeout(applyZoom, 0);
    setRunVer((v) => v + 1);
    if (picking.current) {
      // výběr oblasti zrušený: zpátky do okna PDF
      picking.current = false;
      setWin({ k: "pdf", window: null });
    }
    const again = repeat.current;
    if (!again) return;
    if (r.error || !res.created.length) repeat.current = null;
    else setTimeout(() => repeat.current === again && !runRef.current && startCommand(again, [], true), 0);
  };
  const afterStep = () => {
    // jakýkoli přijatý vstup (i číslo z klávesnice) ruší rozpracovaný první bod dvojkliku vzdálenosti / úhlu (B69)
    twoClick.current = null;
    const r = runRef.current;
    if (!r) return;
    if (r.done) finishRun(r);
    else {
      flushRun(r);
      setRunVer((v) => v + 1);
    }
  };

  // rozpracovaný příkaz s nakreslenými objekty (TEXT po prvním řádku, křivka…) je „rozepsaná změna“: uložení, export,
  // přepnutí záložky… ho nejdřív ukončí jako Esc, takže soubor obsahuje vše, co je vidět na plátně (B90)
  const runFlushOff = useRef<(() => void) | null>(null);
  useEffect(() => {
    const r = runRef.current;
    const want = !!r && !r.done && !r.def.readonly && r.tx.dirty;
    if (want && !runFlushOff.current)
      runFlushOff.current = registerFlush(
        ({ wrongDoc, discard }) => {
          runFlushOff.current = null;
          const rr = runRef.current;
          if (wrongDoc || discard || !rr || rr.done) return;
          log({ text: tr("rozpracovaný příkaz {0} ukončen – nakreslené objekty jsou ve výkresu", cmdName(rr.def)), kind: "info" });
          rr.cancel();
          finishRun(rr);
        },
        null,
        "drawing",
      );
    else if (!want && runFlushOff.current) {
      runFlushOff.current();
      runFlushOff.current = null;
    }
  });
  useEffect(() => () => runFlushOff.current?.(), []);

  const runLine = async (text: string) => {
    // souborové příkazy (export, uložení…) – nejdřív dokončit rozpracovaný příkaz (B90)
    if (findCommand(tokenize(text)[0] ?? "")?.async) flushPending("draft-file");
    const r = await runCommandLineAsync(docRef.current.draft!, session, text, { interactive: true, ui: hooks });
    log(...resultLines(r.result));
    const nm = r.result.data?.newModel as DraftModel | undefined;
    if (nm) onOpenDoc(normalizeDraftDoc({ ...emptyDraftDoc(String(r.result.data?.name ?? tr("Výkres"))), draft: nm }));
    else if (r.model !== docRef.current.draft) commitModel(r.model);
    if (session.zoom) setTimeout(applyZoom, 0);
    return r.result;
  };

  /**
   * Zpět během příkazu s neuloženými změnami (např. opakovaná úprava textů): zahodí jen tyto změny, ne předchozí
   * krok historie (U61). Bez rozpracovaných změn = běžné Zpět.
   */
  const undo = () => {
    const r = runRef.current;
    if (r && !r.done && r.tx.dirty) {
      r.cancel();
      runRef.current = null;
      twoClick.current = null;
      log({ text: tr("↶ neuložené změny příkazu {0} zahozeny – předchozí kroky zůstaly", cmdName(r.def)), kind: "info" });
      setRunVer((v) => v + 1);
      return;
    }
    onUndo();
  };

  const cancelRun = () => {
    repeat.current = null;
    const r = runRef.current;
    if (r && !r.done) {
      r.cancel();
      // U99: Esc ukončí příkaz; co už bylo provedeno (kopie, úsečky…) zůstává – říct to výslovně
      const kept = !r.error && !r.def.readonly && r.tx.dirty;
      finishRun(r);
      log({ text: kept ? tr("*Ukončeno – provedené změny zůstávají (vrátit: Zpět)*") : tr("*Zrušeno*"), kind: "cmd" });
    }
  };

  const feedToken = (t: string) => {
    const r = runRef.current;
    if (!r || r.done) return;
    if (r.prompt?.k === "select") {
      const pw = pendingWin.current;
      const tt = t.trim();
      // o / k z klávesnice: rohy lze zadat i souřadnicemi (E7) – první roh se podrží, druhý výběr dokončí
      if (pw && tt && !/\s/.test(tt) && parsePoint(tt, { model: model0, list, last: null }) !== null) {
        if (!pw.first) {
          pw.first = tt;
          log({ text: tr("Zadejte druhý roh"), kind: "info" });
          return;
        }
        pendingWin.current = null;
        canvas.current?.windowMode(null);
        void runLine(`vyber výběr ${pw.word} ${pw.first} ${tt}`).then(() => setRunVer((v) => v + 1));
        return;
      }
      pendingWin.current = null;
      if (!t.trim()) r.feed({ k: "sel", ids: [...session.sel] });
      else if (!/\s/.test(t.trim()) && windowWord(t.trim())) {
        // o / k (Okno / Křížení) bez rohů: rohy se zadají dvěma kliky, tažením na plátně nebo souřadnicemi
        const kind = windowWord(t.trim())!;
        canvas.current?.windowMode(kind);
        pendingWin.current = { word: t.trim() };
        log({ text: kind === "crossing" ? tr("Křížení – klikněte na první roh") : tr("Okno – klikněte na první roh"), kind: "info" });
        return;
      } else {
        // zápis výběru textem během výzvy výběru
        void runLine(`vyber výběr ${t}`).then(() => setRunVer((v) => v + 1));
        return;
      }
    } else {
      const err = r.feedText(t, { dir: canvas.current?.cursor().dir ?? null });
      if (err && !r.done) log({ text: `✗ ${err}`, kind: "err" });
    }
    afterStep();
  };

  /** spustí příkaz interaktivně (s volitelným zadáním předem) */
  const startCommand = (name: string, pre: string[] = [], again = false) => {
    cancelRun();
    canvas.current?.setNav(null);
    setMeasured(null);
    setCounted(null);
    const def = findCommand(name);
    if (again && def) repeat.current = def.id;
    if (!def) return log({ text: tr("✗ neznámý příkaz „{0}“", name), kind: "err" });
    session.lastCmd = def.id;
    pushHist(session, [cmdName(def), ...pre].join(" "));
    log({ text: `> ${cmdName(def)}${pre.length ? ` ${pre.join(" ")}` : ""}`, kind: "cmd" });
    if (def.line || def.async) {
      void runLine([name, ...pre].join(" "));
      return;
    }
    const r = new CmdRun(def, docRef.current.draft!, session, { interactive: true, ui: hooks });
    runRef.current = r;
    // napsaný výslovný výběr („výpis e2“) přebíjí předvýběr jako v textu (TXT-03)
    let i = 0;
    r.peek = () => pre[i];
    r.start();
    // zadání předem (napsaný řádek „blok A 0,0 okno x,y x,y smazat“, volby z pásu): výběr textem se zpracuje hned
    // (všechny jeho tokeny), ostatní tokeny po jednom jako Enter
    for (; i < pre.length && !r.done; ) {
      if (r.prompt?.k === "select" && pre[i].trim()) {
        try {
          const ni = r.feedSelection(pre, i);
          // nic se nespotřebovalo (token není výběr): jde do další výzvy jako v textu; opakovaná výzva výběru → jako Enter
          if (ni === i && r.prompt?.k === "select") feedToken(pre[i++]);
          else i = ni;
        } catch (e) {
          log({ text: `✗ ${(e as Error).message}`, kind: "err" });
          break;
        }
        continue;
      }
      feedToken(pre[i++]);
    }
    afterStep();
  };

  const submit = (text: string) => {
    // opakovaná kóta čeká na první objekt: napsaný příkaz ji ukončí, nebere se jako zadání
    if (repeat.current && runRef.current && !runRef.current.done && !runRef.current.tx.dirty && findCommand(tokenize(text)[0] ?? "")) cancelRun();
    if (runRef.current && !runRef.current.done) return feedToken(text);
    const t = text.trim();
    if (!t) {
      if (session.lastCmd) startCommand(session.lastCmd);
      return;
    }
    const toks = tokenize(t);
    const def = findCommand(toks[0] ?? "");
    if (!def) return log({ text: tr("✗ neznámý příkaz „{0}“ – nápověda: napište „nápověda“", toks[0] ?? t), kind: "err" });
    if (def.line || def.async) {
      session.lastCmd = def.id;
      pushHist(session, t);
      log({ text: `> ${t}`, kind: "cmd" });
      void runLine(t);
      return;
    }
    startCommand(toks[0], toks.slice(1));
  };

  const spaceSubmits = (value: string) => {
    const r = runRef.current;
    if (r && !r.done) return r.prompt?.k !== "text";
    const first = tokenize(value)[0] ?? "";
    const def = findCommand(first);
    if (/["„']/.test(value)) return false;
    return !!def && !def.line && !def.async && !/\s/.test(value.trim());
  };

  // ---------------------------------------------------------------- vstup z plátna
  const onPoint = (p: Vec2) => {
    const r = runRef.current;
    if (!r || r.done || !r.prompt) return;
    const pm = r.prompt;
    if (pm.k === "point") r.feed({ k: "point", p });
    else if (pm.k === "dist" || pm.k === "angle") {
      if (pm.pt) r.feed({ k: "point", p });
      else {
        const b = pm.base ?? twoClick.current;
        if (!b) {
          twoClick.current = p;
          log({ text: tr("zadejte druhý bod"), kind: "info" });
          return;
        }
        twoClick.current = null;
        r.feed({ k: "num", v: pm.k === "dist" ? dist(b, p) : ((((angleOf(sub(p, b)) * 180) / Math.PI) % 360) + 360) % 360 });
      }
    }
    afterStep();
  };
  const onEntity = (id: string, p: Vec2) => {
    const r = runRef.current;
    if (!r || r.done) return;
    const pm = r.prompt;
    if (pm?.k === "point" && !pm.pick) return onPoint(p);
    if (pm?.k === "entity" && pm.filter) {
      const e = r.tx.get(id);
      if (e && !pm.filter(e)) return log({ text: `✗ ${tr("{0} ({1}) tu nejde použít – {2}", id, kindOf(e)?.label() ?? e.type, pm.msg)}`, kind: "err" });
    }
    r.feed({ k: "ent", id, p });
    afterStep();
  };
  // klik / okno z plátna: nahradit, přidat, odebrat, přepnout (pravidla: cad/box-select-2d.ts)
  const onSelect = (ids: string[], mode: ClickMode) => {
    pendingWin.current = null;
    setSelection(session, mergeSelection(session.sel, withGroups(list, ids), mode));
  };

  // ---------------------------------------------------------------- klávesy (psaní kamkoli → příkazový řádek)
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keyRef.current = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    const inCmd = !!t?.closest?.("[data-draft-input]");
    const inField = !inCmd && !!t?.closest?.("input,textarea,select,[contenteditable=true]");
    if (inField) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    const stop = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    const fkeys: Record<string, () => void> = {
      F2: () => document.querySelector<HTMLButtonElement>("[data-draft-cmdline] button")?.click(),
      F3: () => setPrefs({ osnap: !prefs.osnap }),
      F7: () => setPrefs({ grid: !prefs.grid }),
      F8: () => setPrefs({ ortho: !prefs.ortho, ...(prefs.ortho ? {} : { polar: false }) }),
      F9: () => setPrefs({ gridSnap: !prefs.gridSnap }),
      F10: () => setPrefs({ polar: !prefs.polar, ...(prefs.polar ? {} : { ortho: false }) }),
    };
    if (fkeys[e.key]) {
      stop();
      return fkeys[e.key]();
    }
    if (mod && k === "z") {
      const dirtyRun = !e.shiftKey && !!runRef.current && !runRef.current.done && runRef.current.tx.dirty;
      if (inCmd || dirtyRun) {
        stop();
        if (e.shiftKey) onRedo();
        else undo();
      }
      return;
    }
    if (mod && k === "y") {
      if (inCmd) {
        stop();
        onRedo();
      }
      return;
    }
    if (mod && k === "a" && !inCmd) {
      stop();
      setSelection(session, list.filter((x) => !findLayer(model, x.layer)?.frozen && findLayer(model, x.layer)?.on !== false).map((x) => x.id));
      return;
    }
    // schránka výkresu; označený text na stránce se kopíruje běžně
    if (mod && !inCmd && !e.shiftKey && !e.altKey && (k === "c" || k === "x" || k === "v")) {
      if (k !== "v" && (String(window.getSelection?.() ?? "") || !session.sel.length)) return;
      if (k === "v" && !clipOf()) return;
      stop();
      startCommand(k === "c" ? "COPYCLIP" : k === "x" ? "CUTCLIP" : "PASTECLIP");
      return;
    }
    if (mod || e.altKey) return;
    if (inCmd) return;
    // otevřená nabídka pásu (varianty ▼): Esc zavře jen ji, výběr objektů zůstane (vlna 26)
    if (e.key === "Escape" && document.querySelector("[data-cad-menu]")) return;
    if (e.key === "Escape") {
      stop();
      // otevřená kontextová nabídka: první Esc zavře jen ji, výběr zůstane (U78)
      if (ctxMenu) return setCtxMenu(null);
      if (runRef.current && !runRef.current.done) cancelRun();
      else setSelection(session, []);
      return;
    }
    if (e.key === "Delete") {
      stop();
      if (session.sel.length) startCommand("ERASE");
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      // U101: zaostřené tlačítko / položka nabídky aktivuje samo sebe – Enter a mezerník neopakují příkaz
      if (t?.closest?.("button,a[href],summary,[role=button],[role=menuitem],[role=menuitemradio],[role=option],[role=tab],[role=checkbox],[role=switch]")) return;
      stop();
      submit("");
      return;
    }
    if (e.key.length === 1) {
      stop();
      cmdline.current?.type(e.key);
    }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  }, []);

  // ---------------------------------------------------------------- rozšíření (balíky fáze B)
  const api: DraftUiApi = {
    doc,
    model,
    session,
    command: (name, pre) => startCommand(name, pre, !pre?.length && /^DIM(LINEAR|ALIGNED|ANGULAR|RADIUS|DIAMETER|ARC|ORDINATE)?$/.test(findCommand(name)?.id ?? "")),
    nav,
    setNav: (n) => canvas.current?.setNav(n),
    openWin: (w, to, id) => openWin(w, to, id),
    run: async (text) => {
      const lines = text.split(/\r?\n|;/).map((x) => x.trim()).filter(Boolean);
      const out: DraftCmdResult[] = [];
      let m = docRef.current.draft!;
      for (const l of lines) {
        const r = await runCommandLineAsync(m, session, l, { interactive: true, ui: hooks });
        out.push(r.result);
        log(...resultLines(r.result));
        m = r.model;
      }
      if (m !== docRef.current.draft) commitModel(m);
      return out;
    },
    commit: commitModel,
    models,
    setDoc: (d) => {
      docRef.current = d;
      onCommit(d);
    },
    select: (ids) => setSelection(session, ids),
    flash: onFlash,
    view: () => canvas.current?.getView() ?? null,
    setView: (v) => canvas.current?.setView(v),
    zoomExtents: () => canvas.current?.zoomExtents(),
    space,
    setSpace: (s) => {
      session.space = s;
      setSelection(session, []);
      force();
      fitSoon();
    },
    openPanel: setPanel,
    download: hooks.download!,
    openDoc: onOpenDoc,
    redraw: () => canvas.current?.redraw(),
  };

  // ---------------------------------------------------------------- okna DD27
  const closeWin = () => {
    setPreview(null);
    if (win?.k === "scale") cancelRun();
    setWin(null);
  };
  // okno zabere část plátna (telefon spodek, počítač stranu): celý výkres se posune vedle něj a po zavření zase zpět
  const winStep = win?.k === "scale" ? (win.ref ? 2 : 1) : win ? 3 : 0;
  const winWas = useRef(0);
  useEffect(() => {
    if (winWas.current === winStep) return;
    winWas.current = winStep;
    const t = setTimeout(() => canvas.current?.refit(), 30);
    return () => clearTimeout(t);
  }, [winStep]);
  // celý výkres až s novým obsahem: časovač po změně občas předběhl překreslení a plátno se srovnalo podle starých rozměrů
  const [fitTick, setFitTick] = useState(0);
  const fitSoon = () => setFitTick((n) => n + 1);
  useEffect(() => {
    if (fitTick) canvas.current?.zoomExtents();
  }, [fitTick]);
  const openWin = (w: "scale" | "pdf" | "convert" | "sketch" | "table" | "dimtol", to?: "dxf" | "dwg" | "pdf", id?: string) => {
    cancelRun();
    setMeasured(null);
    setPreview(null);
    if (w === "dimtol") {
      if (id) setSelection(session, [id]);
      setWin({ k: "dimtol" });
    } else if (w === "scale") {
      setWin({ k: "scale", ref: null });
      startCommand("SCALEFIX", ["_window"]);
    } else {
      flushPending("draft-file");
      setWin(w === "pdf" ? { k: "pdf", window: null } : w === "sketch" ? { k: "sketch" } : w === "table" ? { k: "table", id } : { k: "convert", to });
    }
  };
  const pickPdfArea = () => {
    setWin(null);
    picking.current = true;
    startCommand("PLOTAREA");
  };
  /** otevření míry z karty měření rovnou v okně měřítka */
  const scaleFrom = (m: Measurement) => {
    const id = m.ids[0];
    setMeasured(null);
    cancelRun();
    setWin({ k: "scale", ref: null });
    if (m.a && m.b && m.kind !== "dimension") startCommand("SCALEFIX", ["_window", `${m.a[0]},${m.a[1]}`, `${m.b[0]},${m.b[1]}`]);
    else if (id) startCommand("SCALEFIX", ["_window", `${id}@${m.at[0]},${m.at[1]}`]);
  };

  // ---------------------------------------------------------------- pás karet
  const selEnts = (): DraftEntity[] => session.sel.map((id) => entityById(list as DraftEntity[], id)).filter((e): e is DraftEntity => !!e);
  const layerOfSel = (fn: (m: DraftModel, layer: string) => DraftModel, what: string) => {
    const ents = selEnts();
    if (!ents.length) return onFlash(tr("Nejdřív vyberte objekt – {0}", what));
    try {
      let m = model0;
      for (const l of new Set(ents.map((e) => e.layer))) m = fn(m, l);
      commitModel(m);
    } catch (e) {
      onFlash((e as Error).message);
      reportGuiError("sketch.draft-layer", e);
    }
  };
  const coreGroups = draftCoreRibbon({
    model: model0,
    panel,
    activeCmd: run?.def.id ?? null,
    command: startCommand,
    selectAll: () => setSelection(session, list.map((e) => e.id)),
    selectNone: () => setSelection(session, []),
    setPanel,
    commit: (m, warn) => {
      commitModel(m);
      if (warn) onFlash(warn);
    },
    layerOfSel,
    currentFromSel: () => (selEnts()[0] ? startCommand("LAYMCUR", [selEnts()[0].id]) : startCommand("LAYMCUR")),
    save: onSave,
    share: onShare,
  });
  const groups = { ...coreGroups } as Record<DraftRibbonTab, RGroup[]>;
  for (const ext of UI_EXTS) {
    const add = ext.ribbon?.(api);
    if (!add) continue;
    for (const [k, v] of Object.entries(add) as [DraftRibbonTab, RGroup[]][]) groups[k] = [...groups[k], ...v];
  }
  groups.home = composeHome(groups);
  const extPanels = Object.fromEntries(UI_EXTS.flatMap((e) => Object.entries(e.panels ?? {})));

  const ctxEntries = (): RMenuEntry[] => [
    ...(run ? [{ id: "enter", label: tr("Potvrdit (Enter)"), icon: "check" as CadIconName, onClick: () => feedToken("") }, { id: "cancel", label: tr("Zrušit (Esc)"), icon: "x" as CadIconName, onClick: cancelRun }] : []),
    ...(!run && session.lastCmd ? [{ id: "repeat", label: tr("Opakovat {0}", cmdName(findCommand(session.lastCmd)!)), icon: "repeat" as CadIconName, onClick: () => startCommand(session.lastCmd!) }] : []),
    ...(session.sel.length && !run ? [{ divider: true as const }, { id: "del", label: tr("Smazat ({0})", session.sel.length), icon: "trash" as CadIconName, onClick: () => startCommand("ERASE") }, { id: "pr", label: tr("Vlastnosti"), icon: "props" as CadIconName, onClick: () => setPanel("properties") }, { id: "li", label: tr("Výpis"), icon: "listing" as CadIconName, onClick: () => startCommand("LIST") }] : []),
    { divider: true as const },
    { id: "all", label: tr("Vybrat vše"), icon: "selectAll" as CadIconName, onClick: () => setSelection(session, list.map((e) => e.id)) },
    { id: "ze", label: tr("Zoom – rozsah"), icon: "fit" as CadIconName, onClick: () => canvas.current?.zoomExtents() },
    ...UI_EXTS.flatMap((e) => e.context?.(api) ?? []),
  ];

  const toggles: { id: string; label: string; on: boolean; kbd: string; set: () => void }[] = [
    { id: "grid", label: tr("MŘÍŽKA"), on: prefs.grid, kbd: "F7", set: () => setPrefs({ grid: !prefs.grid }) },
    { id: "snap", label: tr("KROK"), on: prefs.gridSnap, kbd: "F9", set: () => setPrefs({ gridSnap: !prefs.gridSnap }) },
    { id: "ortho", label: "ORTHO", on: prefs.ortho, kbd: "F8", set: () => setPrefs({ ortho: !prefs.ortho, ...(prefs.ortho ? {} : { polar: false }) }) },
    { id: "polar", label: tr("POLÁRNÍ {0}°", prefs.polarInc), on: prefs.polar, kbd: "F10", set: () => setPrefs({ polar: !prefs.polar, ...(prefs.polar ? {} : { ortho: false }) }) },
    { id: "osnap", label: tr("UCHOP"), on: prefs.osnap, kbd: "F3", set: () => setPrefs({ osnap: !prefs.osnap }) },
    { id: "lwt", label: tr("TLOUŠŤKY"), on: model0.vars.lwdisplay, kbd: "LWT", set: () => commitModel({ ...model0, vars: { ...model0.vars, lwdisplay: !model0.vars.lwdisplay } }) },
  ];

  const onFile = (f: File) => openDraftFile(f, { openDoc: onOpenDoc, flash: onFlash });

  /** fotka nebo sken pod čáry: vloží se přes šířku výkresu, velikost pak srovná Opravit měřítko */
  const onPhoto = async (f: File) => {
    try {
      const src = await fileToJpeg(f);
      cancelRun();
      const m = docRef.current.draft ?? model0;
      const empty = !m.entities.length;
      const tx = new DraftTx(m, session.space);
      attachImage({ tx, session, log: (t) => log(typeof t === "string" ? { text: t, kind: "ok" } : t) }, f.name, src);
      commitModel(tx.model);
      if (empty) fitSoon();
      onFlash(tr("Fotka je pod výkresem. Skutečnou velikost nastavíte tlačítkem Opravit měřítko: dva body a míra mezi nimi."));
    } catch (e) {
      onFlash(tr("Obrázek „{0}“ nejde přečíst. Použijte JPG nebo PNG.", f.name));
      reportGuiError("import.draft-insert", e);
    }
  };
  useEffect(() => {
    imageUi.pick = () => photoInput.current?.click();
    return () => void (imageUi.pick = null);
  }, []);
  // připojené výkresy, PDF a tabulka tisku: vybrané soubory zpracuje textový příkaz
  useEffect(() => {
    filesUi.run = (line) => {
      cancelRun();
      dismissDone();
      void runLine(line).then((r) => onFlash(r.ok ? r.log.join(" ").replace(/^✓ /, "") : r.error ?? ""));
    };
    return () => void (filesUi.run = null);
  });

  const fileEntries = (): RMenuEntry[] => [
    { id: "io-open", label: tr("Otevřít DWG / DXF…"), icon: "dwgOpen" as CadIconName, kbd: "Ctrl+O", tipCtx: "draft", onClick: () => fileInput.current?.click() },
    { id: "io-insert", label: tr("Vložit jiný výkres…"), icon: "dwgInsert" as CadIconName, tipCtx: "draft", onClick: () => groups.output.flatMap((g) => g.items).find((i) => i.id === "io-insert")?.onClick?.() },
    { id: "photo2d", label: tr("Podložit fotku…"), icon: "photo2d" as CadIconName, tipCtx: "draft", onClick: () => photoInput.current?.click() },
    { id: "pdfLines", label: tr("Otevřít PDF jako čáry…"), icon: "pdfLines" as CadIconName, tipCtx: "draft", onClick: () => startCommand("PDFIMPORT") },
    { divider: true },
    { id: "save", label: tr("Uložit projekt (.mcad)"), icon: "save" as CadIconName, kbd: "Ctrl+S", tipCtx: "draft", onClick: onSave },
    { id: "file-dxf", label: tr("Uložit jako DXF"), icon: "fmt-dxf" as CadIconName, onClick: () => openWin("convert", "dxf") },
    { id: "file-dwg", label: tr("Uložit jako DWG"), icon: "fmt-dwg" as CadIconName, onClick: () => openWin("convert", "dwg") },
    { id: "pdf2d", label: tr("Uložit PDF, PNG nebo SVG…"), icon: "pdf2d" as CadIconName, tipCtx: "draft", onClick: () => openWin("pdf") },
    { divider: true },
    { id: "convert2d", label: tr("Převést soubory DWG ↔ DXF…"), icon: "convert2d" as CadIconName, tipCtx: "draft", onClick: () => openWin("convert") },
    { id: "use3d", label: tr("Použít jako skicu do 3D…"), icon: "draft3d" as CadIconName, tipCtx: "draft", onClick: () => openWin("sketch") },
    { divider: true },
    { id: "share", label: tr("Sdílet odkazem"), icon: "share" as CadIconName, tipCtx: "draft", onClick: onShare },
  ];

  const shownModel = preview ?? model;
  const curLayer = findLayer(model0, model0.vars.clayer);
  const dark = prefs.dark;
  const extStatus = UI_EXTS.map((e) => e.statusLeft?.(api)).filter(Boolean);
  const lang = getLang();
  void lang;

  return (
    <div data-draft-workspace className="fixed inset-x-0 bottom-0 top-[var(--cad-top,76px)] z-30 flex flex-col bg-[#e9edf1] text-[12.5px] text-[#1f2933]">
      {/* karty pásu */}
      <div className={cn("flex h-8 shrink-0 items-stretch bg-[#dfe5eb] max-sm:h-11", !bar.tabs && "hidden")}>
      <div className="flex min-w-0 flex-1 items-stretch gap-0.5 overflow-x-auto overflow-y-hidden px-1 [scrollbar-width:none]" data-draft-tabs>
        <button type="button" data-draft-file-menu aria-haspopup="menu" aria-expanded={!!fileMenu} onClick={(e) => { const el = e.currentTarget; setFileMenu((v) => (v ? null : el)); }} className="mr-1 flex shrink-0 items-center gap-1 self-stretch rounded-sm bg-[#1f2933] px-3 text-[13px] font-semibold text-white hover:bg-[#3a3738] max-sm:px-2.5">
          {tr("Soubor")}
          <CadIcon name="chevronDown" className="h-3 w-3" />
        </button>
        {TABS.map(([t, l]) => (
          <button key={t} type="button" data-draft-tab={t} onClick={() => { setTab(t); if (!bar.shown) bar.show(); }} className={cn("mt-auto shrink-0 whitespace-nowrap rounded-t-md border px-3.5 py-1 text-[12px] font-medium", tab === t ? "border-b-[#fbfcfd] border-x-[#d5dbe2] border-t-[#d5dbe2] bg-[#fbfcfd]" : "border-x-transparent border-t-transparent border-b-[#d5dbe2] text-[#4a5664] hover:bg-white/50")}>
            {l}
          </button>
        ))}
        <div className="min-w-2 flex-1 border-b border-[#d5dbe2]" />
      </div>
        <button type="button" data-draft-pdf onClick={() => openWin("pdf")} title={tr("Uložit výkres jako PDF s náhledem")} className="m-0.5 flex shrink-0 items-center gap-1.5 rounded-md bg-[#c92e26] px-4 text-[13px] font-bold text-white hover:bg-[#b3271f]">
          PDF
        </button>
        <BarMore bar={bar} undo={onUndo} canUndo={canUndo} />
      </div>
      <BarTools bar={bar}>
      <Ribbon
        tight
        ctx="draft"
        families={`draft:${tab}`}
        groups={groups[tab].length ? groups[tab] : [{ label: tr("Připravuje se"), items: [{ id: "soon", label: tr("Nástroje této karty doplní další balík"), icon: "soon", disabled: true }] }]}
        right={
          <div className={cn("relative flex items-center gap-2 px-3", tab === "home" && "hidden")}>
            <button type="button" data-draft-layer-combo onClick={() => setLayerMenu((v) => !v)} className="flex max-w-[200px] items-center gap-1.5 rounded border border-[#cfd6de] bg-white px-2 py-1 text-[12px] hover:bg-[#f3f6f9]" title={tr("Aktuální hladina")}>
              <span className="h-3 w-3 shrink-0 rounded-sm border border-black/25" style={{ background: displayHex(curLayer?.color ?? 7, false) }} />
              <span className="truncate font-medium">{model0.vars.clayer}</span>
              <CadIcon name="chevronDown" className="h-3 w-3" />
            </button>
            {layerMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setLayerMenu(false)} />
                <div className="absolute right-3 top-full z-50 mt-1 max-h-[50vh] w-60 overflow-auto rounded border border-[#cfd6de] bg-white py-1 shadow-xl">
                  {model0.layers.map((l) => (
                    <button key={l.name} type="button" disabled={l.frozen} onClick={() => { setLayerMenu(false); commitModel(setCurrentLayer(model0, l.name)); }} className={cn("flex w-full items-center gap-2 px-2 py-1 text-left hover:bg-[#eef2f6] disabled:opacity-40", l.name === model0.vars.clayer && "font-semibold")}>
                      <span className="h-3 w-3 rounded-sm border border-black/25" style={{ background: displayHex(l.color, false) }} />
                      <span className="flex-1 truncate">{l.name}</span>
                      <span className="text-[10px] text-[#6b7785]">{[l.on ? "" : tr("vyp"), l.frozen ? tr("zmr") : "", l.locked ? tr("zam") : ""].filter(Boolean).join(" ")}</span>
                    </button>
                  ))}
                  <button type="button" className="mt-1 w-full border-t px-2 py-1 text-left text-brand hover:bg-[#eef2f6]" onClick={() => { setLayerMenu(false); setPanel("layers"); }}>
                    {tr("Správce hladin…")}
                  </button>
                </div>
              </>
            )}
          </div>
        }
      />
      </BarTools>
      <DraftOpened />
      <div className="relative flex min-h-0 flex-1">
        <main className="relative min-w-0 flex-1 overflow-hidden" data-draft-main>
          <DraftCanvas
            ref={canvas}
            model={shownModel}
            list={shownModel === model ? list : shownModel.entities}
            sel={session.sel}
            prompt={prompt}
            onNav={setNavState}
            prefs={prefs}
            onPoint={onPoint}
            onEntity={onEntity}
            onSelect={onSelect}
            onCursor={(p) => {
              if (coordsRef.current) coordsRef.current.textContent = p ? `${p[0].toFixed(model.vars.prec)}, ${p[1].toFixed(model.vars.prec)}` : "";
            }}
            onContext={(x, y) => setCtxMenu({ x, y })}
            onDblClick={(id) => {
              if (!id) return;
              if (UI_EXTS.some((e) => e.dblclick?.(api, id))) return;
              setSelection(session, [id]);
              setPanel("properties");
            }}
            onPointerHook={(ev) => UI_EXTS.some((x) => x.pointer?.(api, ev))}
            underlay={(g, v) => UI_EXTS.forEach((e) => e.underlay?.(g, api, v))}
            overlay={(g, v) => {
              UI_EXTS.forEach((e) => e.overlay?.(g, api, v));
              if (measured) {
                drawMeasured(g, measured, v);
                placeCard(card.current, measured, v);
              }
              if (win?.k === "scale" && win.ref && !preview) drawMeasured(g, win.ref, v);
            }}
          />
          {!panel && (
            <button type="button" data-draft-props onClick={() => setPanel("properties")} title={tr("Panel vlastností a hladin")} aria-label={tr("Panel vlastností a hladin")} className={cn("absolute right-3 top-3 z-[13] grid h-11 w-11 place-items-center rounded-xl border border-[#d3cfd0] bg-white shadow-lg hover:bg-[#f3f2f2]", (run || nav) && "max-sm:hidden")}>
              <CadIcon name="props" className="h-7 w-7" />
            </button>
          )}
          <HintBar
            prompt={prompt}
            title={run ? cmdName(run.def).replace(/-/g, " ") : null}
            nav={nav}
            win={!!win}
            onKeyword={(id) => feedToken(`_${id}`)}
            onEnter={() => feedToken("")}
            onCancel={() => (nav ? canvas.current?.setNav(null) : win?.k === "scale" ? closeWin() : cancelRun())}
          />
          {measured && (
            <MeasureCard
              ref={card}
              m={measured}
              onClose={() => setMeasured(null)}
              onDim={() => measured.dim && startCommand(measured.dim.cmd, measured.dim.pre)}
              onScale={session.space === "model" && ["length", "distance", "diameter", "radius", "dimension"].includes(measured.kind) ? () => scaleFrom(measured) : null}
            />
          )}
          {counted && <CountCard {...counted} onClose={() => setCounted(null)} />}
          <ZoomBar nav={nav} onNav={(n) => canvas.current?.setNav(n)} onZoom={(k) => canvas.current?.zoomBy(k)} onFit={() => canvas.current?.zoomExtents()} />
          {win?.k === "scale" && (
            <ScaleWin
              model={model0}
              refm={win.ref}
              sel={session.sel}
              onClose={closeWin}
              onPick={() => openWin("scale")}
              onPreview={(m) => {
                if (m === preview) return; // nic se nezměnilo – přiblížení uživatele zůstane
                setPreview(m);
                fitSoon();
              }}
              onApply={(line) => {
                cancelRun();
                setPreview(null);
                setWin(null);
                void runLine(line).then((r) => {
                  onFlash(r.ok ? (r.log.find((l) => l.startsWith("✓"))?.slice(2) ?? tr("Měřítko opraveno")) : (r.error ?? ""));
                  fitSoon();
                });
              }}
            />
          )}
          {win?.k === "pdf" && (
            <PdfWin
              key={win.window ? "w" : "m"}
              model={model0}
              name={doc.name}
              current={space.startsWith("layout:") ? space.slice(7) : null}
              window={win.window}
              onWindow={pickPdfArea}
              onClose={closeWin}
              onRun={async (line) => {
                const r = await runLine(line);
                return { ok: r.ok, text: r.ok ? tr("Hotovo. Soubor najdete ve stažených.") : (r.error ?? "") };
              }}
            />
          )}
          {win?.k === "sketch" && (
            <SketchWin
              model={model0}
              sel={session.sel}
              parts={(models?.() ?? []).filter((d) => d.kind !== "draft" && d.kind !== "assembly" && d.features.length > 0).map((d) => d.name)}
              onClose={closeWin}
              onRun={async (line) => {
                const r = await runLine(line);
                if (r.ok) setWin(null);
                return { ok: r.ok, text: r.error ?? "" };
              }}
            />
          )}
          {win?.k === "table" && (
            <TableWin
              key={win.id ?? "new"}
              rows={win.id ? tableOf(model0, win.id) : null}
              onClose={closeWin}
              onApply={(text, kind) => {
                const id = win.id;
                setWin(null);
                if (id) void runLine(`TABLEDIT ${id} "${text}"`);
                else startCommand(kind === "conditions" ? "CONDTABLE" : kind === "inspection" ? "CHECKTABLE" : "TABLE", [text]);
              }}
            />
          )}
          {win?.k === "dimtol" && (
            <DimTolWin
              model={model}
              list={list}
              sel={session.sel}
              onClose={closeWin}
              onText={(id) => {
                closeWin();
                UI_EXTS.find((x) => x.id === "annot")?.dblclick?.(api, id);
              }}
              onApply={async (ids, value) => {
                // příkaz v okně programu bere kóty z výběru
                setSelection(session, ids);
                const r = await runLine(`DIMTOL "${value}"`);
                return r.ok ? null : (r.error ?? "");
              }}
            />
          )}
          {win?.k === "convert" && <ConvertWin key={win.to ?? "all"} model={model0} doc={doc} name={doc.name} start={win.to} onClose={closeWin} />}
        </main>
        {panel && (
          <aside className={cn("absolute inset-y-0 right-0 z-20 flex flex-col", panel === "layers" ? "w-[min(600px,96vw)]" : "w-[min(360px,92vw)]", " border-l border-[#d5dbe2] bg-white shadow-xl lg:static lg:shadow-none")} data-draft-panel={panel}>
            <div className="flex shrink-0 items-center gap-1 border-b border-[#e3e8ee] bg-[#f6f8fa] px-1">
              {/* záložky se posouvají, křížek Zavřít zůstane vždy vidět vpravo (U102) */}
              <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:thin]" data-draft-panel-tabs>
                {[
                  ["properties", tr("Vlastnosti")],
                  ["layers", tr("Hladiny")],
                  ...Object.entries(extPanels).map(([id, p]) => [id, p.title()]),
                ].map(([id, l]) => (
                  <button key={id} type="button" onClick={() => setPanel(id)} className={cn("shrink-0 whitespace-nowrap rounded-t px-2.5 py-1.5 text-[12px] font-medium", panel === id ? "bg-white text-[#1f2933]" : "text-[#6b7785] hover:text-[#1f2933]")}>
                    {l}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setPanel(null)} className="shrink-0 rounded p-1 text-[#6b7785] hover:bg-[#e6ebf1]" aria-label={tr("Zavřít")} data-draft-panel-close>
                <CadIcon name="x" className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
              {panel === "properties" && <PropsPanel model={model0} ids={session.sel} space={space} onCommit={commitModel} onFlash={onFlash} />}
              {panel === "layers" && <LayerPanel model={model0} onCommit={commitModel} onFlash={onFlash} />}
              {extPanels[panel]?.render(api)}
            </div>
          </aside>
        )}
      </div>
      <DraftCmdLine ref={cmdline} history={history} prompt={prompt} running={run ? cmdName(run.def) : null} onSubmit={submit} onCancel={cancelRun} onKeyword={(id) => feedToken(`_${id}`)} spaceSubmits={spaceSubmits} dark={dark} />
      {/* stavový řádek */}
      <div className="flex h-7 shrink-0 items-center gap-1 overflow-x-auto border-t border-[#d5dbe2] bg-[#eef2f6] px-2 text-[11px] [scrollbar-width:none]" data-draft-status>
        {extStatus}
        <span ref={coordsRef} className="w-[150px] shrink-0 font-mono text-[#4a5664]" data-draft-coords />
        {toggles.map((t) => (
          <button key={t.id} type="button" data-toggle={t.id} data-on={t.on ? "1" : "0"} onClick={t.set} title={t.kbd} className={cn("shrink-0 rounded px-1.5 py-0.5 font-semibold tracking-wide", t.on ? "bg-[#2563eb] text-white" : "text-[#6b7785] hover:bg-white")}>
            {t.label}
          </button>
        ))}
        <div className="relative shrink-0">
          <button type="button" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setSnapMenu((v) => (v ? null : { left: Math.max(4, Math.min(r.left, window.innerWidth - 212)), bottom: window.innerHeight - r.top + 4 })); }} className="rounded px-1 text-[#6b7785] hover:bg-white" title={tr("Režimy uchopení")} data-snap-menu>
            ▾
          </button>
          {snapMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setSnapMenu(null)} />
              <div className="fixed z-50 max-h-[70vh] w-52 overflow-y-auto rounded border border-[#cfd6de] bg-white py-1 shadow-xl" style={{ left: snapMenu.left, bottom: snapMenu.bottom }} data-snap-menu-list>
                {SNAP_KINDS.map((k: SnapKind) => (
                  <label key={k} className="flex items-center gap-2 px-2 py-0.5 hover:bg-[#eef2f6]">
                    <input type="checkbox" checked={prefs.osmodes.includes(k)} onChange={(e) => setPrefs({ osmodes: e.target.checked ? [...prefs.osmodes, k] : prefs.osmodes.filter((x) => x !== k), osnap: true })} />
                    {SNAP_LABEL[k]}
                  </label>
                ))}
                <div className="mt-1 border-t px-2 pt-1 text-[#6b7785]">{tr("Polární přírůstek")}</div>
                <div className="flex flex-wrap gap-1 px-2 pb-1">
                  {[5, 10, 15, 22.5, 30, 45, 90].map((a) => (
                    <button key={a} type="button" onClick={() => setPrefs({ polarInc: a, polar: true, ortho: false })} className={cn("rounded border px-1", prefs.polarInc === a && "border-brand text-brand")}>
                      {a}°
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
        <button type="button" onClick={() => setPrefs({ dark: !prefs.dark })} className="shrink-0 rounded px-1.5 py-0.5 text-[#6b7785] hover:bg-white" title={tr("Tmavé / světlé pozadí")} data-toggle="dark">
          {prefs.dark ? tr("TMAVÉ") : tr("SVĚTLÉ")}
        </button>
        <span className="min-w-0 flex-1 truncate px-2 text-[#8a95a3]" data-boxsel-hint title={tr("Výběr oknem: táhněte zleva doprava = celé uvnitř, zprava doleva = i protnuté; Ctrl/Shift přidá, Ctrl+Shift odebere, Esc okno zruší; ve výzvě výběru o / k = okno / křížení dvěma kliky")}>
          <span className="hidden xl:inline">{tr("Okno ⇢ celé uvnitř · ⇠ křížení · Ctrl/Shift přidá · Ctrl+Shift odebere")}</span>
        </span>
        <span className="shrink-0 text-[#6b7785]" data-draft-count>
          {tr("{0} entit", list.length)}
          {session.sel.length ? ` · ${tr("vybráno {0}", session.sel.length)}` : ""} · {model0.vars.units}
        </span>
        <button type="button" disabled={!canUndo && !run?.tx.dirty} onClick={undo} className="shrink-0 rounded p-0.5 text-[#4a5664] hover:bg-white disabled:opacity-30" title={tr("Zpět (Ctrl+Z)")}>
          <CadIcon name="undo" className="h-3.5 w-3.5" />
        </button>
        <button type="button" disabled={!canRedo} onClick={onRedo} className="shrink-0 rounded p-0.5 text-[#4a5664] hover:bg-white disabled:opacity-30" title={tr("Znovu (Ctrl+Y)")}>
          <CadIcon name="redo" className="h-3.5 w-3.5" />
        </button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept={DRAFT_IMPORT_ACCEPT}
        className="hidden"
        data-draft-file
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onFile(f);
          e.target.value = "";
        }}
      />
      <input
        ref={photoInput}
        type="file"
        accept="image/*"
        className="hidden"
        data-draft-photo
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onPhoto(f);
          e.target.value = "";
        }}
      />
      {fileMenu && <Dropdown anchor={fileMenu} entries={fileEntries()} close={() => setFileMenu(null)} />}
      {ctxMenu && <ContextMenu x={ctxMenu.x} y={ctxMenu.y} entries={ctxEntries()} close={() => setCtxMenu(null)} />}
    </div>
  );
}
