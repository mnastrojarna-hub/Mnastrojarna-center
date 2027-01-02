"use client";

import "@/cad/w28rychlost/warm-start"; // první: jádro se stahuje, zatímco se spouští a kreslí zbytek stránky (VE28-11)
import type { BalloonItem } from "@/cad/drawing";
import { repairProfile, type ProfileSpot } from "@/cad/w28profil/profile-spots";
import { surfaceOf, type OpenProfile } from "@/cad/w28profil/open-profiles";
import { picksOf, sketchRoles, withPick, type SketchPick } from "@/cad/w28profil/pick";
import { mainAxisOf, withRevolveAxis } from "@/cad/w28klikani/axis-default";
import { insertPosition, setInsertAtOrigin, useInsertAtOrigin } from "@/cad/w28klikani/at-origin";
import { withoutLastFirst } from "@/cad/w28klikani/loft-order";
import { ProfilePanel, SketchPicks, resetPickUi, usePickUi, zoomSpot } from "./w28profil";
import { balloonItemsOf } from "@/cad/w26vykres/asm-items";
import { densityConfirmed, withClass, withDesignation } from "@/cad/material-designation";
import { densityInfo, effectiveDensity, massSource, pieceMass } from "@/cad/mass-model";
import { bomMass } from "@/cad/w26vykres/asm-mass";
import { classValue, densityLabel, materialChip, MassFields, UnknownOption } from "./mass-fields";
import { sharedHandover, type SharedHandover } from "@/cad/share-handover";
import { MaterialNoteLine } from "./material-note";
import { softLimitsText, softStatusText, viewStatusLine, type ViewEnv } from "@/cad/soft-view";
import { SOFT_WHY_EVENT } from "./viewport-fallback";
import { cadLocale, getLang, langMeta, loadAllLangs, missingKeys, tr } from "@/cad/i18n";
import { guiAdvice } from "@/cad/gui-advice"; // B10d (w24r4): stav prvku v GUI radí formulář / tlačítko místo textového příkazu
import { geometryText, treeStatus } from "@/cad/feature-levels";
import { ValidityChip } from "./validity-chip";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { motionStoreVersion, subscribeMotionStore } from "@/cad/motion-cache";
import { flushSync } from "react-dom";
import { classifyClashes, clashSig } from "@/cad/clash-class";
import { countsText, entryClashes, entryCounts, faultLeafIds } from "@/cad/clash-report";
import { withRule, withoutRule } from "@/cad/clash-rules";
import { clashStateOf, dropResults, mateSig, mateSigOf, noteResult, resultId, resultIdOf, resultState, setMateStatus as stampMateStatus, staleResults, stampResult, type ClashState, type ResultKind, type ResultState } from "@/cad/engine/result-key";
import { modelId, recordExport } from "@/cad/doc-outputs";
import { modelChanges } from "@/cad/w28start/sheet-outdated";
import { staleCopyText, staleHints, type PartLookup } from "@/cad/asm-refresh";
import { asmOccurrences } from "@/cad/asm-counts";
import { asmOfWs, staleIn } from "@/cad/w25asm17/stale-guard";
import { OutputsPanel } from "./outputs-panel";
import { apply3, bomCsv, holePlan, componentCopy, emptyAssembly, ejectorPin, eulerXYZ, explodeOffset, guideBush, guidePillar, locatingRing, mirrorComponent, mirroredPlacement, mirrorPreviewBox, boxRangeText, invertPlacement, type MirrorMode, moldBase, moldParamsOf, partComponent, patternComponent, placementMatrix, removeComponents, rotMatrix, rotationBetween, screwISO4762, sourceKey, transformPoint } from "@/cad/assembly";
import { poseOf, toLocal } from "@/cad/mates-kin";
import { groupKey } from "@/cad/asm-groups";
import type { MateFaceInfo } from "@/cad/asm-kernel";
import { followPattern } from "@/cad/w28klikani/pattern-follow";
import { MATE_LABEL, hasFixedMate, mateFromPending, measureMateIn, releaseComponent, solveMates, type FaceGeo, type MateStatus } from "@/cad/mates";
import { ensureMateRefs, entKey, leafFinder, leafGeoProvider } from "@/cad/mate-geo";
import { springComps, springDrift, springDriftList, springSeatMates, withSprings } from "@/cad/asm-spring";
import { conflictText, solveStatic } from "@/cad/mates-static";
import { useGearArrows } from "./w28pohyb/gear-arrows";
import { springRunNote } from "./asm-spring-props";
import { poseDoc } from "@/cad/motion";
import { bodiesAt } from "@/cad/bodies";
import { cad, isCancelled, makeMeshHelper } from "@/cad/client";
import { clashHelped, clashJob, setClashPool } from "@/cad/w28rychlost/clash-pool";
import { CadKernelOffline } from "@/cad/kernel-client";
import { isLoaded, loadPlan, meshBytes, releaseHidden, viewBudget } from "@/cad/w26vykon/view-budget";
import "@/cad/w26vykon/asm-web"; // vlna 26 (A8): velké sestavy ve více jádrech
import { applyShrinkage, coolingCircuit, coolingMissesPart, draftAnalysis, draftVertexColors, ejectorHoles, ejectorLength, ejectorPinComponents, suggestEjectors, suggestPartingZ, type CoolingParams, type DraftResult, type EjectorSuggestion } from "@/cad/mold";
import { isUnlocked, notifyVault, persistMode, restoreSession, VAULT_EVENT, vaultGet, vaultSet, wipeStoredDocuments } from "@/cad/vault";
import { screwDriveEdit } from "@/cad/asm-screw-drive";
import { setDisplayUnits, lenScale as duScale, lenUnit as duUnit } from "@/cad/display-units";
import { DEFAULT_SKETCH_SHORTCUTS, deleteAllowed, fmtResultText, keyCombo, newPartDoc, shortcutMatch, loadSettings, pushRecent, readRecentDoc, recentLimitOf, saveSettings, shortcutOf, storeRecentDoc, withStoredTemplates, type Settings } from "@/cad/settings";
import { uniqueTabTitle } from "@/cad/engine/runs";
import { EXAMPLES, type Example, extNeedsSketch, FEATURE_LABEL, featureIcon, featureLabel, featureTone, newExtFeature, newFeature, nextName, planeLabel } from "@/cad/defaults";
import { START_SAMPLES, type StartSample } from "@/cad/w28motor/start-samples";
import { withCenteredSplit } from "@/cad/w25a18/split-default";
import { followMode, startShape, type ShapeStart } from "@/cad/w27tvary/start";
import { BadFeatureChip } from "./w28vazba/bad-feature-chip";
import { FeatureAdviceBox } from "./w28vazba/feature-advice";
import { ShapeHint } from "./w27tvary/shape-hint";
import { presetFor, shapePresetItems } from "./shape-presets";
import { extByTab, getExt, visibleExt, type ExtDef, type ExtTab } from "@/cad/ext/registry";
import { IMPORT_ACCEPT, prepareImport } from "@/cad/formats/import";
import { blobsPending, docBlobRefs, embedBlobs, ensureDocBlobs, internBlobs, missingBlobFiles } from "@/cad/blobs";
import { takeHandoff, writeHandoff, type HandoffTab } from "@/cad/lang-handoff";
import { gcVaultBlobs, loadDocBlobs, lostImportsText, persistDocBlobs } from "@/cad/vault-blobs";
import { perfEntries, perfMark } from "@/cad/perf-log";
import { asmImportOutcome, clashHelpers, fileComponentAsPart, importStartText, loadAsmParts, partImportOutcome, subassemblyComponent, type PendingImport } from "./import-watch";
import { resolveDoc, unbindParam } from "@/cad/params";
import { sketchToDxf } from "@/cad/sketch";
import { edgesOfFaces, edgesOfPlace, type Place } from "@/cad/w28start/model-edges";
import { emptyDoc, uid, type MeshData, type AsmComponent, type BuildResult, type CadDoc, type DrawingDoc, type ExportFormat, type Feature, type FeatureType, type Mate, type MateRef, type Placement, type SketchEntity, type SketchPlane, type Vec3 } from "@/cad/types";
import { attachAgentState, withHeader } from "@/cad/engine/agent-state";
import { agentPolicyInfo, jobStartLine } from "@/cad/agent-entry";
import { AGENT_API_VERSION, AGENT_COMMANDS, parseAgentText } from "@/cad/agent";
import { histStep } from "@/cad/agent-edit";
import { carryOutputs, recordOutsideHistory, undoKeepOutputs } from "@/cad/history-outputs";
import { resolveTab, type TabInfo } from "@/cad/agent-asm";
import type { El as SystemEl } from "@/cad/w28soustava/model";
import type { AsmEnv, PartFaces } from "@/cad/asm-agent";
import { guideNow, loadGuide } from "@/cad/w28rychlost/guide-lazy";
import { loadTips } from "@/cad/help/tips";
import { warmDoc } from "@/cad/w28rychlost/warm-asm";
import { loadTextEngine } from "@/cad/w28rychlost/text-engine";
import { commandsNow, useTextReady } from "./w28start/text-ready";
import type { DrawingExtras } from "@/cad/drawing-agent";
import { drawingSets, sheetCount } from "@/cad/drawing-sets";
import { collectDiagnostics, probeWebGL, type RenderFailure } from "@/cad/diagnostics";
import { OpenCard, type OpenLoad } from "./open-card";
import { openErrorText, openShareLink, parseShareInput, shareCodeProblem, shareHttpsUrl, shareInputHash, shareShortBase, type OpenLimit, type OpenResult, type ParsedShare, type SharePayload } from "@/cad/share";
import { parseScriptLink, type ScriptLink } from "@/cad/w27mcp/link";
import { clearShareStash, readShareEntry, stashedShare, stashShare, type ShareEntry } from "@/cad/share-entry";
import { docHasContent, docTabKind, emptyDraftDoc, isDraftDoc, normalizeDraftDoc } from "@/cad/draft/doc";
import { copyText } from "@/lib/clipboard";
import { CAD_LINKS, cadAssistantsHref, cadReportHref } from "@/content/cad-links";
import { SALES } from "@/content/site";
import { rfqMail } from "@/cad/rfq";
import { asmMass, assumedDensityParts } from "@/cad/w26vykres/asm-mass";
import { FamilyCards, FamilyPhone, FamilyStrip, useFamilyKeys } from "./w26rodina/family-bar"; // R26: karty dílů a pruh souborů
import { useFamily, type Family } from "./w26rodina/use-family";
import { cameraMemory } from "./w26rodina/view-memory";
import { hasSubs, type BomLevel, type LevelSet } from "@/cad/w26podsestavy/bom-level"; // V26-11
import { MATERIALS, sheetMaterial, fmtNum, massKg } from "@/lib/mesh-metrics";
import { cn } from "@/lib/cn";
import { SketchBadgeBar } from "./w25drwm16-narrow"; // kolo 16 (drwm, GUI16-03)
import { setNumScope } from "@/cad/w25gui18/num-scope"; // kolo 18 gui: vzorce v číselných polích
import { tabHelp } from "@/cad/w26gui/control-help";
import { BarMore, BarTools, PhoneBarCtx, useLowScreen, usePhoneBar } from "./w28mobil/phone-bar"; // telefon: místo na model
import { VersionBadge, aboutVersionText } from "./w25gui18/version-badge"; // kolo 18 gui: verze MCADu
import { MCAD_VERSION } from "@/cad/w25gui18/app-version";
import { sketchViewCube } from "./w25drwm16-narrow"; // kolo 17b (mask): krychle pohledů ve skice
import { pickSaveTarget, type SavedFile, setDirectDownload, setSaveListener, writeSaved } from "@/lib/save-file";
import { savedText as savedFileText } from "@/cad/save-text";
import { saveFile } from "@/lib/save-file";
import { track } from "../analytics";
import { LogoMark } from "../logo";
import { CadIcon, type CadIconName, type Tone } from "./cad-icons";
import { ShareCta } from "./share-cta";
import { CommandPalette, type Command } from "./command-palette";
import { extApiRef, extPickOf, getExtUi, type ExtActionApi } from "./ext";
import { setDerivedAsmLookup } from "./ext/derived-ui";
import { refMeasure } from "@/cad/ref-mesh";
import { asmDocOf } from "@/cad/derived-part";
import { weldFaceColors } from "@/cad/ext/weld-colors";
import { extendMcad, runApiCmd, textSelectionNote, type ApiHost } from "./agent-api-host";
import { libraryToSpring, springFromTable } from "./springs/create";
import { openGears } from "./gears/register";
import { gearWizardBusy } from "./gears/gear-wizard";
import { MoldPanel, type EjectorOpts, type DraftSetup, type SurfaceSetup } from "./mold-panel";
import { measureColors } from "@/cad/w28bezvykresu/measured"; // BD28-10: výsledek měření ve 3D
import { asmTolOn, asmTolPaint, NO_TOL_COLOR, viewColors } from "@/cad/w28bezvykresu/paint";
import type { CompareView } from "./compare-dialog";
import { curvatureColors, wallThickness } from "@/cad/analysis";
import { curvatureReport } from "@/cad/agent-api";
import { cvGizmoProps, setSurfOverlay, useSurfState, type SurfOverlay } from "./surf-overlay";
import { showSurfResult } from "./surf-a-host";
import { SurfAnalysisPanel } from "./ext/surface-a-ui";
import { setPerfHost } from "./w26vykon-sample";
import { SHORTCUT_LABELS } from "@/cad/settings";
import { accountAsked } from "@/cad/w28tarify/config";
import { BillingBar, BillingChip, billingMenuLabel } from "./w28tarify/notice"; // vlna 28: tarify firem
import { useBillingStart } from "./w28tarify/parts";
import { BodyRow, StaleInserts, TvaryHost, bodyGizmo, moveGhost, useBodies, useBodyBefore, useBodyView, useTvaryGhosts } from "./w27tvary"; // vlna 27 (TV27): tvary s N hranami, práce s tělesy, táhla v modelu
import { JobMenuHost, jobFileMenu, setProjectOpen, useJobPanel, withJobMenus } from "./w26menu"; // vlna 26 (AU26-06): zakázka, předání, kontroly, předloha, díry na kružnici
import { ShareCodeDialog } from "./share-code-dialog";
import { Btn, FloatPanel, Modal, Row } from "./ui";
import { StartScreen } from "./start-screen";
import { usePickSigs } from "./use-pick-sigs";
import { docBefore } from "./entity-multi-pick";
import type { EntityInfo, EntRef, MeasureResult, ShapeSrc } from "@/cad/inspect";
import { bomOf, dissolveSubassembly, flattenLeaves, invPlacementMatrix, makeSubassembly, matrixToPlacement, mul4, subassemblyPick, treeSelAfterPick } from "./asm-flatten";
import { measureApi } from "./agent-measure-run";
import { beginOpen, cancelOpen } from "@/cad/w26vykon/open-progress";
import { exampleBuild, loadExampleFile } from "@/cad/w27ukazky/load";
import { preloadSheets } from "@/cad/w27ukazky/ready";
import { LightInfo, lightMenu } from "./w26vykon-light";
import { CloudCard, CloudViewBar, showCloudCard } from "./w26-cloud";
import { LightViewBar, motionFrame, SlowCard, useLightView } from "./w27velke/slow-card";
import { sameViews } from "./w27velke/same-views";
import { isStdLeaf, lightLeaves, setLightView } from "@/cad/w26vykon/light-view";
import { CloudError } from "@/cad/w26cloud/net";
import { openCloudLink, type CloudView } from "@/cad/w26cloud/browser";
import { parseCloudLink, type CloudLink } from "@/cad/w26cloud/cloud";
import { AsmProps, AsmTree, BomTable, MoldWizard, matePrompt, mateSelection, type PendingMate } from "./asm-panel";
import { bomNotesOf, partDrawingsNote } from "./asm-supply";
import { bomPartInfo } from "@/cad/bom-model";
import { kinFilter, kinPickFromModel } from "./asm-mates-kin";
import { AsmPickContext, asmPickPrompt, useAsmPickEscape, type AsmPickTarget } from "./asm-pick";
import { pickFilter, pickGeo, pickProblem } from "@/cad/geo-pick";
import { pushMotionSignal, useMotionView, useMotorHighlight } from "./motion-signals";
import { lazyPanel, preloadPanels } from "./lazy-panel";
import { MotionDockSlot, useMotionDock } from "./motion-dock";
import { findView as findStudyView } from "@/cad/motion-views";
import { processView, useProcessMeshVer } from "./process-meshes"; // procesní vrstva: obrobek po střihu / otisku a odpad v kroku (vlna 22, bod 4)
import { coverageText } from "@/cad/w26pohyb/clash-run";
import { useClearanceGap } from "./motion-clearance-panel"; // úsečka vůle pohybové studie (vlna 22, bod 6)
import { useSpringBetween } from "./springs/spring-between";
import { useAsmWeld } from "./asm-weld-dialog";
import { useMateRepick } from "./mate-repick";
import { editPattern } from "@/cad/w28klikani/comp-pattern";
import { isKinMode, MECHANICAL, ADVANCED } from "@/cad/mate-spec";
import { sameParts } from "./w26-same-parts";
import { AskHost, askBusy, askConfirm, askNumber } from "./ask-dialog";
import { reportPageError } from "./w28hlaseni/page-watch";
import { browserAutoReport, browserCrashReport, setBrowserJobLock } from "./auto-report-browser";
import { activeJob as guiActiveJob } from "@/cad/job"; // vlna 25 kolo 7 (guard2): zámek hlášení zakázky v GUI
import { countUse } from "./w28pocitadlo";
import { guiBuildDone, guiBuildFailed, noteEngineRun, scriptOwnsBuild } from "./gui-auto-report-browser"; // vlna 25 kolo 2 (fix + a15: jedno hlášení z GUI)
import { datumFromSelection } from "@/cad/w26gui/datum-input"; // noční oprava 24. 12. (Q26-15): pomocný prvek z předvýběru
import { featureMissingInput, missingInputOkText } from "@/cad/w25gui216/missing-input"; // kolo 16 GUI16-08: OK bez povinného výběru zablokovat
import { HelpLayer } from "./help-layer";
import { useCadTheme } from "@/cad/w25gui216/use-cad-theme"; // kolo 16 GUI16-05: tmavý motiv (Nastavení → Zobrazení → Motiv)
import { reportGuiAction } from "./gui-action-report-browser"; // vlna 25 kolo 3 (hook): chyby exportu a importu z GUI → hlášení path=gui
import { buildWatch } from "./build-watch";
import { makeAppHost, makeAppWorkspace, type AppHostDeps, type AppPortDeps } from "./engine-port";
import { solidsOfLeaves } from "@/cad/solid-export";
import { guiExportCheck, type GuiExportCheck } from "./export-solid-check";
import { formatConsole } from "@/cad/engine/protocol";
import { checkProtocol, checkRunOptions, type RunApiOptions } from "@/cad/engine/run-options";
import type { RunReport } from "@/cad/engine/protocol-types";
import { makeAsmEnv } from "@/cad/engine/asm-env";
import { bomItemOf, presentStatusText } from "@/cad/engine/asm-status";
import type { EngineHost } from "@/cad/engine/host";
import type { Workspace } from "@/cad/engine/workspace";
import { isAutomation } from "@/lib/automation";
import { browserPoint, browserPoints, firstErrorLine, prefixOf, takeBrowserPoint } from "@/cad/w26pohyb/continue-run";
import { progressLabel } from "./compute-chip";
import { workJson } from "@/cad/w28vazba/prubeh";
import { windowWork } from "./w28vazba/prubeh-okna";
import { SpotBar } from "./w28vazba/mista-lista";
import { showSpot, spotBall, spotGfx, useShownSpot } from "./w28vazba/misto-okna";
import { discardEmptyTarget } from "./export-discard";
import { exportNotes } from "./w27oznameni/export-notes";
import { InfoBars, SharedBar } from "./w27oznameni/info-bars";
import { ViewerBar, type ViewerDoc } from "./w28omezeni/viewer-bar";
import { limitFor } from "@/cad/w28omezeni/freeze-env";
import type { Right } from "@/cad/w28omezeni/rights";
import { gateOf, permit, setGate } from "@/cad/w28omezeni/gate";
import { claimViewer, enterViewer, leaveViewer, takeViewerPass, viewerOn } from "@/cad/w28omezeni/viewer";
import { fileButtons } from "./w27oznameni/save-op";
import { StackSlot, Toast } from "./w27oznameni/slot";
import { offerUnsent, UnsentCard } from "./w28hlaseni/unsent-card";
import { TaskStack } from "./w27oznameni/stack";
// vlna 22, body 12, 22e, 22f, 22h: fronta a identita běhů, bariéra rozepsaných změn, export jako úloha, čekání výstupů
import { discardPending, flushPending, historyRule, pendingCount, setDocKeyGetter } from "./flush-barrier";
import { histCancelEdit, histWithoutPending, isNewPending, offeredExtrude, resultIsStale, withoutPending } from "@/cad/pending-edit";
import { appRuns, guardApi, motionSignalHold, outputGate, runsSnapshot, textRun } from "./run-host";
import { MEDIA_WAIT_S, mediaIntoRun, nextMotionMedia } from "./run-host"; // POH-media (vlna 24, kolo 4): soubor exportu snímků v protokolu běhu
import { computeBegin, computesSnapshot, tracked, type ComputeKind, type ComputeRun } from "./compute-runs";
import { trackedMotion } from "./motion-runs"; // výpočty pohybové studie v témže modelu výpočtů (vlna 22, bod 12)
import { ComputeStatus } from "./compute-status";
import { exportRun, recordExportJob, type ExportRunDeps } from "./export-run";
import { failedPhaseOf, failText, recordExportFailure } from "@/cad/export-failures";
import { exportModelRev } from "@/cad/engine/export-job";
import type { ExportFormat3d } from "@/cad/engine/export-job";
import { ExportHistory } from "./run-chip";
import { projectJson } from "@/cad/engine/project-json";
import { noteShapes, packOnePart, packShapes, partShape } from "@/cad/w28rychlost/file-shapes";
import { isRunCancelled, SeqGuard, type RunStamp, type SeqTicket } from "@/cad/engine/run-queue";
import { modelRev } from "@/cad/engine/result-key";
import { makeFp } from "@/cad/live/fingerprint";
import { parseLiveScript, type LiveCmd } from "@/cad/live/live-command";
import { FILTER_LABEL, KIND_LABEL, measureItemLabel, sameSel, type MeasureGfx, type SelFilter, type SelItem } from "./selection";
import { applyBoxIdx, applyBoxSel, boxHelpText, featureFacesOf, featureOwnerCache, measureMany, mouseHint, setBoxThrough, useBoxThrough, type BoxMode } from "./box-pick-3d";
import { FEATURE_TONE, Manager, type ManagerTab } from "./manager";
import { allColored, colorComponents, colorTargets, componentPaint, paintDoc, recolor } from "@/cad/asm-color";
import { EntityProps, FeatureProps, ParamContext, type FeaturePatch } from "./props";
import { RefPickContext, selToRef, useRefPickEscape, type RefPickTarget, type Want } from "./ref-field";
import type { PlaneDef, Ref } from "@/cad/refs";
import { holeFromFace, threadFromFace } from "@/cad/face-preset";
import { ContextMenu, Dropdown, HudBar, Ribbon, type RGroup, type RMenuEntry } from "./ribbon";
import { CommandHead, CommandOk, CommandWindow } from "./w27okna/command-window";
import { FilterRow, FilterStatus } from "./w27okna/filter-pick";
import { VisBar, type VisBarProps } from "./w27okna/vis-bar";
import { usePickFilter } from "./w27okna/use-pick-filter";
import { Sketcher, getSketchSnaps, hydrateSnaps, setSketchSnap, sketchRibbon, useSketchSnaps, type SketchPatch, type SketchTool, type SketcherHandle } from "./sketcher";
import { SketchDxfImportDialog, pickDxfFile } from "./sketch-dxf-import";
import { applySketchPatch, pruneUnderlays } from "@/cad/sketch-underlay";
import { SectionControls, defaultSection, sectionItems } from "./section-panel";
import { ViewportBoundary, ViewportFallback } from "./viewport-fallback";
import { Viewport, warmGeo, type AsmView, type Datum, type DatumGfx, type Ghost, type Gizmo, type DisplayMode, type MouseScheme, type PickMode, type Section, type ViewName, type ViewportHandle } from "./viewport";
// vlna 24 kolo 5 (K13): živý sdílený odkaz – relace, plovoucí panel, kurzory ostatních
import { useLive } from "./live/use-live";
import { isLiveUrl } from "@/cad/w26gui/live-url";
import { liveCodeFrom } from "@/cad/live/link";
import { LiveCursors, LiveJoinDialog, LivePanel, LiveTabDots } from "./live/live-panel";
import { LiveMarks, LivePings } from "./live/live-panel";
import { LiveViewSel } from "./live/live-panel";
import { setShareLive } from "./live/share-live";
import { rebaseHist } from "@/cad/live/workspace";
import { rebaseDoc } from "@/cad/live/workspace";
import { reportGuiError } from "./gui-error-report"; // vlna 25 kolo 4 (gui, A19): chyby akcí GUI → hlášení
import { browserHandoverTail } from "@/cad/w25h/handover-browser";
import { insertOpenPartMenu } from "./w25shdx17/insert-open-part";
import { componentFor, fitWhenShown, newDocMenu, toAssemblyMenu } from "./w27lista/to-assembly";
import { useSketchEdges } from "./w28nacrt/model-under"; // NA28-01
import { rollOpenPoint, setRollIndex, settleRoll } from "@/cad/rollback"; // kolo 18: posuvník stromu prvků
import { featureOpenPoints } from "@/cad/w25shdx17/feature-open";
import { ownExt } from "@/cad/w28jmeno/old-name";
import { packProject } from "@/cad/w28rychlost/pack-file";
import { sameRows } from "@/cad/w28rychlost/same-rows";
import { closeUpdate, useUpdateOpen } from "./w28provazani/open";
import { EXACT_AUTO_FACES } from "@/cad/validity";
import { noteBug, quiet } from "@/cad/w28hlaseni/quiet"; // vlna 25 kolo 17 (S17-14): vložit otevřený díl do sestavy

const DrawingWorkspace = dynamic(() => import("./drawing-workspace").then((m) => m.DrawingWorkspace), { ssr: false });
// okna a panely až s prvním otevřením (VE28-11), v klidu po startu se stáhnou předem
const ScriptLinkDialog = lazyPanel("script-link", () => import("./w27mcp/script-link").then((m) => m.ScriptLinkDialog)); // vlna 27: odkaz AI asistenta „otevřít a přepočítat“
const SampleDialog = dynamic(() => import("./sample-dialog"), { ssr: false }); // motor a motorka z úvodní obrazovky
const UpdateDialog = lazyPanel("update-dialog", () => import("./w28provazani/update-dialog").then((m) => m.UpdateDialog)); // BD28-15: co po změně neodpovídá
const FacePatternPanel = lazyPanel("face-panel", () => import("./w27rozvin/face-panel").then((m) => m.FacePatternPanel)); // vlna 27 (RZ27-04): rozvin plochy modelu
const TechPanel = lazyPanel("tech-panel", () => import("./tech-panel").then((m) => m.TechPanel)); // vlna 26 (N19-19a): technické podmínky
const DfmPanel = lazyPanel("dfm-panel", () => import("./dfm-panel").then((m) => m.DfmPanel)); // vlna 26 (AU26-11): kontrola vyrobitelnosti
const StrengthPanel = lazyPanel("strength-panel", () => import("./strength-panel").then((m) => m.StrengthPanel)); // vlna 28 (MO28-08): výpočet pevnosti
const CouplePanel = lazyPanel("couple-panel", () => import("./couple-panel").then((m) => m.CouplePanel)); // vlna 28 (SI28-10, SI28-14): průvodce výpočtem
const TunnelPanel = lazyPanel("tunnel-panel", () => import("./tunnel-panel").then((m) => m.TunnelPanel)); // vlna 28 (SI28-04): aerodynamický tunel
const ChannelPanel = lazyPanel("channel-panel", () => import("./channel-panel").then((m) => m.ChannelPanel)); // vlna 28 (SI28-05): proudění uvnitř dílu
const HeatPanel = lazyPanel("heat-panel", () => import("./heat-panel").then((m) => m.HeatPanel)); // vlna 28 (SI28-03): teplo v dílu
const BeltPanel = lazyPanel("belt-panel", () => import("./belt-panel").then((m) => m.BeltPanel)); // vlna 28 (RE28-04): řemenový pohon
const FlowPanel = lazyPanel("flow-panel", () => import("./flow-panel").then((m) => m.FlowPanel)); // vlna 28 (SI28-02): potrubí a hydraulika
const MaterialsPanel = lazyPanel("materials-panel", () => import("./materials-panel").then((m) => m.MaterialsPanel)); // vlna 28 (NM28): materiály, normy a převody
const HydroPanel = lazyPanel("hydro-panel", () => import("./hydro-panel").then((m) => m.HydroPanel)); // vlna 28 (LT28-02): hydraulika v čase
const PneuPanel = lazyPanel("pneu-panel", () => import("./pneu-panel").then((m) => m.PneuPanel)); // vlna 28 (LT28-03, PN28-05): pneumatika v čase a návrh válce
const SystemPanel = lazyPanel("system-panel", () => import("./system-panel").then((m) => m.SystemPanel)); // vlna 28 (LT28-06): systémová simulace
const FlightPanel = lazyPanel("flight-panel", () => import("./flight-panel").then((m) => m.FlightPanel)); // vlna 28 (LT28-09): let letadla
const WingLoadPanel = lazyPanel("wingload-panel", () => import("./wingload-panel").then((m) => m.WingLoadPanel)); // vlna 28 (LT28-13): zatížení křídla
const AeroPanel = lazyPanel("aero-panel", () => import("./aero-panel").then((m) => m.AeroPanel)); // vlna 28 (LT28-08): součinitele letounu
const GpuNote = lazyPanel("gpu-note", () => import("./w27velke/gpu-note").then((m) => m.GpuNote)); // jen velká sestava
const AsmMassDialog = lazyPanel("asm-mass-dialog", () => import("./asm-mass-dialog").then((m) => m.AsmMassDialog));
const AirframePanel = lazyPanel("airframe-panel", () => import("./airframe-panel").then((m) => m.AirframePanel)); // vlna 28 (LT28-07): drak letadla
const CockpitPanel = lazyPanel("cockpit-panel", () => import("./cockpit-panel").then((m) => m.CockpitPanel)); // vlna 28 (LT28-11): kabina a přístroje
const PrintPanel = lazyPanel("print-panel", () => import("./print-panel").then((m) => m.PrintPanel)); // vlna 28 (3T28-01): příprava 3D tisku
const TurboPanel = lazyPanel("turbo-panel", () => import("./turbo-panel").then((m) => m.TurboPanel)); // vlna 28 (SI28-08): točivé stroje
const CircuitPanel = lazyPanel("circuit-panel", () => import("./circuit-panel").then((m) => m.CircuitPanel)); // vlna 28 (LT28-04): elektrický obvod
const ClashPanel = lazyPanel("clash-panel", () => import("./clash-panel").then((m) => m.ClashPanel));
const MotionLiveViews = lazyPanel("motion-live-views", () => import("./motion-live-views").then((m) => m.MotionLiveViews)); // živé pohledy studie (kolo 7b, bod 14)
const LibraryDialog = lazyPanel("library-dialog", () => import("./library-dialog").then((m) => m.LibraryDialog));
const CompareDialog = lazyPanel("compare-dialog", () => import("./compare-dialog").then((m) => m.CompareDialog));
const SettingsDialog = lazyPanel("settings-dialog", () => import("./settings-dialog").then((m) => m.SettingsDialog));
const AgentConsole = lazyPanel("agent-console", () => import("./agent-console").then((m) => m.AgentConsole));
const ShareDialog = lazyPanel("share-dialog", () => import("./share-dialog").then((m) => m.ShareDialog));
const MotionPanel = lazyPanel("motion-panel", () => import("./motion-panel").then((m) => m.MotionPanel));
const MbdTags = dynamic(() => import("./w28bezvykresu/mbd-tags").then((m) => m.MbdTags), { ssr: false }); // BD28-05: popisky ve 3D
const LegendOverlay = dynamic(() => import("./w28bezvykresu/legend-overlay").then((m) => m.LegendOverlay), { ssr: false }); // BD28-19: legenda barev přímo ve 3D okně
const MbdReader = dynamic(() => import("./w28bezvykresu/mbd-reader").then((m) => m.MbdReader), { ssr: false }); // BD28-09: sdílený model – klepnutí na plochu ukáže toleranci
const MbdPanel = dynamic(() => import("./w28bezvykresu/mbd-panel").then((m) => m.MbdPanel), { ssr: false }); // BD28-04: okno Bez výkresu
const DraftWorkspace = dynamic(() => import("./draft/draft-workspace").then((m) => m.DraftWorkspace), { ssr: false });

const STORE = "mn-cad-doc-v1";
type Hist = { past: CadDoc[]; present: CadDoc; future: CadDoc[] };
/** Záložka dokumentu (díl / sestava / výkres). Výkresová záložka sdílí dokument zdrojové záložky (`srcTabId`). */
type DocTab = { id: string; kind: "part" | "assembly" | "drawing" | "draft"; title: string; hist: Hist; docId: string; srcTabId?: string };
const TABS_KEY = "mn-cad-tabs-v1";
type Tab = "create" | "body" | "sketch" | "surface" | "sheet" | "weld" | "asm" | "tools" | "view" | "drawing" | "data";
type AddType = Exclude<FeatureType, "sketch" | "import" | "pattern" | "ext">;
/** prvky bez geometrie (nezakládají těleso) */
const NO_BODY_TYPES = new Set<FeatureType>(["sketch", "datum", "datumAxis", "datumPoint", "csys"]);

const EXPORTS: { f: ExportFormat; label: string; ext: string; mime: string; hint: string }[] = [
  { f: "step", label: tr("STEP AP214 (.step)"), ext: "step", mime: "application/step", hint: tr("ZW3D, SolidWorks, Inventor, CATIA, Creo, CAM") },
  { f: "stl", label: tr("STL (.stl)"), ext: "stl", mime: "model/stl", hint: tr("3D tisk") },
  { f: "3mf", label: tr("3MF (.3mf)"), ext: "3mf", mime: "model/3mf", hint: tr("3D tisk s jednotkami") },
  { f: "obj", label: tr("Wavefront OBJ (.obj)"), ext: "obj", mime: "model/obj", hint: tr("vizualizace") },
  { f: "glb", label: tr("glTF binární (.glb)"), ext: "glb", mime: "model/gltf-binary", hint: tr("web, AR, prezentace") },
  { f: "brep", label: tr("OpenCascade BREP (.brep)"), ext: "brep", mime: "application/octet-stream", hint: tr("přesná geometrie OCCT") },
  { f: "wrl", label: tr("VRML (.wrl)"), ext: "wrl", mime: "model/vrml", hint: tr("starší prohlížeče") },
];

// UI26-04: „podle motivu“ (výchozí) = klidný neutrální přechod v barvách rozhraní, ve světlém i tmavém motivu; model na něm vystupuje
const BG_AUTO = {
  light: "linear-gradient(180deg,#c3c6ca 0%,#dfe1e3 45%,#f5f5f5 100%)",
  dark: "linear-gradient(180deg,#3d3a3b 0%,#565354 60%,#706d6e 100%)",
};
const BACKGROUNDS: Record<string, { label: string; css: string; dark?: boolean }> = {
  auto: { label: tr("Podle motivu"), css: `linear-gradient(90deg,#dfe1e3 50%,#565354 50%)` },
  blue: { label: tr("Modrošedý přechod"), css: "linear-gradient(180deg,#9fb1c4 0%,#d3dce6 52%,#f3f5f8 100%)" },
  light: { label: tr("Světlý"), css: "radial-gradient(ellipse at center,#ffffff 0%,#eef1f4 70%,#e1e6eb 100%)" },
  dark: { label: tr("Grafit"), css: "linear-gradient(180deg,#2a3038 0%,#3b434e 60%,#4b5562 100%)", dark: true },
  white: { label: tr("Bílý (tisk)"), css: "#ffffff" },
};

const COLORS = [
  { c: "#b9c2cc", l: tr("Ocel") },
  { c: "#d6d9dd", l: tr("Hliník") },
  { c: "#c9a46a", l: tr("Mosaz") },
  { c: "#7f8a96", l: tr("Litina") },
  { c: "#4f81bd", l: tr("Modrá") },
  { c: "#e0b24a", l: tr("Žlutá") },
  { c: "#e03930", l: tr("Červená") },
  { c: "#3a3f45", l: tr("Černá") },
];

/** Uložení s dotazem na místo a název (systémový dialog „Uložit jako“, jinak dotaz na název). */
function download(name: string, data: BlobPart | (() => Promise<BlobPart> | BlobPart), type: string) {
  void saveFile(name, data, type).catch((e) => console.warn("Uložení se nezdařilo:", e));
}

function safeName(s: string) {
  return (s || "model").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(0, 60);
}

const PICK_TYPES = new Set<FeatureType>(["fillet", "chamfer", "shell", "hole", "draft"]);
/** žádný platný stav vazeb (jiná záložka, sestava se od přepočtu změnila) – seznam vazeb ukáže „nepřepočteno“ */
const NO_MATES: Record<string, MateStatus> = {};

/** klíč geometrie dokumentu (prvky, proměnné, stavy) – stejný klíč = stejné těleso */
/** listy výkresů beze změny (zápis bez kroku Zpět) */
const sameDrawings = (a?: DrawingDoc[], b?: DrawingDoc[]) => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const geoKey = (d: CadDoc) => JSON.stringify([d.features, d.variables ?? null, d.bindings ?? null, d.configs ?? null, d.activeConfig ?? null]);

export function CadApp() {
  const [hist, setHist] = useState<Hist>(() => ({ past: [], present: newPartDoc(), future: [] }));
  /** záložky dokumentů; aktivní záložka má aktuální historii v `hist` (do záznamu se ukládá při přepnutí) */
  const [docTabs, setDocTabs] = useState<DocTab[]>([]);
  const [tabId, setTabId] = useState<string>(() => uid());
  const doc = hist.present;
  const guiJobId = guiActiveJob(doc)?.id ?? null;
  useEffect(() => setBrowserJobLock(guiJobId), [guiJobId]); // kolo 7 (guard2): zakázka otevřená v GUI = hlášení nejde vypnout
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editBase, setEditBase] = useState<CadDoc | null>(null);
  const [sketchId, setSketchId] = useState<string | null>(null);
  const [sketchSel, setSketchSel] = useState<string | null>(null);
  const [tool, setTool] = useState<SketchTool>("line");
  const [snapGrid, setSnapGrid] = useState(() => loadSettings().snapGrid); // z Nastavení (dřív vždy zapnuto)
  const [planePick, setPlanePick] = useState(false);
  const [tab, setTab] = useState<Tab>("create");
  const [result, setResult] = useState<BuildResult | null>(null);
  /** stav prvků z poslední stavby CELÉHO dokumentu (dokument + otisk geometrie) – strom při úpravě se stavbou po prvek (feature-levels.ts treeStatus) */
  const [fullStatus, setFullStatus] = useState<{ key: string; geo: string; status: BuildResult["status"] } | null>(null);
  const [core, setCore] = useState<"loading" | "ready" | "error">("loading");
  /** jádro se nestáhlo kvůli síti: načte se samo po obnovení připojení, nebo tlačítkem */
  const [coreRetry, setCoreRetry] = useState<(() => void) | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  /** výsledek kontroly posledního objemového exportu z menu (22c: ✗ bez tělesa, ⚠ volné plochy, ✓ věrná kopie) – do změny dokumentu */
  const [notice, setNotice] = useState<{ title: string; body: string } | null>(null);
  const [panels, setPanels] = useState(false);
  const [prefs, setPrefs] = useState<Settings>(loadSettings);
  const uiTheme = useCadTheme(prefs.theme);
  // velikost ikon (Nastavení → Zobrazení) platí pro pás i nabídky v portálu – proměnné CSS v globals.css
  useEffect(() => {
    document.documentElement.dataset.cadIcons = prefs.iconSize ?? "normal";
  }, [prefs.iconSize]);
  // QA3-B45: jednotky a desetinná místa z Nastavení platí v celém rozhraní (pole vlastností, skicář, stavový řádek, měření)
  useLayoutEffect(() => setDisplayUnits({ units: prefs.units, decimals: prefs.decimals, angleDecimals: prefs.angleDecimals }), [prefs.units, prefs.decimals, prefs.angleDecimals]);
  const [section, setSection] = useState<Section>(null);
  const sectionRef = useRef<Section>(null); // řez pro export snímků pohybu (vlna 22) – čte se po vykreslení
  sectionRef.current = section;
  const [showGrid, setShowGrid] = useState(() => loadSettings().showGrid); // z Nastavení (dřív vždy vypnuto)
  const [measure, setMeasure] = useState(false);
  // výběr entit, inspektor, měření
  const pf = usePickFilter(doc.kind === "assembly"); // filtr si příkaz jen půjčuje (OK27-06, w27okna)
  const selFilter = pf.filter, setSelFilter = pf.setFilter;
  const [selection, setSelection] = useState<SelItem[]>([]);
  const boxThroughOn = useBoxThrough(); // výběr oknem i skrytých entit (filtr výběru)
  const boxOwners = useMemo(featureOwnerCache, []); // filtr Prvek: plocha → prvek pro počítadlo okna i výběr (cad.faceOwner)
  /** čekající výběr do pole odkazu ve formuláři prvku (bod / hrana / plocha…) */
  const [refPick, setRefPick] = useState<RefPickTarget | null>(null);
  // výběr z geometrie v sestavě (vlna 24 kolo 3, z2): panel pružiny / motoru / stopy čeká na klik v modelu
  const [asmPick, setAsmPick] = useState<AsmPickTarget | null>(null);
  /** kontextová mini lišta u kurzoru po výběru entity */
  const [hud, setHud] = useState<{ x: number; y: number; item: SelItem } | null>(null);
  const lastPtr = useRef({ x: 0, y: 0 });
  const [lastPoint, setLastPoint] = useState<Vec3 | null>(null);
  const [inspect, setInspect] = useState<{ item: SelItem; info: EntityInfo } | null>(null);
  const [inspectOpen, setInspectOpen] = useState(true);
  /** filtr Prvek: prvek vybraný kliknutím na plochu a jeho plochy (zvýraznění v modelu a ve stromu) */
  const [featSel, setFeatSel] = useState<Record<string, number[]> | null>(null);
  /** záložka levého panelu dílu (Historie / Proměnné / Stavy) – přepínají ji i tlačítka Nástroje › Parametrizace */
  const [mgrTab, setMgrTab] = useState<ManagerTab>("history");
  const [measureSel, setMeasureSel] = useState<SelItem[]>([]);
  const [measureRes, setMeasureRes] = useState<MeasureResult | null>(null);
  const [gizmoOn, setGizmoOn] = useState<{ target: "component" | "body"; id: string; mode: "translate" | "rotate" } | null>(null);
  const [bodyHidden, setBodyHidden] = useState(false);
  const [bodyOpacity, setBodyOpacity] = useState(1);
  const [bomFlat, setBomFlat] = useState(true);
  const [massOpen, setMassOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [cmpView, setCmpView] = useState<CompareView | null>(null);
  /** MO28-08: model obarvený podle napětí – platí jen pro geometrii, pro kterou se počítal */
  const [strengthView, setStrengthView] = useState<CompareView | null>(null);
  /** SI28-03: model obarvený podle teploty – stejná pravidla */
  const [printView, setPrintView] = useState<CompareView | null>(null);
  const [heatView, setHeatView] = useState<CompareView | null>(null);
  const [coupleView, setCoupleView] = useState<CompareView | null>(null);
  const [tunnelView, setTunnelView] = useState<CompareView | null>(null);
  const [channelView, setChannelView] = useState<CompareView | null>(null);
  /** SI28-13: hodnota mapy u kurzoru – mimo stav, aby pohyb myši nepřekresloval aplikaci */
  const probeEl = useRef<HTMLDivElement>(null);
  const [drawingOpen, setDrawingOpen] = useState(false);
  /** úvodní obrazovka „Nový výkres“: po načtení souboru rovnou otevřít výkres */
  const drawAfterImport = useRef(false);
  const [appMenu, setAppMenu] = useState(false);
  const appMenuRef = useRef<HTMLDivElement>(null);
  /** úzká obrazovka (mobil): záložky dokumentů mají vlastní řádek pod lištou a seznam v dolním listu */
  const narrow = useNarrow();
  /** telefon na šířku */
  const low = useLowScreen();
  // U2 (vlna 24, K11): na telefonu se inspektor entity neotevírá sám – zakrýval by místo klepnutí (opakované klepnutí = další
  // kandidát pod prstem); otevře ho ⓘ Vlastnosti v liště výběru
  useEffect(() => {
    if (narrow || low) setInspectOpen(false);
  }, [narrow, low]);
  const [helpMenu, setHelpMenu] = useState(false);
  /** selhání 3D okna (WebGL): místo pádu chybová obrazovka, zbytek programu funguje; glKey = nový pokus */
  const [glError, setGlError] = useState<RenderFailure | null>(null);
  useEffect(() => {
    if (glError) reportPageError(glError.lost ? "webgl-lost" : !glError.probe.ok ? "webgl-none" : "error", glError.error); // HL28-03
  }, [glError]);
  const [glKey, setGlKey] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [cloudViews, setCloudViews] = useState<ReadonlyMap<string, CloudView>>(new Map());
  /** konzole Textové příkazy (AI agenti, automatizace) */
  const [agentOpen, setAgentOpen] = useState(false);
  /** popisky entit (F1 / E2 / V3 / P1) pro výběr myší bez trefování – AI agenti, automatizace, dotyk */
  const [hintsOn, setHintsOn] = useState(false);
  /** dokument otevřený ze sdíleného odkazu (informační pruh nad pracovní plochou) */
  const [shared, setShared] = useState<{ tabId: string; from?: string; exp: number | null; /** štítek původu a id v úložišti (vlna 25, A10) */ origin?: string; storeId?: string; /** stav předání v odkazu (vlna 25 a15b, A21) */ handover?: SharedHandover | null } | null>(null);
  /** sdílený odkaz chráněný heslem – dotaz na heslo */
  const [scriptLink, setScriptLink] = useState<ScriptLink | null>(null);
  const [sharePass, setSharePass] = useState<{ parsed: ParsedShare; value: string; error?: string; busy?: boolean } | null>(null);
  /** dialog „Otevřít sdílený dokument“ (zadání kódu): příchod přes …/s bez kódu, překlep v kódu, nabídka Soubor */
  const [shareAsk, setShareAsk] = useState<{ value: string; error?: string } | null>(null);
  const [ctx, setCtx] = useState<{ x: number; y: number; entries: RMenuEntry[] } | null>(null);
  const [cursor, setCursor] = useState<Vec3 | null>(null);
  // sestavy
  const [asmSel, setAsmSel] = useState<string | null>(null);
  const asmCache = useRef(new Map<string, BuildResult>());
  const [asmVer, setAsmVer] = useState(0);
  /** engine vyprázdnil mezipaměti sestavy po restartu jádra → díly zobrazené sestavy načíst znovu */
  const [asmReload, setAsmReload] = useState(0);
  // vlna 26 (B3): díly čekající na místo v paměti zobrazení; `tight` = rozpočet už nestačil, `extra` = kolikrát ho uživatel zvětšil
  const [asmHeld, setAsmHeld] = useState(0);
  const asmMem = useRef({ doc: "", tight: false, extra: 0 });
  const [asmLoading, setAsmLoading] = useState(0);
  const [explode, setExplode] = useState(0);
  /**
   * Panel Kolize je jen „otevřený“ – výsledek nemá vlastní kopii: čte se záznam AKTIVNÍHO dokumentu z enginu (`ws.asm.clash`)
   * a ověřuje se jeho otisk proti zobrazenému stavu sestavy (vlna 22, bod 1; cad/engine/result-key.ts, clash-panel.tsx).
   */
  const [clashOpen, setClashOpen] = useState(false);
  /** klíč dokumentu, jehož kontrola kolizí právě běží */
  const [clashBusy, setClashBusy] = useState<string | null>(null);
  /** čítač zápisů výsledků v enginu (kolize, stav vazeb) – jen k překreslení; pravda je v `ws.asm` pod klíčem dokumentu */
  const [resVer, setResVer] = useState(0);
  const [mate, setMate] = useState<PendingMate | null>(null);
  /** plocha, na kterou uživatel najel v seznamu ploch vazby – zvýrazní se v modelu */
  const [mateHover, setMateHover] = useState<SelItem | null>(null);
  const [boltPick, setBoltPick] = useState<{ washer: boolean; nut: boolean } | null>(null);
  const mateGeo = useRef(new Map<string, MateFaceInfo>());
  const docRef = useRef<CadDoc>(doc);
  docRef.current = doc;
  const [bomOpen, setBomOpen] = useState(false);
  const [moldOpen, setMoldOpen] = useState(false);
  /** Skica › Import DXF…: vybraný soubor čeká v dialogu na volby (jednotky, posun, hladiny) */
  const [dxfImp, setDxfImp] = useState<{ name: string; text: string } | null>(null);
  const [motionOpen, setMotionOpen] = useState(false); // pohybová studie sestavy (motion-panel.tsx)
  const motionDock = useMotionDock(); // ukotvení panelu studie (kolo 7, bod 14)
  const motionShow = useMotionView();
  const clearanceGapShow = useClearanceGap();
  // motor ve formuláři studie (vlna 22, bod 10): poháněné díly zvýrazněné, osa a šipka směru v překryvu (WebGL i bez WebGL)
  const motorHl = useMotorHighlight();
  const gearGfx = useGearArrows(); // KT28-15
  const procMeshVer = useProcessMeshVer();
  const [asmStack, setAsmStack] = useState<{ asm: CadDoc; key: string }[]>([]);
  // nastavení, paleta, úvodní obrazovka, formařské nástroje
  const [settingsOpen, setSettingsOpen] = useState<boolean | "billing">(false);
  const billing = useBillingStart();
  const billingLabel = billingMenuLabel(billing);
  useEffect(() => void (billing.on && accountAsked() && setSettingsOpen("billing")), [billing.on]);
  const [libraryOpen, setLibraryOpen] = useState<null | { query?: string; asBody?: boolean }>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState(""); // `program paleta <hledat>` (vlna 24, kolo 4 – DA-030)
  const startByAgent = useRef(false); // `program úvodní obrazovka`: běh ji po skončení nezavře (DA-031)
  const [startOpen, setStartOpen] = useState(false);
  const [startSample, setStartSample] = useState<StartSample | null>(null);
  const [moldTools, setMoldTools] = useState(false);
  const [dfmOpen, setDfmOpen] = useState(false);
  const [strengthOpen, setStrengthOpen] = useState(false);
  const [flowOpen, setFlowOpen] = useState(false);
  const [beltOpen, setBeltOpen] = useState(false);
  const [materialsOpen, setMaterialsOpen] = useState(false);
  const [hydroOpen, setHydroOpen] = useState(false);
  const [pneuOpen, setPneuOpen] = useState(false);
  const [airframeOpen, setAirframeOpen] = useState(false);
  const [aeroOpen, setAeroOpen] = useState(false);
  const [wingLoadOpen, setWingLoadOpen] = useState(false);
  const [aeroView, setAeroView] = useState<CompareView | null>(null);
  const [circuitOpen, setCircuitOpen] = useState(false);
  const [systemOpen, setSystemOpen] = useState(false);
  const [flightOpen, setFlightOpen] = useState(false);
  const [cockpitOpen, setCockpitOpen] = useState(false);
  const [print3dOpen, setPrint3dOpen] = useState(false);
  const [turboOpen, setTurboOpen] = useState(false);
  const [heatOpen, setHeatOpen] = useState(false);
  const [coupleOpen, setCoupleOpen] = useState(false);
  const [tunnelOpen, setTunnelOpen] = useState(false);
  const [channelOpen, setChannelOpen] = useState(false);
  const [unrollOpen, setUnrollOpen] = useState(false);
  const [techOpen, setTechOpen] = useState(false);
  const [mbdOpen, setMbdOpen] = useState(false);
  const [mbdTags, setMbdTags] = useState<import("@/cad/w28bezvykresu/tags").TagGroup[]>([]);
  const [draftSetup, setDraftSetup] = useState<DraftSetup>({ on: false, pull: [0, 0, 1], minDeg: 1 });
  const [surface, setSurface] = useState<SurfaceSetup>({ mode: "none", limit: 1 });
  // plochy třídy A: panel analýzy, překryv v 3D okně a gizmo řídicího bodu (surf-overlay.ts)
  const surfSt = useSurfState();
  const cvG = cvGizmoProps(surfSt);
  const [partingZ, setPartingZ] = useState<{ z: number; perimeter: number } | null>(null);
  const docId = useRef(uid());
  setDocKeyGetter(() => docId.current); // bariéra rozepsaných změn zná dokument zobrazené záložky (flush-barrier.ts)
  const lastThumb = useRef(0);
  /** soubory, jejichž data se nevešla do úložiště prohlížeče (hlásí se jednou) */
  const blobWarned = useRef(new Set<string>());
  const parentAsm = asmStack.length ? asmStack[asmStack.length - 1] : null;
  /**
   * Q-B02 (vlna 24): zásobník úprav v kontextu sestavy patří DOKUMENTU (docId), ne aplikaci – výkres dílu, přepnutí záložky
   * a návrat dřív zásobník smazaly (zmizel pruh „Úprava dílu v sestavě“ i „← Zpět do sestavy“). Návrat do záložky ho obnoví.
   */
  const asmStacks = useRef(new Map<string, { asm: CadDoc; key: string }[]>());
  useEffect(() => {
    if (asmStack.length) asmStacks.current.set(docId.current, asmStack);
    else asmStacks.current.delete(docId.current);
  }, [asmStack]);
  /**
   * R15d (vlna 24, kolo 3): událost „model se změnil“ pro živou relaci (K13) – při změně otisku geometrie TÉHOŽ dokumentu
   * (ne při přepnutí záložky). Výkres zastaralost pozná sám z razítka přepočtu listu (drawing-recompute.ts).
   */
  const lastModel = useRef<{ key: string; rev: string; sig: string } | null>(null);
  useEffect(() => {
    if (doc.kind === "draft") return;
    const id = modelId(doc);
    const was = lastModel.current;
    lastModel.current = { key: docId.current, rev: id.rev, sig: id.sig };
    if (was && was.key === docId.current && was.sig !== id.sig) modelChanges.emit({ key: docId.current, from: was.rev, to: id.rev, sig: id.sig });
  }, [doc]);
  const setParentAsm = (v: null) => setAsmStack(v === null ? [] : []);
  const vp = useRef<ViewportHandle>(null);
  // Q-X8: po rozložení / složení sestavy (i tažení posuvníku) se pohled přizpůsobí sám – rozložené díly nezůstanou mimo okno
  const explodeSeen = useRef(explode);
  useEffect(() => {
    if (explodeSeen.current === explode) return;
    explodeSeen.current = explode;
    const t = setTimeout(() => vp.current?.fit(), 250);
    return () => clearTimeout(t);
  }, [explode]);
  /** kolo 7, bod 5: klik na nález v panelu Kolize přiblíží 3D okno (WebGL i softwarový náhled) na místo průniku */
  const [clashFocus, setClashFocus] = useState("");
  const focusClash = useCallback((at: Vec3, box?: [Vec3, Vec3]) => {
    const r = box ? Math.max(2, 0.5 * Math.hypot(box[1][0] - box[0][0], box[1][1] - box[0][1], box[1][2] - box[0][2]) * 3) : 10;
    vp.current?.focus(at, r);
    const t = vp.current?.viewState?.()?.target;
    setClashFocus(t ? t.map((v) => Math.round(v * 1000) / 1000).join(";") : "");
  }, []);
  const sk = useRef<SketcherHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  /**
   * Výběr souboru z klávesy Ctrl+O (B54): prohlížeč počítá Ctrl+O za svou zkratku a výběr souboru z ní neotevře
   * (chybí aktivace uživatelem) – pak jedno potvrzovací okno, jehož tlačítko výběr otevře.
   */
  const openPicker = () => {
    const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
    if (ua && !ua.isActive) {
      void askConfirm(tr("Otevřít soubor"), { body: tr("Prohlížeč nedovolil otevřít výběr souboru přímo z klávesnice."), ok: tr("Vybrat soubor…") }).then((ok) => ok && fileInput.current?.click());
      return;
    }
    fileInput.current?.click();
  };
  /** výběr souboru, který se vloží do otevřené sestavy jako komponenta (Vložit díl / model, Data › Import do sestavy) */
  const insertInput = useRef<HTMLInputElement>(null);
  const loaded = useRef(false);

  const flash = (raw: string) => {
    const m = guiAdvice(raw); // vlna 26 (AU26-07): hláška okna radí tlačítko, ne textový příkaz
    setToast(m);
    setTimeout(() => setToast((t) => (t === m ? null : t)), 3600);
  };
  const setPref = <K extends keyof Settings>(k: K, v: Settings[K]) =>
    setPrefs((p) => {
      const n = withStoredTemplates({ ...p, [k]: v }); // QA3-U55: šablony hlavičky uložené panelem Razítko nepřepsat
      saveSettings(n);
      return n;
    });
  // přímé stažení bez dialogu (Nastavení → Soubory) – pro automatizaci a AI agenty
  useEffect(() => setDirectDownload(!prefs.askWhereToSave), [prefs.askWhereToSave]);
  /** přichycení k mřížce skici – i přepnutí na pásu / klávesou G se pamatuje v Nastavení (načte se při startu) */
  const snapGridPref = (v: boolean) => {
    setSnapGrid(v);
    setPref("snapGrid", v);
  };
  const applySettings = (n: Settings) => {
    setPrefs(n);
    saveSettings(n);
    setShowGrid(n.showGrid);
    setSnapGrid(n.snapGrid);
    if (getSketchSnaps().auto !== n.autoConstraints) setSketchSnap("auto", n.autoConstraints); // AV na pásu = tatáž volba (B52)
  };

  // ---------- historie ----------
  /** neuložené změny (v režimu „neukládat“ varuje prohlížeč před zavřením karty) */
  const dirty = useRef(false);
  /** obsah naposled uloženého dokumentu (příkaz „uložit“ ukládá kopii běhu – shoda obsahu = nic neuloženého) */
  const savedJson = useRef<string | null>(null);
  /** poslední krok historie a jeho klíč slučování (vlna 22, 22e: psaní názvu = jeden krok – flush-barrier.ts `historyRule`) */
  const lastStep = useRef<{ key: string | null; at: number }>({ key: null, at: 0 });
  /**
   * deník zakázky z akcí GUI (cad/job-gui.ts, vlna 25 kolo 3): krok GUI v aktivní zakázce připíše do deníku přírůstek
   * skriptu – práce myší pak po přehrání dostane NATIVNÍ. Textový běh si deník píše sám (`commitRaw` v portDeps).
   */
  const jobGui = useRef<typeof import("@/cad/job-gui") | null>(null);
  const guiJournalOf = (prev: CadDoc, next: CadDoc): CadDoc => {
    const m = jobGui.current;
    if (m) return m.withGuiJournal(prev, next);
    const job = (next as { job?: { ended?: string } }).job;
    if (job && !job.ended)
      void import("@/cad/job-gui").then((mod) => {
        jobGui.current = mod;
        setHist((h) => (h.present === next ? { ...h, present: mod.withGuiJournal(prev, next) } : h));
      });
    return next;
  };
  // stáhne se s otevřenou zakázkou, jinak až v klidu po startu – nese stroj textových příkazů (VE28-11)
  useEffect(() => {
    if (guiJobId) void import("@/cad/job-gui").then((m) => (jobGui.current = m)).catch((bug0) => quiet(bug0, "cad-app.jobGui", null));
  }, [guiJobId]);
  // posuvník stromu (kolo 18, cad/rollback.ts): nový prvek přidaný kteroukoli cestou GUI (`[...features, f]`) se při vráceném
  // posuvníku srovná na místo posuvníku – jedno místo pro všechny dialogy a nástroje (settleRoll)
  const commitRaw = useCallback((next: CadDoc) => {
    dirty.current = true;
    lastStep.current = { key: null, at: Date.now() };
    setHist((h) => ({ past: [...h.past.slice(-80), h.present], present: settleRoll(next), future: [] }));
  }, []);
  // počítadlo používání (PO28): první vlastní krok člověka; kroky textového běhu započítá běh sám
  const drew = hist.past.length > 0 && docHasContent(hist.present);
  useEffect(() => {
    if (drew && !scriptOwnsBuild()) countUse("clovek");
  }, [drew, hist.past.length]);
  // kdo soubor jen otevře a převede nebo exportuje, nic nekreslí, ale CAD opravdu použil
  useEffect(() => {
    setSaveListener(() => !scriptOwnsBuild() && countUse("clovek"));
    return () => setSaveListener(() => undefined);
  }, []);
  const commit = useCallback((next: CadDoc) => {
    dirty.current = true;
    lastStep.current = { key: null, at: Date.now() };
    setHist((h) => ({ past: [...h.past.slice(-80), h.present], present: guiJournalOf(h.present, settleRoll(next)), future: [] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- guiJournalOf čte jen ref a setHist
  }, []);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (isAutomation()) return; // automatizace / AI agent: žádný systémový dotaz při zavření karty (uvízla by na něm)
      if (viewerOn()) return; // prohlížení nic neukládá, není se na co ptát
      if (handedOff.current) return; // QA3-B117: přepnutí jazyka – dokumenty jsou předané nové stránce
      flushPending("unload"); // rozepsané pole a list výkresu (i změna jen výkresu) se počítají jako neuložená změna
      const d = histRef.current.present;
      if (persistMode() === "none" && dirty.current && docHasContent(d) && JSON.stringify(d) !== savedJson.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, []);
  const live = useCallback((next: CadDoc) => setHist((h) => ({ ...h, present: settleRoll(next) })), []);
  /** změna nad aktuálním stavem (funkčně) – bezpečné i pro dvě změny v jednom tiku (formulář: hloubka, hned nato název) */
  /** `merge` = klíč slučování: souvislé změny téhož pole do 1,5 s = jeden krok Zpět (jedno pravidlo – `historyRule`) */
  const commitWith = useCallback((fn: (d: CadDoc) => CadDoc, merge?: string) => {
    const prev = lastStep.current;
    const now = Date.now();
    setHist((h) => {
      const fresh = settleRoll(fn(h.present));
      if (fresh === h.present) return h;
      const next = guiJournalOf(h.present, fresh);
      const rule = historyRule({ changed: true, key: merge ?? null, lastKey: prev.key, lastAt: prev.at, now });
      return rule === "merge" && h.past.length ? { ...h, present: next, future: [] } : { past: [...h.past.slice(-80), h.present], present: next, future: [] };
    });
    dirty.current = true;
    lastStep.current = { key: merge ?? null, at: now };
  }, []);
  const liveWith = useCallback((fn: (d: CadDoc) => CadDoc) => setHist((h) => ({ ...h, present: settleRoll(fn(h.present)) })), []);
  /** záznam exportu po doběhnutí úlohy (mimo krok historie): do současného stavu i do stavů Znovu (cad/history-outputs.ts) */
  const recordOutput = useCallback((fn: (d: CadDoc) => CadDoc) => setHist((h) => recordOutsideHistory(h, fn)), []);
  /** úlohy výpočtů uložené s modelem (AU28-15) – okna výpočtů */
  const calcStore = useMemo<import("./calc-tasks").CalcStore>(() => ({ keep: recordOutput, run: (t) => runAgentRef.current(t) }), [recordOutput]);
  const undo = () => {
    flushPending("undo"); // rozepsané pole / list výkresu nejdřív jako vlastní krok – Zpět pak vrátí právě je
    lastStep.current = { key: null, at: 0 };
    // záznamy exportů vzniklé po cílovém stavu zůstanou – soubor na disku krok Zpět nesmaže (cad/history-outputs.ts)
    setHist((h) => undoKeepOutputs(h));
  };
  /**
   * Zahozená úprava bloku 2D (B82): kroky od začátku relace (stav `anchor`) zmizí z historie a výsledek je jeden krok –
   * Zpět / Znovu odmítnutou geometrii nevrátí. `anchor` mimo historii (oříznutá) = běžný krok.
   */
  const squashTo = (next: CadDoc, anchor: CadDoc) => {
    dirty.current = true;
    lastStep.current = { key: null, at: 0 };
    setHist((h) => {
      // kolo 3: relace editoru bloku = jedna transakce historie. Zahodit ji zahodí CELOU: kroky od začátku relace zmizí a
      // Zahodit sám krok nepřidá (stav = stav před relací) – Zpět pak vrátí krok PŘED úpravou bloku, ne prázdný krok ani R4
      if (h.present === anchor) return { ...h, present: next };
      const i = h.past.lastIndexOf(anchor);
      if (i < 0) return { past: [...h.past.slice(-80), h.present], present: next, future: [] };
      return { past: h.past.slice(0, i), present: next, future: [] };
    });
  };
  const redo = () => {
    flushPending("redo");
    lastStep.current = { key: null, at: 0 };
    setHist((h) => (h.future.length ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) } : h));
  };

  /**
   * Posuvník stromu (kolo 18, cad/rollback.ts): přetažení, šipky nebo nabídka prvku. Poloha je v dokumentu (krok Zpět, .mcad);
   * souvislé posuny šipkami do 1,5 s = jeden krok Zpět (přetažení a nabídka = vždy vlastní krok). Přepočet běží ve workeru jako
   * každá stavba (stavový řádek ukáže průběh).
   */
  const rollTo = (k: number, viaKeys?: boolean) => {
    flushPending("rollbar");
    commitWith((d) => setRollIndex(d, k), viaKeys ? "rollbar" : undefined);
  };
  // MG27-09: nový tvar stojí na vrchu dílu (ne uvnitř prvního tvaru); přepnutí na Odebrat ho zapustí (w27tvary/start.ts)
  const shapeStart = useRef<ShapeStart | null>(null);
  const seated = (f: Feature): Feature => {
    const s = startShape(f, result?.metrics?.bbox);
    if (s.start) shapeStart.current = s.start;
    return s.f;
  };
  // OP28: náčrt / křivky vybrané v modelu před operací; klepnutí na křivku nemá zároveň vybrat plochu pod ní
  const [skPick0, setSkPick] = useState<SketchPick | null>(null);
  const skPick = skPick0 && doc.features.some((f) => f.id === skPick0.sketchId) ? skPick0 : null;
  const skTaken = useRef(0);
  const skHit = () => performance.now() - skTaken.current < 350;
  const updateFeature = (id: string, patch: FeaturePatch, record = true) => {
    // funkčně nad aktuálním dokumentem: změna hloubky těsně následovaná změnou názvu se nepřepíše zastaralou kopií dokumentu;
    // psaní názvu prvku po znacích = jeden krok Zpět (klíč slučování)
    const nameOnly = typeof patch === "object" && patch !== null && Object.keys(patch).length === 1 && "name" in patch;
    const fn = (d: CadDoc): CadDoc => ({ ...d, features: d.features.map((f) => (f.id === id ? followMode(f, { ...f, ...(typeof patch === "function" ? patch(f) : patch) } as Feature, shapeStart.current) : f)) });
    if (record) commitWith(fn, nameOnly ? `name:${id}` : undefined);
    else liveWith(fn);
  };

  // ---------- záložky dokumentů ----------
  // funkce záložek čtou stav přes refs – jsou volané i ze zpožděných callbacků (setTimeout, nabídky), kde by uzávěr mohl být zastaralý
  const docTabsRef = useRef(docTabs);
  docTabsRef.current = docTabs;
  const tabIdRef = useRef(tabId);
  tabIdRef.current = tabId;
  const histRef = useRef(hist);
  histRef.current = hist;
  /** id záznamu, který drží dokument aktivní záložky (výkres → jeho zdrojová záložka) */
  const docEntryId = (list: DocTab[], id: string) => {
    const t = list.find((x) => x.id === id);
    return t?.kind === "drawing" && t.srcTabId ? t.srcTabId : id;
  };
  /** jediná záložka pro aktuální dokument (před obnovou / bez záznamů) */
  const fallbackTabs = (): DocTab[] => {
    const h = histRef.current;
    return [{ id: tabIdRef.current, kind: docTabKind(h.present), title: h.present.name, hist: h, docId: docId.current }];
  };
  /** záznamy záložek s uloženou aktuální historií aktivního dokumentu */
  const snapshotTabs = (list: DocTab[]): DocTab[] => {
    const base = list.length ? list : fallbackTabs(); // před první změnou záložek není žádný záznam – aktivní dokument nesmí zmizet
    const h = histRef.current;
    const eid = docEntryId(base, tabIdRef.current);
    return base.map((t) => (t.id === eid ? { ...t, hist: h, docId: docId.current, title: h.present.name, kind: h.present.kind === "assembly" ? "assembly" : t.kind === "drawing" ? "drawing" : docTabKind(h.present) } : t));
  };
  /** QA3-B117: předání otevřených záložek nové stránce při přepnutí jazyka (cad/lang-handoff.ts); false = nevešly se */
  const handedOff = useRef(false);
  const langHandoff = (): boolean => {
    flushPending("unload");
    const list = snapshotTabs(docTabs);
    const tabs: HandoffTab[] = list.map((t) => (t.kind === "drawing" ? { id: t.id, kind: t.kind, title: t.title, srcTabId: t.srcTabId } : { id: t.id, kind: t.kind, title: t.title, doc: embedBlobs(t.hist.present, { inline: true }) }));
    let store: Storage | null = null;
    try {
      store = window.sessionStorage;
    } catch {
      store = null;
    }
    const ok = writeHandoff(store, tabIdRef.current, tabs);
    handedOff.current = ok;
    return ok;
  };
  const restoreHandoff = () => {
    let store: Storage | null = null;
    try {
      store = window.sessionStorage;
    } catch {
      store = null;
    }
    const h = takeHandoff(store);
    if (!h) return;
    const ids = new Map<string, string>();
    const list: DocTab[] = [];
    for (const t of h.tabs) {
      if (t.kind === "drawing" || !t.doc) continue;
      const d = internBlobs(t.doc as CadDoc);
      if (d?.app !== "mnastrojarna-cad") continue;
      const did = uid();
      ids.set(t.id, did);
      list.push({ id: t.id, kind: t.kind, title: d.name, hist: { past: [], present: d, future: [] }, docId: did });
    }
    for (const t of h.tabs) {
      const src = t.kind === "drawing" && t.srcTabId ? list.find((x) => x.id === t.srcTabId) : undefined;
      if (src) list.push({ id: t.id, kind: "drawing", title: t.title, hist: src.hist, docId: src.docId, srcTabId: src.id });
    }
    if (!list.length) return;
    const act = list.find((t) => t.id === h.active) ?? list[0];
    const entry = list.find((t) => t.id === docEntryId(list, act.id)) ?? list[0];
    setDocTabs(list);
    setTabId(act.id);
    docId.current = entry.docId;
    setHist(entry.hist);
    if (act.kind === "drawing") setDrawingOpen(true);
    flash(tr("Otevřené dokumenty ({0}) převzaty po přepnutí jazyka.", list.filter((t) => t.kind !== "drawing").length));
  };
  const resetUiForDoc = () => {
    setActiveId(null);
    setSketchId(null);
    setSketchSel(null);
    setSelection([]);
    setInspect(null);
    setMeasure(false);
    setMeasureSel([]);
    setMeasureRes(null);
    setAsmSel(null);
    setAsmStack(asmStacks.current.get(docId.current) ?? []); // Q-B02: zásobník zobrazeného dokumentu (jiná záložka = jiný)
    setPlanePick(false);
    setGizmoOn(null);
    setCtx(null);
    setHud(null);
    setMassOpen(false); // okno hmotnosti patří dokumentu – nesmí se otevřít až v jiné záložce
    setBodyHidden(false);
    setFeatSel(null);
    // výsledky analýz patří dokumentu, pro který vznikly (vlna 22): mapa porovnání, dělicí rovina a překryv analýzy ploch
    // se do jiné záložky nepřenesou (kolize, vazby a měření hlídá navíc otisk – cad/engine/result-key.ts)
    setCmpView(null);
    setCompareOpen(false);
    setPartingZ(null);
    setSurfOverlay(null);
  };
  const activateTab = (id: string, list0?: DocTab[]) => {
    flushPending("tab"); // rozepsané pole / list výkresu do dokumentu, ze kterého se odchází (22e, 22f)
    const list = list0 ?? docTabsRef.current; // až po bariéře – zápis do záložky jiného dokumentu už je v seznamu
    const snap = snapshotTabs(list);
    const target = snap.find((t) => t.id === id);
    if (!target) return;
    const entry = snap.find((t) => t.id === docEntryId(snap, id)) ?? target;
    setDocTabs(snap);
    // R26-01: každý dokument si pamatuje svůj pohled; model ↔ výkres téhož dokumentu na pohled nesahá
    const other = docEntryId(snap, id) !== docEntryId(snap, tabIdRef.current);
    if (other) {
      cameraMemory.set(docId.current, vp.current?.viewState?.());
      setHist(entry.hist);
      docId.current = entry.docId;
    }
    setTabId(id);
    resetUiForDoc();
    setDrawingOpen(target.kind === "drawing");
    setTab(entry.hist.present.kind === "assembly" ? "asm" : "create");
    if (!other) return;
    const cam = cameraMemory.get(entry.docId);
    setTimeout(() => (cam && docId.current === entry.docId ? vp.current?.setViewState?.(cam as Parameters<NonNullable<ViewportHandle["setViewState"]>>[0]) : vp.current?.setView("iso")), 400);
  };
  /** otevře dokument: do prázdné aktivní záložky, jinak do nové záložky */
  const openDocInTab = (d0: CadDoc, opts: { docId?: string; reuse?: boolean } = {}): string => {
    flushPending("open");
    const d = normalizeDraftDoc(internBlobs(d0)); // velká data importů (base64) → odkazy do úložiště (blobs.ts); 2D výkres doplněný
    const kind: DocTab["kind"] = docTabKind(d);
    const curTabs = docTabsRef.current;
    const curId = tabIdRef.current;
    const curDoc = histRef.current.present;
    const cur = curTabs.find((t) => t.id === curId);
    const reuse = opts.reuse !== false && !docHasContent(curDoc) && cur?.kind !== "drawing"; // reuse: false = dokument běhu skriptu prázdnou záložku tohoto běhu nepřepíše
    let openedId = curId;
    if (reuse) {
      docId.current = opts.docId ?? uid();
      commit(d);
      setDocTabs((l) => (l.length ? l.map((t) => (t.id === curId ? { ...t, kind, title: d.name, docId: docId.current } : t)) : [{ id: curId, kind, title: d.name, hist: { past: [], present: d, future: [] }, docId: docId.current }]));
    } else {
      const entry: DocTab = { id: uid(), kind, title: d.name, hist: { past: [], present: d, future: [] }, docId: opts.docId ?? uid() };
      setDocTabs([...snapshotTabs(curTabs), entry]);
      cameraMemory.set(docId.current, vp.current?.viewState?.());
      setHist(entry.hist);
      docId.current = entry.docId;
      setTabId(entry.id);
      openedId = entry.id;
    }
    resetUiForDoc();
    setDrawingOpen(false);
    setTab(kind === "assembly" ? "asm" : "create");
    setTimeout(() => vp.current?.setView("iso"), 700);
    return openedId;
  };
  const closeTab = (id: string) => {
    flushPending("close");
    if ((shared && id === shared.tabId) || cloudViews.has(id)) {
      if (shared && id === shared.tabId) setShared(null);
      try {
        sessionStorage.removeItem("mn-cad-share");
      } catch (bug0) {
        noteBug(bug0, "cad-app.closeTab");
        /* ignore */
      }
    }
    const all = docTabsRef.current.length ? docTabsRef.current : fallbackTabs();
    const idx = all.findIndex((t) => t.id === id);
    const snap = snapshotTabs(all).filter((t) => t.id !== id && t.srcTabId !== id);
    if (!snap.length) snap.push({ id: uid(), kind: "part", title: tr("Nový díl"), hist: { past: [], present: newPartDoc(), future: [] }, docId: uid() });
    const closingActive = id === tabIdRef.current || !snap.some((t) => t.id === tabIdRef.current);
    setDocTabs(snap);
    if (closingActive) {
      const closed = all.find((t) => t.id === id);
      const next = (closed?.kind === "drawing" && snap.find((t) => t.id === closed.srcTabId)) || snap[Math.min(Math.max(0, idx - 1), snap.length - 1)];
      const entry = snap.find((t) => t.id === docEntryId(snap, next.id)) ?? next;
      setHist(entry.hist);
      docId.current = entry.docId;
      setTabId(next.id);
      resetUiForDoc();
      setDrawingOpen(next.kind === "drawing");
      setTab(entry.hist.present.kind === "assembly" ? "asm" : "create");
    }
  };
  /**
   * Zápis listů výkresu (vlna 22, 22f): do dokumentu, ke kterému změna patří (`key`), nikdy do jiného – je-li zobrazený jiný
   * dokument (záložka se mezitím přepnula), zapíše se do historie záložky vlastního dokumentu. Zápis je krok Zpět (Ctrl+Z vrátí
   * jen změnu listu) a neuložená změna (dotaz při zavření karty); `record: false` = založení prvního listu bez kroku.
   */
  const writeDrawings = (d: DrawingDoc[], o: { key?: string; record?: boolean } = {}) => {
    // beze změny listů žádný krok Zpět (uložení nezměněného listu před „+ Výkres“ / přepnutím výkresu dřív přidalo prázdný krok)
    const fn = (cur: CadDoc): CadDoc => (sameDrawings(cur.drawings, d) ? cur : { ...cur, drawings: d });
    if (!o.key || o.key === docId.current) {
      if (o.record === false) liveWith(fn);
      else commitWith(fn);
      return;
    }
    dirty.current = true;
    setDocTabs((list) => list.map((t) => (t.docId === o.key && t.kind !== "drawing" && fn(t.hist.present) !== t.hist.present ? { ...t, hist: o.record === false ? { ...t.hist, present: fn(t.hist.present) } : { past: [...t.hist.past.slice(-80), t.hist.present], present: fn(t.hist.present), future: [] } } : t)));
  };
  /** výkres jako vlastní záložka (sdílí dokument se zdrojovou záložkou) */
  const openDrawingTab = () => {
    flushPending("drawing");
    const curTabs = docTabsRef.current;
    const curId = tabIdRef.current;
    const cur = curTabs.find((t) => t.id === curId);
    const srcId = cur?.kind === "drawing" && cur.srcTabId ? cur.srcTabId : curId;
    const existing = curTabs.find((t) => t.kind === "drawing" && t.srcTabId === srcId);
    if (existing) return activateTab(existing.id);
    const base = snapshotTabs(curTabs.length ? curTabs : fallbackTabs()); // stávající záložky zůstávají
    const entry: DocTab = { id: uid(), kind: "drawing", title: tr("Výkres – {0}", histRef.current.present.name), hist: histRef.current, docId: docId.current, srcTabId: srcId };
    setDocTabs([...base, entry]);
    setTabId(entry.id);
    resetUiForDoc();
    setDrawingOpen(true);
  };
  /**
   * Výkres › Nový výkres: vždy založí výkres jako krok historie (Ctrl+Z ho vrátí) – první (s volbami posledního výkresu),
   * nebo další „Výkres 2“… – a otevře se na něm (díl i sestava)
   */
  const newDrawing = async () => {
    const [{ addDrawing, activeSheet }, { firstSheetOptions }] = await Promise.all([import("@/cad/drawing-agent"), import("./drawing-workspace")]);
    const { markFreshSheet } = await import("@/cad/w28klikani/first-section");
    const d = histRef.current.present;
    const first = !d.drawings?.length;
    const r = addDrawing(d);
    if (first) r.doc.drawings![0] = { ...r.doc.drawings![0], options: firstSheetOptions() as unknown as Record<string, unknown> };
    // vlna 27: velká sestava s podsestavami – kusovník a pozice nového listu po podsestavách (w27velky/bom-auto.ts)
    const lvl: BomLevel = bomFlat ? "parts" : "subs";
    const big = bomAt ? (await import("@/cad/w27velky/bom-auto")).bomAuto(d, {}, { ...bomAt(lvl), level: lvl, atLevel: bomAt }).level : undefined;
    if (big) r.doc.drawings = r.doc.drawings!.map((s) => (s.id === r.sheetId ? { ...s, options: { ...s.options, bomLevel: big } } : s));
    commit(r.doc);
    markFreshSheet(r.sheetId);
    activeSheet.set(r.sheetId);
    if (!first) flash(tr("Nový výkres „{0}“ – mezi výkresy dílu přepnete v liště listů výkresu.", r.name));
    setTimeout(() => openDrawingTabRef.current(), 0);
  };
  /** Výkres › Otevřít výkres ▼: otevře uložený výkres na jeho prvním listu */
  const openDrawing = async (sheetId: string) => {
    (await import("@/cad/drawing-agent")).activeSheet.set(sheetId);
    openDrawingTab();
  };
  const openDrawingTabRef = useRef(openDrawingTab);
  openDrawingTabRef.current = openDrawingTab;
  // vlna 27 (VM27-08): kóta / značka výkresu → místo v 3D modelu a zpět
  const [showPlace, setShowPlace] = useState<{ place: Place; labels: string[]; title: string } | null>(null);
  const [drwFind, setDrwFind] = useState<{ mesh: MeshData; edges: number[]; features: string[] } | null>(null);
  const showInModel = (p: { place: Place; labels: string[]; title: string }) => {
    setShowPlace(p);
    const t = docTabsRef.current.find((x) => x.id === tabId);
    if (t?.kind === "drawing" && t.srcTabId) activateTab(t.srcTabId);
    else setDrawingOpen(false);
  };
  const showInDrawing = (f: { edges?: number[]; faces?: number[]; features?: string[] }) => {
    const mesh = result?.mesh;
    if (!mesh) return flash(tr("Model se ještě počítá."));
    setDrwFind({ mesh, edges: [...(f.edges ?? []), ...(f.faces?.length ? edgesOfFaces(mesh, f.faces) : [])], features: f.features ?? [] });
    openDrawingTabRef.current();
  };
  const closeDrawingRef = useRef(() => {});
  closeDrawingRef.current = () => {
    const t = docTabs.find((x) => x.id === tabId);
    if (t?.kind === "drawing") closeTab(t.id);
    else setDrawingOpen(false);
  };
  const openDocInTabRef = useRef(openDocInTab);
  openDocInTabRef.current = openDocInTab;
  /** omezený odkaz (SO28): otevírá se v okně prohlížení, které vlastní práci neobnovuje ani neukládá (w28omezeni/viewer.ts) */
  const [viewDoc, setViewDoc] = useState<ViewerDoc | null>(null);
  const toViewer = async (hash: string | null, password?: string): Promise<void> => {
    const list = docTabsRef.current.length ? snapshotTabs(docTabsRef.current) : fallbackTabs();
    const work = !viewerOn() && list.some((t) => docHasContent(t.id === tabIdRef.current ? histRef.current.present : t.hist.present));
    const d = histRef.current.present;
    if (work) {
      flushPending("unload");
      // rozdělaná práce se po zavření prohlížení obnoví; když se v tomhle prohlížeči neukládá, okno se nesmí načíst znovu
      const kept = persistMode() === "encrypted" && isUnlocked() && (await persistDocBlobs(d)).failed.length === 0;
      if (!kept) {
        clearShareStash();
        return setNotice({ title: tr("Odkaz je jen k prohlížení"), body: tr("Otevřete ho v novém okně prohlížeče. V tomhle máte rozdělanou práci, která se neukládá, a prohlížení by ji zavřelo.") });
      }
      const json = JSON.stringify(pruneUnderlays(d));
      await Promise.all([vaultSet(STORE, json), storeRecentDoc(docId.current, json)]);
    }
    if (!enterViewer(hash, password)) setNotice({ title: tr("Odkaz je jen k prohlížení"), body: tr("Prohlížeč má vypnuté úložiště karty, bez něj se odkaz s omezením otevřít nedá.") });
  };
  /** kam s otevřeným odkazem: true = patří sem; jinak se okno načítá znovu v režimu, který k odkazu patří */
  const shareFits = (limit: OpenLimit | undefined, hash: string, password?: string): boolean => {
    if (!limit && !viewerOn()) return true;
    if (limit && claimViewer()) {
      setGate(gateOf(limit));
      return true;
    }
    if (limit) void toViewer(hash, password);
    else leaveViewer(hash);
    return false;
  };
  /** dokument ze sdíleného odkazu (snímek): nová záložka + informační pruh; nic se neukládá */
  const [openLoad, setOpenLoad] = useState<OpenLoad | null>(null);
  const openShared = (p: SharePayload, storeId?: string, limit?: OpenLimit, hash?: string) => {
    noteShapes(p); // hotové tvary dílů z odkazu – sestava se nestaví (VE28-17)
    const id = openDocInTab(p.doc);
    setShared({ tabId: id, from: p.from, exp: p.exp, ...(p.origin ? { origin: p.origin } : {}), ...(storeId ? { storeId } : {}), handover: sharedHandover(p.doc) });
    if (limit) setViewDoc({ url: `${shareShortBase()}${hash ?? ""}`, from: p.from, exp: p.exp, ...(p.lim?.sheets ? { sheets: p.lim.sheets } : {}), ...(p.view === "drawing" && p.lim?.sheets ? { drawing: true } : {}) });
    setStartOpen(false);
    flash(tr("Otevřen sdílený dokument „{0}“{1}.", p.doc.name, p.from ? ` od ${p.from}` : ""));
    track("cad_share_open");
    if (p.view === "drawing" && !p.lim?.sheets) setTimeout(() => openDrawingTabRef.current(), 1500);
  };
  const openSharedRef = useRef(openShared);
  openSharedRef.current = openShared;
  /** karta „Otevírám sdílený dokument…“ přes celé okno (VE28-18); nový odkaz nahradí předchozí */
  const openCard = () => {
    const ac = new AbortController();
    const done = () => setOpenLoad((l) => (l?.cancel === cancel ? null : l));
    const cancel = () => {
      ac.abort();
      done();
    };
    let shown = 0;
    setStartOpen(false);
    setOpenLoad({ loaded: 0, total: null, cancel });
    const progress = (loaded: number, total: number | null) => {
      const now = Date.now();
      const unpack = total !== null && loaded >= total;
      if (!unpack && now - shown < 120) return; // překreslení stačí několikrát za sekundu
      shown = now;
      setOpenLoad((l) => (l?.cancel === cancel ? { loaded, total, unpack, cancel } : l));
    };
    return { signal: ac.signal, done, progress };
  };
  /**
   * Otevře rozpoznaný sdílený odkaz: stažení a dešifrování (u odkazu s kódem navíc pomalé odvození klíče, ~0,3–1 s).
   * Vrátí null (otevřeno, nebo se ptá na heslo), jinak důvod a text chyby. `stash` = část za # k odložení (F5 pak
   * dokument otevře znovu). Odložený odkaz zůstává jen po úspěchu a při výpadku úložiště – překlep v kódu ani
   * vypršelý odkaz se na kartu „nepřilepí“.
   */
  const openParsedShare = async (parsed: ParsedShare, stash: string | null): Promise<{ reason: Extract<OpenResult, { ok: false }>["reason"]; text: string } | null> => {
    const card = parsed.kind === "link" ? null : openCard();
    let r: OpenResult;
    try {
      r = await openShareLink(parsed, takeViewerPass(), { limited: true, ...(card ? { signal: card.signal, onProgress: card.progress } : {}) });
    } finally {
      if (card) setTimeout(card.done, 60); // dokument se skládá hned za tím: karta zmizí až po něm, ať není vidět prázdné okno
    }
    if (card?.signal.aborted) {
      clearShareStash(); // zrušeno člověkem
      return null;
    }
    if (r.ok || r.reason === "password") {
      setShareAsk(null);
      const hash = stash ?? (parsed.kind === "code" ? `#${parsed.code}` : "");
      if (r.ok && !shareFits(r.limit, hash)) return null;
      if (stash) stashShare(stash);
      if (r.ok) openSharedRef.current(r.payload, r.storeId, r.limit, hash);
      else {
        setStartOpen(false);
        setSharePass({ parsed, value: "" });
      }
      return null;
    }
    // stránka na http:// (prohlížeč tam nemá šifrování): přejít na https i s odkazem
    const https = r.reason === "insecure" ? shareHttpsUrl(stash ?? "") : null;
    if (https) {
      location.replace(https);
      return null;
    }
    if (r.reason !== "network") clearShareStash();
    // poškozený odkaz / výpadek úložiště → hlášení; vypršelý, zneplatněný, neexistující kód a heslo jsou stav odkazu, ne chyba
    if (r.reason === "invalid" || r.reason === "network") reportGuiError("open.share");
    return { reason: r.reason, text: openErrorText(r.reason, r.exp, parsed.kind, r) }; // useknutý × poškozený odkaz (bod 16)
  };
  /** sestava z cloudové mezipaměti (odkaz s klíčem, vlna 26 C1); null = otevřeno, jinak text chyby */
  const openCloud = async (link: CloudLink): Promise<string | null> => {
    setStartOpen(false);
    const card = openCard();
    try {
      const { doc: d, view } = await openCloudLink(link);
      if (card.signal.aborted) {
        clearShareStash();
        return null;
      }
      const id = openDocInTabRef.current(d);
      setCloudViews((m) => new Map(m).set(id, view));
      setShareAsk(null);
      return null;
    } catch (e) {
      const why = e instanceof CloudError ? e.reason : "";
      if (why !== "network") clearShareStash();
      if (why === "network" || why === "damaged" || !why) reportGuiError("open.cloud", e);
      return (e as Error).message;
    } finally {
      setTimeout(card.done, 60);
    }
  };
  /** sdílený odkaz z adresy (načtení stránky, odkaz vložený do adresy otevřeného CADu) nebo žádost o zadání kódu */
  const openShareEntry = (entry: ShareEntry) => {
    if (!entry) return;
    if (entry.kind === "ask") return setShareAsk({ value: entry.value, error: entry.error });
    if (viewerOn() && (entry.kind === "cloud" || entry.kind === "script")) return leaveViewer(stashedShare()); // patří do obyčejného okna
    if (entry.kind === "script") {
      setStartOpen(false);
      return setScriptLink(entry.link);
    }
    if (entry.kind === "cloud") return void openCloud(entry.link).then((err) => err && setNotice({ title: tr("Sestavu z cloudu nelze otevřít"), body: err }));
    const { parsed } = entry;
    void openParsedShare(parsed, entry.hash).then((fail) => {
      if (!fail) return;
      // kód, který v úložišti není, bývá překlep (velikost písmen): rovnou pole s kódem k opravě
      if (parsed.kind === "code" && fail.reason === "notfound") setShareAsk({ value: parsed.code, error: fail.text });
      else setNotice({ title: tr("Sdílený odkaz nelze otevřít"), body: fail.text });
    });
  };
  const openShareEntryRef = useRef(openShareEntry);
  openShareEntryRef.current = openShareEntry;
  const liveJoinRef = useRef<(code?: string | null) => void>(() => undefined);
  /** ručně zadaný kód nebo odkaz (úvodní obrazovka, dialog „Otevřít sdílený dokument“): null = otevřeno, jinak text chyby */
  const openShareInput = async (text: string): Promise<string | null> => {
    // vlna 26 (M26-01): odkaz do živé relace patří do dialogu připojení, ne do uložených snímků
    if (isLiveUrl(text)) {
      setShareAsk(null);
      setStartOpen(false);
      liveJoinRef.current(liveCodeFrom(text));
      return null;
    }
    const cloud = parseCloudLink(text);
    if (cloud) return openCloud(cloud);
    const script = parseScriptLink(text);
    if (script) {
      setShareAsk(null);
      openShareEntryRef.current({ kind: "script", link: script });
      return null;
    }
    const parsed = parseShareInput(text);
    if (!parsed) return shareCodeProblem(text);
    const fail = await openParsedShare(parsed, shareInputHash(text));
    return fail ? fail.text : null;
  };
  // ---------- textové příkazy: engine (cad/engine/run.ts) nad záložkami a historií aplikace (engine-port.ts) ----------
  const asmFaceLists = useRef(new Map<string, PartFaces>());
  const asmStackRef = useRef(asmStack);
  asmStackRef.current = asmStack;
  const sketchIdRef = useRef(sketchId);
  sketchIdRef.current = sketchId;
  const bomFlatRef = useRef(bomFlat);
  bomFlatRef.current = bomFlat;
  /** počká, až se změna stavu (záložky, dokument) promítne do refs po vykreslení */
  const settleUi = async (ok: () => boolean) => {
    for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 25));
    return ok();
  };
  const tabList = (): TabInfo[] => (docTabsRef.current.length ? snapshotTabs(docTabsRef.current) : fallbackTabs()).map((t) => ({ id: t.id, title: t.title, kind: t.kind, active: t.id === tabIdRef.current }));
  const portDeps = (): AppPortDeps => ({
    hist: () => histRef.current,
    // snímek s živou historií aktivní záložky: surový záznam aktivní záložky drží historii z doby jejího otevření
    docTabs: () => snapshotTabs(docTabsRef.current),
    docKey: (id) => {
      const list = snapshotTabs(docTabsRef.current);
      const eid = docEntryId(list, id ?? tabIdRef.current);
      return eid === docEntryId(list, tabIdRef.current) ? docId.current : (list.find((t) => t.id === eid)?.docId ?? "");
    },
    tabList,
    tabId: () => tabIdRef.current,
    commit: commitRaw, // textový běh enginu – deník zakázky zapisuje engine sám (job-run.ts)
    openDocInTab: (d, o) => openDocInTab(d, o),
    activateTab: (id) => activateTab(id),
    closeTab: (id) => closeTab(id),
    histStep: (dir, n) => {
      let moved = 0;
      flushSync(() =>
        setHist((h) => {
          const step = histStep(h, dir, n, carryOutputs);
          moved = step.moved;
          return step.hist;
        }),
      );
      return moved;
    },
    freshName: (base) => freshNameRef.current(base),
    settle: settleUi,
    asm: {
      cache: asmCache.current,
      geo: mateGeo.current,
      faceLists: asmFaceLists.current,
      stack: () => asmStackRef.current,
      setStack: (st) => {
        asmStackRef.current = st;
        setAsmStack(st);
      },
      // zrcadlo zápisu v enginu jen překreslí: seznam vazeb i panel Kolize čtou záznam AKTIVNÍHO dokumentu a ověřují otisk
      setMateStatus: () => setResVer((v) => v + 1),
      setClash: (c) => {
        setResVer((v) => v + 1);
        if (c) setClashOpen(true); // nový výsledek zobrazeného dokumentu (tlačítko Kolize, příkaz „kolize“) → panel
      },
      kernelGeneration: () => cad.generation(),
      cleared: () => setAsmReload((n) => n + 1),
    },
  });
  const portDepsRef = useRef(portDeps);
  portDepsRef.current = portDeps;
  const hostDeps = (): AppHostDeps => ({
    openSketchId: () => sketchIdRef.current,
    // textové `skica dokončit` / `skica zavřít`: editor se zavře hned (další řádky běhu už do skici nepíšou); prázdnou skicu
    // smaže engine (agent-sketch-tools.ts) – vysunutí po dokončení se textem nenabízí, napište `vysunout H`
    closeSketch: (id) => {
      if (sketchIdRef.current !== id) return;
      sketchIdRef.current = null;
      setSketchId(null);
      setSketchSel(null);
      setTab("create");
    },
    // výkres běhu se otevře až po vykreslení – jen nad záložkou, se kterou běh skončil, a ne uprostřed dalšího běhu
    // (window.mcad.run hned za sebou: odložené otevření dřív přepnulo záložku dalšímu běhu a ten pracoval nad výkresem)
    openDrawing: () => {
      const tab = tabIdRef.current;
      const seq = engineSeq.current;
      const open = () => {
        if (engineSeq.current !== seq || tabIdRef.current !== tab) return; // mezitím začal další běh / jiná záložka
        if (engineBusy.current) return void setTimeout(open, 100); // tentýž běh ještě počítá výsledek (vlna 26: dřív se pokyn zahodil)
        openDrawingTabRef.current();
      };
      setTimeout(open, 400);
    },
    // VY-010: `výkres zavřít` = tlačítko „Zavřít výkres“ (záložka výkresu se zavře, jinak se skryje výkresové prostředí)
    closeDrawing: () => setTimeout(() => closeDrawingRef.current(), 0),
    asmStack: (_st, d) => {
      setAsmSel(null);
      setTab(d.kind === "assembly" ? "asm" : "create");
    },
    motion: (sig) =>
      // pohybová studie: panel se otevře a vyzvedne pokyn (přehrát, krok, export snímků) – z běhu až po zápisu jeho dokumentu
      // (vlna 22, bod 12: dřív panel spočítal starou studii ze starého dokumentu), s razítkem běhu a revize (run-host.ts)
      motionSignalHold.push(sig, (s) => {
        if (s.panel === "close") return setMotionOpen(false); // `pohyb zavřít` = křížek panelu (vlna 24, kolo 4 – AS-472)
        if (s.open || s.play) setMotionOpen(true);
        pushMotionSignal(s);
      }),
    view: (v) => vp.current?.setView(v as ViewName),
    surfOverlay: (res) => showSurfResult(res),
    api: (cmd, d) => runApiCmd(cmd, d, apiHostRef.current!),
    clipboard: (text) => copyText(text), // sdílet: adresa do schránky (engine/ops/out.ts na ni nečeká)
    saved: (d) => apiHostRef.current?.markSaved?.(d), // uložit: žádné neuložené změny
    selectionNote: (f) => textSelectionNote(f, apiHostRef.current), // zaoblit 3 při vybraných hranách: všechny hrany, ne výběr
    partsLoaded: () => setAsmVer((v) => v + 1),
    bomFlat: () => bomFlatRef.current,
    restoreKernel: () => restoreKernelRef.current(),
    afterRun: () => {
      if (!startByAgent.current) setStartOpen(false);
      startByAgent.current = false;
      track("cad_agent_run");
    },
    download: (name, data, mime) => writeSaved({ name, handle: null }, data as BlobPart, mime), // výstupy textových příkazů: vždy bez dialogu (w11)
    family: (_op, ids) => void setTimeout(() => void familyRef.current?.update("click", ids), 300), // `rodina aktualizovat`: až je výsledek běhu v dokumentu
    settings: (n) => applySettings(n), // `nastavení …` (vlna 24 r4, SET*): jako OK v okně Nastavení
  });
  const hostDepsRef = useRef(hostDeps);
  hostDepsRef.current = hostDeps;
  const engineRef = useRef<{ ws: Workspace; host: EngineHost } | null>(null);
  /** R26: dokument uložen – zastaralé soubory rodiny se mohou přepsat */
  const familySaved = useRef<(key: string, d: CadDoc) => void>(() => undefined);
  const familyRef = useRef<Family | null>(null);
  const updateOpen = useUpdateOpen(); // BD28-15
  /** běží textové příkazy (engine) – přepočet vazeb aplikace pak stav vazeb enginu nepřepíše (dokument běhu je novější) */
  const engineBusy = useRef(0);
  const engineSeq = useRef(0); // pořadí běhů: odložené otevření výkresu nesmí zasáhnout do dalšího běhu
  engineRef.current ??= { ws: makeAppWorkspace(() => portDepsRef.current()), host: makeAppHost(cad, () => hostDepsRef.current()) };
  /** prostředí sestavy nad týmž pracovním prostorem (panel pohybu, window.mcad.motion / bom / tabs) – engine/asm-env.ts */
  const asmEnv = (stack?: { asm: CadDoc; key: string }[]): AsmEnv => makeAsmEnv(engineRef.current!.ws, cad, { stack, onParts: () => setAsmVer((v) => v + 1) });
  const asmEnvRef = useRef(asmEnv);
  asmEnvRef.current = asmEnv;
  /** hmotnost dílu do okna Soustava (LT28-06); dokument se vezme ten právě otevřený */
  const systemDoc = useRef<CadDoc | null>(null);
  const systemFill = useCallback(async (els: readonly SystemEl[]) => (await import("@/cad/w28soustava/mass")).fillMasses(els, systemDoc.current!, asmEnvRef.current(), (d) => cad.build(d)), []);
  const turboPart = useCallback(async () => (await import("@/cad/w28stroje/measure")).partOf(cad, systemDoc.current!), []);
  /** příkazy živé relace (`živě …`) provádí useLive níže (L5, K13) */
  const liveTextRef = useRef<(c: LiveCmd[]) => Promise<string>>(async () => "");
  /**
   * Textové rozhraní (AI agenti, automatizace): provede příkazy / JSON nad otevřeným dokumentem a vrátí protokol
   * + textový stav – smyčka je engine (cad/engine/run.ts), stejná jako v CLI `mcad` a `mcad serve`.
   */
  const runAgentText = async (text: string, opts: { inPlace?: boolean; source?: "console" | "api"; onQueued?: (id: string) => void; /** vlna 26 N20-06: pokračovat od chyby minulého běhu */ resume?: boolean } & RunApiOptions = {}): Promise<string> => {
    flushPending("run"); // rozepsané pole / list výkresu patří do dokumentu PŘED během (22e, 22f)
    // L5 (K13): živá relace textem – `živě připojit <odkaz> jako "Jméno"`, `živě stav`, `živě odejít`, `živě založit`, `živě ukončit`
    const liveCmds = parseLiveScript(text);
    if (liveCmds) return liveTextRef.current(liveCmds);
    const { ws, host } = engineRef.current!;
    const protocol = checkProtocol(opts.protocol);
    // vlna 26 N20-06: pokračování od chyby – řádky před kontrolním bodem se znovu neprovedou (w26pohyb/continue-run.ts)
    const resumed = opts.resume ? takeBrowserPoint(text) : null;
    // fronta běhů (vlna 22, bod 12 – run-host.ts): nikdy dva běhy enginu najednou, každý má id a revizi vstupu, jde zrušit
    return textRun(appRuns, text, { source: opts.source ?? "api", ...(opts.signal ? { signal: opts.signal } : {}), ...(opts.onQueued ? { onQueued: opts.onQueued } : {}), format: opts, lang: getLang() }, {
      docKey: () => ws.docKey(),
      present: () => ws.present(),
      cancelKernel: () => cancelRef.current(),
      exec: async (signal, stamp: RunStamp) => {
        const { formatRun, runReport, takeAskedSpot } = await loadTextEngine(); // stroj příkazů až s prvním během (VE28-11)
        engineBusy.current++;
        engineSeq.current++;
        motionSignalHold.begin();
        let cancelled = true; // výjimka / zrušení: pokyny běhu se zahodí (dokument běhu se nezapsal)
        let media = 0; // POH-media (vlna 24, kolo 4): kolik exportů snímků PNG / videa WebM běh vyžádal
        let r: RunReport;
        try {
          // protokol jako CLI (`protocol: "short" | "full" | "json"`, engine/run-protocol.ts); výchozí = text konzole beze změny;
          // konzole vždy s reportem jako CLI (souhrn, historie, filtr, JSON – vlna 22, bod 15)
          // vlna 25 kolo 4 (A13 bod 5): i `window.mcad.run(text)` bez voleb – plný report (souhrny dílů, soubory), jinak J bez solid= / export=
          await loadAllLangs(); // text příkazu smí nést cizí názvy (materiál „Steel“)
          const points = browserPoints(text, resumed?.point);
          r = await runReport(ws, resumed?.text ?? text, host, { inPlace: opts.inPlace, signal, hooks: { opEnd: (line, _op, _ms, cur) => points.opEnd(line, cur) }, onReady: (items) => appRuns.ready(stamp.id, items), ...(resumed ? { resumeAt: resumed.point.state } : {}) });
          const errorLine = firstErrorLine(r.entries, r.stopped);
          const at = await points.finish(errorLine);
          browserPoint.set(at ? { ...at, runId: stamp.id, prefix: prefixOf(text, at.next), errorLine: errorLine! } : null);
          cancelled = r.entries.some((e) => e.code === "run.cancelled" || e.code === "run.cancelled-partial");
          r.run = { ...stamp, state: cancelled ? "cancelled" : "done" };
        } catch (e) {
          browserCrashReport(e, text, opts.source === "console" ? "console" : "api"); // vlna 25 hl: pád / zrušení bez protokolu
          throw e;
        } finally {
          engineBusy.current--;
          noteEngineRun(ws.present()); // vlna 25 a15: prvky běhu hlásí běh sám, ne GUI
          // pokyny pohybu až teď – dokument běhu je zapsaný a promítnutý (engine `flush` + `settle`); razítko = dokument po běhu
          await warmDoc(ws.present()); // revize velké sestavy po kouscích (VE28-02)
          const d = ws.present();
          motionSignalHold.end(
            cancelled
              ? () => undefined
              : (sg) => {
                  if (sg.export === "png" || sg.export === "webm") media++;
                  if (sg.panel === "close") return setMotionOpen(false); // `pohyb zavřít` (AS-472)
                  if (sg.open || sg.play) setMotionOpen(true);
                  pushMotionSignal(sg);
                },
            cancelled ? undefined : { id: stamp.id, docKey: ws.docKey(), rev: modelRev(d) },
          );
        }
        // POH-media: soubor snímků / videa ukládá panel Pohyb po zápisu dokumentu běhu – běh na něj počká a zapíše ho do svého
        // protokolu (záznam s počtem snímků a SHA-256, files[], řádek F) jako ostatní soubory běhu
        for (let i = 0; i < media; i++) {
          const m = await nextMotionMedia(MEDIA_WAIT_S * 1000, signal, stamp.id); // běh čeká jen na panel – panel na něj nečeká
          mediaIntoRun(r, m, MEDIA_WAIT_S, ws.present().name);
          if (!m) break; // nedoběhl / zrušeno – další export by čekal zbytečně
        }
        const spot = takeAskedSpot(ws); // `ukázat chybu N`: místo se označí v okně
        if (spot) showSpot(spot);
        // hlavička stavu v každé odpovědi (vlna 25 – engine/agent-state.ts): řádky J / P / ? za textem, JSON pole `agent`
        if (!r.agent) attachAgentState(r, ws.present());
        // vlna 25 hl: automatické hlášení ✗/⚠/STOP/pádu (auto-report-browser.ts) – JSON v poli autoReport, text na konci protokolu
        const autoLines = await browserAutoReport(r, text, opts.source === "console" ? "console" : "api");
        const tail = autoLines.length && protocol !== "json" ? `\n${autoLines.join("\n")}` : "";
        // vlna 25 kolo 8 (r24s): předávací zpráva MCADu na konec textu běhu (w25h/handover-browser.ts)
        const handover = protocol !== "json" ? browserHandoverTail(r) : "";
        return { text: (protocol !== "console" ? formatRun(r, opts) : withHeader(formatConsole(r), r.agent!)) + handover + tail, cancelled, ...(opts.source === "console" ? { report: r } : {}) };
      },
    });
  };
  /** po zrušeném výpočtu mimo běžnou stavbu (konzole, export, výkres) znovu postaví otevřený dokument, aby jádro mělo těleso */
  const restoreKernelRef = useRef<() => void>(() => undefined);
  const cancelRef = useRef<() => void>(() => undefined);
  const runAgentRef = useRef(runAgentText);
  const jobPanel = useJobPanel();
  runAgentRef.current = runAgentText;
  const activateTabRef = useRef(activateTab);
  activateTabRef.current = activateTab;
  /** `přepočítat vše` tlačítkem (MG27-17): běh projde i karty podsestav a dílů – kdo ho spustil z výkresu, zůstane ve výkrese */
  const recomputeAll = async (): Promise<string> => {
    const from = docTabsRef.current.find((t) => t.id === tabIdRef.current);
    const sheets = (await import("@/cad/drawing-agent")).activeSheet;
    const sheet = sheets.get();
    const out = await runAgentRef.current("přepočítat vše");
    if (from?.kind === "drawing" && tabIdRef.current !== from.id && docTabsRef.current.some((t) => t.id === from.id)) {
      if (sheet) sheets.set(sheet);
      activateTabRef.current(from.id);
    }
    return out;
  };
  // GUI-B09: formulář odvozeného dílu čte sestavy záložek (stav vazby na zdroj, Obnovit ze sestavy)
  useEffect(() => {
    setDerivedAsmLookup((n) => asmDocOf(engineRef.current?.ws.listDocs().map((x) => x.doc) ?? [], n));
    return () => setDerivedAsmLookup(() => null);
  }, []);
  /** textový stav aktivního dokumentu (konzole, window.mcad.status) – tentýž výpočet jako příkaz `stav` (engine/asm-status.ts) */
  const textReady = useTextReady(paletteOpen);
  const agentStatus = async () => (await loadTextEngine(), presentStatusText(engineRef.current!.ws, cad, { onParts: () => setAsmVer((v) => v + 1) }));
  // kolo 7 (bod 21): window.mcad.status() uvádí i zobrazení modelu (view=webgl|soft, projekce) – stav prostředí, ne modelu
  const viewEnvRef = useRef<{ env: ViewEnv; ortho: boolean }>({ env: "webgl", ortho: false });
  viewEnvRef.current = { env: glError ? "soft" : "webgl", ortho: !!prefs.ortho };
  // automatizační API pro agenty (agent-api-host.ts): přístup ke stavu aplikace – obnovuje se při každém vykreslení
  const apiHostRef = useRef<ApiHost | null>(null);
  apiHostRef.current = {
    doc: () => histRef.current.present,
    result: () => (isAsm ? null : result),
    vp: () => vp.current,
    sketch: () => sketch ?? null,
    openSketch: (id) => {
      setSketchId(id);
      setTool("select");
      setTab("sketch");
    },
    prefs: () => prefs,
    applySettings: (n) => applySettings(n),
    setDisplay: (m, persist) => (persist ? setPref("display", m) : setPrefs((p) => ({ ...p, display: m }))),
    bgCss: () => bg.css,
    section: () => section,
    setSection,
    sectionItems: () => sectionItems(result?.mesh ?? null, isAsm ? asmViews : undefined),
    explode: () => explode,
    setExplode,
    hintsOn: () => hintsOn,
    setHints: setHintsOn,
    selection: () => selection,
    setSelection,
    inspect: (it) => (it ? void runInspect(it) : setInspect(null)),
    setAsmSel,
    leafResult: (id) => asmCache.current.get(leaves.find((l) => l.id === id)?.key ?? ""),
    setDraft: setDraftSetup,
    setSurface,
    setPartingZ: (pz) => keepPartingZ(pz),
    setCmpView: (v, src) => showCmpView(v, src),
    commit,
    openDocInTab: (d) => openDocInTab(d),
    insertComponent: (c) => insertComponent(c),
    insertPart: (d, g) => insertPart(d, g),
    docId: () => docId.current,
    setPending: (p) => void (pendingImport.current = p),
    asmHeld: () => asmHeld,
    asmParts: () => (isAsm && (asmHeld || leaves.every((l) => asmCache.current.has(l.key))) ? leaves.map((l) => asmCache.current.get(l.key)) : null),
    status: agentStatus,
    exportModel: (f) => exportModel(f as ExportFormat),
    drawEnv: () => drawEnvRef.current,
    shapes: (d) => shapesFor(d),
    limitOf: (d, r) => limitOf(d, r),
    markSaved: (d) => {
      savedJson.current = JSON.stringify(d);
      if (d === histRef.current.present) dirty.current = false;
      familySaved.current(docId.current, d);
    },
    // a2 (kolo 4): zobraz pravoúhlá|perspektiva (hláška), filtr výběru textem, smazat výběr (tlačítko Smazat)
    viewEnv: () => viewEnvRef.current.env,
    pickFilter: () => selFilter,
    setPickFilter: setSelFilter,
    activeFeature: () => activeId,
    asmSel: () => asmSel,
    // vlna 24, kolo 4 (DA-028 až DA-031): Data › Program textem – stejné akce jako tlačítka
    openApp: (what, q) => {
      if (what === "palette") {
        setPaletteQuery(q ?? "");
        setPaletteOpen(true);
        return true;
      }
      if (what === "start") {
        startByAgent.current = true;
        setStartOpen(true);
        return true;
      }
      const w = window.open(what === "docs" ? langMeta().docs : what === "assistants" ? cadAssistantsHref(getLang()) : CAD_LINKS.pdf, "_blank");
      if (w) w.opener = null;
      return !!w;
    },
  };
  /** diagnostika prostředí pro podporu (bez dat dokumentu) do schránky */
  const copyDiagnostics = async () => {
    const ok = await copyText(collectDiagnostics({ error: glError?.error ?? null, probe: glError?.probe ?? probeWebGL(), core, lost: glError?.lost }));
    flash(ok ? tr("Diagnostika zkopírována do schránky – vložte ji do e-mailu pro podporu.") : tr("Kopírování se nezdařilo."));
  };
  const unlockShared = async () => {
    if (!sharePass || sharePass.busy) return;
    setSharePass({ ...sharePass, busy: true, error: undefined });
    const r = await openShareLink(sharePass.parsed, sharePass.value, { limited: true });
    if (r.ok) {
      setSharePass(null);
      const hash = sharePass.parsed.kind === "code" ? `#${sharePass.parsed.code}` : stashedShare();
      if (shareFits(r.limit, hash, sharePass.value)) openShared(r.payload, r.storeId, r.limit, hash);
    } else setSharePass({ ...sharePass, busy: false, error: openErrorText(r.reason, r.exp) });
  };
  // rozložení záložek uložit i při jejich změně (ne jen při změně dokumentu)
  useEffect(() => {
    if (!loaded.current || !docTabs.length || persistMode() !== "encrypted" || !isUnlocked()) return;
    void vaultSet(TABS_KEY, JSON.stringify({ active: tabId, tabs: docTabs.map(({ id, kind, title, docId: did, srcTabId }) => ({ id, kind, title: id === tabId ? doc.name : title, docId: id === docEntryId(docTabs, tabId) ? docId.current : did, srcTabId })) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docTabs, tabId]);
  // beze změny záložek totéž pole: podle něj se pozná, že není co přepočítat (starší kopie dílů velké sestavy)
  const stripRef = useRef<DocTab[]>([]);
  const tabStrip = (stripRef.current = sameRows(stripRef.current, (docTabs.length ? docTabs : fallbackTabs()).map((t): DocTab =>
    t.id === tabId ? { ...t, title: t.kind === "drawing" ? tr("Výkres – {0}", doc.name) : doc.name } : t,
  )));

  // ---------- načtení / autosave ----------
  useEffect(() => {
    void cad.setLang(getLang()).catch((bug0) => quiet(bug0, "cad-app.CadApp", undefined)); // hlášky jádra a texty výkresu ve stejném jazyce jako rozhraní
    // vlna 26 (A9): Zrušit u souboru otevřeného dřív, než jádro naběhlo, ukončí i start jádra – spustí se znovu, není to chyba
    // načtení (dřív aplikace zůstala na „CAD jádro se nepodařilo načíst“ až do obnovení stránky)
    let offline = false;
    // V klidu po startu (jádro už běží, linka je volná): cizí jazyky (poznají se podle nich cizí popisky), okna, stroj textových
    // příkazů a návod pro AI – otevření okna ani první příkaz pak na stažení nečekají; výpadek = stáhnou se s použitím (VE28-11)
    let rested = false;
    const rest = () => {
      if (rested) return;
      rested = true;
      setTimeout(() => {
        const step = (p: Promise<unknown>) => p.catch((bug0) => quiet(bug0, "cad-app.rest", undefined));
        // stroj příkazů dřív než panely: po výpadku sítě se pracuje textem dál a nečeká se na připojení (ZV28-03)
        guiAdvice(" "); // tabulka rad se staví při první hlášce – ta přijde zrovna při otevření souboru
        void step(loadAllLangs()).then(() => step(loadTextEngine())).then(preloadPanels).then(() => step(loadTips())).then(() => step(import("@/cad/job-gui").then((m) => (jobGui.current = m)))).then(() => step(loadGuide()));
      }, 2000);
    };
    const startCore = (): void => {
      offline = false;
      void cad.init().then(
        () => (setCore("ready"), setCoreRetry(null), rest()),
        (e) => {
          if (isCancelled(e)) return startCore();
          offline = e instanceof CadKernelOffline;
          setCoreRetry(offline ? () => retry : null);
          setCore("error");
        },
      );
    };
    const retry = () => {
      if (!offline) return;
      setCore("loading");
      startCore();
    };
    window.addEventListener("online", retry);
    startCore();
    const restore = async () => {
      if (viewerOn()) return; // okno omezeného odkazu vlastní práci příjemce neobnovuje (SO28)
      // ochrana dokumentace (NDA): v režimu „neukládat“ se nic neobnovuje a dřívější uložené dokumenty se smažou
      if (persistMode() === "none") {
        wipeStoredDocuments();
        restoreHandoff(); // QA3-B117: záložky předané přepnutím jazyka (jen po dobu přechodu, sessionStorage této karty)
        return;
      }
      if (!isUnlocked() && !(await restoreSession())) return; // zamčeno – odemkne se z úvodní obrazovky / nastavení
      const raw = await vaultGet(STORE);
      const d = raw ? internBlobs(JSON.parse(raw) as CadDoc) : null;
      const present = d?.app === "mnastrojarna-cad" && Array.isArray(d.features) ? d : emptyDoc();
      // data importů (STEP, STL…) jsou v úložišti zvlášť (vault-blobs.ts) – doplnit je dřív, než se dokument postaví
      const lost = new Set(await loadDocBlobs(present).catch((bug0) => quiet(bug0, "cad-app.lost", [])));
      setHist({ past: [], present, future: [] });
      // obnova záložek z minulé návštěvy (dokumenty jsou uložené v nedávných souborech)
      try {
        const meta = JSON.parse((await vaultGet(TABS_KEY)) ?? "null") as { active: string; tabs: Omit<DocTab, "hist">[] } | null;
        if (meta?.tabs?.length) {
          const list: DocTab[] = [];
          for (const t of meta.tabs) {
            const isActive = t.id === meta.active || (t.kind === "drawing" && t.srcTabId === docEntryId(meta.tabs as DocTab[], meta.active));
            if (t.id === docEntryId(meta.tabs as DocTab[], meta.active)) list.push({ ...t, hist: { past: [], present, future: [] } });
            else if (t.kind === "drawing") {
              if (meta.tabs.some((x) => x.id === t.srcTabId)) list.push({ ...t, hist: { past: [], present, future: [] } });
            } else {
              const json = await readRecentDoc(t.docId);
              // prázdné záložky se neukládají – obnoví se jako prázdný díl / sestava se stejným názvem
              const pd = json ? internBlobs(JSON.parse(json) as CadDoc) : t.kind === "assembly" ? emptyAssembly(t.title) : t.kind === "draft" ? emptyDraftDoc(t.title) : emptyDoc(t.title);
              for (const n of await loadDocBlobs(pd).catch((bug0) => quiet(bug0, "cad-app.restore.2", []))) lost.add(n);
              list.push({ ...t, hist: { past: [], present: pd, future: [] } });
            }
            void isActive;
          }
          const act = list.find((t) => t.id === meta.active) ?? list[0];
          if (act) {
            setDocTabs(list);
            setTabId(act.id);
            const entry = list.find((t) => t.id === docEntryId(list, act.id));
            if (entry) docId.current = entry.docId;
            if (act.kind === "drawing") setDrawingOpen(true);
          }
        }
      } catch (bug0) {
        noteBug(bug0, "cad-app.restore");
        /* bez obnovy záložek */
      }
      if (lost.size) setNotice({ title: tr("Data importovaných souborů chybí"), body: lostImportsText([...lost]) });
      setTimeout(() => void gcVaultBlobs().catch((bug0) => quiet(bug0, "cad-app.restore.3", 0)), 8000); // úklid dat, na která už nic neodkazuje
    };
    // sdílený odkaz (#KÓD / #q=… / #s=… / #r=…): část za # odložil skript stránky do sessionStorage a z adresy ji odstranil
    // (app/(cs)/cad/page.tsx) – dokument pod NDA nesmí zůstat v historii prohlížeče ani jít do měření návštěvnosti;
    // …/s bez kódu (?kod=1) nebo kód s překlepem → dialog pro zadání kódu (cad/share-entry.ts)
    const shareEntry = readShareEntry(true);
    // karta hned: než se obnoví dřívější záložky a začne stahování, bylo by vidět prázdné okno (VE28-18)
    let shareDropped = false;
    if (shareEntry && (shareEntry.kind === "cloud" || (shareEntry.kind === "open" && shareEntry.parsed.kind !== "link"))) {
      const cancel = () => {
        shareDropped = true;
        clearShareStash();
        setOpenLoad(null);
      };
      setOpenLoad({ loaded: 0, total: null, cancel });
    }
    restore()
      .catch(() => setHist({ past: [], present: emptyDoc(), future: [] }))
      .finally(() => {
        loaded.current = true;
        if (!shareDropped) openShareEntryRef.current(shareEntry);
      });
    // odkaz vložený do adresy už otevřené stránky (…/cad#KÓD): otevřít stejně jako při načtení
    const onHash = () => openShareEntryRef.current(readShareEntry(false));
    window.addEventListener("hashchange", onHash);
    // odemčení / vypnutí úložiště z úvodní obrazovky nebo nastavení
    const onVault = () => {
      if (persistMode() === "none") return;
      if (isUnlocked()) void restore();
    };
    window.addEventListener(VAULT_EVENT, onVault);
    loaded.current = true;
    try {
      // (sdílený odkaz otevírá rovnou dokument – úvodní obrazovka by zakryla hlášení „Otevírám sdílený dokument…“ i dialog pro kód)
      if (loadSettings().startScreen && !sessionStorage.getItem("mn-cad-started") && !shareEntry) setStartOpen(true);
      sessionStorage.setItem("mn-cad-started", "1");
    } catch (bug0) {
      noteBug(bug0, "cad-app.CadApp.2");
      /* ignore */
    }
    track("cad_open");
    // JavaScript API pro automatizaci a AI agenty (Playwright, rozšíření prohlížeče…)
    const api = extendMcad({
      version: AGENT_API_VERSION,
      lang: getLang(),
      missing: () => missingKeys(),
      guide: () => guideNow(),
      policy: agentPolicyInfo(getLang()),
      start: (kind, title, o) => runAgentRef.current(jobStartLine(getLang(), kind, title), checkRunOptions(o)),
      commands: () => commandsNow(AGENT_COMMANDS),
      run: async (text, o) => runAgentRef.current(text, checkRunOptions(o)), // volby se kontrolují – překlep / budget mimo rozsah = chyba, ne tichý text konzole
      getDocument: () => JSON.parse(JSON.stringify(histRef.current.present)) as CadDoc,
      setDocument: (doc, o) => runAgentRef.current(typeof doc === "string" ? doc : JSON.stringify(doc), o?.inPlace ? { inPlace: true } : undefined),
      undo: (n) => runAgentRef.current(`zpět ${Math.max(1, Math.floor(Number(n) || 1))}`),
      redo: (n) => runAgentRef.current(`znovu ${Math.max(1, Math.floor(Number(n) || 1))}`),
      history: () => ({ undo: histRef.current.past.length, redo: histRef.current.future.length }),
      status: async () => `${await agentStatus()}\n${viewStatusLine(viewEnvRef.current.env, viewEnvRef.current)}`,
      drawingStatus: async (o) => (await (await import("@/cad/drawing-agent")).drawingStatus(histRef.current.present, (doc, meta, op) => cad.drawing(doc, meta, op), { sheet: o?.sheet, extras: drawEnvRef.current })).text,
      exportDrawing: async (format, o) => (await import("@/cad/drawing-export")).exportDrawing(histRef.current.present, format, o ?? {}, (doc, meta, op) => cad.drawing(doc, meta, op), drawEnvRef.current),
      measure: (a, b) => measureApi(histRef.current.present, a, b),
      draft: async (text) => (await import("@/cad/draft/agent")).draftApi(text, (t) => runAgentRef.current(t), () => histRef.current.present),
      draftImport: async (file) => (await import("@/cad/draft/agent")).draftImportApi(file, (d) => void openDocInTabRef.current(d)),
      motion: async (arg) => {
        // objekt nastavení (dynamika, hmotnosti, síly – vlna 21) → řádky „pohyb …“ (cad/asm-agent-dyn.ts motionApiLines)
        const cmds = typeof arg === "object" && arg ? (await import("@/cad/asm-agent-dyn")).motionApiLines(arg) : arg?.trim() ? [arg] : [];
        for (const cmd of cmds) {
          const before = JSON.stringify(histRef.current.present.motion ?? null);
          const out = await runAgentRef.current(`pohyb ${cmd}`);
          const bad = out.split("\n").find((l) => l.startsWith("✗"));
          if (bad) throw new Error(bad);
          // změněná studie se do dokumentu promítne až po vykreslení
          if (/^\s*(motor|kroky|čas|kolize|stopa|smazat|steps|time|collisions|trace|delete|antrieb|schritte|zeit|spur|dynamik|kinemati|hmotnost|síla|moment|mass|force|torque|masse|kraft|pohled|view|ansicht|video|anotace|annotations|anmerkungen|vůle|vule|clearance|spiel|kollision|proces|process|prozess)/i.test(cmd)) await settleUi(() => JSON.stringify(histRef.current.present.motion ?? null) !== before);
        }
        const d = histRef.current.present;
        if (d.kind !== "assembly") throw new Error(tr("pohyb: otevřený dokument „{0}“ není sestava", d.name));
        const k = await import("@/cad/asm-agent-kin");
        const { studyCsv, studySummary, dynApi } = await import("@/cad/motion-dynamic-report");
        // záznam výpočtu ve sdíleném modelu výpočtů (id v…, revize vstupu, stav – vlna 22, bod 12; panel Pohyb totéž)
        const env = asmEnvRef.current();
        const { res, run } = await trackedMotion(d, () => k.motionRun(d, env));
        // časový plán videa s uloženými volbami studie (vlna 22, bod 13 – cad/motion-video.ts)
        const video = await import("@/cad/motion-video").then((m) => m.videoApi(res, d.motion)).catch((bug0) => quiet(bug0, "cad-app.video", null));
        // první SKUTEČNÁ kolize (šroub v závitu, dotyk ani pracovní kontakt ne) s popisem instance a místem; kroky s třídami dvojic
        const cr = await import("@/cad/clash-report");
        const steps = k.motionTable(d, res).map((row, i) => (res.steps[i]?.clashes ? { ...row, clashList: cr.apiStepClashes(d, res.steps[i]) } : row));
        const cl = res.collisionsChecked ? cr.motionClashSummary(res, d).stats : null;
        // vůle sledovaných dvojic, spojitost kontroly kolizí a kolize nalezené mezi kroky (vlna 22, bod 6)
        const clr = (await import("@/cad/clearance-report")).clearanceApi(res, d);
        // procesní vrstva: operace, stav výrobku po krocích, úroveň „geometrická aproximace“ (vlna 22, bod 4)
        const proc = (await import("@/cad/motion-process")).processApi(res, d);
        // POH-media: poslední export snímků / videa (i z textu `pohyb export …`) – soubor, velikost, SHA-256, snímky, délka
        const lx = (await import("./motion-export")).lastMotionExport();
        const lastExport = lx ? { ok: lx.ok, kind: lx.kind, file: lx.file, bytes: lx.bytes, sha256: lx.sha256 ?? null, frames: lx.plan?.frames ?? 0, seconds: lx.fileSeconds ?? lx.plan?.seconds ?? null, fps: lx.plan?.fps ?? null, encoder: lx.encoder, text: lx.text } : null;
        return { ...(run ? { run } : {}), ...(lastExport ? { lastExport } : {}), steps, summary: studySummary(res, d), collision: cr.firstFault(res, d), ...(cl ? { collisions: cl } : {}), csv: studyCsv(res, d), ...dynApi(res, d), ...(video ? { video } : {}), ...clr, ...(proc ? { process: proc } : {}) };
      },
      bom: async (opts) => {
        const d = histRef.current.present;
        if (d.kind !== "assembly") throw new Error(tr("kusovník: otevřený dokument „{0}“ není sestava", d.name));
        const r = await (await import("@/cad/asm-agent")).bomData(d, asmEnvRef.current(), !!opts?.structured);
        return { rows: r.rows.map(({ pos, name, number, qty, material, massKg, level }) => ({ pos, name, number, qty, material, massKg, level })), text: r.text, csv: r.csv };
      },
      tabs: () => asmEnvRef.current().tabs!.list(),
      activateTab: (t) => {
        try {
          const hit = resolveTab(asmEnvRef.current().tabs!.list(), t);
          if (!hit.active) void asmEnvRef.current().tabs!.activate(hit.id);
          return true;
        } catch (bug0) {
          noteBug(bug0, "cad-app.activateTab");
          return false;
        }
      },
      closeTab: (t) => {
        try {
          const list = asmEnvRef.current().tabs!.list();
          const hit = t === undefined ? list.find((x) => x.active) : resolveTab(list, t);
          if (!hit) return false;
          void asmEnvRef.current().tabs!.close(hit.id);
          return true;
        } catch (bug0) {
          noteBug(bug0, "cad-app.closeTab.2");
          return false;
        }
      },
      openConsole: () => setAgentOpen(true),
      progress: () => {
        const p = cad.progress();
        const work = windowWork(); // ZV28-03: procenta, zbývající čas (null = neznámo) a jestli čekat
        return p ? { label: progressLabel(p), op: p.op, phase: p.phase, index: p.index, total: p.total, name: p.name, seconds: (Date.now() - p.startedAt) / 1000, ...(work ? workJson(work) : {}) } : null;
      },
      cancel: () => {
        const running = cad.busy();
        cancelRef.current();
        return running;
      },
      // běhy a úlohy (vlna 22, bod 12 a 22h – run-host.ts): seznam, zrušení, dokončený stav, rozepsané změny
      runs: (kind) => runsSnapshot(kind),
      computes: (kind) => computesSnapshot(kind as ComputeKind | undefined),
      cancelRun: (id) => appRuns.cancel(id),
      idle: async () => {
        flushPending("api:idle");
        await appRuns.idle();
        await buildIdleRef.current();
      },
      exports: () => runsSnapshot("export"),
      pending: () => pendingCount(),
      hints: (on) => {
        if (on !== undefined) setHintsOn(on);
        return sk.current?.hintList() ?? vp.current?.hintList() ?? [];
      },
      clickHint: (id, additive) => sk.current?.clickHint(id, additive) ?? vp.current?.clickHint(id, additive) ?? false,
      perf: () => perfEntries(),
      exportFile: async (format) => {
        const d = histRef.current.present;
        const toB64 = (u8: Uint8Array) => {
          let b = "";
          for (let i = 0; i < u8.length; i += 0x8000) b += String.fromCharCode(...u8.subarray(i, i + 0x8000));
          return btoa(b);
        };
        if (format === "mcad") {
          await ensureDocBlobs(d);
          const lost = missingBlobFiles(d);
          const p = projectJson(d, 1, [], await shapesFor(d)); // revize modelu v souboru (vlna 22, bod 12)
          const u8 = await packProject(new TextEncoder().encode(p.json));
          return { name: `${safeName(d.name)}.mcad`, mime: "application/json", bytes: u8.length, base64: toB64(u8), modelRev: p.modelRev, ...(lost.length ? { warning: lostImportsText(lost) } : {}) };
        }
        const meta = EXPORTS.find((e) => e.f === format);
        if (!meta) throw new Error(tr("Neznámý formát „{0}“ – step, stl, brep, obj, glb, 3mf, wrl, mcad.", format));
        // úloha exportu ve frontě (vlna 22, bod 22h): fáze, kontrola STEP zpětným načtením jako textové `export step`, zrušení
        // `cancelRun(id)`; stejné bajty (SHA-256) jako textový `export step` a CLI (modelBytes = stableStep)
        const name = `${safeName(d.name)}.${meta.ext}`;
        const h = exportRun(appRuns, { format: meta.f as ExportFormat3d, label: `${meta.label} · ${name}`, source: "api", target: null }, exportDepsRef.current());
        const r = await h.done;
        const rolled = rollOpenPoint(r.doc); // posuvník stromu vrácen (kolo 18): ⚠ i pro window.mcad.exportFile
        const warning = [rolled ? `⚠ ${rolled}` : "", r.check && !r.check.ok ? r.check.line : ""].filter(Boolean).join(" · ");
        return { name, mime: meta.mime, bytes: r.data?.byteLength ?? 0, base64: r.data ? toB64(r.data) : "", modelRev: r.modelRev, ...(r.check ? { check: { ok: r.check.ok, text: r.check.line.replace(/^[✓⚠✗ℹ]\s*/, "") } } : {}), ...(warning ? { warning } : {}), job: appRuns.snapshot(h.entry) };
      },
    }, () => apiHostRef.current);
    // každé volání nejdřív zapíše rozepsané změny (22e, 22f); výstupy počkají na dokončený stav (12) – run-host.ts guardApi
    window.mncad = window.mcad = guardApi(api, { flush: (why) => flushPending(why), wait: (what, title) => waitOutputsRef.current(what, false, title) });
    // testovací háček e2e (vlna 22 kolo 7, bod 20 – cad/screen-probe.ts): kde kliknout myší na plochu / hranu / vrchol komponenty
    // (WebGL i softwarový náhled, ověřeno týmž výběrem jako klik); výběr ani dokument nemění – kliká test skutečnou myší
    (window as unknown as { mcadTest?: unknown }).mcadTest = {
      screenOf: (comp: string | null, kind: "face" | "edge" | "vertex", index: number) => {
        const d = histRef.current.present;
        const id = comp == null ? undefined : (d.components?.find((c) => c.id === comp || c.name === comp)?.id ?? comp);
        return vp.current?.screenOf?.({ ...(id !== undefined ? { compId: id } : {}), kind, index }) ?? null;
      },
      // světový bod → kde kliknout (WebGL) – např. vrchol průhledné reference porovnání (QA3-U44)
      screenOfPoint: (p: Vec3) => vp.current?.screenOfPoint?.(p) ?? null,
    };
    return () => {
      window.removeEventListener(VAULT_EVENT, onVault);
      window.removeEventListener("hashchange", onHash);
      delete window.mcad;
      delete window.mncad;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- jednorázově při startu (restoreHandoff čte jen sessionStorage)
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    const t = setTimeout(() => {
      try {
        // ochrana dokumentace: bez zapnutého šifrovaného úložiště se do prohlížeče nic nezapisuje
        if (persistMode() !== "encrypted" || !isUnlocked()) return;
        const t0 = performance.now();
        const json = JSON.stringify(pruneUnderlays(doc)); // bez podkladů smazaných skic
        const jsonMs = performance.now() - t0;
        // dokument drží jen odkazy mnblob: – data importů se uloží zvlášť, každý soubor jen poprvé (vault-blobs.ts)
        void persistDocBlobs(doc).then((r) => {
          perfMark("ui.autosave", jsonMs + r.ms, { kb: Math.round(json.length / 1024), written: r.written, mb: +(r.bytes / 1048576).toFixed(2) });
          const fresh = r.failed.filter((n) => !blobWarned.current.has(n));
          fresh.forEach((n) => blobWarned.current.add(n));
          if (fresh.length) flash(tr("Data souboru {0} se do úložiště prohlížeče nevešla – po obnovení stránky ho otevřete znovu (nebo uložte projekt .mcad).", fresh.join(", ")));
        });
        void vaultSet(STORE, json);
        const strip: DocTab[] = docTabs.length ? docTabs : fallbackTabs();
        void vaultSet(TABS_KEY, JSON.stringify({ active: tabId, tabs: strip.map(({ id, kind, title, docId: did, srcTabId }) => ({ id, kind, title: id === tabId ? doc.name : title, docId: id === docEntryId(strip, tabId) ? docId.current : did, srcTabId })) }));
        if (docHasContent(doc)) {
          void storeRecentDoc(docId.current, json);
          const entry = { id: docId.current, name: doc.name, kind: docTabKind(doc), at: Date.now(), features: doc.kind === "assembly" ? (doc.components?.length ?? 0) : doc.kind === "draft" ? (doc.draft?.entities.length ?? 0) : doc.features.length };
          const limit = recentLimitOf(loadSettings().recentLimit);
          void pushRecent(entry, limit); // náhled doplní efekt níže, až se model postaví a vykreslí
        }
      } catch (bug0) {
        noteBug(bug0, "cad-app.t");
        /* příliš velké / soukromý režim */
      }
    }, 600);
    return () => clearTimeout(t);
  }, [doc]);
  // UI26-09: náhled do nedávných souborů až z hotového modelu (dřív se fotilo prázdné okno 0,6 s po otevření), nejvýš 1× za 10 s
  useEffect(() => {
    if (!loaded.current || busy || core !== "ready" || !docHasContent(doc)) return;
    let t: ReturnType<typeof setTimeout>;
    let tries = 0;
    t = setTimeout(
      function take() {
        // díl: v okně musí být výsledek právě tohoto dokumentu (sestava a 2D výkres se kreslí bez něj)
        const shown = resultFor.current;
        if (docTabKind(doc) === "part" && (shown?.key !== docId.current || shown.geo !== geoKey(doc))) return;
        if (persistMode() !== "encrypted" || !isUnlocked()) return;
        const snap = vp.current?.snapshot(true);
        // bez grafické karty se kvůli náhledu nekreslí znovu; vezme se klidový obraz, až bude hotový
        if (!snap) return void (tries++ < 20 && (t = setTimeout(take, 3000)));
        lastThumb.current = Date.now();
        const entry = { id: docId.current, name: doc.name, kind: docTabKind(doc), at: Date.now(), features: doc.kind === "assembly" ? (doc.components?.length ?? 0) : doc.kind === "draft" ? (doc.draft?.entities.length ?? 0) : doc.features.length };
        void thumbnail(snap).then((thumb) => pushRecent({ ...entry, thumb }, recentLimitOf(loadSettings().recentLimit))).catch((bug0) => quiet(bug0, "cad-app.CadApp.3", undefined));
      },
      Math.max(1500, 10_000 - (Date.now() - lastThumb.current)),
    );
    return () => clearTimeout(t);
  }, [doc, busy, core, result]);

  // ---------- přestavba modelu ----------
  const active = doc.features.find((f) => f.id === activeId) ?? null;
  const bar = usePhoneBar(narrow, low, !!active, `${activeId}|${sketchId}`);
  // vlna 26 KLIK: na telefonu kryl otevřený Správce historie půlku plochy – po otevření skici nebo prvku ze stromu se zavře
  useEffect(() => {
    if ((sketchId || activeId) && window.matchMedia("(max-width: 1023px)").matches) setPanels(false);
  }, [sketchId, activeId]);
  const activeIndex = active ? doc.features.indexOf(active) : -1;
  const bodyBefore = useBodyBefore(doc, active, !!refPick, result); // TV27: umístění a sloučení těles se vybírá na stavu před prvkem
  const rollback = bodyBefore || !!active && (PICK_TYPES.has(active.type) || (active.type === "ext" && !!getExt(active.ext)?.rollback));
  usePickSigs(doc, activeId, liveWith); // otisky vybraných hran/ploch upravovaného prvku (přežijí přečíslování po změně historie)
  const buildDocView = useMemo<CadDoc>(() => {
    if (sketchId) {
      const i = doc.features.findIndex((f) => f.id === sketchId);
      return { ...doc, features: doc.features.slice(0, i) };
    }
    if (rollback) return { ...doc, features: doc.features.slice(0, activeIndex) };
    return doc;
  }, [doc, sketchId, rollback, activeIndex]);

  const inflight = useRef(false);
  const queued = useRef<CadDoc | null>(null);
  /** záznam čekající stavby (compute-runs.ts – „čeká“, pak „počítá“) */
  const queuedRun = useRef<ComputeRun | null>(null);
  /** pro který dokument (klíč záložky + otisk geometrie) je zobrazený výsledek stavby `result` */
  const resultFor = useRef<{ key: string; geo: string; res?: BuildResult } | null>(null);
  /** klíč geometrie naposledy úspěšně postaveného dokumentu – podle něj se po zrušení výpočtu pozná, že čeká jen poslední změna */
  const builtKey = useRef<string | null>(null);
  /** model není přepočítaný (výpočet zrušen a nebylo co vrátit) – stavový řádek nabídne nový výpočet */
  const [stale, setStale] = useState(false);
  /** otevírá se soubor: úspěch / chyba se ohlásí až po výpočtu (import-watch.ts) */
  const pendingImport = useRef<PendingImport | null>(null);
  const settleImportRef = useRef<(d: CadDoc | null, res: BuildResult | null, e: unknown) => void>(() => undefined);
  settleImportRef.current = (d, res, e) => {
    const p = pendingImport.current;
    if (!p || p.docId !== docId.current || (d && (p.featureId ? !d.features.some((f) => f.id === p.featureId) : d.name !== p.name))) return;
    if (p.kind === "asm" && !e) return;
    pendingImport.current = null;
    if (e && !isCancelled(e)) reportGuiAction({ action: "import", format: p.name, phase: "nacteni" });
    if (e) return isCancelled(e) ? flash(p.kind === "asm" ? tr("Otevírání souboru {0} zrušeno – načtené díly zůstaly, zbytek načtete tlačítkem „Načíst zbývající“ nad stromem sestavy.", p.name) : tr("Otevírání souboru {0} zrušeno.", p.name)) : setNotice({ title: tr("Soubor {0} se nepodařilo otevřít", p.name), body: (e as Error).message });
    const out = partImportOutcome(res!, p);
    if (!out.ok) reportGuiAction({ action: "import", format: p.name, phase: "vysledek" });
    if (!out.ok) return setNotice({ title: out.title, body: out.body });
    flash(out.text);
    vp.current?.setView("iso");
    if (p.pmi) {
      setMbdOpen(true);
      void runAgentRef.current("tolerance soubor převzít").then((t) => {
        const l = t.split("\n").map((x) => x.trim());
        const skipped = l.filter((x) => x.startsWith("⚠")).length;
        const bad = l.find((x) => x.startsWith("✗"));
        if (bad) return (reportGuiError("model.mbd"), flash(bad.slice(1).trim()));
        setMbdTags(["part", "holes", "seats"]); // údaje ze souboru rovnou vidět na modelu
        flash([l.find((x) => /^[✓→]/.test(x)) ?? "", skipped ? tr("Nepřevzato: {0} – důvody jsou v konzoli agenta.", skipped) : ""].filter(Boolean).join(" · "));
      });
    }
  };
  // pád jádra (nedostatek paměti WASM…): jádro běží znovu, model se nepřepočítává sám (mohl by spadnout znovu)
  useEffect(
    () =>
      cad.onRestart((t) => {
        setNotice({ title: tr("Jádro CAD bylo spuštěno znovu"), body: t });
        setStale(true);
      }),
    [],
  );
  /** MT28-17: přesná kontrola až v klidu po stavbě – do té doby je těleso „zběžně platné“; další stavba čekající kontrolu zruší */
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const settleLater = (d: CadDoc, res: BuildResult, owner: string) => {
    if (d.kind === "assembly" || !res.metrics?.valid || res.metrics.approx || res.metrics.validCheck || res.metrics.faces > EXACT_AUTO_FACES) return;
    settleTimer.current = setTimeout(async () => {
      const sure = await cad.finalCheck(d, loadSettings().meshQuality).catch((bug0) => quiet(bug0, "cad-app.finalCheck", null));
      if (!sure || owner !== docId.current || resultFor.current?.res !== res) return; // mezitím jiný model
      const next: BuildResult = { ...res, status: sure.status, metrics: { ...res.metrics!, valid: sure.valid, validCheck: "exact" } };
      resultFor.current = { ...resultFor.current, res: next };
      setResult((x) => (x === res ? next : x));
      setFullStatus((x) => (x?.status === res.status ? { ...x, status: next.status } : x));
      if (!sure.valid) guiBuildDone(d, next, owner);
    }, 1200);
  };
  const settleLaterRef = useRef(settleLater);
  settleLaterRef.current = settleLater;
  useEffect(() => () => clearTimeout(settleTimer.current), []);
  const runBuild = useCallback(async (d: CadDoc) => {
    clearTimeout(settleTimer.current);
    if (inflight.current) {
      // čekající stavba: viditelný výpočet „čeká“ (compute-runs.ts); dřívější čekající je nahrazen novějším stavem
      queuedRun.current?.end("superseded");
      queuedRun.current = computeBegin("build", docId.current, d, { queued: true });
      queued.current = d;
      return;
    }
    inflight.current = true;
    setBusy(true);
    const owner = docId.current; // vlna 22, bod 12: výsledek patří dokumentu, pro který se počítal
    // výpočet s id a revizí vstupu (bod 12): čekal-li tento stav ve frontě, převezme jeho záznam
    const pend = queuedRun.current;
    queuedRun.current = null;
    const run = pend ?? computeBegin("build", owner, d);
    if (pend) pend.start();
    buildWatch().begin(run.id); // vlna 25 A06: průběh, revize a záznam pádu stavby
    try {
      const pre = (await exampleBuild(d)) ?? (await partShape(d, cad.asmKnow)); // vlna 27: díl z ukázky (vlna 28: i těžký díl ze souboru) má hotovou síť – ukáže se hned, přesné těleso počítá jádro
      if (pre && owner === docId.current && !queued.current) {
        resultFor.current = { key: owner, geo: "" };
        setResult(pre);
      }
      const res = await cad.build(d, loadSettings().meshQuality, { later: true }); // kvalita sítě z Nastavení → Vzhled (SETV-010)
      // pozdní odpověď: mezitím jiná záložka, nebo čeká novější stav téhož dokumentu → výsledek „nahrazen“, nezobrazí se
      // (roviny skic z něj se nepromítnou do jiného dokumentu – efekt [result])
      if (owner === docId.current && !queued.current) {
        resultFor.current = { key: owner, geo: geoKey(d), res };
        setResult(res);
        guiBuildDone(d, res, owner); // vlna 25 kolo 2: ✗/⚠ z klikání v GUI do automatického hlášení
        if (resultFor.current.geo === geoKey(docRef.current)) setFullStatus({ key: owner, geo: resultFor.current.geo, status: res.status }); // stavba celého dokumentu (ne pohledu „po prvek“)
        settleLaterRef.current(d, res, owner);
        run.end("done");
      } else run.end("superseded");
      setStale(false);
      builtKey.current = geoKey(d);
      settleImportRef.current(d, res, null);
    } catch (e) {
      settleImportRef.current(d, null, e);
      guiBuildFailed(e);
      run.end(isCancelled(e) ? "cancelled" : "error", (e as Error)?.message);
      if (isCancelled(e)) {
        (queuedRun.current as ComputeRun | null)?.end("cancelled"); // čekající stav se po Zrušit nepostaví
        queuedRun.current = null;
        queued.current = null;
        // Zrušit = vrátit dokument do stavu před výpočtem: čeká-li na výpočet jen poslední změna, vrátí se zpět (Ctrl+Y ji obnoví);
        // jinak (otevřený soubor, návrat v historii) zůstane dokument tak, jak je, a model se přepočítá až na pokyn.
        const h = histRef.current;
        // naposledy úspěšně postavený stav v historii Zpět (úprava pole může zapsat víc kroků – hledá se několik kroků zpět)
        let at = -1;
        // (stavěný dokument se porovnává obsahem – potvrzení pole klávesou Enter zapíše stejný stav podruhé jako nový objekt)
        if (builtKey.current !== null && (h.present === d || geoKey(h.present) === geoKey(d))) for (let j = h.past.length - 1; j >= Math.max(0, h.past.length - 8) && at < 0; j--) if (geoKey(h.past[j]) === builtKey.current) at = j;
        if (at >= 0) {
          setHist({ past: h.past.slice(0, at), present: h.past[at], future: [...h.past.slice(at + 1), h.present, ...h.future] });
          flash(tr("Výpočet zrušen – poslední změna je vrácena (Ctrl+Y ji obnoví)."));
        } else {
          setStale(true);
          flash(tr("Výpočet zrušen – model není přepočítaný. Upravte nebo potlačte náročný prvek, nebo spusťte výpočet znovu kliknutím na stav jádra."));
        }
      } else flash((e as Error).message);
    } finally {
      buildWatch().end(run.id);
      inflight.current = false;
      setBusy(false);
      if (queued.current) {
        const q = queued.current;
        queued.current = null;
        runBuild(q);
      }
    }
  }, []);
  /** stav prvků pro strom: při úpravě se stavbou po prvek doplněný z platné celé stavby téže geometrie (feature-levels.ts treeStatus) */
  const treeSt = useMemo(() => {
    if (!(rollback || sketchId)) return result?.status;
    return treeStatus(result?.status, fullStatus && fullStatus.key === docId.current ? fullStatus : null, geoKey(doc), true);
  }, [result, fullStatus, doc, rollback, sketchId]);
  // U7/U8 (vlna 24, K11): okénko stavu formuláře bere stav prvku jako strom – při náhledu „po prvek“ (výběr hran) z platné
  // celé stavby; když stav upravovaného prvku znám není, formulář netvrdí „Prvek je v pořádku“
  const formResult = useMemo(() => (result && treeSt && treeSt.length !== result.status.length ? { ...result, status: treeSt } : result), [result, treeSt]);
  const formUnknown = !!active && rollback && !!result && !treeSt?.some((x) => x.id === active.id);
  /** poslední celá stavba upravovaného prvku (i když se od ní formulář změnil) – chyba se neschová za „v pořádku“ */
  const formLast = formUnknown && fullStatus && fullStatus.key === docId.current ? fullStatus.status.find((x) => x.id === active!.id) : undefined;
  restoreKernelRef.current = () => {
    if (buildDocView.kind !== "assembly") void runBuild(buildDocView);
  };
  /** stavba čeká na spuštění (odložení 120 ms po změně) – uložit / export čekají i na ni (vlna 22, bod 12) */
  const buildPending = useRef(false);
  const buildBusy = () => inflight.current || !!queued.current || buildPending.current;
  /** počká na dokončení stavby modelu (nejdéle 10 min; chip čekání ji jde zrušit) */
  const buildIdle = async () => {
    for (let i = 0; i < 12_000 && buildBusy(); i++) await new Promise((r) => setTimeout(r, 50));
  };
  const buildIdleRef = useRef(buildIdle);
  buildIdleRef.current = buildIdle;
  /**
   * Uložit / export / sdílet z dokončeného stavu (vlna 22, bod 12): nejdřív bariéra rozepsaných změn, pak počkat na frontu
   * běhů a stavbu (chip „Čekám na dokončení výpočtu…“ se Zrušit – run-chip.tsx). false = čekání zrušeno, akce se neprovede.
   */
  const waitOutputs = async (what: string, data = false, title?: string): Promise<boolean> => {
    flushPending(what);
    const ok = await outputGate.wait(what, () => appRuns.busy() || buildBusy(), async () => {
      await appRuns.idle();
      await buildIdle();
    }, title);
    // vlna 26 (A1, A5): uložení a sdílení (`data`) potřebují i data dílů, která se dotahují na pozadí nebo zůstala v souboru;
    // export 3D si je bere jádro samo po dílech
    if (ok && data && blobsPending(docBlobRefs(histRef.current.present))) {
      flash(tr("Dotahuji data dílů ze souboru – {0} proběhne hned potom.", what));
      try {
        await ensureDocBlobs(histRef.current.present);
      } catch (e) {
        reportGuiError("export.part-data", e);
        setNotice({ title: tr("Dokument {0} se nepodařilo uložit ani sdílet", histRef.current.present.name), body: (e as Error).message });
        return false;
      }
    }
    return ok;
  };
  const waitOutputsRef = useRef(waitOutputs);
  waitOutputsRef.current = waitOutputs;
  /** tlačítko Zrušit u běžícího výpočtu: ukončí jádro; co se stane s dokumentem, řeší ten, kdo výpočet spustil */
  const cancelCompute = useCallback(() => {
    const wasBuild = inflight.current;
    // vlna 26 (A9): Zrušit u otevírání sestavy ukončí i pomocná jádra a čtení z mezipaměti
    const wasOpen = cancelOpen();
    if (!cad.cancel() && !wasOpen) return;
    // výpočet spuštěný jinde než stavbou modelu (export, výkres, kolize): jádro přišlo o těleso → připravit ho znovu
    if (!wasBuild) setTimeout(() => restoreKernelRef.current(), 200);
  }, []);
  cancelRef.current = cancelCompute;
  const isAsm = doc.kind === "assembly";
  systemDoc.current = isAsm ? doc : buildDocView;
  useEffect(() => {
    if (core !== "ready") return;
    if (buildDocView.kind === "assembly") {
      setResult(null);
      return;
    }
    buildPending.current = true;
    const t = setTimeout(() => {
      buildPending.current = false;
      runBuild(buildDocView);
    }, 120);
    return () => {
      clearTimeout(t);
      buildPending.current = false;
    };
  }, [buildDocView, core, runBuild, prefs.meshQuality]); // změna kvality sítě v Nastavení = nová síť

  const resolved = useMemo(() => resolveDoc(doc), [doc]);
  // asociativní roviny skic a pomocných rovin: po stavbě promítnout vyřešené roviny do dokumentu (bez záznamu do historie)
  useEffect(() => {
    const planes = result?.resolved?.planes;
    const dts = result?.resolved?.datums;
    const sks = result?.resolved?.sketches; // NA28-01: skici navázané na hrany modelu
    if (!planes && !dts && !sks) return;
    // jen výsledek stavby TOHOTO dokumentu (vlna 22, bod 12 – stráž pozdní odpovědi; id prvků jiného dokumentu se mohou shodovat)
    if (resultFor.current && resultFor.current.key !== docId.current) return;
    const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
    let changed = false;
    const features = doc.features.map((f) => {
      if (f.type === "sketch" && planes?.[f.id]) {
        const np = planes[f.id];
        const op = f.plane;
        const eq = np.kind === "base" && op.kind === "base" ? np.name === op.name && Math.abs(np.offset - op.offset) < 1e-6 : np.kind === "custom" && op.kind === "custom" ? same(np.origin, op.origin) && same(np.normal, op.normal) && same(np.xDir, op.xDir) : false;
        if (!eq) {
          changed = true;
          return { ...f, plane: np };
        }
      }
      if (f.type === "sketch" && sks?.[f.id] && f.id !== sketchId) {
        changed = true;
        return { ...f, ...sks[f.id] };
      }
      if (f.type === "datum" && dts?.[f.id]) {
        const d = dts[f.id];
        if (!same(f.origin, d.origin) || !same(f.normal, d.normal) || !same(f.xDir, d.xDir)) {
          changed = true;
          return { ...f, origin: d.origin, normal: d.normal, xDir: d.xDir };
        }
      }
      return f;
    });
    if (changed) live({ ...doc, features });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  // ---------- sestava: sítě dílů (mezipaměť podle obsahu) ----------
  const leaves = useMemo(() => (isAsm ? flattenLeaves(doc) : []), [isAsm, doc]);
  // vlna 27 (VS27-03): co 3D okno ukazuje – skryté normálie / jen vybraná podsestava; dokument se nemění
  const light = useLightView();
  const lightDoc = docId.current;
  const viewLeaves = useMemo(() => lightLeaves(leaves, light, lightDoc), [leaves, light, lightDoc]);
  const lightHidden = useMemo(() => (viewLeaves === leaves ? 0 : viewLeaves.reduce((n, l, i) => n + Number(l.hidden && !leaves[i].hidden), 0)), [viewLeaves, leaves]);
  const bigAsm = isAsm && leaves.length >= 100;
  // velká sestava: kusovník, starší kopie a počty se dopočítají v druhém překreslení, ať se obraz ukáže hned (VE28-13)
  const lateDoc = useDeferredValue(doc);
  const calmDoc = bigAsm ? lateDoc : doc;
  const lateLeaves = useDeferredValue(leaves);
  const calmLeaves = bigAsm ? lateLeaves : leaves;
  const stdCount = useMemo(() => (bigAsm || light.std ? calmLeaves.filter((l) => !l.hidden && isStdLeaf(l)).length : 0), [bigAsm, light.std, calmLeaves]);
  // Sestava › Pružina mezi díly: výběr dosedacích ploch a tabulka (components/cad/springs/spring-between.tsx)
  const springPick = useSpringBetween({ doc, isAsm, leaves, faceInfo: (k, i) => cad.mateFace(k, i), faceRows: async (id) => (await (await import("@/cad/asm-agent")).compFaces(histRef.current.present, id, asmEnvRef.current())).rows, run: (t) => runAgentRef.current(t), flash: (t) => flash(t) });
  // U12: značka svaru ISO 2553 v sestavě – klik na hranu spoje a druhou komponentu → `sestava svar …` (asm-weld-dialog.tsx)
  const asmWeld = useAsmWeld({ doc, isAsm, run: (t) => runAgentRef.current(t).then(String), flash: (t) => flash(t) });
  // ztracená reference vazby (vlna 22, bod 20): nový výběr plochy klikem v modelu nebo ze seznamu ploch (mate-repick.tsx)
  const repick = useMateRepick({ doc, leaves, faceInfo: (k, i) => cad.mateFace(k, i), faceRows: async (id) => (await (await import("@/cad/asm-agent")).compFaces(histRef.current.present, id, asmEnvRef.current())).rows, entRows: async (leaf, ent) => (await import("@/cad/asm-agent")).compEnts(histRef.current.present, leaf, ent, asmEnvRef.current()), entInfo: (k, i, e) => cad.mateEnt(k, i, e), geo: mateGeo.current, apply: (d) => { commit(d); void resolveMates(d); }, run: (t) => runAgentRef.current(t), flash: (t) => flash(t) });
  // vlna 26 (kap. 5): „Změřit výkon“ v Nastavení → Zobrazení pracuje s otevřenou sestavou
  useEffect(() => {
    setPerfHost({ view: () => vp.current, run: (t) => runAgentRef.current(t), asm: () => (isAsm && leaves.length ? { parts: new Set(leaves.map((l) => l.key)).size, instances: leaves.length } : null) });
    return () => setPerfHost(null);
  }, [isAsm, leaves]);
  /** hotové tvary dílů sestavy do ukládaného souboru (VE28-08) – jen co už je postavené */
  const shapesFor = useCallback(async (d: CadDoc) => (d.kind === "assembly" ? packShapes(flattenLeaves(d).map((l) => l.key), (k) => asmCache.current.get(k)) : d.kind === "draft" || resultFor.current?.key !== docId.current || resultFor.current.geo !== geoKey(d) ? undefined : packOnePart(d, resultFor.current.res, undefined, cad.partExact)), []);
  const compKeys = useMemo(() => new Map(leaves.map((l) => [l.id, l.key])), [leaves]);
  useEffect(() => {
    if (core !== "ready" || !isAsm) return;
    // vlna 26 (B2 / B3): viditelné a velké díly první, jen dokud se sítě vejdou do paměti; skryté díly ji při nedostatku pustí
    const cache = asmCache.current;
    const m = asmMem.current;
    if (m.doc !== docId.current) asmMem.current = Object.assign(m, { doc: docId.current, tight: false, extra: 0 });
    const need = loadPlan(viewLeaves, (k) => isLoaded(cache.get(k)), m.tight);
    if (!need.size) return setAsmHeld(0);
    const room = () => viewBudget(m.extra) - [...new Set(leaves.map((l) => l.key))].reduce((s, k) => s + meshBytes(cache.get(k)), 0);
    if (m.tight) releaseHidden(viewLeaves, cache);
    const free = room();
    if (free <= 0) return setAsmHeld(need.size);
    setAsmLoading((n) => n + 1);
    // po dávkách: obraz se objeví po první dávce a přibývá (velké sestavy STEP)
    // kolo 17f: překreslení sestavy nejvýš ~3× za sekundu (dávky dílů z více jader by jinak překreslovaly celé okno pořád)
    // u obří sestavy (tisíce komponent) trvá jedno překreslení i stovky ms – interval se pak prodlouží na 5× jeho dobu,
    // aby hlavní vlákno při načítání většinu času zůstalo volné (strom, posun, zrušení)
    let tmr: ReturnType<typeof setTimeout> | null = null;
    let first = true;
    let gap = 300;
    const maxGap = leaves.length > 1500 ? 5000 : 1500; // střední sestava přibývá průběžně i na pomalé kartě
    const bump = () => {
      tmr = null;
      const t0 = performance.now();
      setAsmVer((v) => v + 1);
      // doba překreslení včetně vykreslení snímku (efekt 3D okna běží až po překreslení Reactu)
      requestAnimationFrame(() => setTimeout(() => void (gap = Math.min(maxGap, Math.max(300, (performance.now() - t0) * 5))), 0));
    };
    loadAsmParts(need, (res) => {
      for (const r of res) asmCache.current.set(r.key, r.result);
      if (first) {
        first = false;
        bump();
      } else tmr ??= setTimeout(bump, gap);
    }, warmGeo, free)
      .then((held) => {
        if (held) asmMem.current.tight = true;
        setAsmHeld(held);
      })
      .catch((e) => {
        flash((e as Error).message);
        reportGuiError("open.asm-parts", e);
        settleImportRef.current(null, null, e);
      })
      .finally(() => {
        if (tmr) {
          clearTimeout(tmr);
          bump();
        }
        setAsmLoading((n) => n - 1);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `viewLeaves` se mění s `leaves`
  }, [viewLeaves, core, isAsm, asmReload]);
  // otevřená sestava: všechny díly načtené → ohlásit výsledek (úspěch / díly, které se nenačetly)
  useEffect(() => {
    const p = pendingImport.current;
    if (!p || p.kind !== "asm" || p.docId !== docId.current || !isAsm || !leaves.length) return;
    if (!asmHeld && !leaves.every((l) => asmCache.current.has(l.key))) return;
    pendingImport.current = null;
    const out = asmImportOutcome(leaves.map((l) => asmCache.current.get(l.key)), p, asmHeld);
    if (out.ok) flash(out.text);
    else setNotice({ title: out.title, body: out.body });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asmVer, leaves, asmHeld]);

  // pohybová studie: zobrazená poloha kroku (bez zápisu do dokumentu)
  // krok pohybové studie: polohy a délky pružin (síť volné pružiny protažená po ose – bez stavby v jádře v každém kroku)
  const motionLeaves = useMemo(() => (isAsm && motionShow.pose ? flattenLeaves(poseDoc(doc, motionShow.pose, motionShow.springs), { springMesh: true }) : null), [isAsm, doc, motionShow.pose, motionShow.springs]);
  // ---------- platnost výsledků analýz (vlna 22, bod 1; cad/engine/result-key.ts) ----------
  // Výsledek smí být vidět jen pro dokument + revizi geometrie + konfiguraci + polohu mechanismu, pro které vznikl.
  void resVer; // zápis výsledku v enginu → překreslení (hodnoty se čtou z ws.asm níže)
  const docKeyNow = docId.current;
  /** sestava v právě zobrazené poloze: dokument, při zobrazeném kroku pohybové studie dokument v poloze kroku */
  const shownAsm = useMemo(() => (isAsm ? (motionShow.pose ? poseDoc(doc, motionShow.pose, motionShow.springs) : doc) : null), [isAsm, doc, motionShow.pose, motionShow.springs]);
  const shownAsmRef = useRef(shownAsm);
  shownAsmRef.current = shownAsm;
  const clashEntry = isAsm ? engineRef.current!.ws.asm.clash.get(docKeyNow) : undefined;
  /** otisk sestavy, jak je v dokumentu (velká sestava ho má v paměti – w28rychlost/asm-memo.ts) */
  const docAsmSig = useMemo(() => (isAsm ? clashSig(doc) : ""), [isAsm, doc]);
  const shownSig = useMemo(() => (shownAsm && clashEntry ? (shownAsm === doc ? docAsmSig : clashSig(shownAsm)) : ""), [shownAsm, clashEntry, doc, docAsmSig]);
  const clashState: ClashState = isAsm ? clashStateOf(clashEntry, shownSig) : "unchecked";
  const clashValid = clashState === "ok" || clashState === "clash";
  /** stav vazeb aktivní sestavy – jen platný pro její nynější stav; jinak prázdný (šedé „nepřepočteno“, nikdy cizí / dřívější zelená) */
  const hasMates = isAsm && !!doc.mates?.length;
  const mateSigNow = useMemo(() => (hasMates ? mateSigOf(doc, docAsmSig) : ""), [hasMates, doc, docAsmSig]);
  const mateRec = hasMates ? engineRef.current!.ws.asm.mateStatus.get(docKeyNow) : undefined;
  /** zastaralé výstupy pro panel „Zastaralé výstupy“ (vlna 22, bod 20): uložené analýzy (A1 `staleResults`) a kopie dílů (D1) */
  // výsledky a díly čte z pracovního prostoru (měnitelný ref) – přepočet spouští změna uloženého výsledku kolizí / vazeb
  // (`clashEntry`, `mateRec`), čítač výsledků `resVer` a verze sestavy `asmVer`, proto jsou v závislostech i v těle
  // + verze úložiště pohybových studií (kolo 7): výsledek studie vstupuje do seznamu sondou motion-cache.ts – po `pohyb spustit`
  //   (panel, konzole) se doc nemění, panel by jinak dál ukazoval „pohybová studie neplatí“
  const motionVer = useSyncExternalStore(subscribeMotionStore, motionStoreVersion, motionStoreVersion);
  const staleNow = useMemo(() => {
    void [clashEntry, mateRec, resVer, motionVer];
    return doc.kind === "draft" ? [] : staleResults(engineRef.current!.ws, docKeyNow, doc);
  }, [doc, docKeyNow, clashEntry, mateRec, resVer, motionVer]);
  const asmCnt = useMemo(() => asmOccurrences(doc), [doc]);
  // dokud díly přibývají, `asmVer` se mění s každou dávkou, starší kopie ale ne – prohlédnou se jednou, ne po každé dávce
  const copiesVer = asmLoading ? -1 : asmVer;
  const olderCopies = useMemo(() => {
    void copiesVer;
    return isAsm && engineRef.current ? staleIn(calmDoc, engineRef.current.ws) : [];
  }, [isAsm, calmDoc, copiesVer]);
  const copiesNow = useMemo(() => {
    return olderCopies.map((c) => ({ name: c.comp.alias ?? c.comp.name, why: staleCopyText(c, true) }));
  }, [olderCopies]);
  /**
   * pro výkres sestavy (DrawingExtras): starší kopie, jejíž díl v záložce výkres má – R22 ji nepočítá jako „bez výkresu“;
   * texty zastaralých kopií – otevřený bod stavu výstupu (window.mcad.exportDrawing jako textová cesta)
   */
  const asmStaleNow = useMemo(() => {
    void copiesVer;
    if (!isAsm) return { partDrawings: [] as string[], staleCopies: [] as string[] };
    const partOf: PartLookup = (n, w) => engineRef.current?.ws.findPart(n, w) ?? null; // otisk kopie – stejnojmenné díly (sa)
    return { partDrawings: [...staleHints(calmDoc, partOf)].filter(([, h]) => h.drawing).map(([k]) => k), staleCopies: olderCopies.map((c) => staleCopyText(c)) };
  }, [isAsm, calmDoc, copiesVer, olderCopies]);
  const mateState: ResultState = mateRec ? resultState(mateRec, { doc: docKeyNow, sig: mateSigNow }) : "unchecked";
  const mateStatus = mateState === "ok" && mateRec ? mateRec : NO_MATES;
  /** otisk toho, co je teď v 3D okně k měření / mapě / dělicí rovině: díl = naposledy postavená geometrie, sestava = listy a polohy */
  const anyViewResult = !!measureRes || !!cmpView || !!strengthView || !!heatView || !!tunnelView || !!coupleView || !!channelView || !!aeroView || !!printView || !!partingZ || !!inspect || !!surfSt.overlay;
  const viewSigNow = useMemo(() => (anyViewResult ? (isAsm ? docAsmSig : geoKey(buildDocView)) : ""), [anyViewResult, isAsm, docAsmSig, buildDocView]);
  const viewNow = { doc: docKeyNow, sig: viewSigNow };
  const buildDocViewRef = useRef(buildDocView);
  buildDocViewRef.current = buildDocView;
  /** identita výsledku spočítaného TEĎ nad tím, co má jádro (díl: naposledy postavená geometrie) – razítko pro pozdější ověření */
  const viewId = (kind: ResultKind) => {
    const d = histRef.current.present;
    return resultId(kind, docId.current, d, { sig: d.kind === "assembly" ? clashSig(d) : (builtKey.current ?? ""), at: new Date().toLocaleTimeString(cadLocale()) });
  };
  const measureOk = !!measureRes && resultState(measureRes, viewNow) === "ok";
  const inspectOk = !!inspect && resultState(inspect, viewNow) === "ok";
  /** mapa porovnání s referencí / průhledná tělesa: jen pro dokument a geometrii, pro které vznikly (kritik M3) */
  const cmpShown = [cmpView, heatView, strengthView, tunnelView, coupleView, channelView, aeroView, printView].find((v) => v && resultState(v, viewNow) === "ok") ?? null;
  const probeTip = (p: Vec3 | null, x: number, y: number) => {
    const el = probeEl.current;
    if (!el) return;
    const text = p ? cmpShown?.probe?.(p) : null;
    el.hidden = !text;
    if (!text) return;
    el.textContent = text;
    el.style.left = `${Math.min(x + 14, window.innerWidth - el.offsetWidth - 6)}px`;
    el.style.top = `${Math.max(6, y - 34)}px`;
  };
  const partingShown = partingZ && resultState(partingZ, viewNow) === "ok" ? partingZ : null;
  /** klíč dokumentu, jehož porovnání je právě v 3D okně (poznámka pro textový stav) – zahozené porovnání ruší poznámku TOHOTO dokumentu */
  const cmpNoteKey = useRef<string | null>(null);
  const showCmpView = useCallback((v: CompareView | null, src?: { key: string; doc: CadDoc }) => {
    const ws = engineRef.current?.ws;
    if (v) {
      const d = src?.doc ?? buildDocViewRef.current;
      const key = src?.key ?? docId.current;
      setCmpView(stampResult(v, resultId("compare", key, d, { sig: geoKey(d) })));
      if (ws) noteResult(ws, resultId("compare", key, d, { at: new Date().toLocaleTimeString(cadLocale()) })); // textový stav: pozdější změna = „NEPLATÍ“
      cmpNoteKey.current = key;
    } else {
      setCmpView(null);
      // zavření dialogu po přepnutí záložky: poznámka patří dokumentu, pro který porovnání vzniklo – ne nově zobrazenému
      if (ws && cmpNoteKey.current) dropResults(ws, cmpNoteKey.current, "compare");
      cmpNoteKey.current = null;
    }
  }, []);
  // panel Vlastnosti: po změně modelu / polohy se údaje téhož výběru načtou znovu (staré se mezitím neukazují)
  const runInspectRef = useRef<(it: SelItem) => void>(() => undefined);
  useEffect(() => {
    if (!inspect || inspectOk || resultIdOf(inspect)?.doc !== docKeyNow) return;
    if (!isAsm && builtKey.current !== viewSigNow) return; // díl: počkat na stavbu nové geometrie
    runInspectRef.current(inspect.item);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewSigNow, result, docKeyNow]);
  const keepPartingZ = (pz: { z: number; perimeter: number } | null) => setPartingZ(pz ? stampResult(pz, viewId("overlay")) : null);
  // překryv analýzy ploch (návaznost, hřebeny, CV) patří stavu, ve kterém se objevil – po změně modelu / záložky se nekreslí
  const overlayFor = useRef<{ o: SurfOverlay | null; key: string }>({ o: null, key: "" });
  if (overlayFor.current.o !== surfSt.overlay) overlayFor.current = { o: surfSt.overlay, key: `${docKeyNow}|${viewSigNow}` };
  const surfOverlayShown = surfSt.overlay && overlayFor.current.key === `${docKeyNow}|${viewSigNow}` ? surfSt.overlay : null;

  const lastViews = useRef<AsmView[]>([]);
  const nextViews = useMemo<AsmView[]>(() => {
    if (!isAsm) return [];
    const comps = (motionLeaves ? lightLeaves(motionLeaves, light, lightDoc) : viewLeaves).filter((l) => !l.hidden);
    const centers = new Map<string, Vec3>();
    const tops = new Map((doc.components ?? []).map((c) => [c.id, c]));
    for (const l of explode ? comps : []) {
      const r = asmCache.current.get(l.key);
      const b = r?.metrics?.bbox;
      if (b) centers.set(l.id, transformPoint(matrixToPlacement(l.matrix), [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2, (b[0][2] + b[1][2]) / 2]));
    }
    const all = [...centers.values()];
    const mid: Vec3 = all.length ? ([0, 1, 2].map((k) => all.reduce((s, v) => s + v[k], 0) / all.length) as Vec3) : [0, 0, 0];
    // zvýraznění kolidujících dílů jen pro PLATNÝ záznam aktivního dokumentu (jiná záložka / změněná sestava = nic)
    // jen závady (skutečné / nevyhodnotitelné) a jen jejich LISTY – šroub v závitu ani celá podsestava nesvítí (vlna 22, bod 5)
    const clashIds = clashValid && clashEntry ? faultLeafIds(entryClashes(clashEntry, doc)) : new Set<string>();
    // procesní vrstva (vlna 22, bod 4): obrobek ve stavu kroku (po střihu / otisku) a oddělený odpad – jen zobrazení, dokument beze změny
    const pv = motionShow.proc ? processView(motionShow.proc.res, doc, motionShow.proc.k, motionShow.pose) : null;
    const out: AsmView[] = [];
    for (const l of comps) {
      const r = asmCache.current.get(l.key);
      const pm = l.id === l.topId ? pv?.replace.get(l.topId) : undefined;
      // pružina v kroku studie má vlastní síť drátu – díl ve volné délce nemusí být v jádře postavený
      const mesh = pm?.mesh ?? l.coil?.mesh ?? r?.mesh;
      if (!mesh) continue;
      const off = explode && centers.has(l.id) ? explodeOffset(mid, centers.get(l.id)!, explode, "Z") : [0, 0, 0];
      const m = [...l.matrix];
      m[12] += off[0];
      m[13] += off[1];
      m[14] += off[2];
      const top = tops.get(l.topId);
      const paint = asmTolPaint(doc, l.comp.source.kind === "part" ? l.comp.source.doc : null) ?? componentPaint(l.comp, r?.bodies);
      out.push({
        id: l.id,
        topId: l.topId,
        key: pm?.key ?? l.coil?.key ?? l.key, // pružina v kroku studie: síť drátu v aktuální délce (cad/spring-coil-mesh.ts); obrobek po operaci
        mesh,
        vertices: l.coil || pm ? undefined : r?.vertices,
        matrix: m,
        color: paint.color ?? top?.color ?? "#b9c2cc",
        ...(paint.faces ? { faceColors: paint.faces } : {}),
        selected: l.topId === asmSel || l.topId === mate?.compId || !!motorHl?.comps.includes(l.topId),
        clash: clashIds.has(l.id),
        solid: !!l.coil || r?.metrics?.solids !== 0, // vlna 22: plochy bez objemu = v řezu bez čela
      });
    }
    // oddělený odpad procesní operace (s nástrojem / padá / zůstane – cad/motion-process.ts scrapOffset)
    for (const sc of pv?.scrap ?? []) out.push({ id: sc.id, topId: sc.topId, key: sc.key, mesh: sc.mesh, matrix: sc.matrix, color: "#9c5b3c", solid: true });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAsm, viewLeaves, motionLeaves, light, lightDoc, asmVer, explode, asmSel, mate, clashEntry, clashValid, doc.clashRules, doc.clashTol, doc.mbd, motorHl, motionShow.proc, procMeshVer]);
  /** beze změny obrazu totéž pole – 3D okno se nepřestavuje (vlna 27, w27velke/same-views.ts) */
  const asmViews = useMemo(() => (lastViews.current = !motionShow.proc && sameViews(lastViews.current, nextViews) ? lastViews.current : nextViews), [nextViews, motionShow.proc]);

  /** sestava ukazuje barvy tolerancí místo barev dílů (BD28-13) */
  const asmTol = useMemo(() => isAsm && asmTolOn(doc), [isAsm, doc]);
  const lightPick = useMemo(() => {
    const c = asmSel && (doc.components?.length ?? 0) > 1 ? doc.components!.find((x) => x.id === asmSel) : undefined;
    return c ? { id: c.id, name: c.alias ?? c.name } : null;
  }, [asmSel, doc.components]);
  /** Zobrazení → Odlehčit (vlna 27): tytéž volby jako karta při sekání */
  const lightEntries = (): RMenuEntry[] => {
    const here = light.doc === docKeyNow;
    return [
      { id: "lv-motion", icon: "asmLight", label: tr("Při otáčení jen velké díly"), active: light.motion, hint: tr("U velké sestavy, když nestíhá grafika. Po zastavení jsou vidět zase všechny díly, obraz zůstává ostrý."), onClick: () => setLightView({ motion: !light.motion }) },
      { id: "lv-std", icon: "hideComp", label: tr("Skrýt normálie"), active: here && light.std, disabled: !stdCount && !(here && light.std), why: tr("V sestavě nejsou vidět žádné normálie."), hint: tr("Jen na obrazovce. V sestavě, kusovníku i exportu normálie zůstávají."), onClick: () => setLightView(here ? { std: !light.std } : { doc: docKeyNow, std: true, focus: null }) },
      { id: "lv-focus", icon: "isolate", label: here && light.focus ? tr("Zase ukázat celou sestavu") : tr("Ukázat jen vybranou podsestavu"), active: here && !!light.focus, disabled: !lightPick && !(here && light.focus), why: tr("Nejdřív vyberte podsestavu nebo díl ve stromu."), onClick: () => setLightView(here && light.focus ? { focus: null } : { doc: docKeyNow, focus: lightPick!.id, ...(here ? {} : { std: false }) }) },
      { divider: true },
      { id: "lv-disk", label: tr("Uložit do zařízení pro rychlé otevření…"), icon: "asmCache", onClick: showCloudCard },
      { id: "lv-ask", icon: "asmLight", label: tr("Nabídnout pomoc, když se sestava seká"), active: light.ask, onClick: () => setLightView({ ask: !light.ask }) },
    ];
  };

  const asmPartInfo = useCallback(
    // jedna funkce materiálu a hmotnosti pro aplikaci, text i CLI (bom-model.ts – označení, třída v jazyce, normálie = třída pevnosti)
    (c: AsmComponent) => bomPartInfo(c, asmCache.current.get(sourceKey(c.source))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [asmVer],
  );
  // kolo 17f: kusovník velké sestavy stojí stovky ms – během postupného načítání dílů se nepřepočítává při každé dávce
  // (zůstane poslední, dopočítá se po načtení); hlavní vlákno tak při otevření nezamrzá
  const bomLive = asmLoading === 0;
  const bomPrev = useRef<ReturnType<typeof bomOf>>([]);
  const bom = useMemo(() => {
    if (!isAsm || calmDoc.kind !== "assembly") return (bomPrev.current = []);
    if (!bomLive && bomPrev.current.length) return bomPrev.current;
    return (bomPrev.current = bomOf(calmDoc, bomFlat, asmPartInfo));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAsm, calmDoc, asmPartInfo, bomFlat, bomLive]);

  const setComp = (id: string, patch: Partial<AsmComponent>) => commit({ ...doc, components: (doc.components ?? []).map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  const insertComponent = (c0: AsmComponent) => {
    const c = c0.group ? { ...c0, group: groupKey(c0.group) } : c0; // skupina se ukládá česky (asm-groups.ts), i když přijde přeložená
    const base = isAsm ? doc : emptyAssembly();
    commit({ ...base, components: [...(base.components ?? []), c] });
    setAsmSel(c.id);
    setInspect(null);
    setSelection([]); // MO28-93: dřív vybraná komponenta zůstala zvýrazněná a karta s vlastnostmi ukazovala ji, ne vložený díl
    setTab("asm");
    engineRef.current!.ws.asm.clash.delete(engineRef.current!.ws.docKey()); // nová komponenta: kontrola kolizí neplatí (panel: nezkontrolováno)
  };
  const insertPart = (d: CadDoc, group = "Normálie") => {
    const b = vp.current?.bounds();
    const own = groupKey(group) === groupKey("Díly"); // normálie z knihovny na počátek nepatří (MO28-102)
    const beside: Vec3 = b ? [Math.round(b.center[0] + b.radius * 1.2), 0, 0] : [0, 0, 0];
    insertComponent(partComponent(d, { position: b && (doc.components?.length ?? 0) > 0 ? (own ? insertPosition(beside) : beside) : [0, 0, 0] }, { group, number: d.props?.number, color: d.color ?? "#b9c2cc" }));
  };
  /** `parent` = sestava, do které se díl vrátí (Nový díl: sestava i s právě vloženým dílem – `doc` v uzávěru je ještě bez něj) */
  const editPartInContext = (c: AsmComponent, parent: CadDoc = doc) => {
    if (c.source.kind === "file") return void openDocInTab(fileComponentAsPart(c)!); // přesné těleso v nové záložce
    setAsmStack((st) => [...st, { asm: parent, key: sourceKey(c.source) }]);
    commit(c.source.kind === "asm" ? { ...c.source.doc, kind: "assembly" } : { ...c.source.doc, kind: "part" });
    setAsmSel(null);
    setTab("create");
    setTimeout(() => vp.current?.setView("iso"), 700);
  };
  /** díl nebo podsestava ve vlastní kartě, propojené se sestavou (R26-05): změny pak sestava nabídne převzít */
  const openOwnCard = (c: AsmComponent) => familyRef.current?.openPart(c.id);
  /**
   * „← Zpět do sestavy“: táž funkce jako text `sestava hotovo` (cad/asm-agent.ts `finishContextEdit`, vlna 22 bod 20) – změna dílu
   * do všech stejných komponent, reference vazeb ověřené podle geometrie (ztracená = vazba mimo řešení, komponenta stojí, seznam
   * vazeb ji ukáže červeně s opravou), vazby vyřešené; stav vazeb s razítkem vrácené sestavy. Hláška bez ✓ při ztrátě / konfliktu.
   */
  const backBusy = useRef(false);
  const backToAssembly = async () => {
    if (!parentAsm || backBusy.current) return;
    backBusy.current = true;
    const top = parentAsm;
    const d = doc;
    const key = docId.current;
    const rest = asmStack.slice(0, -1);
    try {
      const A = await import("@/cad/asm-agent");
      const r = await A.finishContextEdit(top, d, asmEnvRef.current(rest));
      // mezitím jiná záložka nebo další úprava dílu: nic nezapisovat (uživatel klikne znovu)
      if (docId.current !== key || histRef.current.present !== d) return void flash(tr("Díl se mezitím změnil – klikněte znovu na Zpět do sestavy."));
      commit(r.doc);
      setAsmStack(rest);
      setActiveId(null);
      setSketchId(null);
      setTab("asm");
      const ws = engineRef.current?.ws;
      if (ws && r.doc.mates?.length) stampMateStatus(ws, key, r.doc, r.status);
      const t = A.contextEditLines(r, d, top.asm.name);
      const lost = t.codes.filter((c) => c.code === "mate.lost").length;
      flash(lost ? tr("Díl vrácen do sestavy – POZOR: ztracené reference vazeb: {0}. Vazby jsou mimo řešení a komponenty se kvůli nim nehýbou – opravte je v seznamu vazeb (Vybrat plochu znovu / Smazat vazbu).", lost) : t.log[0].replace(/^[✓→]\s*/, ""));
    } catch (e) {
      flash(tr("Návrat do sestavy selhal: {0}", e instanceof Error ? e.message : String(e)));
      reportGuiError("model.asm-return", e);
    } finally {
      backBusy.current = false;
    }
  };
  const exportComp = async (c: AsmComponent) => {
    const i = (histRef.current.present.components ?? []).findIndex((x) => x.id === c.id);
    if (i < 0) return;
    flash(tr("Exportuji „{0}“ do STEP…", c.name));
    const out = String(await runAgentRef.current(`export step podsestava #${i + 1}`)).split("\n").map((l) => l.trim());
    flash(out.find((l) => /^[✗⚠]/.test(l)) ?? out.filter((l) => /^✓/.test(l)).pop() ?? out[out.length - 1]);
  };
  const compMenu = (c: AsmComponent): RMenuEntry[] => [
    // podsestava: úprava v kontextu, kopie v nové záložce, rozpuštění (stejně ve stromu i ve 3D okně); jinak díl
    ...(c.source.kind === "asm"
      ? ([
          { id: "osub", label: tr("Upravit podsestavu v kontextu"), icon: "subasmEdit", onClick: () => editPartInContext(c) },
          { id: "osubTab", label: tr("Otevřít ve vlastní kartě"), icon: "openTab", onClick: () => openOwnCard(c) },
          { id: "dis", label: tr("Rozpustit podsestavu"), icon: "subasmDissolve", onClick: () => { commit(dissolveSubassembly(doc, c.id)); setAsmSel(null); setSelection([]); } },
        ] as RMenuEntry[])
      : [{ id: "edit", label: tr("Upravit díl (v kontextu)"), icon: "partEdit" as const, disabled: c.source.kind !== "part", onClick: () => editPartInContext(c) }, ...(c.source.kind === "part" ? [{ id: "ownTab", label: tr("Otevřít ve vlastní kartě"), icon: "openTab" as const, hint: tr("výkres a soubory dílu; změny pak převezme i sestava"), onClick: () => openOwnCard(c) }] : [])]),
    ...(c.source.kind === "file" ? [{ id: "openPart", label: tr("Otevřít jako díl (přesné těleso k modelování)"), icon: "openTab" as const, onClick: () => openDocInTab(fileComponentAsPart(c)!) }] : []),
    ...lightMenu(c, flash),
    // vlna 26 (B5): jen tato komponenta do souboru – týž příkaz jako v konzoli, průběh a Zrušit v čipu běhu
    { id: "expStep", label: c.source.kind === "asm" ? tr("Exportovat podsestavu do STEP") : tr("Exportovat díl do STEP"), icon: "compStep", hint: tr("Jen tato komponenta jako samostatný soubor STEP s kontrolou zpětným načtením. Ostatní díly sestavy se nenačítají."), onClick: () => void exportComp(c) },
    { id: "hide", label: c.hidden ? tr("Zobrazit") : tr("Skrýt"), icon: c.hidden ? "showComp" : "hideComp", onClick: () => setComp(c.id, { hidden: !c.hidden }) },
    { id: "iso", label: tr("Izolovat (skrýt ostatní)"), icon: "isolate", onClick: () => commit({ ...doc, components: (doc.components ?? []).map((x) => ({ ...x, hidden: x.id !== c.id })) }) },
    { id: "all", label: tr("Zobrazit vše"), icon: "showAll", onClick: () => commit({ ...doc, components: (doc.components ?? []).map((x) => ({ ...x, hidden: false })) }) },
    { id: "dup", label: tr("Duplikovat (+ posun X)"), icon: "dupComp", onClick: () => insertComponent(componentCopy(structuredClone(c), { placement: { ...c.placement, position: [c.placement.position[0] + 50, c.placement.position[1], c.placement.position[2]] } })) },
    { id: "fix", label: c.fixed ? tr("Uvolnit") : tr("Ukotvit"), icon: "ground", onClick: () => (c.fixed ? commit(releaseComponent(doc, c.id)) : setComp(c.id, { fixed: true })) },
    { divider: true },
    { id: "mate", label: tr("Vazba Kontakt…"), icon: "mateEdit", tone: "ref", onClick: () => startMate(c.id, "mate") },
    c.source.kind === "asm"
      ? { id: "export", label: tr("Uložit podsestavu (.mcad)"), icon: "savePart", onClick: () => c.source.kind === "asm" && download(`${safeName(c.name)}.mcad`, JSON.stringify({ ...c.source.doc, name: c.name, kind: "assembly" }, null, 1), "application/json") }
      : { id: "export", label: tr("Uložit díl (.mcad)"), icon: "savePart", disabled: c.source.kind !== "part", onClick: () => c.source.kind === "part" && download(`${safeName(c.name)}.mcad`, JSON.stringify(c.source.doc, null, 1), "application/json") },
    { divider: true },
    { id: "del", label: tr("Odebrat ze sestavy"), icon: "trash", tone: "cut", kbd: "Del", onClick: () => { commit(removeComponents(doc, [c.id]).doc); setAsmSel(null); } },
  ];
  const startMate = (compId: string, mode: PendingMate["mode"]) => {
    const c = doc.components?.find((x) => x.id === compId);
    if (c?.fixed && mode !== "dir") return flash(tr("Komponenta je ukotvená – nejdřív ji uvolněte."));
    setAsmSel(compId);
    setBoltPick(null);
    setMate((m) => (m?.mode === mode && m.compId === compId ? null : { mode, compId }));
    setMeasure(false);
  };
  // ---------- trvalé vazby: geometrie ploch a řešič ----------
  const leavesFor = (d: CadDoc) => () => (isAsm && d === doc ? leaves : flattenLeaves(d));
  /** geometrie plochy v souřadnicích komponenty nejvyšší úrovně (nezávislá na jejím umístění); platí pro jeden výpočet */
  const geoProvider = (d: CadDoc) => leafGeoProvider(d, leavesFor(d), mateGeo.current);
  /** doplní chybějící geometrii ploch, hran, vrcholů a sítí vaček (a indexy válcových ploch u normálií) – async přes worker */
  const ensureMateGeo = (d: CadDoc): Promise<Mate[]> => {
    const leafOf = leafFinder(leavesFor(d));
    // i dosedací plochy pružin (pomocné „vazby“ se odříznou) – délka pružin po přepočtu (cad/asm-spring.ts)
    return ensureMateRefs([...(d.mates ?? []), ...springSeatMates(d)], (ref) => leafOf(ref)?.key ?? null, mateGeo.current, { face: (k, i) => cad.mateFace(k, i), ent: (k, i, e) => cad.mateEnt(k, i, e), cylFace: (k, r) => cad.cylFace(k, r) }).then((m) => m.slice(0, d.mates?.length ?? 0));
  };
  /** stráže pozdních odpovědí (engine/run-queue.ts SeqGuard): přepočet vazeb, kontrola kolizí */
  const mateGuard = useRef(new SeqGuard());
  const clashGuard = useRef(new SeqGuard());
  /**
   * `o.equilibrium` (výchozí ano = úprava): díly volné v mezi do rovnováhy pružin / preferovaných stran mezí; po načtení dokumentu
   * (efekt níže) ne – dokument se při otevření nehýbe. Konflikt vazeb: kompromis se nezapíše (vlna 22, bod 8; cad/mates-static.ts –
   * týž řešič jako text `solveAsm`).
   */
  const resolveMates = async (d: CadDoc, anchorId?: string | null, o: { equilibrium?: boolean; edit?: { id: string; before: Placement } } = {}) => {
    const springs = d.kind === "assembly" && springComps(d).length > 0; // pružiny: délka i bez vazeb a bez pohnutí řešičem
    if (d.kind !== "assembly" || (!d.mates?.length && !springs)) return;
    const key = docId.current; // výsledek patří dokumentu, pro který se počítá – do jiné záložky se nezapíše ani nezobrazí
    const ticket = mateGuard.current.begin(); // vlna 22, bod 12: řešení staršího stavu nepřepíše novější (vzor seq)
    return tracked("mates", key, d, (run) => resolveMatesRun(d, key, ticket, run, anchorId, o, springs));
  };
  const resolveMatesRun = async (d: CadDoc, key: string, ticket: SeqTicket, run: ComputeRun, anchorId: string | null | undefined, o: { equilibrium?: boolean; edit?: { id: string; before: Placement } }, springs: boolean) => {
    const mates = await ensureMateGeo(d);
    if (!ticket.current()) return run.end("superseded"); // nahrazeno novějším přepočtem vazeb
    let withMates = { ...d, mates };
    // QA3-B100: změna jedné souřadnice komponenty se Šroubem řídí jeho stupeň volnosti (natočení ↔ posuv podle stoupání)
    const edited = o.edit ? withMates.components?.find((c) => c.id === o.edit!.id) : undefined;
    const driven = edited && o.edit ? screwDriveEdit(withMates, geoProvider(withMates), edited.id, o.edit.before, edited.placement) : null;
    if (driven && edited) withMates = { ...withMates, components: (withMates.components ?? []).map((c) => (c.id === edited.id ? { ...c, placement: driven } : c)) };
    const r = solveStatic(withMates, geoProvider(withMates), anchorId, { equilibrium: o.equilibrium ?? true });
    if (r.conflict) flash(tr("Vazby nelze splnit spolu – polohy komponent zůstaly beze změny: {0}", conflictText(r.conflict)));
    // po načtení: rozpor uložené délky pružin s plochami se ohlásí (ne tiše – vlna 22, bod 7); oprava níže (withSprings)
    if (o.equilibrium === false && springs) {
      const drift = springDrift(withMates, geoProvider(withMates));
      if (drift.length) flash(tr("délka pružin srovnána podle dosedacích ploch: {0}", springDriftList(drift)));
    }
    if (r.mates) mates.splice(0, mates.length, ...r.mates); // pokročilé vazby: výchozí stav stupňů volnosti se uloží do dokumentu
    const matesChanged = JSON.stringify(mates) !== JSON.stringify(d.mates ?? []);
    const byId = new Map(r.components.map((c) => [c.id, c.placement]));
    /** řešení promítnuté do dokumentu `cur`: polohy pohnutých komponent, doplněné vazby, délky pružin (beze změny tentýž dokument) */
    const apply = (cur: CadDoc): CadDoc => {
      if (cur.kind !== "assembly") return cur;
      const next = r.moved.length || matesChanged || driven ? { ...cur, mates: matesChanged ? mates : cur.mates, components: (cur.components ?? []).map((c) => (r.moved.includes(c.id) && byId.has(c.id) ? { ...c, placement: byId.get(c.id)! } : driven && c.id === edited!.id ? { ...c, placement: driven } : c)) } : cur;
      return springs ? withSprings(next, geoProvider(withMates)) : next;
    };
    // stav vazeb pod klíčem dokumentu s razítkem sestavy, kterou popisuje (= dokument po promítnutí řešení): seznam vazeb
    // i textový stav ho ukážou jen pro tento stav sestavy – po kroku zpět / v jiné záložce neplatí (cad/engine/result-key.ts)
    const ws = engineRef.current?.ws;
    if (ws && !engineBusy.current && d.mates?.length) stampMateStatus(ws, key, apply(d), r.status);
    if (!r.moved.length && !matesChanged && !springs && !driven) return;
    if (docId.current !== key) return run.end("superseded"); // mezitím jiná záložka: řešení jiného dokumentu se do zobrazeného nezapíše
    // aplikovat na aktuální dokument (uživatel mohl mezitím pokračovat) – funkčně nad nejnovějším stavem: `docRef` se obnoví až při
    // vykreslení, takže hned po commit() mimo obsluhu události (výběr plochy přes worker) by vrátil dokument ještě bez nové vazby a ta by se ztratila
    liveWith(apply);
    // KT28-07: vazba nebo přesun změnily délku pružiny – o kolik, jaká je teď síla a co ji drží
    if (o.equilibrium !== false && springs && !r.conflict) void import("@/cad/w28pohyb/move-report").then((m) => m.flashSprings(o.edit ? { ...d, components: (d.components ?? []).map((c) => (c.id === o.edit!.id ? { ...c, placement: o.edit!.before } : c)) } : d, apply(d), geoProvider, r.eqMoved, flash));
  };
  /**
   * Stav vazeb pro sestavu, jak je (krok zpět, poloha přepsaná v panelu…): řešení se do dokumentu NEZAPISUJE. Nepohnul-li by
   * řešič ničím, stav platí pro dokument; jinak patří polohám po přepočtu a seznam vazeb zůstane „nepřepočteno“ (žádná zelená).
   */
  const checkMates = async (d: CadDoc) => {
    if (d.kind !== "assembly" || !d.mates?.length) return;
    const key = docId.current;
    const mates = await ensureMateGeo(d);
    const withMates = { ...d, mates };
    const r = solveMates(withMates, geoProvider(withMates));
    const ws = engineRef.current?.ws;
    if (!ws || engineBusy.current || docId.current !== key || histRef.current.present !== d) return;
    if (resultState(ws.asm.mateStatus.get(key), { doc: key, sig: mateSig(d) }) === "ok") return; // mezitím platný stav z přepočtu
    const byId = new Map(r.components.map((c) => [c.id, c.placement]));
    stampMateStatus(ws, key, r.moved.length ? { ...d, components: (d.components ?? []).map((c) => (byId.has(c.id) ? { ...c, placement: byId.get(c.id)! } : c)) } : d, r.status);
  };
  /** vazba: leafId = list (díl), face = index plochy v dílu */
  const onMateFace = async (leafId: string, face: number) => {
    if (!mate || face < 0) return;
    const leaf = leaves.find((l) => l.id === leafId);
    if (!leaf) return;
    let info: MateFaceInfo | null = null;
    try {
      info = await cad.mateFace(leaf.key, face);
    } catch {
      info = null;
    }
    if (!info) return (reportGuiError("model.mate-face"), flash(tr("Plochu se nepodařilo načíst.")));
    if (mate.mode === "dir") {
      // směr pole komponenty z plochy v modelu: normála roviny / osa válce ve světových souřadnicích – převezme si ho panel komponenty
      if (info.kind === "other") return flash(tr("Směr lze převzít jen z rovinné nebo válcové plochy."));
      const lp = matrixToPlacement(leaf.matrix);
      setMate({ ...mate, dir: apply3(rotMatrix(lp.rotation), info.normal), ...(info.kind === "cylinder" ? { dirAt: transformPoint(lp, info.origin).map((v) => Math.round(v * 1e6) / 1e6) as Vec3 } : {}) });
      return;
    }
    if (isKinMode(mate.mode)) {
      // pokročilé vazby: plocha doplní další krok průvodce, vyhoví-li druhu a komponentě kroku
      const r = kinPickFromModel(mate, leaf.topId, { compId: leaf.topId, leaf: leaf.id !== leaf.topId ? leaf.id : undefined, face }, info);
      if (r.error) return flash(r.error);
      mateGeo.current.set(`${leaf.key}:${face}`, info);
      setMate(r.next!);
      return;
    }
    const needCyl = mate.mode === "concentric";
    if (needCyl && info.kind !== "cylinder") return flash(tr("Souosost potřebuje válcovou nebo kuželovou plochu (díra, čep, šroub)."));
    if (!needCyl && info.kind !== "plane") return flash(tr("Tato vazba potřebuje rovinnou plochu."));
    mateGeo.current.set(`${leaf.key}:${face}`, info);
    const ref: MateRef = { compId: leaf.topId, leaf: leaf.id !== leaf.topId ? leaf.id : undefined, face };
    if (!mate.a) {
      if (leaf.topId !== mate.compId) return flash(tr("Nejdřív klikněte na plochu vybrané (pohyblivé) komponenty."));
      setMate({ ...mate, a: ref });
      flash(tr("Teď klikněte na plochu cílové komponenty."));
      return;
    }
    if (leaf.topId === mate.compId) return flash(tr("Teď klikněte na plochu jiné komponenty."));
    if (mate.mode === "distance" || mate.mode === "angle") {
      // hodnota se potvrzuje až po výběru obou ploch: předvyplní se aktuálně naměřená (s ní komponenty zůstanou, kde jsou)
      setMate({ ...mate, b: ref, ...measureMateIn(doc, geoProvider(doc), mate.mode, mate.a, ref) });
      return;
    }
    finishMate({ ...mate, b: ref });
  };
  /** QA3-U114: hrana / vrchol listu kliknutím v modelu → další krok pokročilé vazby */
  const onMateEnt = async (leafId: string, index: number, ent: "edge" | "vertex") => {
    if (!mate || index < 0 || !isKinMode(mate.mode)) return;
    const leaf = leaves.find((l) => l.id === leafId);
    if (!leaf) return;
    const info = await cad.mateEnt(leaf.key, index, ent).catch((bug0) => quiet(bug0, "cad-app.info", null));
    if (!info) return (reportGuiError("model.mate-edge"), flash(ent === "edge" ? tr("Hranu se nepodařilo načíst.") : tr("Vrchol se nepodařilo načíst.")));
    const r = kinPickFromModel(mate, leaf.topId, { compId: leaf.topId, leaf: leaf.id !== leaf.topId ? leaf.id : undefined, face: index, ent }, info);
    if (r.error) return flash(r.error);
    mateGeo.current.set(entKey(leaf.key, { face: index, ent }), info);
    setMate(r.next!);
  };
  /** uloží rozpracovanou vazbu (obě plochy vybrané; u Vzdálenosti / Úhlu po potvrzení hodnoty v panelu) a přepočítá sestavu */
  const finishMate = (p: PendingMate) => {
    const m = mateFromPending(p, uid());
    if (!m) return;
    const next = { ...doc, mates: [...(doc.mates ?? []), m] };
    commit(next);
    setMate(null);
    flash(tr("Vazba uložena – přepočítá se při každém pohybu komponent."));
    void resolveMates(next);
  };
  // stav vazeb aktivní sestavy chybí (nová záložka, po načtení dílů) → přepočítat jako dřív; neplatí pro nynější stav
  // (krok zpět, změna mimo řešič) → jen zjistit stav bez zásahu do dokumentu. Každý stav sestavy se zkouší jednou.
  const mateTried = useRef("");
  useEffect(() => {
    if (!hasMates || engineBusy.current) return;
    const missing = Object.values(mateStatus).some((x) => x === "missing");
    if (mateState === "ok" && !missing) return;
    const k = `${docKeyNow}|${asmVer}|${mateSigNow}`;
    if (mateTried.current === k) return;
    mateTried.current = k;
    if (mateState === "stale") void checkMates(doc);
    else void resolveMates(doc, null, { equilibrium: false }); // po načtení: jen vazby, žádná rovnováha (dokument se nehýbe)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asmVer, hasMates, mateSigNow, mateState, docKeyNow, resVer]);
  // pružiny po načtení / přepnutí záložky (vlna 22, bod 7) – i v sestavě BEZ vazeb: délka se odvodí z dosedacích ploch; rozpor
  // s uloženou délkou se srovná jedním krokem historie a řekne jednou, stejnou větou jako text (ℹ spring.stale)
  const springTried = useRef("");
  useEffect(() => {
    if (!isAsm || engineBusy.current || !springComps(doc).length) return;
    const k = `${docKeyNow}|${asmVer}|${JSON.stringify((doc.components ?? []).map((c) => [c.id, c.placement, c.spring ?? null]))}`;
    if (springTried.current === k) return;
    springTried.current = k;
    const d = doc;
    void ensureMateGeo(d).then(() => {
      if (docId.current !== docKeyNow || histRef.current.present !== d) return;
      const drift = springDrift(d, geoProvider(d));
      if (!drift.length) return;
      commitWith((cur) => (cur === d ? withSprings(cur, geoProvider(cur)) : cur));
      flash(tr("délka pružin srovnána podle dosedacích ploch: {0}", springDriftList(drift)));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAsm, doc, asmVer, docKeyNow]);
  // ---------- pole, zrcadlení, šroubový spoj ----------
  const norm3 = (v: Vec3): Vec3 => {
    const l = Math.hypot(...v) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const addBoltAt = async (leafId: string, face: number, point?: Vec3) => {
    if (!boltPick) return;
    const leaf = leaves.find((l) => l.id === leafId);
    if (!leaf) return;
    let info: MateFaceInfo | null = null;
    try {
      info = await cad.mateFace(leaf.key, face);
    } catch {
      info = null;
    }
    if (!info || info.kind !== "cylinder" || info.cone || info.turned || !info.extent || !info.radius) return flash(tr("Klikněte na válcovou plochu díry."));
    mateGeo.current.set(`${leaf.key}:${face}`, info);
    const wp = matrixToPlacement(leaf.matrix);
    const d0 = doc;
    const opts = boltPick;
    // Q-U08 (vlna 24): stupňovitá díra – šroub podle průvrtu (ne podle kliknutého zahloubení), hlava v zahloubení, kontrola hlavy;
    // návrh (velikost, délka, zahloubení, problémy) se ukáže a vloží až po potvrzení
    const { leafHoleCyls } = await import("@/cad/asm-agent");
    const cyls = await leafHoleCyls(d0, leaf.key, asmEnvRef.current()).catch((bug0) => quiet(bug0, "cad-app.cyls", []));
    const plan = holePlan({ face, radius: info.radius, origin: info.origin, normal: info.normal, extent: info.extent }, cyls, point ? toLocal(poseOf(wp), point) : null, opts);
    const head = transformPoint(wp, plan.head);
    const bottom = transformPoint(wp, plan.bottom);
    const out = norm3([head[0] - bottom[0], head[1] - bottom[1], head[2] - bottom[2]]);
    const stack = plan.stack;
    const fmt1 = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");
    const proposal = [
      tr("Návrh: šroub ISO 4762 {0}×{1}{2}{3}", stack.size, stack.length, stack.washer ? tr(" s podložkou") : "", stack.nut ? tr(" a maticí") : ""),
      tr("průvrt Ø{0}, sevřená délka {1} mm", fmt1(plan.bore.radius * 2), fmt1(plan.bore.extent[1] - plan.bore.extent[0])),
      ...(plan.cbore ? [tr("hlava v zahloubení Ø{0} hloubky {1} mm (bez podložky)", fmt1(plan.cbore.d), fmt1(plan.cbore.depth))] : []),
      ...plan.issues.map((x) => `⚠ ${x}`),
    ].join("\n");
    if (!(await askConfirm(tr("Vložit šroub do díry?"), { body: proposal, ok: tr("Vložit") }))) return void flash(tr("Šroub nevložen."));
    if (histRef.current.present !== d0) return void flash(tr("Sestava se mezitím změnila – klikněte na díru znovu."));
    const rotUp = eulerXYZ(rotationBetween([0, 0, 1], out));
    const rotDown = eulerXYZ(rotationBetween([0, 0, 1], [-out[0], -out[1], -out[2]]));
    const at = (p: Vec3, k: number): Vec3 => [p[0] + out[0] * k, p[1] + out[1] * k, p[2] + out[2] * k];
    const holeRef: MateRef = { compId: leaf.topId, leaf: leaf.id !== leaf.topId ? leaf.id : undefined, face };
    const comps: AsmComponent[] = [];
    const mates: Mate[] = [];
    const d = Number(stack.size.replace(/\D/g, "")) || 8;
    if (stack.washer) comps.push(partComponent(stack.washer, { position: head, rotation: rotUp }, { group: "Normálie", number: stack.washer.props?.number, color: "#9aa7b5" }));
    const screw = partComponent(stack.screw, { position: at(head, stack.washerH), rotation: rotUp }, { group: "Normálie", number: stack.screw.props?.number, color: "#3a3f45" });
    comps.push(screw);
    mates.push({ id: uid(), type: "concentric", name: `Souosost ${stack.size}`, a: { compId: screw.id, face: -1, radius: d / 2 }, b: holeRef });
    if (stack.nut) {
      if (stack.washer) comps.push(partComponent(stack.washer, { position: bottom, rotation: rotDown }, { group: "Normálie", number: stack.washer.props?.number, color: "#9aa7b5" }));
      const nut = partComponent(stack.nut, { position: at(bottom, -stack.washerH), rotation: rotDown }, { group: "Normálie", number: stack.nut.props?.number, color: "#3a3f45" });
      comps.push(nut);
      mates.push({ id: uid(), type: "concentric", name: `Souosost matice ${stack.size}`, a: { compId: nut.id, face: -1, radius: (d * 0.85) / 2 }, b: holeRef });
    }
    const next = { ...d0, components: [...(d0.components ?? []), ...comps], mates: [...(d0.mates ?? []), ...mates] };
    commit(next);
    setBoltPick(null);
    setAsmSel(screw.id);
    flash(tr("Vložen šroub {0}×{1}{2}{3} – vazba Souosost.", stack.size, stack.length, stack.washer ? tr(" s podložkou") : "", stack.nut ? tr(" a maticí") : ""));
  };
  const patternSelected = (p: Parameters<typeof patternComponent>[2], patternId?: string) => {
    if (!asmSel) return;
    try {
      const next = patternId ? editPattern(doc, patternId, p) : patternComponent(doc, asmSel, p);
      commit(next);
      if (!next.components?.some((c) => c.id === asmSel)) setAsmSel(null); // zmenšení pole odebralo vybraný kus
      if (patternId && next.mates?.length) void resolveMates(next);
      flash(tr("Pole: {0} komponent.", p.count));
    } catch (e) {
      flash((e as Error).message);
      reportGuiError("model.asm-pattern", e);
    }
  };
  const mirrorSelected = (plane: "XY" | "XZ" | "YZ", offset: number, mode: MirrorMode = "position") => {
    if (!asmSel) return;
    try {
      commit(mirrorComponent(doc, asmSel, plane, offset, mode));
      flash(mode === "geometry" ? tr("Vytvořen zrcadlový díl (přesný zrcadlový obraz komponenty).") : tr("Komponenta zrcadlena (poloha a natočení; geometrie dílu se nezrcadlí)."));
    } catch (e) {
      flash((e as Error).message);
      reportGuiError("model.asm-mirror", e);
    }
  };
  // Q-U07: náhled zrcadlení – rozsah kopie (z obálky dílu) a duch kopie v modelu, ještě před potvrzením
  const mirrorGhostQ = useRef<{ plane: "XY" | "XZ" | "YZ"; offset: number; mode: MirrorMode } | null>(null);
  const [mirrorGhostOn, setMirrorGhostOn] = useState<{ plane: "XY" | "XZ" | "YZ"; offset: number; mode: MirrorMode } | null>(null);
  const onMirrorGhost = useCallback((q: { plane: "XY" | "XZ" | "YZ"; offset: number; mode: MirrorMode } | null) => {
    mirrorGhostQ.current = q;
    setMirrorGhostOn(q);
  }, []);
  const mirrorPreview = (plane: "XY" | "XZ" | "YZ", offset: number, mode: MirrorMode): string | null => {
    const c = asmSel ? doc.components?.find((x) => x.id === asmSel) : undefined;
    if (!c) return null;
    let bb: [Vec3, Vec3] | null = null;
    // obálka v souřadnicích komponenty ze všech jejích listů (podsestava = víc dílů)
    const inv = placementMatrix(invertPlacement(c.placement));
    for (const l of leaves) {
      if (l.topId !== c.id) continue;
      const m = asmCache.current.get(l.key)?.metrics?.bbox;
      if (!m) return null;
      const rel = matrixToPlacement(mul4(inv, l.matrix));
      for (const x of [m[0][0], m[1][0]]) for (const y of [m[0][1], m[1][1]]) for (const z of [m[0][2], m[1][2]]) {
        const w = transformPoint(rel, [x, y, z]);
        bb = bb ? [[Math.min(bb[0][0], w[0]), Math.min(bb[0][1], w[1]), Math.min(bb[0][2], w[2])], [Math.max(bb[1][0], w[0]), Math.max(bb[1][1], w[1]), Math.max(bb[1][2], w[2])]] : [[...w] as Vec3, [...w] as Vec3];
      }
    }
    return bb ? boxRangeText(mirrorPreviewBox(bb, c.placement, plane, offset, mode)) : null;
  };
  const tvaryGhosts = useTvaryGhosts();
  const vpPane = useRef<HTMLElement>(null);
  const getVp = useCallback(() => vp.current, []);
  const getPane = useCallback(() => vpPane.current, []);
  const mirrorGhosts = useMemo((): Ghost[] | null => {
    const q = mirrorGhostOn;
    const c = q && asmSel ? doc.components?.find((x) => x.id === asmSel) : undefined;
    if (!q || !c) return null;
    const k = q.plane === "YZ" ? 0 : q.plane === "XZ" ? 1 : 2;
    const copyM = mul4(placementMatrix(mirroredPlacement(c.placement, q.plane, q.offset)), placementMatrix(invertPlacement(c.placement)));
    const out: Ghost[] = [];
    for (const l of leaves) {
      if (l.topId !== c.id) continue;
      const mesh = asmCache.current.get(l.key)?.mesh;
      if (!mesh) continue;
      const m = q.mode === "geometry" ? l.matrix : mul4(copyM, l.matrix);
      const pl = matrixToPlacement(m);
      const v = new Float32Array(mesh.vertices.length);
      for (let i = 0; i < v.length; i += 3) {
        const w = transformPoint(pl, [mesh.vertices[i], mesh.vertices[i + 1], mesh.vertices[i + 2]]);
        if (q.mode === "geometry") w[k] = 2 * q.offset - w[k];
        v[i] = w[0];
        v[i + 1] = w[1];
        v[i + 2] = w[2];
      }
      // zrcadlení obrací orientaci trojúhelníků – prohodit pořadí vrcholů, ať duch není naruby
      const t = q.mode === "geometry" ? Uint32Array.from(mesh.triangles, (_, i) => mesh.triangles[i - (i % 3) + (2 - (i % 3))]) : mesh.triangles;
      out.push({ key: `mirror:${l.id}`, vertices: v, triangles: t, color: "#2563eb", opacity: 0.35 });
    }
    return out.length ? out : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mirrorGhostOn, asmSel, doc.components, leaves, asmVer]);
  // pozice (balónky) pro výkres sestavy: světové obalové kvádry komponent podle řádků kusovníku
  // počítají se, až když je výkres chce (VE28-02): u 30 000 výskytů je to 0,1 s při každé změně sestavy
  const balloonItems = useMemo(() => {
    let done: BalloonItem[] | undefined;
    return () => (isAsm ? (done ??= balloonItemsOf(doc, bom, leaves, (k) => asmCache.current.get(k)?.metrics?.bbox)) : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAsm, bom, leaves, asmVer, doc.components]);
  /** V26-11: kusovník a pozice na úrovni, kterou si list zvolil (díly / podsestavy) – druhá úroveň se počítá, až když ji list chce */
  const bomAt = useMemo(() => {
    if (!hasSubs(doc)) return undefined;
    const memo = new Map<BomLevel, LevelSet>();
    return (l: BomLevel): LevelSet => {
      let s = memo.get(l);
      if (!s) {
        const b = (l === "parts") === bomFlat ? bom : bomOf(doc, l === "parts", asmPartInfo);
        memo.set(l, (s = { bom: b.map(bomItemOf), balloons: balloonItemsOf(doc, b, leaves, (k) => asmCache.current.get(k)?.metrics?.bbox) }));
      }
      return s;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.components, bom, bomFlat, leaves, asmVer, asmPartInfo]);
  // ---------- výběr entit, inspektor, měření ----------
  const srcOf = (it: SelItem): ShapeSrc => {
    const cid = it.kind !== "feature" ? it.compId : undefined;
    if (isAsm && cid) {
      const l = leaves.find((x) => x.id === cid);
      if (l) return { kind: "comp", key: l.key, matrix: l.matrix };
    }
    return { kind: "part" };
  };
  const refOf = (it: SelItem): EntRef => (it.kind === "edge" && it.at && it.point ? { kind: "point", point: it.point } : it.kind === "face" || it.kind === "edge" || it.kind === "vertex" ? { kind: it.kind, index: it.index } : { kind: "body" });
  const densityOf = (it: SelItem) => {
    const cid = it.kind !== "feature" ? it.compId : undefined;
    const l = cid ? leaves.find((x) => x.id === cid) : undefined;
    const src = l ? massSource(l.comp) : doc;
    // ruční hmotnost kusu známe jen k celému objemu dílu; u komponenty ji ukáže panel komponenty
    return !l && src.massEach && result?.metrics ? effectiveDensity(src, result.metrics.volume) : densityInfo(src).value;
  };
  const runInspect = async (it: SelItem, quiet = false) => {
    if (it.kind === "feature") return;
    const id = viewId("inspect"); // údaje platí pro tento dokument a stav modelu – po změně se panel Vlastnosti skryje
    if (it.kind === "component") {
      const top = doc.components?.find((c) => c.id === (it.topId ?? it.compId)) ?? doc.components?.find((c) => it.compId.startsWith(c.id));
      const leaf = leaves.find((l) => l.id === it.compId);
      const c = top;
      if (!c) return;
      const info = asmPartInfo(leaf?.comp ?? c);
      const subLeaves = leaves.filter((l) => l.topId === c.id);
      const kgs = subLeaves.map((l) => asmPartInfo(l.comp).massKg);
      const mass = kgs.reduce<number>((sum, m) => sum + (m ?? 0), 0);
      const massNone = kgs.filter((m) => m === undefined).length;
      setInspect(stampResult<{ item: SelItem; info: EntityInfo }>({
        item: it,
        info: {
          title: c.source.kind === "asm" ? tr("Podsestava · {0}", c.name) : tr("Komponenta · {0}", c.name),
          rows: [
            [tr("Číslo / norma"), c.number ?? "—"],
            [tr("Poloha"), c.placement.position.map((v) => fmtNum(v, 2)).join(" ; ")],
            [tr("Natočení"), c.placement.rotation.map((v) => fmtNum(v, 2) + "°").join(" ; ")],
            [tr("Materiál"), c.source.kind === "asm" ? "—" : (info.material ?? "—")],
            [tr("Hmotnost"), massNone === kgs.length ? tr("neznámá – zadejte hustotu nebo hmotnost kusu") : massNone ? tr("≥ {0} kg (neúplná: {1} dílů bez hmotnosti)", fmtNum(mass, 3), massNone) : `${fmtNum(mass, 3)} kg`],
            [tr("Dílů"), String(subLeaves.length)],
            [tr("Zdroj"), c.source.kind === "part" ? tr("parametrický díl") : c.source.kind === "asm" ? tr("podsestava") : tr("soubor {0}", c.source.fileName)],
          ],
        },
      }, id));
      return;
    }
    try {
      const info = await cad.inspect(srcOf(it), refOf(it), densityOf(it));
      setInspect(stampResult({ item: it, info }, id));
    } catch (e) {
      // obnova údajů po změně modelu: entita už neexistuje → panel se tiše zavře (žádná chyba za akci, kterou uživatel neudělal)
      if (quiet) setInspect(null);
      else (flash((e as Error).message), reportGuiError("model.inspect", e));
    }
  };
  /** pořadí měření – pozdní odpověď staršího měření (nebo měření jiné záložky) výsledek nepřepíše */
  const measureSeq = useRef(0);
  /** výsledek měření s razítkem dokumentu a stavu modelu, pro které vznikl (panel ho po změně modelu označí „neplatí“) */
  const keepMeasure = (res: MeasureResult, id: ReturnType<typeof viewId>, seq: number) => {
    if (seq !== measureSeq.current || id.doc !== docId.current) return;
    setMeasureRes(stampResult(res, id));
    const ws = engineRef.current?.ws;
    if (ws) noteResult(ws, resultId("measure", id.doc, histRef.current.present, { at: id.at })); // textový stav: pozdější změna = „NEPLATÍ“
  };
  /**
   * měření vyžádané dřív, než se díl po změně přestavěl („Změřit znovu“ hned po úpravě): provede se až po stavbě – jinak by
   * výsledek nesl otisk dřívější geometrie a panel by dál hlásil „neplatí“; patří dokumentu, ve kterém bylo vyžádáno
   */
  const measurePending = useRef<{ items: SelItem[]; key: string } | null>(null);
  const dropMeasure = () => {
    measurePending.current = null;
    measureSeq.current++;
    setMeasureRes(null);
    const ws = engineRef.current?.ws;
    if (ws) dropResults(ws, docId.current, "measure");
  };
  runInspectRef.current = (it) => void runInspect(it, true);
  // U150 (vlna 24): otevřená karta komponenty se obnoví po změně jejího názvu, čísla, polohy nebo materiálu (dřív kopie z kliknutí)
  const inspComp = inspect?.item.kind === "component" ? inspect.item : null;
  const inspCompDoc = inspComp ? doc.components?.find((c) => c.id === (inspComp.topId ?? inspComp.compId)) : undefined;
  const inspSig = inspCompDoc ? JSON.stringify([inspCompDoc.name, inspCompDoc.number, inspCompDoc.placement, inspCompDoc.material, inspCompDoc.source.kind === "part" ? inspCompDoc.source.doc.material : ""]) : "";
  const inspSeen = useRef({ id: "", sig: "" });
  useEffect(() => {
    // po výběru je karta čerstvá; obnovuje se, až se komponenta opravdu změní (dřív se počítala a kreslila podruhé hned)
    const was = inspSeen.current;
    inspSeen.current = { id: inspComp?.compId ?? "", sig: inspSig };
    if (inspSig && inspComp && was.id === inspComp.compId && was.sig) runInspectRef.current?.(inspComp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inspSig]);
  const runMeasure = async (items: SelItem[], waited = false) => {
    if (!items.length) return dropMeasure();
    const d0 = histRef.current.present;
    if (!waited && d0.kind !== "assembly" && d0.kind !== "draft" && builtKey.current !== geoKey(buildDocViewRef.current)) {
      const wait = { items, key: docId.current };
      measurePending.current = wait;
      // stavba se nespustí nebo nedokončí (zrušena, chyba): po chvíli změřit i tak – výsledek ponese otisk toho, co jádro opravdu má
      const tick = (n: number) =>
        setTimeout(() => {
          if (measurePending.current !== wait) return; // mezitím změřeno po stavbě / nové měření / zavřeno
          if ((inflight.current && n < 40) || n < 1) return void tick(n + 1); // stavba běží (nejdéle ~20 s) / teprve se spouští
          measurePending.current = null;
          if (wait.key === docId.current) void runMeasureRef.current(items, true);
        }, 500);
      tick(0);
      return;
    }
    measurePending.current = null;
    const seq = ++measureSeq.current;
    const id = viewId("measure");
    const run = computeBegin("measure", id.doc, histRef.current.present); // id výpočtu a revize vstupu (bod 12)
    const settle = () => run.end(seq === measureSeq.current && id.doc === docId.current ? "done" : "superseded");
    try {
      // A5 (w24r4): referenční síť – body na síti se měří bez jádra (souřadnice, vzdálenost dvou bodů)
      const refPts = result?.metrics?.refMesh && items.length <= 2 && items.every((x) => x.kind === "body" && !!x.point) ? items.map((x) => (x.kind === "body" ? x.point : undefined) as Vec3) : null;
      if (refPts) {
        const rm = refMeasure(refPts[0], refPts[1]);
        const mid: Vec3 | null = rm.p2 ? [(rm.p1[0] + rm.p2[0]) / 2, (rm.p1[1] + rm.p2[1]) / 2, (rm.p1[2] + rm.p2[2]) / 2] : null;
        keepMeasure({ rows: rm.rows, ...(rm.distance !== undefined ? { distance: rm.distance } : {}), p1: rm.p1, ...(rm.p2 ? { p2: rm.p2 } : {}), gfx: { lines: rm.p2 ? [[rm.p1, rm.p2]] : [], points: rm.p2 ? [rm.p1, rm.p2] : [rm.p1], labels: mid && rm.label ? [{ pos: mid, text: rm.label }] : [] } }, id, seq);
        return settle();
      }
      if (items.length > 2) {
        keepMeasure(await measureMany(items, (it) => cad.inspect(srcOf(it), refOf(it), densityOf(it))), id, seq);
        return settle();
      }
      const a = { src: srcOf(items[0]), ref: refOf(items[0]) };
      const b = items[1] ? { src: srcOf(items[1]), ref: refOf(items[1]) } : null;
      keepMeasure(await cad.measureEnt(a, b), id, seq);
      settle();
    } catch (e) {
      run.end(isCancelled(e) ? "cancelled" : "error", (e as Error)?.message);
      flash((e as Error).message);
      reportGuiError("model.measure", e);
    }
  };
  const runMeasureRef = useRef(runMeasure);
  runMeasureRef.current = runMeasure;
  useEffect(() => {
    const wait = measurePending.current;
    if (!wait || builtKey.current !== geoKey(buildDocViewRef.current)) return;
    measurePending.current = null;
    if (wait.key === docId.current) void runMeasureRef.current(wait.items, true); // jiná záložka: měření se zahodí
  }, [result]);
  /** Vlastnosti (Nástroje): ukázat údaje o výběru; je-li panel vidět, skrýt ho (a nezobrazovat ho při dalších výběrech) */
  const inspectorClick = () => {
    if (inspectOpen && inspect && !measure && !sketchId) return setInspectOpen(false);
    setInspectOpen(true);
    const it: SelItem | null = selection[0] ?? (isAsm && asmSel ? { kind: "component", compId: asmSel, topId: asmSel } : null);
    if (it) void runInspect(it);
    else flash(tr("Vlastnosti: klikněte na plochu, hranu, bod, těleso nebo komponentu – údaje se ukážou vpravo dole."));
  };
  /** klik ve stromu sestavy = nový výběr jako klik v modelu, Ctrl+klik komponentu přidá / ubere (Podsestava › Vytvořit z vybraných);
   *  zapnuté Vlastnosti ukážou údaje komponenty */
  const selectAsmComp = (id: string | null, add?: boolean) => {
    const top = (x: SelItem) => (x.kind === "feature" ? "" : ((x.topId ?? x.compId) ?? "").split("/")[0]);
    const it: SelItem = { kind: "component", compId: id ?? "", topId: id ?? "" };
    const off = !!id && !!add && (selection.some((x) => top(x) === id) || asmSel === id);
    const next = !id ? [] : !add ? [it] : off ? selection.filter((x) => top(x) !== id) : [...(asmSel && !selection.some((x) => top(x) === asmSel) ? [{ ...it, compId: asmSel, topId: asmSel }] : []), ...selection, it];
    const cur = off ? (next.length ? top(next[next.length - 1]) || null : null) : id;
    setSelection(next);
    setAsmSel(cur);
    setHud(null);
    if (cur) void runInspect({ kind: "component", compId: cur, topId: cur });
    else setInspect(null);
  };
  const startMeasureWith = (it: SelItem) => {
    setMeasure(true);
    setActiveId(null);
    setMeasureSel([it]);
    runMeasure([it]);
  };
  const onPick = (it: SelItem | null, additive: boolean) => {
    if (skHit()) return;
    if (asmPick) {
      if (it) void deliverAsmPick(it, asmPick);
      return;
    }
    if (refPick) {
      if (!it) return;
      void deliverRef(it, refPick);
      return;
    }
    if (boltPick) {
      if (it?.kind === "face" && it.compId) void addBoltAt(it.compId, it.index, it.point);
      return;
    }
    if (springPick.active) {
      if (it?.kind === "face" && it.compId) void springPick.onFace(it.compId, it.index, it.point);
      return;
    }
    if (repick.active) {
      // ztracená plocha: klik na plochu; ztracená hrana / vrchol: klik na hranu / vrchol téhož dílu (mate-repick.tsx)
      if (it?.kind === "face" && it.compId) void repick.choose(it.compId, it.index);
      else if ((it?.kind === "edge" || it?.kind === "vertex") && it.compId) void repick.chooseEnt(it.compId, it.index, it.kind);
      return;
    }
    if (mate) {
      if (it?.kind === "face" && it.compId) onMateFace(it.compId, it.index);
      // QA3-U114: pokročilé vazby – hrana a vrchol kliknutím (stejná kontrola kroku jako u plochy)
      else if ((it?.kind === "edge" || it?.kind === "vertex") && it.compId && isKinMode(mate.mode)) void onMateEnt(it.compId, it.index, it.kind);
      return;
    }
    if (measure) {
      if (!it) return;
      const next = measureSel.length >= 2 ? [it] : [...measureSel, it];
      setMeasureSel(next);
      runMeasure(next);
      return;
    }
    if (!it) {
      setHud(null);
      if (!additive) {
        setSelection([]);
        setInspect(null);
        setFeatSel(null);
        if (isAsm) setAsmSel(null);
      }
      return;
    }
    if (selFilter === "feature" && !isAsm && it.kind === "face") return void pickFeature(it.index, it.point, additive);
    setFeatSel(null);
    const next = additive ? (selection.some((x) => sameSel(x, it)) ? selection.filter((x) => !sameSel(x, it)) : [...selection, it]) : [it];
    setSelection(next);
    setHud(!additive && next.length === 1 && !isAsm && !activeId && !sketchId ? { x: lastPtr.current.x, y: lastPtr.current.y, item: next[0] } : null);
    if (isAsm && it.kind !== "feature") {
      const t = treeSelAfterPick(selection, next, it); // Ctrl+klik, který komponentu ubral → poslední zbylá (asm-flatten.ts)
      if (t !== undefined) setAsmSel(t);
    }
    if (next.length === 1) runInspect(next[0]);
  };
  /** výběr oknem / křížením v 3D okně (box-pick-3d.ts): hrany / plochy formuláře, měření, filtr Prvek, jinak výběr */
  const onPickMany = (items: SelItem[], mode: BoxMode) => {
    if (pickMode === "edges" || pickMode === "faces") {
      const idx = items.flatMap((x) => (x.kind === (pickMode === "edges" ? "edge" : "face") && !x.compId ? [x.index] : []));
      const pk = active?.type === "ext" ? extPickOf(active) : null;
      if (active?.type === "ext") {
        if (pk?.kind === pickMode) updateFeature(active.id, { data: { ...active.data, [pk.key]: applyBoxIdx((active.data[pk.key] as number[] | undefined) ?? [], idx, mode) } } as Partial<Feature>);
      } else if (active && (active.type === "fillet" || active.type === "chamfer") && active.edges !== "all") updateFeature(active.id, { edges: applyBoxIdx(active.edges, idx, mode) } as Partial<Feature>);
      else if (active && FACE_PICK.has(active.type)) updateFeature(active.id, { faces: applyBoxIdx((active as { faces?: number[] }).faces ?? [], idx, mode) } as Partial<Feature>);
      return;
    }
    if (measure) {
      const next = applyBoxSel(measureSel, items, mode);
      setMeasureSel(next);
      return void runMeasure(next); // 3 a víc entit: souhrn (measureMany) – stejná cesta s razítkem výsledku
    }
    setHud(null);
    if (selFilter === "feature" && !isAsm) {
      void featureFacesOf(items, boxOwners.owner(result?.mesh, (f, pt) => cad.faceOwner(doc, f, pt))).then((found) => {
        const base: Record<string, number[]> = mode === "replace" ? {} : { ...(featSel ?? {}) };
        for (const [id, faces] of Object.entries(found)) if (mode === "remove") delete base[id]; else base[id] = faces;
        setFeatSel(Object.keys(base).length ? base : null);
        setSelection(Object.keys(base).map((id) => ({ kind: "feature", featureId: id })));
      }, (e: Error) => (flash(e.message), reportGuiError("model.feature-faces", e)));
      return;
    }
    setFeatSel(null);
    const next = applyBoxSel(selection, items, mode);
    setSelection(next);
    if (isAsm) setAsmSel([...next].reverse().flatMap((x) => (x.kind !== "feature" && x.topId ? [x.topId.split("/")[0]] : []))[0] ?? null);
    if (next.length) void runInspect(next[0]);
    else setInspect(null);
  };
  /** filtr Prvek: klik na plochu vybere prvek, který ji vytvořil (jádro: face-owner.ts) – jeho plochy v modelu, řádek ve stromu */
  const pickFeature = async (face: number, point: Vec3 | undefined, additive: boolean) => {
    setHud(null);
    setInspect(null);
    try {
      const own = await cad.faceOwner(doc, face, point);
      const f = own ? doc.features.find((x) => x.id === own.featureId) : undefined;
      if (!own || !f) return (reportGuiError("model.feature-faces"), flash(tr("Prvek této plochy se nepodařilo určit – vyberte ho ve stromu historie vlevo.")));
      const base = additive ? { ...(featSel ?? {}) } : {};
      if (additive && base[f.id]) delete base[f.id];
      else base[f.id] = own.faces;
      const ids = Object.keys(base);
      setFeatSel(ids.length ? base : null);
      setSelection(ids.map((id) => ({ kind: "feature", featureId: id })));
      if (!additive && ids.length === 1 && !activeId) setHud({ x: lastPtr.current.x, y: lastPtr.current.y, item: { kind: "feature", featureId: f.id } });
      if (base[f.id]) flash(tr("Prvek „{0}“ – ploch: {1}{2} · klik ve stromu otevře úpravu, Delete ho smaže", f.name, own.faces.length, own.exact ? "" : tr(" (přibližně – stav po prvku není v mezipaměti)")));
    } catch (e) {
      flash((e as Error).message);
      reportGuiError("model.feature-faces", e);
    }
  };
  // změněná historie = jiné indexy ploch → výběr prvků z modelu neplatí; ruší se zvýraznění i výběr (Delete pak nesmaže neviditelný prvek)
  useEffect(() => {
    setFeatSel(null);
    setSelection((s) => (s.some((x) => x.kind === "feature") ? s.filter((x) => x.kind !== "feature") : s));
  }, [doc.features, selFilter]);
  // zvýraznění prvků drží krok s výběrem: Esc, klik do prázdna a jiný výběr ho zruší
  useEffect(() => {
    if (featSel && !selection.some((x) => x.kind === "feature" && featSel[x.featureId])) setFeatSel(null);
  }, [selection, featSel]);
  useEffect(() => {
    setSelection([]);
    setInspect(null);
    setGizmoOn(null);
  }, [isAsm]);

  /** výběr z geometrie v sestavě: plocha / hrana / vrchol listu → světový bod, osa, rovina (cad/geo-pick.ts) → panel */
  const deliverAsmPick = async (it: SelItem, t: AsmPickTarget) => {
    if ((it.kind !== "face" && it.kind !== "edge" && it.kind !== "vertex") || !it.compId) return flash(tr("Klikněte na plochu, hranu nebo vrchol komponenty."));
    const leaf = leaves.find((l) => l.id === it.compId);
    if (!leaf) return;
    if (t.comp && leaf.topId !== t.comp) return flash(tr("Vyberte prvek komponenty „{0}“.", doc.components?.find((c) => c.id === t.comp)?.name ?? t.comp));
    const info = await (it.kind === "face" ? cad.mateFace(leaf.key, it.index) : cad.mateEnt(leaf.key, it.index, it.kind)).catch((bug0) => quiet(bug0, "cad-app.info.2", null));
    if (!info) return (reportGuiError("model.asm-pick"), flash(tr("Geometrii vybrané entity se nepodařilo načíst.")));
    const g = pickGeo(info, matrixToPlacement(leaf.matrix), { compId: leaf.topId, leaf: leaf.id, ent: it.kind, index: it.index, click: it.point, at: it.kind === "edge" ? it.at : undefined });
    const bad = pickProblem(t.want, g);
    if (bad) return flash(bad);
    const err = await t.onPick(g);
    if (typeof err === "string" && err) return flash(err);
    setAsmPick((cur) => (cur?.id === t.id ? null : cur));
    flash(tr("{0}: vybráno – {1}", t.label, g.text));
  };
  useAsmPickEscape(asmPick, () => setAsmPick(null));
  useEffect(() => setAsmPick(null), [isAsm]);
  const asmPickCtx = useMemo(() => ({ target: asmPick, request: setAsmPick }), [asmPick]);
  /** položka výběru → odkaz s otiskem (přežije změnu indexů) → do čekajícího pole */
  const deliverRef = async (it: SelItem, target: RefPickTarget) => {
    const base = selToRef(it, target.want);
    if (!base) return flash(tr("Tuto entitu nelze použít – vyberte ") + (target.want === "face" || target.want === "plane" ? "plochu" : target.want === "edge" || target.want === "axis" ? "hranu" : tr("bod, hranu nebo plochu")) + ".");
    if (target.want === "vertex" && base.kind !== "vertex") return flash(tr("Vyberte vrchol (filtr Bod)."));
    if ((target.want === "face" || target.want === "plane") && base.kind !== "face") return flash(tr("Vyberte plochu."));
    if (target.want === "edge" && base.kind !== "edge") return flash(tr("Vyberte hranu."));
    // QA3-B01 / TV-031: plocha / hrana neaktivního tělesa = odkaz s názvem tělesa a místním číslem (jádro ho řeší na tom tělese)
    const bs = result?.bodies;
    let owner: { name: string; active: boolean; start: number } | null = null;
    if (bs && bs.length > 1 && (base.kind === "face" || base.kind === "edge")) {
      const b = bs.find((x) => (base.kind === "face" ? base.index >= x.faceStart && base.index < x.faceStart + x.faceCount : base.index >= x.edgeStart && base.index < x.edgeStart + x.edgeCount));
      if (b && !b.active) owner = { name: b.name, active: false, start: base.kind === "face" ? b.faceStart : b.edgeStart };
    }
    let ref: Ref = base;
    // QA3-B10 / QA3-B19: v živém náhledu upravovaného prvku je vybraná entita z tělesa PO prvku, odkaz se ale řeší na tělese PŘED ním
    if (!owner && active && !rollback && !sketchId && (base.kind === "face" || base.kind === "edge" || base.kind === "vertex")) {
      try {
        const rb = await cad.refRebase(docBefore(doc, active), base, it.kind === "face" ? it.point : undefined);
        if ("error" in rb) return flash(rb.error);
        ref = rb.ref;
      } catch (bug0) {
        noteBug(bug0, "cad-app.deliverRef");
        /* bez převodu – jako dřív */
      }
    }
    try {
      const info = await cad.refInfo(rollback ? buildDocView : doc, base);
      if (info.sig && !("sig" in ref && ref.sig) && (base.kind === "vertex" || base.kind === "edge" || base.kind === "face")) ref = { ...base, sig: info.sig };
      if (info.geo?.point) setLastPoint(info.geo.point);
    } catch (bug0) {
      noteBug(bug0, "cad-app.deliverRef.2");
      /* bez otisku */
    }
    if (owner && (ref.kind === "face" || ref.kind === "edge")) ref = { ...ref, index: ref.index - owner.start, body: owner.name };
    target.onPick(ref);
  };
  const refFilter = (w: Want): SelFilter => (w === "vertex" ? "vertex" : w === "edge" ? "edge" : w === "face" || w === "plane" ? "face" : "all");
  const selectionRefs = useMemo<Ref[]>(
    () => selection.flatMap((x) => (x.kind === "feature" || x.compId ? [] : x.kind === "vertex" ? [{ kind: "vertex", index: x.index } as Ref] : x.kind === "edge" ? [{ kind: "edge", index: x.index } as Ref] : x.kind === "face" ? [{ kind: "face", index: x.index } as Ref] : [])),
    [selection],
  );
  useRefPickEscape(refPick, () => setRefPick(null));
  // telefon: formulář sbalený na proužek, model je volný ke klepání (AU26-13); s jiným prvkem se zase otevře
  const [formPeek, setFormPeek] = useState<string | null>(null);
  useEffect(() => setRefPick(null), [activeId]);
  useEffect(() => setFormPeek(null), [activeId]);
  useEffect(() => {
    if (activeId || sketchId || !selection.length || measure) setHud(null);
  }, [activeId, sketchId, selection.length, measure]);
  const refCtxValue = useMemo(
    () => ({ doc, target: refPick, request: setRefPick, selectionRefs, lastPoint, counts: result?.metrics ? { faces: result.metrics.faces, edges: result.metrics.edges, vertices: Math.floor((result.vertices?.length ?? 0) / 3) } : undefined, peek: formPeek, setPeek: setFormPeek }),
    [doc, refPick, selectionRefs, lastPoint, result, formPeek],
  );
  const selFaces = selection.filter((x): x is Extract<SelItem, { kind: "face" }> => x.kind === "face" && !x.compId).map((x) => x.index);
  const selEdges = selection.filter((x): x is Extract<SelItem, { kind: "edge" }> => x.kind === "edge" && !x.compId).map((x) => x.index);
  /** nový prvek přímých úprav z vybraných ploch / hran */
  const addWithFaces = (type: "pushPull" | "offsetFace" | "deleteFace" | "draft" | "shell" | "thicken", faces = selFaces) => {
    if (isAsm) return flash(tr("Přímé úpravy ploch se dělají v dílu – otevřete ho (Upravit díl)."));
    if (!faces.length) return flash(tr("Vyberte plochu (filtr Plocha) a zopakujte příkaz."));
    const f = newFeature(doc, type as never, { faces } as Partial<Feature>);
    commit({ ...doc, features: [...doc.features, f] });
    beginEdit(f.id, doc);
    setSelection([]);
    track("cad_feature", { type });
  };
  const addWithEdges = (type: "fillet" | "chamfer", edges = selEdges) => {
    if (isAsm) return flash(tr("Zaoblení se dělá v dílu – otevřete ho (Upravit díl)."));
    const f = newFeature(doc, type, { edges: edges.length ? edges : [] } as Partial<Feature>);
    commit({ ...doc, features: [...doc.features, f] });
    beginEdit(f.id, doc);
    setSelection([]);
  };
  /** zaoblení / úkos s předvoleným druhem (setback, eliptické, dělicí křivka) – hrany / plochy z aktuálního výběru */
  const addPreset = (type: "fillet" | "draft", preset: Partial<Feature>) => {
    if (isAsm) return flash(tr("Zaoblení se dělá v dílu – otevřete ho (Upravit díl)."));
    const f = newFeature(doc, type, { ...(type === "fillet" ? { edges: selEdges } : { faces: selFaces }), ...presetFor(doc, preset) } as Partial<Feature>);
    commit({ ...doc, features: [...doc.features, f] });
    beginEdit(f.id, doc);
    setSelection([]);
    track("cad_feature", { type });
  };
  const setFaceColor = (faces: number[], color: string | null) => {
    const fc = { ...(doc.faceColors ?? {}) };
    for (const i of faces) {
      if (color) fc[i] = color;
      else delete fc[i];
    }
    commit({ ...doc, faceColors: fc });
    if (doc.mbd?.on) flash(tr("Barvy podle tolerancí jsou zapnuté – ruční barva se ukáže až po jejich vypnutí (okno Bez výkresu)."));
  };

  // ---------- gizmo (přesun / otočení) ----------
  const startBodyGizmo = () => {
    if (isAsm) return;
    if (!result?.metrics) return flash(tr("Není těleso k přesunutí."));
    const last = doc.features[doc.features.length - 1];
    let id = last?.type === "transform" ? last.id : null;
    if (!id) {
      const f = newFeature(doc, "transform");
      commit({ ...doc, features: [...doc.features, f] });
      id = f.id;
    }
    setActiveId(id);
    setEditBase(doc);
    setGizmoOn({ target: "body", id, mode: "translate" });
    flash(tr("Táhněte šipkami (posun, krok 1 mm) nebo oblouky (otočení, krok 15°). R přepne posun/otočení."));
  };
  const startCompGizmo = (id: string) => {
    const c = doc.components?.find((x) => x.id === id);
    if (!c) return;
    if (c.fixed || hasFixedMate(doc, c.id)) return flash(tr("Komponenta je ukotvená – nejdřív ji uvolněte."));
    setAsmSel(id);
    setGizmoOn({ target: "component", id, mode: "translate" });
  };
  const gizmo: Gizmo = useMemo(() => {
    if (!gizmoOn) return null;
    if (gizmoOn.target === "component") {
      const c = doc.components?.find((x) => x.id === gizmoOn.id);
      if (!c) return null;
      return { id: c.id, matrix: placementMatrix(c.placement), mode: gizmoOn.mode, targets: [c.id] };
    }
    const own = bodyGizmo(doc, gizmoOn.id, result); // víc těles: úchop uprostřed posouvaného, táhne se jeho průhledný obraz
    const b = own?.box ?? result?.metrics?.bbox;
    if (!b) return null;
    const c = [0, 1, 2].map((k) => (b[0][k] + b[1][k]) / 2);
    return { id: gizmoOn.id, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, c[0], c[1], c[2], 1], mode: gizmoOn.mode, targets: [own ? "__ghost__" : "__body__"] };
  }, [gizmoOn, doc, result]);
  const onGizmo = (delta: number[], final: boolean) => {
    if (gizmoOn?.target === "body") moveGhost(doc, gizmoOn.id, result, delta);
    if (!final || !gizmoOn) return;
    if (gizmoOn.target === "component") {
      const c = doc.components?.find((x) => x.id === gizmoOn.id);
      if (!c) return;
      if (c.fixed || hasFixedMate(doc, c.id)) {
        setGizmoOn(null); // ukotvená mezitím (vazba Ukotvit, panel komponenty) – poloha se nemění
        return flash(tr("Komponenta je ukotvená – nejdřív ji uvolněte."));
      }
      const pl = matrixToPlacement(mul4(delta, placementMatrix(c.placement)));
      const nextDoc = followPattern(doc, { ...doc, components: (doc.components ?? []).map((x) => (x.id === c.id ? { ...x, placement: pl } : x)) });
      commit(nextDoc);
      if (doc.mates?.length || springComps(doc).length) void resolveMates(nextDoc, c.id);
      return;
    }
    const f = doc.features.find((x) => x.id === gizmoOn.id);
    if (!f || f.type !== "transform") return;
    // rotace z delta matice → osa + úhel
    const R = [delta[0], delta[4], delta[8], delta[1], delta[5], delta[9], delta[2], delta[6], delta[10]];
    const trace = R[0] + R[4] + R[8];
    const ang = Math.acos(Math.max(-1, Math.min(1, (trace - 1) / 2)));
    const round = (v: number) => Math.round(v * 1e4) / 1e4;
    const d: Vec3 = [delta[12], delta[13], delta[14]];
    const rt = apply3(R as never, f.translate);
    if (ang < 1e-6) {
      updateFeature(f.id, { translate: [round(f.translate[0] + d[0]), round(f.translate[1] + d[1]), round(f.translate[2] + d[2])] } as Partial<Feature>);
      return;
    }
    const sn = 2 * Math.sin(ang);
    const axis: Vec3 = [(R[7] - R[5]) / sn, (R[2] - R[6]) / sn, (R[3] - R[1]) / sn];
    const k = [0, 1, 2].reduce((a, b) => (Math.abs(axis[b]) > Math.abs(axis[a]) ? b : a), 0);
    if (Math.abs(axis[k]) < 0.999) return flash(tr("Otočení kolem obecné osy nelze uložit – otáčejte po jednom oblouku."));
    const ax = (["X", "Y", "Z"] as const)[k];
    const deg = round(((axis[k] > 0 ? 1 : -1) * ang * 180) / Math.PI);
    if (f.rotateAngle && f.rotateAxis !== ax) {
      // jiná osa → nový prvek transformace navazující na předchozí
      const nf = newFeature(doc, "transform", { translate: d.map(round) as Vec3, rotateAxis: ax, rotateAngle: deg } as Partial<Feature>);
      commit({ ...doc, features: [...doc.features, nf] });
      setActiveId(nf.id);
      setGizmoOn({ ...gizmoOn, id: nf.id });
      return;
    }
    updateFeature(f.id, { translate: [round(d[0] + rt[0]), round(d[1] + rt[1]), round(d[2] + rt[2])], rotateAxis: ax, rotateAngle: round((f.rotateAngle || 0) + deg) } as Partial<Feature>);
  };
  useEffect(() => {
    if (gizmoOn?.target === "body" && activeId !== gizmoOn.id) setGizmoOn(null);
  }, [activeId, gizmoOn]);

  /** komponenty nejvyšší úrovně vybrané ve stromu nebo v modelu */
  const asmPicked = () => [...(asmSel ? [asmSel] : []), ...selection.flatMap((x) => (x.kind === "component" || x.kind === "body" ? [((x.topId ?? x.compId) ?? "").split("/")[0]] : []))].filter(Boolean);
  const recolorAsm = (color: string, label: string) => {
    const ids = colorTargets(doc, asmPicked());
    commit(colorComponents(doc, ids, color));
    flash(tr("Barva {0}: obarveno komponent {1} (Ctrl+Z vrátí)", label, ids.length));
  };
  // ---------- kontextové nabídky podle entity ----------
  const COLOR_MENU = (apply: (c: string | null) => void, label: string): RMenuEntry[] => [
    { divider: true, label },
    ...[COLORS[6], COLORS[4], COLORS[5], COLORS[0], COLORS[7]].map((c) => ({ id: `c${c.c}`, label: c.l, icon: "colorSwatch" as CadIconName, swatch: c.c, onClick: () => apply(c.c) })),
    { id: "c-reset", label: tr("Výchozí barva"), icon: "colorReset", onClick: () => apply(null) },
  ];
  const bodyTools = useBodies({
    doc, isAsm, active, result, tabs: tabStrip, tabId, flash, commit,
    library: () => setLibraryOpen({ asBody: true }),
    fit: () => vp.current?.fit(),
    add: (f, o) => {
      const d = o.keep ? doc : dropNewPending(doc);
      commit({ ...d, features: [...d.features, f] });
      setSketchId(null);
      setMeasure(false);
      setHud(null);
      setSelection([]);
      setInspect(null);
      setActiveId(f.id);
      setEditBase(d);
      setGizmoOn(o.gizmo ? { target: "body", id: f.id, mode: o.gizmo } : null);
      track("cad_feature", { type: f.type === "ext" ? f.ext : f.type });
    },
  });
  /** nabídka „Těleso…“ u plochy, hrany a tělesa dílu (TV27-05) */
  const bodyEntry = (it: SelItem): RMenuEntry[] => {
    const n = bodyTools.nameOf(it);
    return n ? [{ id: "bodyMenu", label: tr("Celé těleso „{0}“…", n), icon: "cube", tone: "create", onClick: () => { const p = { ...lastPtr.current }; setTimeout(() => setCtx({ x: p.x, y: p.y, entries: bodyTools.listMenu(n) }), 0); } }] : [];
  };
  const featureActs = (id: string): RMenuEntry[] => {
    const f = doc.features.find((x) => x.id === id);
    if (!f) return [];
    return [
      { divider: true, label: f.name },
      { id: "f-edit", label: tr("Upravit parametry"), icon: "edit", onClick: () => selectFeature(f) },
      { id: "f-pat", label: tr("Pole prvku"), icon: "pattern", tone: "pattern", onClick: () => bodyTools.featurePattern(f) },
      { id: "f-mir", label: tr("Zrcadlit prvek"), icon: "mirror", tone: "pattern", onClick: () => addFeature("mirror", { featureIds: [f.id] } as Partial<Feature>) },
      { id: "f-del", label: tr("Smazat prvek"), icon: "trash", tone: "cut", kbd: "Del", onClick: () => void deleteSelection() },
    ];
  };
  const entityMenu = (it: SelItem | null): RMenuEntry[] => {
    if (!it) return [];
    if (it.kind === "feature" && !isAsm) return featureActs(it.featureId);
    const head: RMenuEntry = { divider: true, label: tr(KIND_LABEL[it.kind]) + (it.kind === "face" || it.kind === "edge" || it.kind === "vertex" ? ` ${it.index + 1}` : "") };
    const props: RMenuEntry = { id: "props", label: tr("Vlastnosti"), icon: "props", tone: "tool", onClick: () => { setInspectOpen(true); runInspect(it); } };
    const meas: RMenuEntry = { id: "meas", label: it.kind === "vertex" ? tr("Měřit odsud") : it.kind === "edge" ? tr("Měřit délku / odsud") : tr("Měřit"), icon: "measure", tone: "tool", onClick: () => startMeasureWith(it) };
    if (it.kind === "face") {
      const faces = selection.some((x) => sameSel(x, it)) && selFaces.length ? selFaces : [it.index];
      if (isAsm) return [head, meas, props];
      return [
        head,
        { id: "sk", label: tr("Nová skica na ploše"), icon: "sketch", tone: "sketch", onClick: () => sketchOnFace(it.index) },
        { id: "pp", label: tr("Vytáhnout / Zatlačit"), icon: "pushPull", tone: "create", onClick: () => addWithFaces("pushPull", faces) },
        { id: "of", label: tr("Odsadit plochu"), icon: "offsetFace", tone: "feature", onClick: () => addWithFaces("offsetFace", faces) },
        { id: "df", label: tr("Odstranit plochu"), icon: "deleteFace", tone: "cut", kbd: "Del", onClick: () => addWithFaces("deleteFace", faces) },
        { id: "dr", label: tr("Úkos"), icon: "draft", tone: "feature", onClick: () => addWithFaces("draft", faces) },
        { id: "sh", label: tr("Skořepina (otevřít plochu)"), icon: "shell", tone: "feature", onClick: () => addWithFaces("shell", faces) },
        { id: "th", label: tr("Zesílit"), icon: "thicken", tone: "feature", onClick: () => addWithFaces("thicken", faces) },
        // funkční plocha / základna pro kontrolu kót výkresu (vlna 22, bod 18) – text přes engine jako konzole a CLI
        { id: "fn", label: tr("Označit jako funkční"), icon: "functional", tone: "tool", onClick: () => void runAgentRef.current(`funkční F${it.index + 1}`).then((t) => flash(t.split("\n").find((l) => /^[✓✗]/.test(l.trim())) ?? t.split("\n")[0])) },
        { id: "dt", label: tr("Označit jako základnu"), icon: "datumMark", tone: "tool", onClick: () => { const used = new Set((doc.functional ?? []).filter((m) => m.kind === "datum").map((m) => m.label)); const L = "ABCDEFGHJKLMNPRSTUVWXYZ".split("").find((x) => !used.has(x)) ?? "Z"; void runAgentRef.current(`funkční základna ${L} F${it.index + 1}`).then((t) => flash(t.split("\n").find((l) => /^[✓✗]/.test(l.trim())) ?? t.split("\n")[0])); } },
        { id: "techCond", label: tr("Technická podmínka plochy"), icon: "techCond", tone: "tool", onClick: () => { setSelection([it]); setTechOpen(true); } },
        { id: "mbd", label: tr("Tolerance a barva plochy"), icon: "mbd", tone: "tool", onClick: () => { setSelection(faces.map((index) => ({ kind: "face", index }))); setMbdOpen(true); } },
        ...bodyEntry(it),
        meas,
        props,
        ...COLOR_MENU((c) => setFaceColor(faces, c), tr("Barva plochy")),
      ];
    }
    if (it.kind === "edge") {
      const edges = selection.some((x) => sameSel(x, it)) && selEdges.length ? selEdges : [it.index];
      if (isAsm) return [head, meas, props];
      return [
        head,
        { id: "fi", label: tr("Zaoblit hranu"), icon: "fillet", tone: "feature", onClick: () => addWithEdges("fillet", edges) },
        { id: "ch", label: tr("Srazit hranu"), icon: "chamfer", tone: "feature", onClick: () => addWithEdges("chamfer", edges) },
        ...bodyEntry(it),
        meas,
        props,
      ];
    }
    if (it.kind === "vertex") return [head, { id: "co", label: tr("Souřadnice {0}", it.point.map((v) => fmtNum(v, 2)).join(" ; ")), icon: "coords", onClick: () => { setInspectOpen(true); runInspect(it); } }, meas, props];
    if (it.kind === "body" && !isAsm) {
      return [
        head,
        { id: "mv", label: tr("Přesunout / otočit (gizmo)"), icon: "transform", tone: "pattern", onClick: startBodyGizmo },
        { id: "hd", label: bodyHidden ? tr("Zobrazit těleso") : tr("Skrýt těleso"), icon: bodyHidden ? "showComp" : "hideComp", onClick: () => setBodyHidden((v) => !v) },
        { id: "tr", label: bodyOpacity < 1 ? tr("Neprůhledné") : tr("Průhledné"), icon: "transparency", onClick: () => setBodyOpacity((v) => (v < 1 ? 1 : 0.35)) },
        meas,
        ...bodyTools.menuFor(bodyTools.nameOf(it) ?? "").filter((x) => x.id !== "b-move" && x.id !== "b-rot"),
        props,
        ...COLOR_MENU((c) => commit({ ...doc, color: c ?? undefined }), tr("Barva tělesa")),
      ];
    }
    // komponenta / podsestava (i těleso v sestavě)
    const topId = (it.kind === "component" || it.kind === "body" ? (it.topId ?? it.compId) : undefined)?.split("/")[0];
    const c = doc.components?.find((x) => x.id === topId);
    if (!c) return [head, props];
    const multi = selection.filter((x) => x.kind === "component" || x.kind === "body").map((x) => ("topId" in x ? x.topId : undefined) ?? ("compId" in x ? x.compId : undefined)).filter(Boolean) as string[];
    const tops = [...new Set(multi.map((x) => x.split("/")[0]))];
    return [
      { divider: true, label: c.source.kind === "asm" ? tr("Podsestava · {0}", c.name) : c.name },
      { id: "gz", label: tr("Přesunout / otočit (gizmo)"), icon: "transform", tone: "pattern", kbd: "G", onClick: () => startCompGizmo(c.id) },
      ...(tops.length > 1 ? ([{ id: "mksub", label: tr("Vytvořit podsestavu z vybraných ({0})", tops.length), icon: "subasmMake", tone: "create", onClick: () => { commit(makeSubassembly(doc, tops, tr("Podsestava {0}", (doc.components ?? []).filter((x) => x.source.kind === "asm").length + 1))); setSelection([]); } }] as RMenuEntry[]) : []),
      ...compMenu(c),
      meas,
      props,
      ...COLOR_MENU((col) => setComp(c.id, col ? recolor(c, col) : { color: undefined }), tr("Barva komponenty")),
    ];
  };

  const clashStop = useRef(false);
  useEffect(() => setClashPool({ helpers: clashHelpers, make: makeMeshHelper }), []);
  const [clashProgress, setClashProgress] = useState("");
  const runInterference = async () => {
    const target = shownAsmRef.current; // zobrazený stav: dokument, při zobrazeném kroku pohybové studie dokument v poloze kroku
    if (!target) return;
    const ticket = clashGuard.current.begin(); // vlna 22, bod 12: pozdní výsledek starší kontroly nepřepíše novější
    const ws = engineRef.current!.ws;
    const key = ws.docKey(); // výsledek patří sestavě, pro kterou se počítá (i pro textový stav) – pod jiným klíčem se nikdy neukáže
    const sig = clashSig(target); // otisk kontrolovaného stavu: pozdější změna (posun, díl, konfigurace, krok) = výsledek neplatí
    const name = target.name;
    // poloha, pro kterou výsledek platí: krok studie jen tehdy, liší-li se zobrazená poloha od poloh v dokumentu (krok 0 = dokument)
    const step = !!motionShow.pose && sig !== clashSig(doc);
    setClashOpen(true);
    setClashBusy(key);
    flash(tr("Kontroluji kolize…"));
    const run = computeBegin("clash", key, target); // id výpočtu a revize vstupu (bod 12, compute-runs.ts)
    try {
      // vlna 26 (N22-03): po úsecích – panel ukazuje průběh a „Přerušit“ nechá částečný výsledek s pokrytím; hotové dvojice drží
      // jádro v paměti, takže „Pokračovat“ počítá jen zbytek
      clashStop.current = false;
      const job = clashJob();
      let res =
        (await clashHelped({ main: cad, doc: target, resultOf: (k) => asmCache.current.get(k), stopped: () => clashStop.current || !ticket.current(), onLeft: (n) => setClashProgress(tr("Zbývá dvojic {0} · počítá víc jader procesoru", n)) })) ??
        (await cad.interference(target, { ms: 1500, job }));
      while (res.stats?.openCount && !clashStop.current && ticket.current()) {
        setClashProgress(tr("Zkontrolováno {0} – zbývá dvojic {1}", coverageText(res.stats), res.stats.openCount));
        res = await cad.interference(target, { ms: 1500, job });
      }
      setClashProgress("");
      if (!ticket.current()) return run.end("superseded"); // mezitím spuštěna novější kontrola – tento výsledek je nahrazen
      // třídy dvojic geometricky v jádře jako příkaz „kolize“ (vlna 22, bod 5): šroub v závitu / pod hlavou / skutečná… – panel,
      // zvýraznění i stav pak čtou zařazený seznam, ne surové průniky
      const { list } = await classifyClashes(cad, target, res);
      const classes = entryCounts({ res, list }, target);
      if (!ticket.current()) return run.end("superseded"); // mezitím spuštěna novější kontrola – tento výsledek je nahrazen
      const at = new Date().toLocaleTimeString(cadLocale());
      const comps = flattenLeaves(target).filter((l) => !l.hidden).length;
      ws.asm.clash.set(key, stampResult({ res, list, at, comps, sig, classes }, resultId("clash", key, target, { sig, comps, at, pose: step ? "step" : "doc" })));
      // potvrzení jen když výsledek patří tomu, co je právě vidět; jinak bez ✓ a s názvem sestavy (nic zeleného nad jiným dokumentem)
      const shown = shownAsmRef.current;
      const here = docId.current === key && !!shown && clashSig(shown) === sig;
      flash(!here ? tr("Kontrola kolizí sestavy „{0}“ doběhla – výsledek je uložen u ní; zobrazený stav zkontrolován není.", name) : res.stats?.openCount ? tr("Kontrola kolizí přerušena – pokrytí {0}, zbývá dvojic {1} (Pokračovat v kontrole v panelu Kolize)", coverageText(res.stats), res.stats.openCount) : res.length ? tr("Kolize: {0}", countsText(classes)) : tr("Bez průniku těles (vůle nekontrolována) – výsledek je v panelu Kolize i ve stavu dokumentu"));
      run.end("done");
    } catch (e) {
      run.end(isCancelled(e) ? "cancelled" : "error", (e as Error)?.message);
      flash((e as Error).message);
      reportGuiError("model.clash", e);
    } finally {
      setClashBusy((k) => (k === key ? null : k));
    }
  };
  // ---------- prvky ----------
  /**
   * Rozpracovaný NOVÝ prvek (nabídnuté vysunutí, přidaný příkaz) se při přechodu na jiný příkaz nepotvrdí sám (A7, QA2-09):
   * zmizí z dokumentu i ze základu další úpravy. Vrací základ bez něj. Úprava existujícího prvku zůstává.
   */
  const dropNewPending = (base: CadDoc, keepId?: string): CadDoc => {
    if (!isNewPending(editBase, activeId) || activeId === keepId) return base;
    const drop = activeId;
    discardPending("field", "cancel");
    setHist((h) => histWithoutPending(h, drop));
    return withoutPending(base, drop);
  };
  const beginEdit = (id: string, base0: CadDoc) => {
    setSkPick(null);
    resetPickUi();
    const base = dropNewPending(base0, id);
    setSketchId(null);
    setSketchSel(null);
    setActiveId(id);
    setEditBase(base);
    setMeasure(false);
  };
  // ---------- prvky rozšíření (plochy, plech, pokročilé…) ----------
  /** B10e: zobrazený výsledek (náhled, objem, hlášky prvku) patří staršímu stavu dokumentu – běží nebo čeká přepočet */
  const viewStale = core === "ready" && busy;
  const extActionApi = (): ExtActionApi => ({
    doc,
    result,
    resultStale: resultIsStale(busy, resultFor.current, docId.current, geoKey(buildDocView)),
    selection,
    commit,
    flash,
    notice: (title, body) => setNotice({ title, body }),
    download,
    exportModel: (format) => exportModel(format as ExportFormat),
    runText: (t) => runAgentRef.current(t),
    refs: { selectionRefs, counts: refCtxValue.counts },
  });
  useEffect(() => {
    extApiRef.current = extActionApi;
  });
  const addExt = (def: ExtDef) => {
    if (def.ext === "sheet.unrollFace") {
      if (isAsm) return flash(WHY_PART);
      if (!hasBody) return flash(WHY_BODY);
      setSelFilter(unrollOpen ? "all" : "face"); // klik vybere plochu, ne hranu
      return setUnrollOpen(!unrollOpen);
    }
    if (def.action) {
      void getExtUi(def.ext)?.action?.(extActionApi());
      return;
    }
    if (isAsm && def.scope !== "assembly" && def.scope !== "both") return flash(tr("V sestavě se prvky nepřidávají – otevřete díl (pravé tlačítko → Upravit díl)."));
    if (extNeedsSketch(doc, def.ext)) return flash(tr("{0}: nejdřív nakreslete skicu (záložka Skica), pak nástroj spusťte znovu.", tr(def.label)));
    const extra: Record<string, unknown> = {};
    if (def.pick?.kind === "faces" && selFaces.length) extra[def.pick.key] = selFaces;
    if (def.pick?.kind === "edges" && selEdges.length) extra[def.pick.key] = selEdges;
    try {
      const f = withPick(seated(newExtFeature(doc, def.ext, extra)), skPick);
      commit({ ...doc, features: [...doc.features, f] });
      beginEdit(f.id, doc);
      track("cad_feature", { type: def.ext });
    } catch (e) {
      flash((e as Error).message);
      reportGuiError("model.ext-feature", e);
    }
  };
  // důvody neaktivních tlačítek – ukazuje je mikronávod (micro-tip.tsx)
  const WHY_PART = tr("Jen v dílu, ne v sestavě.");
  const WHY_BODY = tr("Nejdřív vytvořte nebo vložte těleso – model je zatím prázdný.");
  const WHY_COMP = tr("Nejdřív vyberte komponentu (ve stromu sestavy nebo v modelu).");
  const subPick = subassemblyPick(doc, selection, asmSel);
  const extGroups = (tab: ExtTab): RGroup[] => {
    const by = new Map<string, ExtDef[]>();
    for (const d of extByTab(tab)) by.set(d.group, [...(by.get(d.group) ?? []), d]);
    return [...by.entries()].map(([label, defs]) => {
      const sorted = [...defs].sort((a, b) => Number(!!b.big) - Number(!!a.big));
      return {
        label: tr(label),
        big: sorted.filter((d) => d.big).length,
        items: sorted.map((d) => ({ id: d.ext, label: d.label, icon: d.icon ?? "part", tone: d.tone ?? "create", hint: d.hint, kbd: d.kbd, disabled: !d.action && (d.scope === "assembly" ? !isAsm : d.scope === "both" ? false : isAsm), why: d.scope === "assembly" ? tr("Jen v sestavě.") : WHY_PART, onClick: () => addExt(d) })),
      };
    });
  };

  const addFeature = (type: AddType, extra: Partial<Feature> = {}) => {
    if (isAsm) return flash(tr("V sestavě se prvky nepřidávají – otevřete díl (pravé tlačítko → Upravit díl)."));
    if ((type === "extrude" || type === "revolve") && !doc.features.some((f) => f.type === "sketch")) {
      flash(tr("Nejdřív nakreslete skicu (profil)."));
      return;
    }
    // QA3-B16: tažení stačí jedna skica (dráha) – profil může být kruh bez skici
    if ((type === "sweep" || type === "loft") && doc.features.filter((f) => f.type === "sketch").length < (type === "sweep" ? 1 : 2)) {
      flash(type === "sweep" ? tr("Tažení potřebuje skicu dráhy (profil může být kruh bez skici).") : tr("Šablonování potřebuje alespoň dvě skici v různých rovinách."));
      return;
    }
    // F6 (vlna 25 kolo 9, a18b): Rozdělit / Rozříznout – výchozí rovina středem obálky dílu, ne v 0 (w25a18/split-default.ts)
    const f = withoutLastFirst(doc, withRevolveAxis(doc, withPick(seated(withCenteredSplit(newFeature(doc, type, extra), result?.metrics?.bbox)), skPick)));
    // těleso zvolené ve správci jako aktivní: nový prvek pracuje s ním (jinak s naposledy upraveným tělesem)
    if (doc.activeBody && !NO_BODY_TYPES.has(type) && type !== "combine" && type !== "copyBody") {
      const bs = bodiesAt(doc);
      if (bs.names.length > 1 && bs.names.includes(doc.activeBody) && doc.activeBody !== bs.active) f.body = doc.activeBody;
    }
    commit({ ...doc, features: [...doc.features, f] });
    beginEdit(f.id, doc);
    track("cad_feature", { type });
    // Q26-15: předvýběr v modelu určí pomocnou rovinu / osu / bod (plocha → rovina na ploše, hrana → osa, vrchol → bod…);
    // bez použitelného výběru zůstane výchozí hodnota, která se postaví (w26gui/datum-input.ts)
    if (type === "datum" || type === "datumAxis" || type === "datumPoint") {
      const picks = selection.flatMap((x) => (x.kind === "feature" || x.compId ? [] : x.kind === "vertex" ? [{ kind: "vertex", index: x.index } as Ref] : x.kind === "edge" ? [{ kind: "edge", index: x.index, ...(x.at ? { at: x.at } : {}) } as Ref] : x.kind === "face" ? [{ kind: "face", index: x.index } as Ref] : []));
      if (picks.length && picks.length <= 3)
        void Promise.all(picks.map((ref) => cad.refInfo(doc, ref).then((info) => ({ ref: info.sig && (ref.kind === "vertex" || ref.kind === "edge" || ref.kind === "face") ? { ...ref, sig: info.sig } : ref, geo: info.error ? null : info.geo }))))
          .then((sel) => {
            const p = datumFromSelection(type, sel);
            if (p) updateFeature(f.id, p as Partial<Feature>, false);
          })
          .catch((bug0) => { noteBug(bug0, "cad-app.addFeature");
            /* bez předvolby – výchozí prvek */
          });
    }
    // Q-U02: předvybraná plocha určí počátek – díra ve středu rovinné plochy, závit na čele válcové plochy (ne v 0;0;0)
    if ((type === "hole" || type === "thread") && selFaces.length === 1) {
      const face = selFaces[0];
      void cad
        .refInfo(doc, { kind: "face", index: face })
        .then((info) => {
          const p = type === "hole" ? holeFromFace(info.geo) : threadFromFace(info.geo);
          if (p) updateFeature(f.id, p as Partial<Feature>, false);
        })
        .catch((bug0) => { noteBug(bug0, "cad-app.addFeature.2");
          /* bez předvolby – jako dřív */
        });
    }
  };
  const addPattern = () => {
    const last = [...doc.features].reverse().find((f) => ["extrude", "revolve", "box", "cylinder", "sphere", "cone", "tube", "hole", "sweep", "loft", "text"].includes(f.type));
    if (!last) return bodyTools.run("pattern"); // načtený nebo vložený díl: pole z celého tělesa
    const f: Feature = { id: uid(), name: nextName(doc, "pattern"), type: "pattern", featureId: last.id, kind: "circular", count: 6, angle: 360, axis: mainAxisOf(doc), center: [0, 0, 0] };
    commit({ ...doc, features: [...doc.features, f] });
    beginEdit(f.id, doc);
  };
  /** OP28: dopojení obrysu – změní náčrt i základ úpravy, aby Storno operace opravu nevrátilo */
  const fixProfile = (f: Feature, o: OpenProfile, s?: ProfileSpot) => {
    const r = repairProfile({ entities: o.sketch.entities, constraints: o.sketch.constraints, dims: o.sketch.dims }, { curves: o.chosen, key: s?.key });
    if (!r.done.length) return flash(tr("Tohle místo je potřeba opravit ručně ve skice."));
    const patch = { entities: r.entities, constraints: r.constraints, dims: r.dims };
    const put = (d: CadDoc): CadDoc => ({ ...d, features: d.features.map((x) => (x.id === o.sketch.id ? ({ ...x, ...patch } as Feature) : x)) });
    commitWith((d) => {
      const n = put(d);
      return r.curves ? { ...n, features: n.features.map((x) => (x.id === f.id ? ({ ...x, curves: r.curves } as Feature) : x)) } : n;
    });
    setEditBase((b) => b && put(b));
    flash(r.left ? tr("Dopojeno, zbývá míst: {0}.", r.left) : tr("Obrys je uzavřený."));
  };
  /** OP28: neuzavřený obrys se nechá a místo tělesa vzniknou jen plochy */
  const toSurface = (f: Feature) => {
    commitWith((d) => ({ ...d, features: d.features.map((x) => (x.id === f.id ? (surfaceOf(d, x) ?? x) : x)) }));
  };
  const openSketch = (id: string) => {
    const f = doc.features.find((x) => x.id === id);
    if (f) selectFeature(f);
  };
  const createSketch = (plane: SketchPlane, planeDef?: PlaneDef) => {
    // QA2-01: skica na pomocné rovině drží asociativní vazbu (planeDef) – po změně rodiče se posune s rovinou
    const d0 = dropNewPending(doc);
    const f: Feature = { id: uid(), name: nextName(d0, "sketch"), type: "sketch", plane, entities: [], ...(planeDef ? { planeDef } : {}) };
    commit({ ...d0, features: [...d0.features, f] });
    setEditBase(null);
    setPlanePick(false);
    setActiveId(null);
    setSketchId(f.id);
    setTool("line");
    setTab("sketch");
  };
  const finishSketch = () => {
    const sk = doc.features.find((f) => f.id === sketchId);
    setSketchId(null);
    setSketchSel(null);
    setTab("create");
    if (!sk || sk.type !== "sketch") return;
    // vysunutí se nabídne jen se zapnutou volbou Nastavení → Skica (B47); zahodí se, pokud uživatel přejde jinam (A7)
    const ex = offeredExtrude(doc, sk.id, prefs.autoExtrude);
    if (ex) {
      commit({ ...doc, features: [...doc.features, ex] });
      beginEdit(ex.id, doc);
    } else if (sk.entities.some((e) => !e.construction && e.type !== "point")) setSkPick({ sketchId: sk.id }); // zůstane označený, operaci volí uživatel
  };
  const cancelSketch = () => {
    const sk = doc.features.find((f) => f.id === sketchId);
    if (sk?.type === "sketch" && sk.entities.length === 0) commit({ ...doc, features: doc.features.filter((f) => f.id !== sk.id) });
    setSketchId(null);
    setSketchSel(null);
    setTab("create");
  };
  const removeFeature = (id: string) => {
    commitWith((d) => ({ ...d, features: d.features.filter((f) => f.id !== id) }));
    if (activeId === id) setActiveId(null);
    if (sketchId === id) setSketchId(null);
  };
  /** Smazat (Delete / tlačítko Smazat): upravovaný prvek, vybrané prvky, komponenty sestavy, plochy (Odstranit plochu), celé těleso. */
  const deleteSelection = async () => {
    // potvrzení dialogem na stránce (ne window.confirm – automatizace by na něm uvízla)
    const ask = (msg: string) => deleteAllowed((m) => askConfirm(m, { danger: true }), msg, prefs);
    if (active) {
      if (!(await ask(tr("Smazat prvek „{0}“?", active.name)))) return;
      return removeFeature(active.id);
    }
    const feats = selection.flatMap((x) => (x.kind === "feature" ? [x.featureId] : []));
    if (feats.length) {
      if (!(await ask(tr("Smazat {0} prvků z historie?", feats.length)))) return;
      // po potvrzení nad AKTUÁLNÍM dokumentem – co přibylo, zatímco byl dotaz otevřený (konzole, API), zůstane
      commitWith((d) => ({ ...d, features: d.features.filter((f) => !feats.includes(f.id)) }));
      setSelection([]);
      return;
    }
    if (isAsm) {
      const ids = new Set<string>();
      for (const x of selection) if (x.kind === "component" || x.kind === "body") { const top = (x.topId ?? x.compId)?.split("/")[0]; if (top) ids.add(top); }
      if (asmSel) ids.add(asmSel);
      if (!ids.size) return flash(tr("Vyberte komponentu, kterou chcete odebrat (klik v 3D okně nebo ve stromu)."));
      if (!(await ask(tr("Odebrat {0} komponent ze sestavy?", ids.size)))) return;
      commitWith((d) => removeComponents(d, ids).doc);
      setAsmSel(null);
      setSelection([]);
      return;
    }
    if (selection.some((x) => x.kind === "face")) return addWithFaces("deleteFace");
    if (selection.some((x) => x.kind === "body")) {
      const all = new Set(doc.features.map((f) => f.id)); // prvky, jejichž smazání uživatel potvrzuje
      if (!(await askConfirm(tr("Smazat celé těleso, tj. všechny prvky v historii dílu?"), { danger: true }))) return;
      commitWith((d) => ({ ...d, features: d.features.filter((f) => !all.has(f.id)) }));
      setSelection([]);
      return;
    }
    if (selection.length) return flash(tr("Hranu ani bod nelze smazat samostatně – vyberte plochu (Odstranit plochu) nebo prvek v historii."));
    flash(tr("Není co smazat – vyberte prvek v historii, plochu nebo komponentu a stiskněte Delete."));
  };
  const selectFeature = (f: Feature) => {
    // QA3-U06: při čekajícím výběru odkazu klik na pomocný prvek v historii prvek PŘIŘADÍ (neotevře jeho úpravu)
    if (refPick) {
      const w = refPick.want;
      const ref: Ref | null =
        (f.type === "datumPoint" || f.type === "csys") && (w === "point" || w === "vertex" || w === "any")
          ? { kind: "datumPoint", featureId: f.id }
          : (f.type === "datum" || f.type === "csys") && (w === "plane" || w === "face" || w === "any") // TG2-CS-ROVINA: csys = jeho rovina XY
            ? { kind: "datum", featureId: f.id }
            : f.type === "datumAxis" && (w === "axis" || w === "edge" || w === "any")
              ? { kind: "datumAxis", featureId: f.id }
              : null;
      if (ref) return void refPick.onPick(ref);
      return flash(tr("Probíhá výběr odkazu ({0}) – prvek „{1}“ se sem nehodí. Vyberte v modelu, nebo Esc.", refPick.label, f.name));
    }
    if (f.type === "sketch") {
      dropNewPending(doc);
      setActiveId(null);
      setEditBase(null);
      setSketchId(f.id);
      setTool("select");
      setTab("sketch");
    } else if (f.id === activeId) setActiveId(null);
    else beginEdit(f.id, doc);
    // prvek pod posuvníkem stromu (kolo 18): úprava jde, výsledek se ukáže až po posunu posuvníku pod něj
    if (f.rolled) flash(tr("„{0}“ je pod posuvníkem stromu – úpravu uložíte, výsledek se ukáže po posunu posuvníku pod prvek (pravé tlačítko › Vrátit za prvek, nebo Na konec).", f.name));
  };
  /** QA3-U09: první OK nad prvkem s chybou formulář nezavře – ukáže důvod; druhé OK na stejnou chybu ho zavře (záměrné uložení) */
  const okBlocked = useRef<string | null>(null);
  /**
   * PL-017 (vlna 24 kolo 4, x2): OK za probíhajícího / právě spouštěného výpočtu prvku se přijme a formulář se zavře až
   * s výsledkem – chyba nového stavu pak jde cestou QA3-U09 (formulář zůstane otevřený s důvodem). Dřív OK rozhodl podle
   * výsledku PŘEDCHOZÍHO stavu (rozepsaná hodnota zapsaná až tímto OK) – první OK nechal formulář otevřený se starou chybou,
   * nebo zavřel formulář, aniž chyba nového stavu kdy padla do oka. Storno / jiný formulář čekání zruší.
   */
  const [okWait, setOkWait] = useState<string | null>(null);
  const okWaitRef = useRef<string | null>(null);
  const okEditRef = useRef<(waited?: unknown) => void>(() => undefined);
  const okEdit = (waited?: unknown) => {
    const wid = typeof waited === "string" ? waited : undefined; // onClick předá událost – ta se nepočítá
    if (wid !== undefined && wid !== activeId) return; // mezitím jiný formulář
    // GUI16-08 (kolo 16): bez povinného výběru (hrany, plochy…) OK prvek neuloží – formulář zůstane otevřený s hláškou
    const missing = active ? featureMissingInput(active, { noBody: !result?.metrics?.faces }) : null;
    if (missing) {
      okWaitRef.current = null;
      setOkWait(null);
      return flash(missingInputOkText(missing));
    }
    const flushed = flushPending("ok"); // rozepsaná hodnota pole (< 450 ms, bez opuštění pole) patří k úpravě – zapsat před zavřením
    // model nepřepočítaný po zrušení / pádu jádra (stale): výsledek nepřijde – OK nečeká
    const computing = buildBusy() || (!stale && builtKey.current !== geoKey(buildDocViewRef.current));
    if (wid === undefined && activeId && !rollback && core === "ready" && !isAsm && (flushed > 0 || computing)) {
      if (okWaitRef.current === activeId) return; // druhé OK během téhož čekání
      const id = activeId;
      okWaitRef.current = id;
      setOkWait(id);
      flash(tr("OK přijato – formulář se zavře po dokončení výpočtu prvku (Storno = vrátit)."));
      void (async () => {
        let idle = 0;
        for (let i = 0; i < 12_000 && okWaitRef.current === id; i++) {
          await new Promise((r) => setTimeout(r, 50));
          if (!buildBusy() && builtKey.current === geoKey(buildDocViewRef.current)) break;
          idle = buildBusy() ? 0 : idle + 1;
          if (idle >= 20) break; // nic se nepočítá a výsledek k tomuto stavu není (výpočet selhal) – rozhodne OK bez výsledku
        }
        await new Promise((r) => setTimeout(r, 60)); // výsledek stavby se promítne do formuláře (render)
        if (okWaitRef.current !== id) return; // Storno / jiný formulář
        okWaitRef.current = null;
        setOkWait(null);
        okEditRef.current(id);
      })();
      return;
    }
    const st = activeId && !rollback && builtKey.current === geoKey(buildDocViewRef.current) ? result?.status?.find((x) => x.id === activeId) : undefined;
    if (st && !st.ok && st.error) {
      const key = `${activeId}|${st.error}`;
      if (okBlocked.current !== key) {
        okBlocked.current = key;
        return flash(tr("Prvek má chybu: {0} Opravte zadání ve formuláři (znovu OK = uložit i s chybou, Storno = vrátit).", st.error));
      }
    }
    okBlocked.current = null;
    // QA3-U10: nově přidaný prvek – založení, výběry ploch/hran a úpravy polí = jeden krok Zpět (zpět na stav před příkazem)
    if (isNewPending(editBase, activeId)) {
      const base = editBase;
      setHist((h) => {
        const i = h.past.lastIndexOf(base as CadDoc);
        return i >= 0 && i < h.past.length - 1 ? { ...h, past: h.past.slice(0, i + 1) } : h;
      });
    }
    setActiveId(null);
    setEditBase(null);
  };
  okEditRef.current = okEdit;
  const cancelEdit = () => {
    okWaitRef.current = null; // PL-017: Storno zruší čekání OK na výpočet
    setOkWait(null);
    discardPending("field", "cancel"); // Storno: rozepsaná hodnota se do vráceného dokumentu nezapíše
    if (editBase) {
      // QA3-B38: kroky zrušené úpravy zmizí i z historie (Zpět je už znovu nezavede)
      const base = editBase;
      dirty.current = true;
      lastStep.current = { key: null, at: Date.now() };
      setHist((h) => histCancelEdit(h, base));
    }
    setActiveId(null);
    setEditBase(null);
  };
  const featureFormKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (!active) return;
    // Enter patří zaměřenému ovládacímu prvku, včetně Storna, místních voleb a přesunu profilů.
    if (e.key === "Enter") {
      e.stopPropagation();
      return;
    }
    if (e.key !== "Escape" || e.defaultPrevented || e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    // Čekající výběr 3D odkazu má vlastní obsluhu v zachytávací fázi. Jinak Esc odpovídá Stornu i ve vstupním poli.
    e.preventDefault();
    e.stopPropagation();
    cancelEdit();
  };

  // OK27-06: filtr patří běžícímu příkazu; měření začíná s filtrem Vše, i když je mimo něj Komponenta nebo Prvek
  const pickOwner = measure ? "measure" : (activeId ?? (refPick || asmPick ? "ref" : mate ? "mate" : boltPick || springPick.active || repick.active ? "pick" : planePick ? "plane" : null));
  useLayoutEffect(() => pf.setCommand(pickOwner, measure && ["component", "subasm", "feature"].includes(selFilter) ? "all" : undefined), [pickOwner]); // eslint-disable-line react-hooks/exhaustive-deps
  // ---------- výběr v modelu ----------
  const FACE_PICK = new Set<string>(["shell", "hole", "draft", "pushPull", "deleteFace", "offsetFace", "thicken"]);
  const pickMode: PickMode = refPick
    ? "select"
    : isAsm
    ? asmPick || (mate && isKinMode(mate.mode))
      ? "select" // výběr z geometrie / pokročilá vazba: plocha, hrana i vrchol (filtr níže)
      : repick.active && repick.want !== "face"
      ? "select" // ztracená hrana / vrchol vazby: výběr s filtrem hrana / vrchol (selFilter níže)
      : mate || boltPick || springPick.active || repick.active
        ? "asmFace"
        : "select"
    : planePick
      ? "face-plane"
      : measure
        ? "select"
        : active?.type === "fillet" || active?.type === "chamfer"
          ? active.edges === "all"
            ? "none"
            : "edges"
          : active && FACE_PICK.has(active.type)
            ? "faces"
            : active?.type === "ext"
              ? extPickOf(active)?.kind === "faces"
                ? "faces"
                : extPickOf(active)?.kind === "edges"
                  ? "edges"
                  : "select"
              : "select";

  const toggleExtPick = (i: number, kind: "faces" | "edges") => {
    if (active?.type !== "ext") return false;
    const pk = extPickOf(active);
    if (!pk || pk.kind !== kind) return false;
    const cur = (active.data[pk.key] as number[] | undefined) ?? [];
    updateFeature(active.id, { data: { ...active.data, [pk.key]: cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i] } } as Partial<Feature>);
    return true;
  };
  const extPicked = (kind: "faces" | "edges"): number[] => {
    if (active?.type !== "ext") return [];
    const pk = extPickOf(active);
    return pk && pk.kind === kind ? ((active.data[pk.key] as number[] | undefined) ?? []) : [];
  };
  const onPickEdge = (i: number) => {
    if (skHit()) return;
    if (refPick) return void deliverRef({ kind: "edge", index: i }, refPick);
    if (toggleExtPick(i, "edges")) return;
    if (!active || (active.type !== "fillet" && active.type !== "chamfer") || active.edges === "all") return;
    const edges = active.edges.includes(i) ? active.edges.filter((x) => x !== i) : [...active.edges, i];
    updateFeature(active.id, { edges } as Partial<Feature>);
  };
  const sketchOnFace = async (i: number) => {
    const info = await cad.face(i);
    if (!info?.planar) return flash(tr("Skicu lze založit jen na rovinné ploše."));
    createSketch({ kind: "custom", origin: info.origin, normal: info.normal, xDir: info.xDir, label: tr("Plocha {0}", i + 1) });
  };
  const onPickFace = async (i: number, point?: [number, number, number]) => {
    if (skHit()) return;
    if (refPick) return void deliverRef({ kind: "face", index: i, point }, refPick);
    if (planePick) return sketchOnFace(i);
    // prvek rozšíření s vlastním klikem na plochu (tvářecí nástroje plechu: plocha + bod umístění)
    const facePick = active?.type === "ext" && point ? getExtUi(active.ext)?.onFacePick : undefined;
    if (facePick && active?.type === "ext" && point) {
      const patch = await facePick({ f: active, index: i, point });
      if (typeof patch === "string") flash(patch);
      else if (patch) updateFeature(active.id, { data: { ...active.data, ...patch } } as Partial<Feature>);
      return;
    }
    if (toggleExtPick(i, "faces")) return;
    if (active && FACE_PICK.has(active.type)) {
      const cur = ((active as { faces?: number[] }).faces ?? []);
      const faces = cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i];
      updateFeature(active.id, { faces } as Partial<Feature>);
    }
    if (active?.type === "hole" && point) {
      const info = await cad.face(i);
      if (!info) return;
      const n = info.normal;
      const k = [0, 1, 2].reduce((a, b) => (Math.abs(n[b]) > Math.abs(n[a]) ? b : a), 0);
      const axis = (["X", "Y", "Z"] as const)[k];
      const round = (v: number) => Math.round(v * 100) / 100;
      // šikmá plocha (příruba pod 45°): vrtá se kolmo k ní, ne podle nejbližší osy – šikmá díra by v ohnutém plechu neseděla
      const dirDef = Math.abs(n[k]) < 0.99999 ? { kind: "vector" as const, v: n.map((c) => Math.round(c * 1e6) / 1e6) as [number, number, number] } : undefined;
      updateFeature(active.id, { position: point.map(round) as [number, number, number], axis, flip: !dirDef && n[k] < 0, dirDef } as Partial<Feature>);
    }
  };

  // ---------- soubory ----------
  /** závislosti úlohy exportu (export-run.ts): jádro, dokument v okamžiku startu úlohy, zápis do cíle dialogu */
  const exportDeps = (mime = "application/octet-stream"): ExportRunDeps => ({
    kernel: cad,
    doc: () => histRef.current.present,
    docKey: () => docId.current,
    write: (t, data) => writeSaved(t as SavedFile, data as BlobPart, mime),
    cancelKernel: () => cancelRef.current(),
    onProgress: (fn) => cad.onProgress((p) => fn(p && p.phase === "feature" ? { index: p.index, total: p.total, ...(p.name ? { name: p.name } : {}) } : null)),
  });
  const exportDepsRef = useRef(exportDeps);
  exportDepsRef.current = exportDeps;
  /**
   * Soubor › Export 3D (vlna 22, bod 22h): dialog „Uložit jako“ hned (uživatelské gesto), pak úloha ve frontě běhů s fázemi
   * (přestavba, převod, kontrola zpětným načtením – jako textové `export step` –, zápis); stav zůstane v seznamu Exporty;
   * zrušená nebo odmítnutá úloha vybraný soubor nepřepíše ani neodstraní.
   */
  const exportModel = async (format: ExportFormat) => {
    const meta = EXPORTS.find((e) => e.f === format)!;
    flushPending("export");
    // záznam neúspěchu patří své úloze: dalších exportů může mezitím běžet a čekat víc (OK27-08)
    let mine: { format: string; file: string; modelRev: string; t0: number } | null = null;
    try {
      const target = await pickSaveTarget(`${safeName(histRef.current.present.name)}.${meta.ext}`, meta.mime);
      if (!target) return flash(tr("Export {0} zrušen.", meta.label));
      if (!(await waitOutputs(tr("export {0}", meta.label), false, `${meta.label} · ${target.name}`))) {
        void discardEmptyTarget(target);
        return flash(tr("Export {0} zrušen – soubor nebyl zapsán.", meta.label));
      }
      const h = exportRun(appRuns, { format: format as ExportFormat3d, label: `${meta.label} · ${target.name}`, source: "menu", target }, exportDeps(meta.mime));
      const t0 = Date.now();
      mine = { format, file: target.name, modelRev: exportModelRev(histRef.current.present), t0 };
      const r = await h.done;
      if (!r.data) {
        const detail = `${r.check.line} – ${tr("soubor nebyl zapsán")}`;
        const sameRevision = modelId(histRef.current.present).sig === modelId(r.doc).sig;
        recordOutput((cur) => recordExportFailure(cur, { format, file: target.name, state: "error", phase: "verify", error: failText(detail), modelRev: r.modelRev, ms: Date.now() - t0 }));
        if (sameRevision) exportNotes.set(h.id, { level: "error", text: detail, format });
        else flash(detail);
        reportGuiAction({ action: "export", format, phase: "overeni", check: r.check });
        return;
      }
      const bytes = r.data.byteLength;
      // platnost souboru nezkontrolována (ploch nad mez – 22c kolo 7): ℹ s větou, ne ✓
      const check = r.check ? (r.check.ok ? (r.check.level === "note" ? " · ℹ " + r.check.line.replace(/^[✓⚠✗ℹ]\s*/, "") : " · ✓") : " · ⚠ " + r.check.line.replace(/^[✓⚠✗ℹ]\s*/, "")) : "";
      // objemový formát (22c): STEP / BREP – kontrola úlohy (zpětné načtení, ✗ bez tělesa, ⚠ volné plochy); STL / 3MF – složení modelu
      const chk: GuiExportCheck | null = r.check
        ? { level: r.check.level ?? (r.check.ok ? "ok" : "warn"), text: r.check.line, format }
        : await guiExportCheck(cad, histRef.current.present, format, r.data, isAsm ? solidsOfLeaves(leaves, (k) => asmCache.current.get(k)?.metrics) : result?.metrics?.solids !== undefined ? { solids: result.metrics.solids, free: result.metrics.free ?? 0 } : null);
      // záznam exportu s revizí EXPORTOVANÉHO modelu a úplným záznamem úlohy (body 12, 20, 22h – export-run.ts recordExportJob):
      // změnil-li uživatel model během převodu, soubor je ze starší revize – žádná lišta ✓ nad jiným modelem, hláška to řekne
      const rec = { format, file: target.name, job: r, id: h.id, ms: appRuns.get(h.id)?.ms };
      const changed = recordExportJob(histRef.current.present, rec).changed;
      recordOutput((cur) => recordExportJob(cur, rec).doc);
      // posuvník stromu vrácen (kolo 18): soubor nese jen prvky nad posuvníkem – ⚠ s hláškou, nikdy tiše jako úplný model
      const rolled = rollOpenPoint(r.doc);
      exportNotes.set(h.id, changed ? null : rolled ? { level: "warn", text: `⚠ ${rolled}`, format } : chk, fileButtons({ name: target.name, mime: meta.mime, data: r.data as BlobPart }));
      // výsledek je v řádku exportu; hláška jen když říká víc: soubor šel do stažených, nebo už neodpovídá modelu
      if (changed || !target.handle) flash((rolled ? `⚠ ${rolled} · ` : "") + savedFileText(tr("Export {0}", meta.label), target) + ` (${bytes >= 1024 ? `${Math.round(bytes / 1024)} kB` : `${bytes} B`})` + check + (changed ? " · " + tr("⚠ model se během exportu změnil – soubor odpovídá revizi {0}, ne nynějšímu modelu", r.modelRev) : ""));
      track("cad_export", { format });
    } catch (e) {
      // neúspěšný / zrušený export zůstane v dokumentu (bod 22h kolo 7 – cad/export-failures.ts): fáze, chyba, revize, čas
      const { t0, ...rec } = mine ?? {};
      if (mine) recordOutput((cur) => recordExportFailure(cur, { ...(rec as { format: string; file: string; modelRev: string }), ms: Date.now() - t0!, state: isRunCancelled(e) || isCancelled(e) ? "cancelled" : "error", phase: failedPhaseOf(e), error: failText(e) }));
      if (isRunCancelled(e) || isCancelled(e)) flash(tr("Export {0} zrušen – soubor nebyl zapsán.", meta.label));
      else {
        flash((e as Error).message);
        reportGuiAction({ action: "export", format, phase: "zapis" });
      }
    }
  };
  // výsledek kontroly exportu platí jen pro model, ze kterého export vznikl – po změně modelu / záložky zmizí. Klíčem jsou části
  // dokumentu, které určují exportovanou geometrii, ne celý dokument: záznam exportu (recordExport, doc.outputs – bod 20) mění
  // dokument hned po exportu a lišta s výsledkem kontroly by jinak zmizela dřív, než ji uživatel uvidí.
  useEffect(() => exportNotes.clear(), [doc.features, doc.components, doc.variables, doc.bindings, doc.configs, doc.activeConfig]);
  /** Data ▸ Export ▸ Textový skript: dokument jako textové příkazy `.mcad.txt` (cad/doc-script.ts) */
  const exportScript = async () => {
    if (!(await waitOutputs(tr("export skriptu")))) return flash(tr("Export skriptu zrušen."));
    try {
      const { scriptOfDoc } = await import("./doc-script-host");
      const r = await scriptOfDoc(doc, {}, drawEnvRef.current); // čísla vybraných hran / ploch a klíče vygenerovaných pozic ověří jádro
      const saved = await saveFile(`${safeName(doc.name)}.mcad.txt`, r.text, "text/plain");
      flash(saved ? tr("Textový skript uložen: {0} ({1} řádků){2}", saved.name, r.stats.lines, r.notes.length ? tr(" – poznámek {0}: vypíše je příkaz „export skript“ v konzoli", r.notes.length) : "") : tr("Export skriptu zrušen."));
    } catch (e) {
      flash((e as Error).message);
      reportGuiAction({ action: "export", format: "txt", phase: "zapis" });
    }
  };
  /** cíl posledního uložení projektu (Ctrl+S pak ukládá bez dotazu; „Uložit jako…“ se zeptá znovu) */
  const projectTarget = useRef<SavedFile | null>(null);
  /** R26: cíl uložení patří dokumentu – Ctrl+S v jiné kartě nesmí přepsat soubor dílu, který se ukládal naposledy */
  const projectTargets = useRef(new Map<string, SavedFile | null>());
  /** hlášení po uložení – soubor bez dat některého importu (data nejsou v paměti) se ohlásí, ne tiše uloží */
  const savedText = (name: string) => {
    const lost = missingBlobFiles(doc);
    return lost.length ? tr("Uloženo: {0} – BEZ dat souborů {1} (nejsou v paměti). Otevřete je znovu a uložte projekt ještě jednou.", name, lost.join(", ")) : tr("Uloženo: {0}", name);
  };
  /**
   * Uložení z dokončeného stavu (vlna 22, bod 12): rozepsané změny se zapíšou, uložení počká na frontu běhů a stavbu
   * (chip se Zrušit) a soubor nese revizi modelu (`modelRev`, engine/project-json.ts) – uloží se dokument po běhu, ne před ním.
   */
  const saveProjectAs = async () => {
    flushPending("save");
    const t = await pickSaveTarget(`${safeName(histRef.current.present.name)}.mcad`, "application/json");
    if (!t) return;
    if (!(await waitOutputs(tr("uložení"), true))) {
      return flash(tr("Uložení zrušeno – soubor nebyl zapsán."));
    }
    const d = histRef.current.present;
    const p = projectJson(d, 1, [], await shapesFor(d));
    await writeSaved(t, (await packProject(new TextEncoder().encode(p.json))) as BlobPart, "application/json");
    projectTarget.current = t.handle ? t : null;
    projectTargets.current.set(docId.current, projectTarget.current);
    if (d === histRef.current.present) dirty.current = false;
    savedJson.current = JSON.stringify(d);
    familySaved.current(docId.current, d);
    flash(`${savedText(t.name)} · ${tr("model")} ${p.modelRev}`);
  };
  const saveProject = async () => {
    flushPending("save"); // rozepsané pole / list výkresu patří do ukládaného souboru (i Ctrl+S, tlačítko Uložit)
    const t = (projectTarget.current = projectTargets.current.get(docId.current) ?? null);
    if (t?.handle) {
      if (!(await waitOutputs(tr("uložení"), true))) return flash(tr("Uložení zrušeno."));
      try {
        const d = histRef.current.present;
        const p = projectJson(d, 1, [], await shapesFor(d));
        await writeSaved(t, (await packProject(new TextEncoder().encode(p.json))) as BlobPart, "application/json");
        if (d === histRef.current.present) dirty.current = false;
        savedJson.current = JSON.stringify(d);
        familySaved.current(docId.current, d);
        flash(`${savedText(t.name)} · ${tr("model")} ${p.modelRev}`);
        return;
      } catch {
        projectTargets.current.delete(docId.current);
        projectTarget.current = null; // soubor už není dostupný → zeptat se znovu
      }
    }
    await saveProjectAs();
  };
  const limitOf = useCallback((d: CadDoc, r: readonly Right[]) => (engineRef.current ? limitFor({ ws: engineRef.current.ws, kernel: cad }, d, r) : {}), []);
  /** Sdílet: z dokončeného stavu (rozepsané změny zapsané, fronta a stavba doběhly) – jinak se dialog neotevře */
  const openShare = () => void (permit("share") && waitOutputs(tr("sdílení"), true).then((ok) => (ok ? setShareOpen(true) : flash(tr("Sdílení zrušeno.")))));
  // ---------- živý sdílený odkaz (vlna 24 kolo 5, K13) ----------
  // jedno místo pro všechny zápisy: po každé změně dokumentu / záložek relace sama zjistí rozdíl proti společnému stavu
  const liveCtl = useLive({
    toViewer: (hash) => toViewer(hash),
    tabs: () => (docTabsRef.current.length ? docTabsRef.current : fallbackTabs()),
    tabId: () => tabIdRef.current,
    activeEntry: () => docEntryId(docTabsRef.current.length ? docTabsRef.current : fallbackTabs(), tabIdRef.current),
    present: () => histRef.current.present,
    // Změna i přepnutí záložky se vykreslí hned (flushSync): když agent pošle změnu a vzápětí přepnutí záložky, přepnutí
    // dřív vzalo záložky z minulého vykreslení a poslední změna sledujícímu zmizela (vlna 26, M26-01)
    apply: (r) =>
      flushSync(() => {
        setDocTabs(r.tabs as DocTab[]);
        if (r.tabId) activateTab(r.tabId, r.tabs as DocTab[]);
        else if (r.rebase) {
          // L11: kolegova změna i do kroků Zpět/Znovu – Ctrl+Z vrátí jen můj krok
          const { prev, next } = r.rebase;
          setHist((h) => rebaseHist(h, prev, next));
          setEditBase((b) => (b ? rebaseDoc(b, prev, next) : b)); // Storno rozpracované úpravy kolegovu změnu nevrátí
        } else if (r.present) {
          const next = r.present;
          setHist((h) => ({ ...h, present: next }));
        }
      }),
    activate: (id) => flushSync(() => activateTab(id)),
    camera: () => vp.current?.viewState?.() ?? null,
    setCamera: (c) => {
      if (c && typeof c === "object") vp.current?.setViewState?.(c as Parameters<NonNullable<ViewportHandle["setViewState"]>>[0]);
    },
    screenOf: (p) => vp.current?.screenOfPoint?.(p) ?? null,
    flash: (m) => flash(m),
    loaded: () => loaded.current,
    openShare: () => openShare(),
    hasContent: (d) => docHasContent(d),
  });
  liveJoinRef.current = liveCtl.askJoin;
  const { local: liveLocal, setTab: liveSetTab, cursor3d: liveCursor3d, status: liveStatus } = liveCtl;
  useEffect(() => liveLocal(), [hist.present, docTabs, tabId, liveLocal]);
  useEffect(() => liveSetTab(tabId), [tabId, liveSetTab, liveStatus]);
  useEffect(() => liveCursor3d(cursor), [cursor, liveCursor3d]);
  // kdo co upravuje (L3): prvek ve formuláři / skica a vybrané prvky – ostatní vidí rámeček ve stromu
  const liveSetFocus = liveCtl.setFocus;
  useEffect(() => liveSetFocus({ edit: sketchId ?? activeId ?? null, sel: featSel ? Object.keys(featSel) : [] }), [sketchId, activeId, featSel, liveSetFocus, liveStatus]);
  liveTextRef.current = liveCtl.textCommand;
  // OTISK (K13): po přepočtu otisk geometrie (revize modelu, objem, plochy, hrany) do živé relace – týž model jinak spočítaný → ⚠ oběma
  const liveSetFp = liveCtl.setFingerprint;
  useEffect(() => {
    if (liveStatus !== "live") return;
    const d = histRef.current.present;
    const full = !!result && resultFor.current?.key === docId.current && resultFor.current.geo === geoKey(d);
    liveSetFp(full ? makeFp(tabIdRef.current, modelRev(d), result?.metrics) : null);
  }, [result, liveStatus, liveSetFp]);
  // ukázat prstem dlouhým stiskem (L5): kontextová nabídka téhož stisku se neotevře
  useLayoutEffect(() => {
    if (ctx && liveCtl.justPinged()) setCtx(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx]);
  // příchod přes /l#KÓD: úvodní obrazovka by zakryla dialog připojení i model kolegy
  useEffect(() => {
    if (liveStatus === "ask" || liveStatus === "joining") setStartOpen(false);
  }, [liveStatus]);
  const liveStart = liveCtl.start;
  useEffect(() => {
    setShareLive(() => {
      setShareOpen(false);
      void liveStart();
    });
    return () => setShareLive(null);
  }, [liveStart]);
  const newAssembly = (withCurrent = false) => {
    const a = emptyAssembly(withCurrent ? tr("Sestava – {0}", doc.name) : tr("Nová sestava"));
    if (withCurrent && !isAsm && doc.features.length) a.components = [componentFor(doc, null)];
    openDocInTab(a);
  };
  /** aktivní díl do sestavy v jiné kartě (null = nová) – sestava se rovnou otevře, vložený díl je krok Zpět (LI27-03) */
  const putInAssembly = (asmTab: string | null) => {
    flushPending("tab");
    if (!asmTab) return newAssembly(true);
    const d = histRef.current.present;
    const beside = Math.round((vp.current?.bounds()?.radius ?? 50) * 2.4);
    const list = snapshotTabs(docTabsRef.current);
    const t = list.find((x) => x.id === asmTab);
    if (!t || t.hist.present.kind !== "assembly") return;
    const c = componentFor(d, t.hist.present, beside * (t.hist.present.components?.length ?? 0));
    const next = { ...t.hist.present, components: [...(t.hist.present.components ?? []), c] };
    dirty.current = true;
    cameraMemory.drop(t.docId); // starý pohled sestavy by nový díl nechal mimo okno
    fitWhenShown(vp, c.placement.position, 0);
    activateTab(asmTab, list.map((x) => (x.id === asmTab ? { ...x, hist: { past: [...x.hist.past.slice(-80), x.hist.present], present: next, future: [] } } : x)));
    setAsmSel(c.id);
    flash(tr("Díl „{0}“ je v sestavě „{1}“. Táhněte ho na místo, nebo ho spojte vazbou.", d.name, next.name));
  };
  const atOrigin = useInsertAtOrigin();
  const toAsmMenu = !isAsm && !asmStack.length && doc.kind !== "draft" && doc.features.length ? () => toAssemblyMenu(tabStrip, putInAssembly) : null;
  /** výchozí název nového dokumentu, který ještě žádná záložka nemá: „Nový díl“, „Nový díl 2“, „Nový díl 3“… */
  const freshName = (base: string) => {
    const taken = new Set([histRef.current.present.name, ...docTabsRef.current.map((t) => t.title)]);
    if (!taken.has(base)) return base;
    for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`)) return `${base} ${n}`;
  };
  const freshNameRef = useRef(freshName);
  freshNameRef.current = freshName;
  const newDoc = () => openDocInTab(newPartDoc(freshName(tr("Nový díl"))));
  const newDraft = () => openDocInTab(emptyDraftDoc(freshName(tr("Nový 2D výkres"))));
  /** skica z 2D výkresu (DD27-10): do otevřeného dílu jako další prvky, jinak nový díl v nové záložce */
  const partFromDraft = async (p: import("@/cad/draft/commands").DraftPart) => {
    const { withFeatures } = await import("@/cad/draft/w27vykres2d/part-doc");
    const t = p.into ? docTabsRef.current.find((x) => x.kind === "part" && x.hist.present.name === p.into) : undefined;
    if (p.into && !t) return flash(tr("díl „{0}“ není otevřený", p.into));
    if (t) {
      activateTab(t.id);
      commitWith((d) => withFeatures(d, p.name, p.features));
    } else openDocInTab(withFeatures(null, p.name, p.features));
    setTimeout(() => vp.current?.setView("iso"), 900);
    flash(p.features.length > 1 ? tr("Hotovo: z výkresu je 3D díl. Tloušťku změníte ve stromu dvojklikem.") : tr("Skica z výkresu je ve stromu. Vyberte ji a dejte Vysunout nebo Rotovat."));
  };
  /** `insert` = v sestavě vložit jako komponentu (Vložit díl / model, přetažení do sestavy; výchozí v sestavě), jinak otevřít v nové záložce;
   *  `asSketch` = DXF / DWG do 3D skice místo 2D výkresu */
  const openFile = async (file: File, opts: { insert?: boolean; asSketch?: boolean } = {}): Promise<void> => {
    const asSketch = !!opts.asSketch;
    const toAsm = (opts.insert ?? isAsm) && isAsm && !drawAfterImport.current;
    const ext = ownExt(file.name.split(".").pop()?.toLowerCase() ?? "");
    // DXF / DWG → 2D výkres v nové záložce (průběh, Zrušit); do 3D skici jen volbou (Skica ▸ Import DXF, tlačítko v hlášce)
    if (ext === "dxf" || ext === "dwg") {
      const io = await import("./draft/ui-io");
      if (!asSketch) return io.openDraftFile(file, { openDoc: (d) => void openDocInTabRef.current(d), flash, asSketch: (f) => void openFileRef.current(f, { asSketch: true }) });
      if (ext === "dwg") {
        const f = await io.dwgAsDxf(file, flash);
        return f ? openFile(f, { asSketch: true }) : undefined;
      }
    }
    if (ext === "mcad" || ext === "json") {
      try {
        const { raw, doc: d } = await (await import("@/cad/w28rychlost/open-again")).openProject(file); // stejný soubor podruhé v relaci se znovu nečte (VE28-13)
        offerUnsent(raw); // vlna 28: hlášení, která agent neodeslal
        if (toAsm && d.kind !== "assembly" && d.kind !== "draft") {
          insertPart(d, tr("Díly"));
          flash(tr("Díl {0} vložen do sestavy.", d.name));
          return;
        }
        await warmDoc(d); // velká sestava: rozklad a otisky po kouscích, ne naráz v překreslení (VE28-02)
        openDocInTab(d);
        setTimeout(() => familyRef.current?.opened(), 0); // otevřený soubor nemá neuložené změny
        flash(file.size > 2 * 1048576 ? importStartText(d.name, file.size) : tr("Otevřeno: {0}", d.name));
        if (file.size > 2 * 1048576) pendingImport.current = { docId: docId.current, name: d.name, t0: Date.now(), kind: d.kind === "assembly" ? "asm" : "part", bytes: file.size };
        if (drawAfterImport.current) {
          drawAfterImport.current = false;
          setTimeout(() => openDrawingTabRef.current(), 1500);
        }
      } catch {
        flash(tr("Soubor není platný projekt Mnástrojárna CAD."));
      }
      return;
    }
    flash(tr("Načítám {0}…", file.name));
    const openedAt = Date.now(); // doba otevření včetně čtení souboru a struktury sestavy
    try {
      const res = await prepareImport(file);
      if (res.kind === "unsupported" && res.title) reportGuiAction({ action: "import", format: file.name, phase: "nacteni" }); // poškozený soubor (ne nepodporovaný formát)
      if (res.kind === "unsupported") return setNotice({ title: res.title ?? tr("Formát .{0} nelze otevřít přímo", ext), body: res.message });
      if (res.kind === "assembly") {
        // velká sestava STEP: sestava komponent (díly se čtou zvlášť a postupně); v otevřené sestavě jako podsestava
        await warmDoc(res.doc);
        if (toAsm) insertComponent(subassemblyComponent(res.doc));
        else openDocInTab(res.doc);
        pendingImport.current = { docId: docId.current, name: file.name, t0: openedAt, kind: "asm", bytes: file.size };
        flash(res.note);
        track("cad_import", { format: "step-asm" });
        return;
      }
      const base = isAsm || doc.kind === "draft" || docHasContent(doc) ? emptyDoc(file.name.replace(/\.[^.]+$/, "")) : { ...doc, name: doc.name === "Nový díl" ? file.name.replace(/\.[^.]+$/, "") : doc.name };
      if (res.kind === "body" && toAsm) {
        insertComponent({ id: uid(), name: res.fileName.replace(/\.[^.]+$/, ""), source: { kind: "file", fileName: res.fileName, format: res.format, data: res.data }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] }, group: "Díly", color: "#9fb4c8", ...paintDoc(res.paint) });
        pendingImport.current = { docId: docId.current, name: file.name, t0: Date.now(), kind: "asm", bytes: file.size };
        flash(importStartText(file.name, file.size));
        return;
      }
      if (res.kind === "body") {
        const f: Feature = { id: uid(), name: `Import ${res.fileName}`, type: "import", fileName: res.fileName, format: res.format, data: res.data };
        if (res.ref && f.type === "import") f.ref = true; // A5 (w24r4): velká síť = referenční síť
        openDocInTab({ ...base, kind: "part", ...paintDoc(res.paint), features: [...base.features, f] }); // každý model ve vlastní záložce
        // úspěch se ohlásí až po výpočtu a zobrazení (settleImport); do té doby průběh s časem a Zrušit
        pendingImport.current = { docId: docId.current, name: file.name, t0: Date.now(), kind: "part", featureId: f.id, bytes: file.size, ...(res.pmi && !docHasContent(base) ? { pmi: true as const } : {}) };
        flash(res.note ? `${res.note} ${importStartText(file.name, file.size)}` : importStartText(file.name, file.size));
        if (drawAfterImport.current) {
          drawAfterImport.current = false;
          setTimeout(() => openDrawingTabRef.current(), 1800);
        }
      } else {
        const f: Feature = { id: uid(), name: res.name, type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: res.entities };
        openDocInTab({ ...base, kind: "part", features: [...base.features, f] }); // jako model: prázdnou záložku použije, jinak nová (dřív stejný název souboru přepsal otevřený díl / sestavu)
        setSketchId(f.id);
        setTool("select");
        setTab("sketch");
        flash(res.note ?? tr("Výkres načten jako skica ({0} entit).", res.entities.length));
      }
      track("cad_import", { format: ext ?? "" });
    } catch (e) {
      if (isCancelled(e)) flash(tr("Otevírání souboru {0} zrušeno.", file.name)); // Zrušit při čtení struktury sestavy STEP
      else {
        flash((e as Error).message || tr("Soubor se nepodařilo načíst."));
        reportGuiAction({ action: "import", format: file.name, phase: "nacteni" });
      }
    }
  };
  const openFileRef = useRef(openFile); // volba „Otevřít jako 3D skicu“ po otevření 2D výkresu – aktuální dokument
  openFileRef.current = openFile;
  // přetažení souborů do okna: každý se otevře ve vlastní záložce (bez výchozího chování prohlížeče = nové okno)
  const [dropHint, setDropHint] = useState(false);
  const hasFiles = (dt: DataTransfer) => dt.types.includes("Files") || Array.from(dt.items ?? []).some((i) => i.kind === "file");
  const onDragOver = (e: React.DragEvent) => {
    if (hasFiles(e.dataTransfer)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      if (!dropHint) setDropHint(true);
    }
  };
  /** soubory z přenosu – z průzkumníka (files) i z Outlooku / jiných aplikací (items) */
  const filesOf = (dt: DataTransfer): File[] => {
    const out: File[] = Array.from(dt.files ?? []);
    if (!out.length) for (const it of Array.from(dt.items ?? [])) if (it.kind === "file") { const f = it.getAsFile(); if (f) out.push(f); }
    return out;
  };
  const onDrop = async (e: React.DragEvent) => {
    const files = filesOf(e.dataTransfer);
    e.preventDefault();
    setDropHint(false);
    if (!files.length) return flash(tr("Přetažený obsah neobsahuje soubor – u Outlooku přetáhněte přílohu, ne text zprávy; případně ji nejdřív uložte na plochu."));
    setStartOpen(false);
    for (const f of files) await openFile(f);
  };
  const toRfq = async () => {
    try {
      flash(tr("Ukládám model STEP a otevírám e-mail…"));
      const buf = await cad.exportFile(doc, "step");
      const file = `${safeName(doc.name)}.step`;
      download(file, () => buf, "application/step");
      track("cad_to_rfq");
      const mail = rfqMail(SALES.email, doc.name, file);
      // automatizace (QA-3 SITE-UI-001): poštovní program se neotevírá – návrh e-mailu je v hlášce i v [data-rfq-mail]
      if (isAutomation()) {
        document.body.dataset.rfqMail = mail.href;
        return flash(tr("STEP {0} stažen – e-mail se v automatizaci neotevírá (dotaz prohlížeče na poštovní program), pošlete ho na {1}.", file, SALES.email));
      }
      setTimeout(() => {
        window.location.href = mail.href;
      }, 600);
    } catch (e) {
      flash((e as Error).message);
      reportGuiError("export.step-mail", e);
    }
  };
  // REG4-3-6: tatáž ukázka podruhé = „Příruba DN50 (2)“ (stejné pravidlo jako text `ukázka`, engine/runs.ts)
  const openExampleDoc = (doc: CadDoc) => openDocInTab(((d) => ({ ...d, name: uniqueTabTitle(d.name, docTabsRef.current.filter((t) => t.id !== tabIdRef.current || docHasContent(histRef.current.present)).map((t) => t.title)) }))(doc));
  /** ukázka: malá hned, velká se stáhne (průběh a Zrušit v ukazateli výpočtu) */
  const loadExample = async (ex: Example) => {
    if (ex.make) return openExampleDoc(ex.make());
    const net = new AbortController();
    const run = beginOpen("example", 1, () => net.abort());
    try {
      const d = await loadExampleFile(ex.file!, { signal: net.signal, onBytes: (got, total) => run.step(got, undefined, total) });
      run.end();
      openExampleDoc(d);
      preloadSheets(d);
      setExplode(ex.explode ?? 0); // obsah uvnitř (soukolí, kroky nástroje) je vidět hned; Zobrazení › Složit
    } catch (e) {
      run.end();
      if (net.signal.aborted) return flash(tr("Stahování ukázky zrušeno."));
      flash((e as Error).message);
      reportGuiError("open.example", e);
    }
  };

  // ---------- nástroje ----------
  const toggleMeasure = () => {
    setMeasure((m) => !m);
    setMeasureSel([]);
    dropMeasure();
    setActiveId(null);
  };
  const toggleSection = () => {
    if (section) return setSection(null);
    setSection(defaultSection(result?.mesh ?? null, isAsm ? asmViews : undefined)); // střed modelu – i sestavy
  };
  const view = (v: ViewName) => vp.current?.setView(v);

  // ---------- klávesy ----------
  // Posluchač je na okně jeden stálý (zaregistrovaný při připojení) a aktuální obsluhu čte přes ref – jako výkres
  // (drawing-workspace.tsx) a Modal (ui.tsx). Dřív se odregistroval a znovu zaregistroval po každém vykreslení: když
  // stejnou klávesu dřív obsloužil posluchač podřízené komponenty (Esc v kontextové nabídce = setCtx(null)), aplikace se
  // ještě během téže klávesy překreslila, její posluchač se odebral a ten nový už prohlížeč pro tuto událost nevolá – Esc
  // pak jen zavřel nabídku a výběr ve stromu zůstal (další klik na řádek ho zrušil). V produkčním buildu je nabídka
  // před aplikací vždy (efekty potomků běží dřív); ve vývojovém režimu StrictMode efekty nabídky zopakuje a pořadí obrátí.
  const onKeyRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onKeyRef.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // obsluha s aktuálním stavem: v layout efektu, tj. hned při zápisu vykreslení – platí i pro překreslení během téže klávesy
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (askBusy() || gearWizardBusy()) return; // otevřený dotaz na stránce (potvrzení…) blokuje zkratky jako systémové okno – druhé Delete nepoloží druhý dotaz
      const field = (e.target as HTMLElement)?.closest?.("input,textarea,select") as HTMLElement | null;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (field) {
        if (e.key === "Escape") field.blur(); // Esc opustí textové pole, další Esc už ruší výběr
        // Ctrl/Cmd+S i s fokusem v poli (vlna 22 kolo 6, bod 22e): rozepsaná hodnota se zapíše (flush) a projekt se uloží –
        // dřív zkratka v poli skončila tady a prohlížeč nabídl „Uložit stránku“, soubor zůstal bez změny
        if (mod && !e.shiftKey && !e.altKey && k === "s") {
          e.preventDefault();
          flushPending("save");
          void saveProject();
        }
        // QA3-B54: Ctrl+O i s fokusem v poli (nová záložka dá fokus do názvu dokumentu) – jinak klávesa tiše propadla
        if (mod && !e.shiftKey && !e.altKey && k === "o") {
          e.preventDefault();
          openPicker();
        }
        return;
      }
      if (mod && e.shiftKey && k === "k") {
        e.preventDefault();
        setAgentOpen(true);
        return;
      }
      if (mod && e.shiftKey && k === "l") {
        e.preventDefault();
        setHintsOn((v) => !v);
        return;
      }
      if (mod && k === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && k === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && k === "s") {
        e.preventDefault();
        flushPending("save");
        void saveProject();
        return;
      }
      if (mod && k === "o") {
        e.preventDefault();
        openPicker();
        return;
      }
      if (mod && k === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (mod && k === ",") {
        e.preventDefault();
        setSettingsOpen(true);
        return;
      }
      if (mod && k === "l") {
        e.preventDefault();
        setLibraryOpen((v) => (v ? null : {}));
        return;
      }
      // „Pokračovat v práci [Esc]“ na úvodní obrazovce: klávesa platí i doopravdy (otevřený dialog nad ní se zavře první)
      if (startOpen && !mod && !e.altKey && e.key === "Escape" && !document.querySelector("[data-modal-backdrop]")) return setStartOpen(false);
      if (sketchId) return;
      // vlastní zkratky s Ctrl / Alt (Nastavení → Klávesové zkratky) – dřív se sem kombinace vůbec nedostaly (B53)
      const modded = mod || e.altKey;
      if (!modded && e.key === "Escape") {
        if (mate) setMate(null);
        if (boltPick) setBoltPick(null);
        else if (springPick.open) springPick.cancel();
        else if (asmSel) setAsmSel(null);
        if (active) cancelEdit();
        setPlanePick(false);
        setMeasure(false);
        setMeasureSel([]);
        setMeasureRes(null);
        setSelection([]);
        setGizmoOn(null);
        setCtx(null);
        setHud(null);
        setInspect(null);
        return;
      }
      // QA3-U41: Enter na zaměřeném tlačítku volby (typ svaru, operace… – Seg s aria-pressed) volbu aktivuje, nepotvrzuje celý dialog
      const onButton = (e.target as HTMLElement)?.closest?.("button[aria-pressed],[role='radio'],[role='tab']");
      if (!modded && e.key === "Enter" && active && !onButton) return okEdit();
      if (!modded && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        return deleteSelection();
      }
      // zkratky prvků rozšíření (Shift+F příruba plechu, Shift+W svar…) – stejná akce jako tlačítko na pásu karet
      if (!modded && e.shiftKey && e.key.length === 1) {
        const want = `SHIFT+${e.key.toUpperCase()}`;
        const def = visibleExt().find((d) => d.kbd && d.kbd.replace(/\s+/g, "").toUpperCase() === want);
        if (def) {
          e.preventDefault();
          return addExt(def);
        }
      }
      // zkratky dle nastavení (Nastavení → Klávesové zkratky)
      const sc = prefs.shortcuts;
      const combo = keyCombo(e).toUpperCase();
      // přesná shoda má přednost; samotný Shift+písmeno platí i pro zkratku bez Shiftu, jen když přesná shoda není
      const exact = Object.values(sc).some((v) => shortcutMatch(v, combo, false));
      const is = (id: string) => shortcutMatch(sc[id], combo, !exact);
      if (modded) {
        if (!Object.values(sc).some((v) => shortcutMatch(v, combo, false))) return;
        e.preventDefault(); // přiřazená kombinace nesmí spustit funkci prohlížeče
      }
      const viewIds: [string, ViewName][] = [["view.iso", "iso"], ["view.front", "front"], ["view.top", "top"], ["view.right", "right"], ["view.back", "back"], ["view.bottom", "bottom"], ["view.left", "left"]];
      for (const [id, v] of viewIds) if (is(id)) return view(v);
      if (is("view.fit")) vp.current?.fit();
      if (is("feature.extrude") && !isAsm) addFeature("extrude");
      if (is("feature.hole") && !isAsm) addFeature("hole");
      // zaoblení / sražení: vybrané hrany se použijí rovnou (stejně jako tlačítko na pásu karet)
      if (is("feature.fillet") && !isAsm) (selEdges.length ? addWithEdges("fillet") : addFeature("fillet"));
      if (is("feature.chamfer") && !isAsm) (selEdges.length ? addWithEdges("chamfer") : addFeature("chamfer"));
      // nová skica: na vybrané rovinné ploše hned, jinak nabídka rovin u kurzoru (dřív vždy mlčky rovina XY)
      if (is("sketch.new") && !isAsm) {
        if (selFaces.length === 1) void sketchOnFace(selFaces[0]);
        else setCtx({ x: lastPtr.current?.x ?? window.innerWidth / 2, y: lastPtr.current?.y ?? window.innerHeight / 3, entries: sketchPlanes });
      }
      if (is("tool.measure")) toggleMeasure();
      if (is("tool.section")) toggleSection();
      if (is("view.ortho")) setPref("ortho", !prefs.ortho);
      if (modded) return;
      if (k === "g" && isAsm && asmSel) (gizmoOn ? setGizmoOn(null) : startCompGizmo(asmSel)); // stejná kontrola ukotvení jako tlačítko
      if (k === "r" && gizmoOn) setGizmoOn({ ...gizmoOn, mode: gizmoOn.mode === "translate" ? "rotate" : "translate" });
    };
    onKeyRef.current = onKey;
  });

  const sketch = doc.features.find((f) => f.id === sketchId) as Extract<Feature, { type: "sketch" }> | undefined;
  // NA28-01: model pod skicou – jen když je postavený přesně stav před ní
  const beforeKey = useMemo(() => (sketchId ? geoKey(buildDocView) : null), [sketchId, buildDocView]);
  const underKey = sketch && !isAsm && result?.mesh && builtKey.current === beforeKey ? beforeKey : null;
  const sketchEdges = useSketchEdges(cad.sketchEdges, buildDocView, sketch?.plane, underKey);
  const pickUi = usePickUi();
  const pickedSketches = useMemo(() => {
    const roles = active ? sketchRoles(active) : [];
    if (active && roles.length && pickUi.all) return new Set(doc.features.slice(0, doc.features.indexOf(active)).map((f) => f.id));
    return new Set(active ? roles.flatMap((r) => picksOf(active, r.id).map((p) => p.sketchId)) : skPick ? [skPick.sketchId] : []);
  }, [active, doc.features, pickUi.all, skPick]);
  const sketchesForView = useMemo(
    () =>
      doc.features.filter(
        (f): f is Extract<Feature, { type: "sketch" }> =>
          f.type === "sketch" &&
          !f.suppressed &&
          (f.id === activeId ||
            pickedSketches.has(f.id) ||
            !doc.features.some((x) => ((x.type === "extrude" || x.type === "revolve") && x.sketchId === f.id) || (x.type === "sweep" && x.profileId === f.id) || (x.type === "loft" && x.sketchIds.includes(f.id)))),
      ),
    [doc.features, activeId, pickedSketches],
  );
  const sketchSnaps = useSketchSnaps();
  useEffect(() => hydrateSnaps(), []);
  // přepnutí AV na pásu skici se zapíše do Nastavení → Skica „Automatické vazby“ (jeden stav – B52)
  useEffect(() => {
    const auto = getSketchSnaps().auto;
    if (auto !== prefs.autoConstraints) setPref("autoConstraints", auto);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sketchSnaps.auto]);
  const datums = useMemo<Datum[]>(
    () => doc.features.flatMap((f) => (f.type === "datum" && !f.suppressed ? [{ id: f.id, name: f.name, origin: f.origin, normal: f.normal, xDir: f.xDir, size: f.size }] : [])),
    [doc.features],
  );
  // pomocné osy / body / souřadné systémy – řeší je jádro nad postaveným tělesem
  const [datumGfx, setDatumGfx] = useState<DatumGfx[]>([]);
  useEffect(() => {
    if (isAsm || !doc.features.some((f) => f.type === "datumAxis" || f.type === "datumPoint" || f.type === "csys")) {
      setDatumGfx((v) => (v.length ? [] : v));
      return;
    }
    let dead = false;
    cad.datumGfx(doc).then((list) => !dead && setDatumGfx(list.map((x) => x.gfx)), (bug0) => quiet(bug0, "cad-app.CadApp.4", undefined));
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, doc.features, isAsm]);
  const setSketchEntities = useCallback(
    (entities: SketchEntity[], record = true) => {
      if (!sketchId) return;
      const next = { ...doc, features: doc.features.map((f) => (f.id === sketchId ? ({ ...f, entities } as Feature) : f)) };
      (record ? commit : live)(next);
    },
    [doc, sketchId, commit, live],
  );
  /** změna skici z editoru: entity + vazby + kóty najednou */
  const setSketchPatch = useCallback(
    (patch: SketchPatch, record = true) => {
      if (!sketchId) return;
      // podklad skici jde do doc.underlays, ne do prvku; funkčně nad aktuálním dokumentem a jen dokud v něm skica je –
      // zpožděný zápis (načtení podkladu) po zavření skici / přepnutí záložky nepřepíše jiný dokument
      (record ? commitWith : liveWith)((d) => (d.features.some((f) => f.id === sketchId) ? applySketchPatch(d, sketchId, patch) : d));
    },
    [sketchId, commitWith, liveWith],
  );

  const mat = MATERIALS.find((m) => m.id === doc.material) ?? MATERIALS[0];
  /** hmotnost dílu (vlastní hustota / ruční hmotnost před třídou); undefined = neznámá */
  const partKg = result?.metrics ? pieceMass(doc, result.metrics.volume) : undefined;
  /** výkres pro textové příkazy a window.mcad.exportDrawing: hmotnost, kusovník a pozice jako ve výkresovém prostředí */
  const drawEnvRef = useRef<DrawingExtras>({});
  // prvky, které se nepostavily = otevřený bod výstupu výkresu (R21, kolo 6 R4O1-17 – window.mcad.exportDrawing jako text)
  const failedNow = isAsm ? [] : (result?.status ?? []).filter((x) => !x.ok && !x.suppressed).map((x) => ({ name: doc.features.find((f) => f.id === x.id)?.name ?? x.id, error: x.error ?? "" }));
  const openNow = isAsm ? [] : featureOpenPoints(doc, result?.status); // kolo 17 (S17-11): svar bez opory = otevřený bod výkresu
  drawEnvRef.current = isAsm ? { ...asmMass(doc, bom), bom: bom.map(bomItemOf), get balloons() { return balloonItems(); }, ...asmStaleNow } : { massKg: densityConfirmed(doc) ? partKg : undefined, ...(!densityConfirmed(doc) && partKg !== undefined ? { massAssumedKg: partKg } : {}), ...(failedNow.length ? { failed: failedNow } : {}), ...(openNow.length ? { open: openNow } : {}) };
  // dotyk komponent spoje u značek svarů (vlna 24, kolo 6 – R4O2-6): window.mcad.exportDrawing / drawingStatus jako výkres v okně
  if (isAsm) drawEnvRef.current.weldClearance = (req) => cad.clearance(req);
  const m = result?.metrics;
  const errors = result?.status.filter((s) => !s.ok) ?? [];
  const warnings = result?.status.filter((s) => s.ok && s.warning) ?? [];
  const geomBad = !isAsm && result?.metrics && (result.metrics.valid === false || result.metrics.solids === 0);
  // vlna 22: platnost tělesa, která se nekontrolovala (velké těleso), se ukáže – neprovedená kontrola není „v pořádku“
  const geomUnchecked = !isAsm && !!result?.metrics && !geomBad && result.metrics.valid === undefined;
  const bg = !BACKGROUNDS[prefs.bg] || prefs.bg === "auto" ? { label: BACKGROUNDS.auto.label, css: BG_AUTO[uiTheme], dark: uiTheme === "dark" } : BACKGROUNDS[prefs.bg];
  const hasBody = isAsm ? asmViews.length > 0 : !!result?.mesh;
  // okno hmotnosti dílu bez tělesa (Ctrl+Z při otevřeném okně) se zavře – příznak nesmí zůstat a otevřít ho později
  useEffect(() => {
    if (massOpen && !isAsm && !m) setMassOpen(false);
  }, [massOpen, isAsm, m]);

  // ---------- pás karet ----------
  /** dotaz na číslo vlastním dialogem (výrazy i proměnné dílu); null = zrušeno */
  const askNum = (label: string, def: number) => askNumber(label, def, { unit: "mm", scope: resolved.values, hint: tr("Lze zadat i výraz (25/2) nebo proměnnou dílu. Enter potvrdí, Esc zruší.") });
  const selVerts = selection.filter((x): x is Extract<SelItem, { kind: "vertex" }> => x.kind === "vertex" && !x.compId).map((x) => x.point);
  const v3 = {
    sub: (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    add: (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    mul: (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k],
    dot: (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a: Vec3) => Math.hypot(a[0], a[1], a[2]),
    norm: (a: Vec3): Vec3 => {
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    },
  };
  const offsetPlane = (name: "XY" | "XZ" | "YZ") => async () => {
    const d = await askNum(tr("Odsazení roviny {0} (mm, kladně ve směru normály)", name), 10);
    if (d !== null) createSketch({ kind: "base", name, offset: d });
  };
  const parallelFace = async () => {
    const i = selFaces[0];
    const info = await cad.face(i);
    if (!info?.planar) return flash(tr("Vyberte rovinnou plochu."));
    const d = await askNum(tr("Odsazení od plochy (mm, kladně ve směru normály plochy)"), 10);
    if (d === null) return;
    createSketch({ kind: "custom", origin: v3.add(info.origin, v3.mul(info.normal, d)), normal: info.normal, xDir: info.xDir, label: tr("Plocha {0} {1}{2} mm", i + 1, d >= 0 ? "+" : "", d) });
  };
  const midPlane = async () => {
    const [a, b] = await Promise.all(selFaces.slice(0, 2).map((i) => cad.face(i)));
    if (!a?.planar || !b?.planar) return flash(tr("Vyberte dvě rovinné plochy."));
    const n = v3.norm(a.normal);
    if (Math.abs(v3.dot(n, v3.norm(b.normal))) > 0.999) {
      const dist = v3.dot(v3.sub(b.origin, a.origin), n);
      return createSketch({ kind: "custom", origin: v3.add(a.origin, v3.mul(n, dist / 2)), normal: n, xDir: a.xDir, label: tr("Střední rovina") });
    }
    // různoběžné plochy: půlicí rovina (úhlová osa normál) středem mezi plochami
    const nb = v3.norm(b.normal);
    const bis = v3.norm(v3.dot(n, nb) < 0 ? v3.sub(n, nb) : v3.add(n, nb));
    const x = v3.norm(v3.cross(bis, Math.abs(bis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
    flash(tr("Plochy nejsou rovnoběžné – založena půlicí rovina."));
    createSketch({ kind: "custom", origin: v3.mul(v3.add(a.origin, b.origin), 0.5), normal: bis, xDir: x, label: tr("Půlicí rovina") });
  };
  const threePoints = () => {
    const [p0, p1, p2] = selVerts;
    const x = v3.norm(v3.sub(p1, p0));
    const n0 = v3.cross(x, v3.sub(p2, p0));
    if (v3.len(n0) < 1e-6) return flash(tr("Body leží na jedné přímce – rovinu nelze určit."));
    createSketch({ kind: "custom", origin: p0, normal: v3.norm(n0), xDir: x, label: tr("Rovina 3 body") });
  };
  // TG2-CS-ROVINA: skica na rovině XY souřadného systému (osy vyřeší jádro – totéž, co kreslí 3D okno)
  const csysFeats = doc.features.filter((f) => f.type === "csys" && !f.suppressed);
  const sketchOnCsys = (id: string, name: string) =>
    void cad.datumGfx(doc).then(
      (list) => {
        const g = list.find((x) => x.id === id)?.gfx;
        if (!g || g.kind !== "csys") return (reportGuiError("sketch.csys"), flash(tr("Souřadný systém „{0}“ nelze vyřešit – zkontrolujte jeho počátek a osy.", name)));
        createSketch({ kind: "custom", origin: g.origin, normal: g.z, xDir: g.x, label: name }, { kind: "datum", featureId: id });
      },
      (e) => (reportGuiError("sketch.csys", e), flash(tr("Souřadný systém „{0}“ nelze vyřešit – zkontrolujte jeho počátek a osy.", name) + ` (${e instanceof Error ? e.message : String(e)})`)),
    );
  const csysSketchPlanes: RMenuEntry[] = csysFeats.length
    ? [{ divider: true, label: tr("Souřadné systémy") }, ...csysFeats.map((c) => ({ id: `cs-${c.id}`, label: tr("{0} – rovina XY", c.name), icon: "plane-csys" as CadIconName, tone: "ref" as const, onClick: () => sketchOnCsys(c.id, c.name) }))]
    : [];
  const sketchPlanes: RMenuEntry[] = [
    { divider: true, label: tr("Rovina skici") },
    { id: "xy", label: tr("Rovina XY (půdorys)"), icon: "plane-xy", tone: "ref", onClick: () => createSketch({ kind: "base", name: "XY", offset: 0 }) },
    { id: "xz", label: tr("Rovina XZ (nárys)"), icon: "plane-xz", tone: "ref", onClick: () => createSketch({ kind: "base", name: "XZ", offset: 0 }) },
    { id: "yz", label: tr("Rovina YZ (bokorys)"), icon: "plane-yz", tone: "ref", onClick: () => createSketch({ kind: "base", name: "YZ", offset: 0 }) },
    { id: "face", label: tr("Na rovinné ploše modelu…"), icon: "plane-face", tone: "sketch", disabled: !hasBody, why: WHY_BODY, onClick: () => { setPlanePick(true); setActiveId(null); flash(tr("Klikněte na rovinnou plochu modelu.")); } },
    { divider: true, label: tr("Odsazené a odvozené roviny") },
    { id: "xyo", label: tr("XY s odsazením…"), icon: "plane-xy-off", tone: "ref", onClick: offsetPlane("XY") },
    { id: "xzo", label: tr("XZ s odsazením…"), icon: "plane-xz-off", tone: "ref", onClick: offsetPlane("XZ") },
    { id: "yzo", label: tr("YZ s odsazením…"), icon: "plane-yz-off", tone: "ref", onClick: offsetPlane("YZ") },
    { id: "faceOff", label: tr("Rovnoběžně s vybranou plochou…"), icon: "plane-face-off", tone: "sketch", disabled: selFaces.length !== 1, hint: tr("nejdřív vyberte 1 rovinnou plochu"), why: tr("nejdřív vyberte 1 rovinnou plochu"), onClick: parallelFace },
    { id: "mid", label: tr("Střední rovina mezi 2 plochami"), icon: "plane-mid", tone: "sketch", disabled: selFaces.length !== 2, hint: tr("nejdřív vyberte 2 plochy"), why: tr("nejdřív vyberte 2 plochy"), onClick: midPlane },
    { id: "pts", label: tr("Třemi body (3 vybrané vrcholy)"), icon: "plane-3pt", tone: "ref", disabled: selVerts.length !== 3, hint: tr("filtr výběru Bod → vyberte 3 vrcholy"), why: tr("filtr výběru Bod → vyberte 3 vrcholy"), onClick: threePoints },
    ...(datums.length ? ([{ divider: true, label: tr("Pomocné roviny") }, ...datums.map((d) => ({ id: d.id, label: d.name, icon: "datum" as CadIconName, tone: "ref" as const, onClick: () => createSketch({ kind: "custom", origin: d.origin, normal: d.normal, xDir: d.xDir, label: d.name }, { kind: "datum", featureId: d.id }) }))] as RMenuEntry[]) : []),
    ...csysSketchPlanes,
  ];
  const exportEntries: RMenuEntry[] = EXPORTS.map((e) => ({ id: e.f, label: e.label, icon: `fmt-${e.f}`, tone: "file", hint: e.hint, disabled: !hasBody, why: WHY_BODY, onClick: () => exportModel(e.f) }));
  // dokument jako textové příkazy (cad/doc-script.ts) – díl i sestava, i bez tělesa
  exportEntries.push({ id: "script", label: tr("Textový skript (.txt)"), icon: "exportScript", tone: "file", hint: tr("dokument jako textové příkazy – k úpravě a novému spuštění v konzoli"), onClick: () => void exportScript() });

  // sestava, podsestavy, díly a výkresy v jednom ZIPu (vlna 28, PR28)
  exportEntries.push({ id: "project", label: tr("Celý projekt…"), icon: "export-project", tone: "file", disabled: !docHasContent(doc), hint: tr("sestava, díly a výkresy v jednom ZIPu – vyberete položky a formáty"), onClick: () => setProjectOpen(true) });

  // ---------- formařské nástroje ----------
  const draftResult = useMemo<DraftResult | null>(() => (draftSetup.on && !isAsm && result?.mesh ? draftAnalysis(result.mesh, draftSetup.pull, draftSetup.minDeg) : null), [draftSetup, result, isAsm]);
  const analysis = useMemo(() => {
    const mesh = result?.mesh;
    if (!mesh || isAsm) return { colors: null as Float32Array | null, info: undefined as string | undefined, range: undefined as number | undefined };
    if (surface.mode === "curvature") {
      const c = curvatureColors(mesh);
      return { colors: c.colors, info: curvatureReport(c), range: c.range };
    }
    if (surface.mode === "thickness") {
      const w = wallThickness(mesh, surface.limit);
      return { colors: w.colors, info: tr("Nejtenčí stěna ≈ {0} mm · průměr {1} mm · pod limitem {2} % vzorků", fmtNum(w.min, 2), fmtNum(w.avg, 2), fmtNum(w.below * 100, 1)), range: undefined };
    }
    return { colors: null, info: undefined, range: undefined };
  }, [result, isAsm, surface.mode, surface.limit]);
  const vertexColors = useMemo(() => analysis.colors ?? (draftResult && result?.mesh ? draftVertexColors(result.mesh, draftResult) : null), [analysis.colors, draftResult, result]);
  // QA3-U50: Ø, max. rozteč a délka dříku zadané v panelu (prázdné = automaticky)
  const [ejOpts, setEjOpts] = useState<EjectorOpts>({});
  const ejectors = useMemo<EjectorSuggestion[]>(() => (m ? suggestEjectors(m.bbox, { dir: draftSetup.pull, ...(ejOpts.d ? { diameter: ejOpts.d } : {}), ...(ejOpts.spacing ? { maxSpacing: ejOpts.spacing } : {}) }) : []), [m, draftSetup.pull, ejOpts.d, ejOpts.spacing]);
  const ejLenAuto = m ? ejectorLength(m.bbox, draftSetup.pull) : 0;
  const addEjectors = (list: EjectorSuggestion[], mode: "holes" | "pins") => {
    if (!m) return;
    if (mode === "holes") {
      const fs = ejectorHoles(list, m.bbox[1][2]); // proti směru vyhození (směr otevírání formy z panelu)
      commit({ ...doc, features: [...doc.features, ...fs] });
      flash(tr("{0} děr pro vyhazovače přidáno do historie.", fs.length));
    } else {
      const a = emptyAssembly(tr("Sestava – {0}", doc.name));
      const len = ejOpts.len ?? ejectorLength(m.bbox, draftSetup.pull);
      a.components = [
        partComponent(doc, {}, { group: "Díly", fixed: true, color: doc.color ?? "#b9c2cc" }),
        ...ejectorPinComponents(list, m.bbox, len),
      ];
      openDocInTab(a);
      setMoldTools(false);
    }
  };
  const addCooling = (p: CoolingParams, mode: "part" | "component") => {
    const c = coolingCircuit(p);
    if (mode === "part") {
      // kanály celé mimo díl by nic nevyvrtaly – neohlásit úspěch, nepřidat prázdné prvky (NFC-01)
      if (coolingMissesPart(p))
        return flash(
          p.from === "top"
            ? tr("✗ Kanály by díl celé minuly (osa {0} mm pod horní plochou, poloměr {1} mm) – nic nevyvrtáno. Zmenšete hloubku.", fmtNum(p.depth, 2), fmtNum(p.diameter / 2, 2))
            : tr("✗ Kanály by díl celé minuly (osa {0} mm pod spodní plochou, poloměr {1} mm) – nic nevyvrtáno. Kanály patří do desky formy: použijte Vložit do sestavy, nebo zvolte „V dílu – deska s dutinou“.", fmtNum(p.depth, 2), fmtNum(p.diameter / 2, 2)),
        );
      const fs = c.features.map((f) => ({ ...f, id: uid(), ...(f.type === "cylinder" ? { mode: "cut" as const } : {}) })) as Feature[];
      commit({ ...doc, features: [...doc.features, ...fs] });
      flash(tr("Chladicí kanály vyvrtány do dílu (prvky Kanál/Propojka v historii)."));
    } else {
      const comp = partComponent(c, {}, { group: "Chlazení", color: "#1c7ed6" });
      if (isAsm) insertComponent(comp);
      else {
        // z dílu: nová sestava s dílem i okruhem v nové záložce – díl se nenahradí (NFC-03 / B44)
        const a = emptyAssembly(tr("Sestava – {0}", doc.name));
        a.components = [partComponent(doc, {}, { group: "Díly", fixed: true, color: doc.color ?? "#b9c2cc" }), comp];
        openDocInTab(a);
        setMoldTools(false);
      }
    }
  };

  const baseGroups: Record<Exclude<Tab, "body" | "surface" | "sheet" | "weld">, RGroup[]> = {
    create: [
      { label: tr("Skica"), items: [{ id: "sketch", label: tr("Skica"), icon: "sketch", tone: "sketch", menu: sketchPlanes, active: planePick, hint: tr("2D profil na rovině nebo ploše") }] },
      {
        label: tr("Tvar"),
        big: 2,
        items: [
          { id: "extrude", label: tr("Vysunout"), icon: "extrude", tone: "create", kbd: "E", onClick: () => addFeature("extrude") },
          { id: "extrudeCut", label: tr("Vyříznout"), icon: "extrudeCut", tone: "cut", disabled: !hasBody, why: WHY_BODY, onClick: () => addFeature("extrude", { mode: "cut" } as Partial<Feature>), hint: tr("odebere materiál podle skici") },
          { id: "revolve", label: tr("Rotovat"), icon: "revolve", tone: "create", onClick: () => addFeature("revolve") },
          { id: "revolveCut", label: tr("Rotací vyříznout"), icon: "revolveCut", tone: "cut", disabled: !hasBody, why: WHY_BODY, onClick: () => addFeature("revolve", { mode: "cut" } as Partial<Feature>), hint: tr("odebere materiál rotací skici kolem osy") },
          { id: "sweep", label: tr("Tažení"), icon: "sweep", tone: "create", onClick: () => addFeature("sweep"), hint: tr("profil po dráze") },
          { id: "loft", label: tr("Šablonovat"), icon: "loft", tone: "create", onClick: () => addFeature("loft"), hint: tr("přechod mezi profily") },
          { id: "text", label: tr("Text"), icon: "text", tone: "create", onClick: () => addFeature("text"), hint: tr("gravírování / reliéf") },
        ],
      },
      {
        label: tr("Primitiva"),
        big: 0,
        items: [
          { id: "box", label: tr("Kvádr"), icon: "box", tone: "create", onClick: () => addFeature("box") },
          { id: "cylinder", label: tr("Válec"), icon: "cylinder", tone: "create", onClick: () => addFeature("cylinder") },
          { id: "tube", label: tr("Trubka"), icon: "tube", tone: "create", onClick: () => addFeature("tube") },
          { id: "cone", label: tr("Kužel"), icon: "cone", tone: "create", onClick: () => addFeature("cone") },
          { id: "sphere", label: tr("Koule"), icon: "sphere", tone: "create", onClick: () => addFeature("sphere") },
        ],
      },
      {
        label: tr("Konstrukční prvky"),
        big: 1,
        items: [
          { id: "hole", label: tr("Díra"), icon: "hole", tone: "cut", kbd: "H", onClick: () => addFeature("hole"), hint: tr("vrtaná, zahloubená, se závitem") },
          { id: "thread", label: tr("Závit"), icon: "thread", tone: "cut", onClick: () => addFeature("thread") },
          { id: "split", label: tr("Rozříznout"), icon: "split", tone: "cut", onClick: () => addFeature("split") },
          { id: "rib", label: tr("Žebro"), icon: "rib", tone: "create", onClick: () => addFeature("rib"), hint: tr("z otevřené skici") },
          { id: "spring", label: tr("Pružina"), icon: "spring", tone: "create", onClick: () => void springFromTable({ doc, isAsm, commit, openDocInTab, insertPart, flash }), hint: tr("tlačná, tažná, zkrutná, talířová – tabulka s výpočtem") },
        ],
      },
      {
        label: tr("Úpravy"),
        big: 1,
        items: [
          { id: "fillet", label: tr("Zaoblit"), icon: "fillet", tone: "feature", onClick: () => (selEdges.length ? addWithEdges("fillet") : addFeature("fillet")) },
          { id: "chamfer", label: tr("Srazit"), icon: "chamfer", tone: "feature", onClick: () => (selEdges.length ? addWithEdges("chamfer") : addFeature("chamfer")) },
          { id: "draft", label: tr("Úkos"), icon: "draft", tone: "feature", onClick: () => (selFaces.length ? addWithFaces("draft") : addFeature("draft")) },
          { id: "shell", label: tr("Skořepina"), icon: "shell", tone: "feature", onClick: () => (selFaces.length ? addWithFaces("shell") : addFeature("shell")) },
          ...shapePresetItems({ add: addPreset }),
        ],
      },
      {
        label: tr("Přímé úpravy"),
        big: 1,
        items: [
          { id: "pushPull", label: tr("Vytáhnout / Zatlačit"), icon: "pushPull", tone: "feature", onClick: () => (selFaces.length ? addWithFaces("pushPull") : addFeature("pushPull")), hint: tr("posun vybraných ploch") },
          { id: "offsetFace", label: tr("Odsadit plochu"), icon: "offsetFace", tone: "feature", onClick: () => (selFaces.length ? addWithFaces("offsetFace") : addFeature("offsetFace")) },
          { id: "deleteFace", label: tr("Odstranit plochu"), icon: "deleteFace", tone: "cut", onClick: () => (selFaces.length ? addWithFaces("deleteFace") : addFeature("deleteFace")), hint: tr("odebere zaoblení, díry… a zacelí těleso") },
          { id: "thicken", label: tr("Zesílit"), icon: "thicken", tone: "feature", onClick: () => (selFaces.length ? addWithFaces("thicken") : addFeature("thicken")), hint: tr("plochy existujícího tělesa (solidu) zesílí o tloušťku; volnou plochu na těleso převede Plochy › Zesílit plochu") },
          { id: "faceColor", label: tr("Barva plochy"), icon: "faceColor", tone: "view", disabled: !selFaces.length, why: tr("Nejdřív vyberte plochu (filtr výběru Plocha)."), menu: [COLORS[6], COLORS[4], COLORS[5], COLORS[0], COLORS[7]].map((c) => ({ id: c.c, label: c.l, icon: "colorSwatch" as CadIconName, swatch: c.c, onClick: () => setFaceColor(selFaces, c.c) })).concat([{ id: "reset", label: tr("Výchozí barva"), icon: "colorReset" as CadIconName, swatch: "", onClick: () => setFaceColor(selFaces, null) }]) },
        ],
      },
      {
        label: tr("Základní editace"),
        big: 0,
        items: [
          { id: "pattern", label: tr("Pole"), icon: "pattern", tone: "pattern", onClick: addPattern },
          { id: "mirror", label: tr("Zrcadlit"), icon: "mirror", tone: "pattern", onClick: () => addFeature("mirror") },
          { id: "transform", label: tr("Přesunout / otočit"), icon: "transform", tone: "pattern", onClick: startBodyGizmo, hint: tr("gizmo – posun 1 mm, otočení 15°") },
        ],
      },
      {
        label: tr("Tělesa"),
        big: 0,
        items: [
          { id: "splitBodies", label: tr("Rozdělit na tělesa"), icon: "splitBodies", tone: "cut", onClick: () => addFeature("splitBodies"), hint: tr("rovina rozdělí těleso na dvě samostatná tělesa") },
          { id: "copyBody", label: tr("Kopie tělesa"), icon: "copyBody", tone: "pattern", onClick: () => addFeature("copyBody"), hint: tr("další těleso jako posunutá kopie") },
          { id: "combine", label: tr("Sloučit tělesa"), icon: "combine", tone: "pattern", onClick: () => addFeature("combine"), hint: tr("sjednotit, odebrat nebo průnik dvou těles") },
        ],
      },
      {
        label: tr("Mazání"),
        big: 1,
        items: [{ id: "delete", label: tr("Smazat"), icon: "trash", tone: "cut", kbd: "Del", onClick: deleteSelection, hint: tr("smaže upravovaný / vybraný prvek, vybranou plochu (Odstranit plochu) nebo celé těleso") }],
      },
      {
        label: tr("Reference"),
        big: 1,
        items: [
          { id: "datum", label: tr("Rovina"), icon: "datum", tone: "ref", onClick: () => addFeature("datum"), hint: tr("pomocná rovina – 12 způsobů zadání") },
          { id: "datumAxis", label: tr("Osa"), icon: "datumAxis", tone: "ref", onClick: () => addFeature("datumAxis"), hint: tr("pomocná osa – hrana, válec, 2 body, průsečnice rovin…") },
          { id: "datumPoint", label: tr("Bod"), icon: "datumPoint", tone: "ref", onClick: () => addFeature("datumPoint"), hint: tr("pomocný bod – vrchol, střed, průsečík, odsazení…") },
          { id: "csys", label: tr("Souř. systém"), icon: "csys", tone: "ref", onClick: () => addFeature("csys"), hint: tr("souřadný systém z bodu a směrů") },
        ],
      },
      { label: tr("Knihovna"), items: [{ id: "library", label: tr("Normálie"), icon: "library", tone: "pattern", kbd: "Ctrl+L", onClick: () => setLibraryOpen({}), hint: tr("šrouby, ložiska, ozubená kola, profily… – stačí napsat „M8x30“") }] },
    ],
    asm: [
      {
        label: tr("Vložit"),
        big: 3,
        items: [
          { id: "ins", label: tr("Vložit díl / model"), icon: "asmInsert", tone: "file", onClick: () => insertInput.current?.click(), menu: insertOpenPartMenu(tabStrip, docEntryId(tabStrip, tabId), (d) => insertPart(d, "Díly"), () => insertInput.current?.click(), { on: atOrigin, set: setInsertAtOrigin }), hint: tr(".mcad díl nebo STEP/IGES/STL… jako komponenta") },
          { id: "library", label: tr("Knihovna normálií"), icon: "library", tone: "pattern", kbd: "Ctrl+L", onClick: () => setLibraryOpen({}), hint: tr("šrouby, ložiska, ozubená kola, profily… – stačí napsat") },
          { id: "newpart", label: tr("Nový díl"), icon: "new", tone: "create", onClick: () => { const d = { ...newPartDoc(tr("Nový díl")), kind: "part" as const }; const c = partComponent(d, {}, { group: "Díly" }); const next = { ...doc, components: [...(doc.components ?? []), c] }; commit(next); setTimeout(() => editPartInContext(c, next), 0); } },
        ],
      },
      {
        label: tr("Normálie"),
        big: 0,
        items: [
          { id: "screw", label: tr("Šroub ISO 4762"), icon: "screw", tone: "pattern", menu: (["M6", "M8", "M10", "M12", "M16"] as const).flatMap((m) => [20, 40, 60].map((l) => ({ id: `${m}x${l}`, label: `${m} × ${l}`, icon: "screw" as CadIconName, onClick: () => insertPart(screwISO4762(m, l)) }))) },
          { id: "pillar", label: tr("Vodicí sloupek"), icon: "pillar", tone: "pattern", menu: [16, 20, 24, 30, 40].map((d) => ({ id: `p${d}`, label: tr("Ø{0} × {1}", d, d * 5), icon: "pillar" as CadIconName, onClick: () => insertPart(guidePillar(d, d * 5), tr("Vedení")) })) },
          { id: "bush", label: tr("Vodicí pouzdro"), icon: "bush", tone: "pattern", menu: [16, 20, 24, 30, 40].map((d) => ({ id: `b${d}`, label: tr("Ø{0} × {1}", d, d * 2), icon: "bush" as CadIconName, onClick: () => insertPart(guideBush(d, d * 2), tr("Vedení")) })) },
          { id: "pin", label: tr("Vyhazovač"), icon: "ejectorPin", tone: "pattern", menu: [3, 4, 5, 6, 8, 10].map((d) => ({ id: `e${d}`, label: tr("Ø{0} × 150", d), icon: "ejectorPin" as CadIconName, onClick: () => insertPart(ejectorPin(d, 150), tr("Vyhazování")) })) },
          { id: "ring", label: tr("Středicí kroužek"), icon: "locatingRing", tone: "pattern", onClick: () => insertPart(locatingRing(100, 10)) },
        ],
      },
      {
        label: tr("Přesun"),
        big: 2,
        items: [
          { id: "gz", label: tr("Přesunout / otočit"), icon: "transform", tone: "pattern", kbd: "G", disabled: !asmSel, why: WHY_COMP, active: gizmoOn?.target === "component", onClick: () => (gizmoOn ? setGizmoOn(null) : asmSel && startCompGizmo(asmSel)) },
          { id: "delete", label: tr("Odebrat"), icon: "trash", tone: "cut", kbd: "Del", disabled: !asmSel && !selection.length, why: WHY_COMP, onClick: deleteSelection, hint: tr("odebere vybrané komponenty ze sestavy") },
          {
            id: "sub",
            label: tr("Podsestava"),
            icon: "subasm",
            tone: "create",
            menu: [
              {
                // komponenty vybrané ve stromu i ve 3D okně (asm-flatten.ts subassemblyPick); bez výběru neaktivní s důvodem
                id: "mk",
                label: subPick.ids.length > 1 ? tr("Vytvořit z vybraných ({0})", subPick.ids.length) : tr("Vytvořit z vybraných"),
                icon: "subasmMake",
                disabled: !!subPick.why,
                why: subPick.why,
                onClick: () => {
                  commit(makeSubassembly(doc, subPick.ids, tr("Podsestava {0}", (doc.components ?? []).filter((x) => x.source.kind === "asm").length + 1)));
                  setSelection([]);
                  setAsmSel(null);
                },
              },
              { id: "dis", label: tr("Rozpustit vybranou"), icon: "subasmDissolve", disabled: doc.components?.find((c) => c.id === asmSel)?.source.kind !== "asm", why: tr("Vybraná komponenta není podsestava."), onClick: () => asmSel && commit(dissolveSubassembly(doc, asmSel)) },
              { id: "open", label: tr("Otevřít ve vlastní kartě"), icon: "openTab", disabled: doc.components?.find((c) => c.id === asmSel)?.source.kind !== "asm", why: tr("Vybraná komponenta není podsestava."), onClick: () => { const c = doc.components?.find((x) => x.id === asmSel); if (c) openOwnCard(c); } },
              { id: "edit", label: tr("Upravit v kontextu"), icon: "partEdit", disabled: doc.components?.find((c) => c.id === asmSel)?.source.kind !== "asm", why: tr("Vybraná komponenta není podsestava."), onClick: () => { const c = doc.components?.find((x) => x.id === asmSel); if (c) editPartInContext(c); } },
            ],
          },
        ],
      },
      { label: tr("Formy"), items: [{ id: "mold", label: tr("Rám formy"), icon: "moldFrame", tone: "create", onClick: () => setMoldOpen(true), hint: tr("kompletní rám vstřikovací formy") }] },
      // GUI-B09: svařenec / odvozený díl ze sestavy – nový díl v záložce (táž cesta jako text `sestava odvozený díl`)
      { label: tr("Díl ze sestavy"), items: [{ id: "derive", label: tr("Svařenec / odvozený díl"), icon: "derive" as CadIconName, tone: "create", disabled: !(doc.components?.length ?? 0), why: tr("Sestava zatím nemá komponenty."), onClick: () => void runAgentRef.current("sestava odvozený díl").then((out) => flash(String(out).split("\n").find((l) => /odvozený díl/.test(l)) ?? tr("Odvozený díl vytvořen.")), (e) => flash((e as Error).message)), hint: tr("díly sestavy na svých místech jako jeden díl s vazbou na sestavu") }, { id: "sameParts", label: tr("Stejné díly"), icon: "sameParts" as CadIconName, tone: "create", disabled: (doc.components?.length ?? 0) < 2, why: tr("V sestavě nejsou aspoň dva díly."), onClick: () => void sameParts((t) => runAgentRef.current(t)).catch((e) => flash((e as Error).message)), hint: tr("tentýž díl ve více polohách převést na jeden díl a jeden výkres, zrcadlový hlásit zvlášť") }] },
      { label: tr("Svary"), items: [asmWeld.ribbonItem] },
      {
        label: tr("Vazby"),
        big: 0,
        items: [
          { id: "m1", label: tr("Kontakt"), icon: "mate-contact", tone: "ref", disabled: !asmSel, why: WHY_COMP, active: mate?.mode === "mate", onClick: () => asmSel && startMate(asmSel, "mate") },
          { id: "m2", label: tr("Zarovnat"), icon: "mate-flush", tone: "ref", disabled: !asmSel, why: WHY_COMP, active: mate?.mode === "flush", onClick: () => asmSel && startMate(asmSel, "flush") },
          { id: "m3", label: tr("Vystředit"), icon: "mate-center", tone: "ref", disabled: !asmSel, why: WHY_COMP, active: mate?.mode === "center", onClick: () => asmSel && startMate(asmSel, "center") },
          // pokročilé a mechanické vazby (cad/mate-spec.ts) – průvodce v panelu komponenty
          { id: "mAdv", label: tr("Pokročilé"), icon: "mateAdvanced", tone: "ref", disabled: !asmSel, why: WHY_COMP, active: !!mate && ADVANCED.includes(mate.mode as never), menu: ADVANCED.map((t) => ({ id: t, label: tr(MATE_LABEL[t]), icon: `mate-${t}` as CadIconName, active: mate?.mode === t, onClick: () => asmSel && startMate(asmSel, t) })) },
          { id: "mMech", label: tr("Mechanické"), icon: "mateMechanical", tone: "ref", disabled: !asmSel, why: WHY_COMP, active: !!mate && MECHANICAL.includes(mate.mode as never), menu: MECHANICAL.map((t) => ({ id: t, label: tr(MATE_LABEL[t]), icon: `mate-${t}` as CadIconName, active: mate?.mode === t, onClick: () => asmSel && startMate(asmSel, t) })) },
        ],
      },
      { label: tr("Pohyb"), items: [{ id: "motion", label: tr("Pohybová studie"), icon: "motion", tone: "pattern", active: motionOpen, disabled: !(doc.components?.length ?? 0), why: tr("Sestava zatím nemá komponenty."), onClick: () => setMotionOpen((v) => !v), hint: tr("motory na vazbách, kroky, kolize, přehrání a export") }, { ...springPick.ribbonItem, id: "springBetween" }] },
      {
        label: tr("Analýza"),
        big: 2,
        items: [
          { id: "clash", label: tr("Kolize"), icon: "clash", tone: "cut", disabled: !hasBody, why: WHY_BODY, active: clashState === "clash", onClick: runInterference, hint: tr("kontrola průniků komponent") },
          { id: "bom", label: tr("Kusovník"), icon: "bom", tone: "tool", disabled: !bom.length, why: tr("Sestava zatím nemá komponenty."), onClick: () => setBomOpen(true) },
          { id: "exp", label: explode ? tr("Složit") : tr("Rozložit"), icon: "explodeAsm", tone: "pattern", active: explode > 0, onClick: () => setExplode((e) => (e ? 0 : 1.2)) },
        ],
      },
    ],
    sketch: sketchRibbon({
      tool,
      setTool,
      snapGrid,
      setSnapGrid: snapGridPref,
      onExportDxf: () => sketch && download(`${safeName(sketch.name)}.dxf`, sketchToDxf(sketch.entities), "application/dxf"),
      onImportDxf: () => void pickDxfFile().then((f) => f && setDxfImp(f)), // do otevřené skice (sketch-dxf-import.tsx)
      snaps: sketchSnaps,
      setSnap: setSketchSnap,
    }),
    tools: [
      {
        label: tr("Analýza"),
        big: 2,
        items: [
          { id: "measure", label: tr("Měřit"), icon: "measure", tone: "tool", kbd: "M", active: measure, disabled: !hasBody, why: WHY_BODY, onClick: toggleMeasure, hint: tr("vzdálenost, úhel, poloměr mezi body, hranami, plochami") },
          { id: "inspect", label: tr("Vlastnosti"), icon: "props", tone: "tool", active: inspectOpen, onClick: inspectorClick, hint: tr("informace o vybrané entitě") },
          {
            id: "filter",
            label: tr("Filtr: {0}", tr(FILTER_LABEL[selFilter])),
            icon: "filter",
            tone: "tool",
            menu: [
              ...(Object.keys(FILTER_LABEL) as SelFilter[]).filter((f) => (isAsm ? f !== "feature" : f !== "component" && f !== "subasm")).map((f) => ({ id: f, label: tr(FILTER_LABEL[f]), icon: `flt-${f}` as CadIconName, active: selFilter === f, onClick: () => setSelFilter(f) })),
              { id: "through", label: tr("Okno vybírá i skryté"), icon: "selThrough" as CadIconName, active: boxThroughOn, onClick: () => setBoxThrough(!boxThroughOn) },
            ],
          },
          { id: "mass", label: tr("Hmotnost"), icon: "mass", tone: "tool", disabled: !hasBody, why: WHY_BODY, onClick: () => setMassOpen(true), hint: tr("objem, plocha, hmotnost") },
          { id: "section", label: tr("Řez"), icon: "section", tone: "tool", kbd: "X", active: !!section, disabled: !hasBody, why: WHY_BODY, onClick: toggleSection },
          { id: "compare", label: tr("Porovnat s referencí"), icon: "compare", tone: "tool", active: compareOpen, disabled: isAsm || !hasBody, why: isAsm ? WHY_PART : WHY_BODY, onClick: () => setCompareOpen((v) => !v), hint: tr("odchylky od modelu zákazníka (STEP): objemy, chybějící prvky, barevná mapa") },
          { id: "techCond", label: tr("Technické podmínky"), icon: "techCond", tone: "tool", active: techOpen, onClick: () => setTechOpen((v) => !v), hint: tr("povrch ploch, vyvážení, zkoušky, měření, protokoly – s tabulkou na výkresu") },
          isAsm ? { id: "mbd", label: tr("Barvy tolerancí"), icon: "mbd", tone: "tool", active: asmTol, disabled: !doc.components?.length, why: tr("Sestava nemá žádný díl."), onClick: () => void runAgentRef.current(asmTol ? "barvy podle tolerancí vyp" : "barvy podle tolerancí"), hint: tr("Přepne barvy dílů na barvy tolerancí a zpět. Údaje se zadávají v dílu.") } : { id: "mbd", label: tr("Bez výkresu"), icon: "mbd", tone: "tool", active: mbdOpen, disabled: !hasBody, why: WHY_BODY, onClick: () => setMbdOpen((v) => !v), hint: tr("tolerance, drsnost a závity přímo na plochách modelu; barvy podle významu, legenda, STEP") },
          { id: "dfm", label: tr("Vyrobitelnost"), icon: "dfm", tone: "tool", active: dfmOpen, disabled: isAsm || !hasBody, why: isAsm ? WHY_PART : WHY_BODY, onClick: () => setDfmOpen((v) => !v), hint: tr("co na dílu půjde těžko vyrobit: hluboké díry, ostré rohy, tenké stěny, ohyby, tolerance") },
          { id: "print3d", label: tr("3D tisk"), icon: "print3d", tone: "tool", active: print3dOpen, disabled: isAsm || !hasBody, why: isAsm ? WHY_PART : WHY_BODY, onClick: () => setPrint3dOpen((v) => !v), hint: tr("poloha na podložce, podpory barevně na dílu, tenké stěny, odhad materiálu a času, soubor 3MF nebo STL s více kusy") },
          { id: "couple", label: tr("Průvodce výpočtem"), icon: "couple", tone: "tool", active: coupleOpen, disabled: isAsm || !hasBody, why: isAsm ? WHY_PART : WHY_BODY, onClick: () => setCoupleOpen((v) => !v), hint: tr("proudění, teplo a pevnost najednou: zadání po krocích a závěr, jestli díl vyhovuje, kde a proč") },
          { id: "strength", label: tr("Pevnost"), icon: "strength", tone: "tool", active: strengthOpen, disabled: isAsm || !hasBody, why: isAsm ? WHY_PART : WHY_BODY, onClick: () => setStrengthOpen((v) => !v), hint: tr("napětí, průhyb, bezpečnost, únava a vlastní kmity dílu; model se obarví podle napětí") },
          { id: "heat", label: tr("Teplo v dílu"), icon: "heat", tone: "tool", active: heatOpen, disabled: isAsm || !hasBody, why: isAsm ? WHY_PART : WHY_BODY, onClick: () => setHeatOpen((v) => !v), hint: tr("ustálená teplota, ohřev a chladnutí v čase, roztažení a tepelné napětí; model se obarví podle teploty") },
          { id: "channel", label: tr("Proudění v dílu"), icon: "channel", tone: "tool", active: channelOpen, disabled: isAsm || !hasBody, why: isAsm ? WHY_PART : WHY_BODY, onClick: () => setChannelOpen((v) => !v), hint: tr("kapalina nebo vzduch v kanálech dílu: tlaková ztráta, rozdělení průtoku, rychlost, proudnice") },
          { id: "tunnel", label: tr("Aerodynamický tunel"), icon: "tunnel", tone: "tool", active: tunnelOpen, disabled: !hasBody, why: WHY_BODY, onClick: () => setTunnelOpen((v) => !v), hint: tr("obtékání dílu nebo sestavy vzduchem či vodou: odpor, vztlak, tlak na povrchu, proudnice") },
          { id: "materials", label: tr("Materiály a převody"), icon: "materials", tone: "tool", active: materialsOpen, onClick: () => setMaterialsOpen((v) => !v), hint: tr("najde materiál podle označení v kterékoli normě, porovná ho a vloží do dílu; převody tvrdosti a drsnosti") },
          { id: "belt", label: tr("Řemenový pohon"), icon: "beltCalc", tone: "tool", active: beltOpen, onClick: () => setBeltOpen((v) => !v), hint: tr("počet klínových řemenů nebo šířka ozubeného řemene, délka, předpětí a síla na hřídel") },
          { id: "flow", label: tr("Potrubí a hydraulika"), icon: "flow", tone: "tool", active: flowOpen, onClick: () => setFlowOpen((v) => !v), hint: tr("tlaková ztráta potrubí s vodou, olejem nebo vzduchem, čerpadlo, hydraulický válec") },
          { id: "hydro", label: tr("Hydraulika v čase"), icon: "hydro", tone: "tool", active: hydroOpen, onClick: () => setHydroOpen((v) => !v), hint: tr("hydraulický válec v čase, servo s řízením polohy, akumulátor, tlakový ráz, sled kroků více válců") },
          { id: "pneu", label: tr("Pneumatika"), icon: "pneu", tone: "tool", active: pneuOpen, onClick: () => setPneuOpen((v) => !v), hint: tr("pneumatický válec v čase, návrh válce a rozvodiče, plnění nádoby, sled kroků, spojení dílů a hadice v sestavě") },
          { id: "wingload", label: tr("Zatížení křídla"), icon: "wingload", tone: "tool", active: wingLoadOpen, onClick: () => setWingLoadOpen((v) => !v), hint: tr("obálka násobků a poryvů, síla, ohyb a krut po křídle, napětí, průhyb a únava; nosník jako díl pro pevnost") },
          { id: "aero", label: tr("Součinitele letounu"), icon: "aero", tone: "tool", active: aeroOpen, onClick: () => setAeroOpen((v) => !v), hint: tr("vztlak, odpor, momenty, stabilita a účinnost kormidel otevřeného draku; tlak a vztlak na letounu") },
          { id: "airframe", label: tr("Drak letadla"), icon: "airframe", tone: "create", active: airframeOpen, onClick: () => setAirframeOpen((v) => !v), hint: tr("trup, křídlo, ocasní plochy, kormidla a klapky, gondoly a podvozek z rozměrů; hmotnost, těžiště a setrvačnost") },
          { id: "circuit", label: tr("Elektrický obvod"), icon: "circuit", tone: "tool", active: circuitOpen, onClick: () => setCircuitOpen((v) => !v), hint: tr("napětí, proudy a výkony obvodu, průběhy v čase, úbytek napětí, jištění, motory") },
          { id: "system", label: tr("Soustava v čase"), icon: "system", tone: "tool", active: systemOpen, onClick: () => setSystemOpen((v) => !v), hint: tr("regulátor, mechanika, válce a motory v jednom výpočtu v čase: ustálení, přejezd, síly, energie") },
          { id: "flight", label: tr("Let letadla"), icon: "flight", tone: "tool", active: flightOpen, onClick: () => setFlightOpen((v) => !v), hint: tr("vyvážený let, vlastní kmity, odezva na kormidla a poryv, vzlet a přistání") },
          { id: "cockpit", label: tr("Kabina letadla"), icon: "cockpit", tone: "tool", active: cockpitOpen, onClick: () => setCockpitOpen((v) => !v), hint: tr("živé řízení letadla s přístroji a přehrání záznamu letu") },
          { id: "turbo", label: tr("Točivé stroje"), icon: "turbo", tone: "tool", active: turboOpen, onClick: () => setTurboOpen((v) => !v), hint: tr("vrtule, ventilátor, kompresor, turbína, čerpadlo a dvouproudový motor: tah, tlak, příkon, účinnost, odtržení a kavitace") },
        ],
      },
      {
        label: tr("Parametrizace"),
        big: 0,
        items: [
          { id: "vars", label: tr("Proměnné"), icon: "variables", tone: "tool", active: !isAsm && mgrTab === "vars", disabled: isAsm, why: tr("Proměnné má díl, sestava ne – otevřete díl (jeho záložku nebo Upravit díl v kontextu)."), onClick: () => { setPanels(true); setMgrTab("vars"); } },
          { id: "cfg", label: tr("Stavy dílu"), icon: "configs", tone: "tool", active: !isAsm && mgrTab === "configs", disabled: isAsm, why: tr("Stavy (konfigurace) má díl, sestava ne – otevřete díl (jeho záložku nebo Upravit díl v kontextu)."), onClick: () => { setPanels(true); setMgrTab("configs"); } },
        ],
      },
      { label: tr("Formy"), items: [{ id: "moldtools", label: tr("Formařské nástroje"), icon: "moldTools", tone: "create", active: moldTools, disabled: isAsm || !hasBody, why: isAsm ? WHY_PART : WHY_BODY, onClick: () => setMoldTools((v) => !v), hint: tr("analýza úkosů, smrštění, dělicí rovina, vyhazovače, chlazení") }] },
    ],
    view: [
      {
        label: tr("Pohledy"),
        big: 1,
        items: [
          { id: "iso", label: tr("Izometrie"), icon: "iso", tone: "view", kbd: "0", onClick: () => view("iso") },
          { id: "front", label: tr("Přední"), icon: "front", tone: "view", kbd: "1", onClick: () => view("front") },
          { id: "top", label: tr("Horní"), icon: "top", tone: "view", kbd: "2", onClick: () => view("top") },
          { id: "right", label: tr("Pravý"), icon: "right", tone: "view", kbd: "3", onClick: () => view("right") },
          { id: "back", label: tr("Zadní"), icon: "back", tone: "view", kbd: "4", onClick: () => view("back") },
          { id: "bottom", label: tr("Spodní"), icon: "bottom", tone: "view", kbd: "5", onClick: () => view("bottom") },
          { id: "left", label: tr("Levý"), icon: "left", tone: "view", kbd: "6", onClick: () => view("left") },
        ],
      },
      {
        label: tr("Styl zobrazení"),
        big: 0,
        items: (
          [
            ["shadedEdges", tr("Stínovaný s hranami"), "shadedEdges"],
            ["shaded", tr("Stínovaný"), "shaded"],
            ["wireframe", tr("Drátový"), "wireframe"],
            ["hiddenLine", tr("Skryté hrany"), "hiddenLine"],
            ["xray", tr("Průhledný"), "xray"],
          ] as [DisplayMode, string, CadIconName][]
        ).map(([d, l, i]) => ({ id: d, label: l, icon: i, tone: "view" as const, active: prefs.display === d, onClick: () => setPref("display", d) })),
      },
      {
        label: tr("Kamera"),
        big: 1,
        items: [
          ...(isAsm ? [{ id: "light", label: tr("Odlehčit"), icon: "asmLight" as CadIconName, tone: "view" as Tone, active: light.motion || (light.doc === docKeyNow && (light.std || !!light.focus)), menu: lightEntries(), hint: tr("velká sestava plynuleji: při otáčení jen velké díly, bez normálií, jen vybraná podsestava") }] : []),
          { id: "fit", label: tr("Přizpůsobit"), icon: "fit", tone: "view", kbd: "F", onClick: () => vp.current?.fit() },
          { id: "persp", label: tr("Perspektiva"), icon: "perspective", tone: "view", active: !prefs.ortho, onClick: () => setPref("ortho", false) },
          { id: "ortho", label: tr("Pravoúhlá"), icon: "ortho", tone: "view", kbd: "P", active: prefs.ortho, onClick: () => setPref("ortho", true) },
          { id: "grid", label: tr("Mřížka a osy"), icon: "grid", tone: "view", active: showGrid, onClick: () => { setShowGrid(!showGrid); setPref("showGrid", !showGrid); } },
        ],
      },
      {
        label: tr("Vzhled"),
        big: 0,
        items: [
          // v sestavě obarví vybrané komponenty (bez výběru všechny) – barva dokumentu sestavy se nikde nezobrazuje
          { id: "color", label: isAsm ? tr("Barva komponent") : tr("Barva tělesa"), icon: "bodyColor", tone: "view", disabled: isAsm && !doc.components?.length, why: tr("Sestava zatím nemá komponenty."), menu: COLORS.map((c) => ({ id: c.c, label: c.l, icon: "colorSwatch" as CadIconName, swatch: c.c, active: isAsm ? allColored(doc, colorTargets(doc, asmPicked()), c.c) : (doc.color ?? COLORS[0].c) === c.c, onClick: () => (isAsm ? recolorAsm(c.c, c.l) : commit({ ...doc, color: c.c })) })) },
          { id: "bg", label: tr("Pozadí"), icon: "background", tone: "view", menu: Object.entries(BACKGROUNDS).map(([k, b]) => ({ id: k, label: b.label, icon: "colorSwatch" as CadIconName, swatch: b.css, active: prefs.bg === k, onClick: () => setPref("bg", k) })) },
          {
            id: "mouse",
            label: tr("Ovládání myši"),
            icon: "mouse",
            tone: "view",
            menu: [
              { id: "zw3d", label: tr("ZW3D – pravé otáčí, prostřední posouvá"), icon: "mouse-zw3d", active: prefs.mouse === "zw3d", onClick: () => setPref("mouse", "zw3d") },
              { id: "solidworks", label: tr("SolidWorks – prostřední otáčí, Ctrl+prostř. posouvá"), icon: "mouse-solidworks", active: prefs.mouse === "solidworks", onClick: () => setPref("mouse", "solidworks") },
              // QA3-U52: předvolba Touchpad slibuje levé otáčení – zapne ho i v Nastavení → Myš (Levé tlačítko táhne: Otáčení)
              { id: "simple", label: tr("Touchpad – levé otáčí, pravé posouvá"), icon: "mouse-touchpad", active: prefs.mouse === "simple" && prefs.leftDrag === "orbit", onClick: () => { setPref("mouse", "simple"); setPref("leftDrag", "orbit"); } },
            ],
          },
        ],
      },
    ],
    drawing: [
      {
        label: tr("Výkresová dokumentace"),
        items: [
          // Nový výkres vždy založí výkres (první, nebo další „Výkres 2“…); uložené výkresy otevře Otevřít výkres (cad/drawing-sets.ts)
          { id: "drw", label: tr("Nový výkres"), icon: "drawingNew", tone: "file", disabled: !hasBody, why: WHY_BODY, onClick: () => void newDrawing(), hint: tr("otevře se v nové záložce: pohledy, řezy, kóty, razítko → PDF/DXF/DWG/SVG") },
          { id: "drwOpen", label: tr("Otevřít výkres"), icon: "drawingOpen", tone: "file", disabled: !hasBody || !doc.drawings?.length, why: !hasBody ? WHY_BODY : tr("Dokument zatím nemá výkres – vytvořte ho tlačítkem Nový výkres."), menu: drawingSets(doc).map((d, i) => ({ id: `d${i + 1}`, label: `${d.name} · ${sheetCount(d.sheets.length)}`, icon: "drawing" as CadIconName, onClick: () => void openDrawing(doc.drawings![d.sheets[0]].id) })) },
        ],
      },
    ],
    data: [
      {
        label: tr("Program"),
        big: 0,
        items: [
          { id: "settings", label: tr("Nastavení"), icon: "settings", tone: "view", kbd: "Ctrl+,", onClick: () => setSettingsOpen(true) },
          { id: "palette", label: tr("Paleta příkazů"), icon: "commandSearch", tone: "view", kbd: "Ctrl+K", onClick: () => setPaletteOpen(true) },
          { id: "start", label: tr("Úvodní obrazovka"), icon: "home", tone: "view", onClick: () => setStartOpen(true) },
        ],
      },
      {
        label: tr("Soubor"),
        big: isAsm ? 3 : 2,
        items: [
          { id: "open", label: isAsm ? tr("Otevřít") : tr("Otevřít / Import"), icon: "open", tone: "file", kbd: "Ctrl+O", onClick: () => fileInput.current?.click(), hint: isAsm ? tr("v nové záložce – STEP, IGES, BREP, STL, OBJ, 3MF, glTF, PLY, DXF, .mcad") : tr("STEP, IGES, BREP, STL, OBJ, 3MF, glTF, PLY, DXF, .mcad") },
          ...(isAsm ? [{ id: "importAsm", label: tr("Import do sestavy"), icon: "asmImport" as CadIconName, tone: "file" as Tone, onClick: () => insertInput.current?.click(), hint: tr(".mcad díl nebo STEP/IGES/STL… jako komponenta") }] : []),
          { id: "save", label: tr("Uložit projekt"), icon: "save", tone: "file", kbd: "Ctrl+S", onClick: () => void saveProject(), hint: tr("zeptá se, kam a pod jakým názvem; další Ctrl+S ukládá do téhož souboru") },
          { id: "saveAs", label: tr("Uložit jako…"), icon: "saveAs", tone: "file", onClick: () => void saveProjectAs(), hint: tr("nový soubor / jiné místo") },
        ],
      },
      { label: tr("Export 3D"), items: [{ id: "export", label: tr("Export"), icon: "export", tone: "file", menu: exportEntries }] },
      {
        label: tr("Sestava"),
        items: [
          {
            id: "asm",
            label: tr("Sestava"),
            icon: "asm",
            tone: "create",
            menu: [
              { id: "na", label: tr("Nová prázdná sestava"), icon: "asmNew", onClick: () => newAssembly(false) },
              { id: "nc", label: tr("Sestava z aktuálního dílu"), icon: "asmFromPart", disabled: isAsm || !doc.features.length, why: isAsm ? WHY_PART : WHY_BODY, onClick: () => newAssembly(true) },
              { id: "mold", label: tr("Rám vstřikovací formy…"), icon: "moldFrame", onClick: () => setMoldOpen(true) },
            ],
          },
        ],
      },
      { label: tr("Ukázky"), items: [{ id: "ex", label: tr("Ukázkové díly"), icon: "example", tone: "create", menu: EXAMPLES.map((ex) => ({ id: ex.id, label: ex.label, icon: "example" as CadIconName, onClick: () => void loadExample(ex) })) }] },
    ],
  };

  const groups: Record<Tab, RGroup[]> = {
    ...baseGroups,
    create: [...baseGroups.create, ...extGroups("create")],
    tools: [...baseGroups.tools, ...extGroups("tools")],
    asm: [...baseGroups.asm, ...extGroups("asm")],
    drawing: [...baseGroups.drawing, ...extGroups("drawing")],
    body: bodyTools.groups,
    surface: extGroups("surface"),
    sheet: extGroups("sheet"),
    weld: extGroups("weld"),
  };
  for (const t of ["create", "tools", "drawing", "data"] as const) groups[t] = withJobMenus(t, groups[t], { isAsm, isDraft: isDraftDoc(doc), hasBody, hasDrawing: !!doc.drawings?.length, tab: jobPanel.tab });
  const tabs: [Tab, string][] = [
    isAsm ? ["asm", tr("Sestava")] : ["create", tr("Tvorba")],
    ...(!isAsm ? ([["body", tr("Tělesa")]] as [Tab, string][]) : []),
    ...(!isAsm && groups.surface.length ? ([["surface", tr("Plochy")]] as [Tab, string][]) : []),
    ...(!isAsm && groups.sheet.length ? ([["sheet", tr("Plech")]] as [Tab, string][]) : []),
    ...(!isAsm && groups.weld.length ? ([["weld", tr("Svařence")]] as [Tab, string][]) : []),
    ...(sketch ? ([["sketch", tr("Skica")]] as [Tab, string][]) : []),
    ["tools", tr("Nástroje")],
    ["view", tr("Zobrazení")],
    ["drawing", tr("Výkres")],
    ["data", tr("Data")],
  ];
  /** lišta zobrazení (OK27-04): cíl barvy, průhlednost a skrytí podle výběru */
  const visBar = (): VisBarProps => {
    const faces = isAsm ? [] : [...new Set([...selFaces, ...Object.values(featSel ?? {}).flat()])];
    const picked = isAsm ? [...new Set(asmPicked())] : [];
    const comps = doc.components ?? [];
    const off = isAsm ? comps.some((c) => c.hidden) : bodyHidden;
    const colorItem = groups.view.flatMap((g) => g.items).find((x) => x.id === "color")?.menu ?? [];
    return {
      groups,
      hasBody: hasBody || off,
      canFit: hasBody || off || sketchesForView.length > 0,
      color: faces.length
        ? { target: tr("vybrané plochy ({0})", faces.length), value: doc.faceColors?.[faces[0]] ?? doc.color ?? COLORS[0].c, menu: COLOR_MENU((c) => setFaceColor(faces, c), tr("Barva plochy")) }
        : { target: !isAsm ? tr("celý díl") : picked.length ? tr("vybrané komponenty ({0})", picked.length) : tr("všechny komponenty"), value: isAsm ? comps.find((c) => c.id === picked[0])?.color : (doc.color ?? COLORS[0].c), menu: colorItem },
      transparent: isAsm ? prefs.display === "xray" : bodyOpacity < 1,
      onTransparent: () => (isAsm ? setPref("display", prefs.display === "xray" ? "shadedEdges" : "xray") : setBodyOpacity((v) => (v < 1 ? 1 : 0.35))),
      hidden: off,
      hideLabel: off ? (isAsm ? tr("Zobrazit vše") : tr("Zobrazit těleso")) : isAsm ? tr("Skrýt vybrané komponenty") : tr("Skrýt těleso"),
      onHide: () => {
        if (!isAsm) return setBodyHidden((v) => !v);
        if (off) return commit({ ...doc, components: comps.map((c) => ({ ...c, hidden: false })) });
        if (!picked.length) return flash(tr("Nejdřív vyberte komponentu, kterou chcete skrýt."));
        commit({ ...doc, components: comps.map((c) => (picked.includes(c.id) ? { ...c, hidden: true } : c)) });
      },
      pf,
    };
  };

  /** pohled měření / náročnosti / změn: plochy bez údaje šedé, ať se barva dílu neplete s barvami pohledu */
  const shownColor = !isAsm && measureColors(doc) ? NO_TOL_COLOR : doc.color;
  const bodyView = useBodyView(doc, active, result, weldFaceColors(doc, result?.bodies, measureColors(doc) ?? viewColors(doc)));
  const curTab: Tab = isAsm ? (tab === "create" || tab === "body" || tab === "sketch" || tab === "surface" || tab === "sheet" || tab === "weld" ? "asm" : tab) : sketch ? (tab === "create" || tab === "body" || tab === "asm" ? "sketch" : tab) : tab === "sketch" || tab === "asm" ? "create" : tab;

  // ---------- výzva v řádku příkazů ----------
  const prompt = refPick
    ? tr("{0} · nebo zadejte hodnotu v poli · pravé tlačítko v poli = další způsoby · Esc zruší", refPick.label)
    : isAsm && asmPick
    ? asmPickPrompt(asmPick)
    : isAsm
    ? springPick.prompt
      ? springPick.prompt
      : boltPick
      ? tr("Šroubový spoj: klikněte na válcovou plochu díry (strana kliknutí = hlava šroubu) · Esc zruší")
      : mate
      ? matePrompt(mate)
      : measure
        ? measureSel.length < 2
          ? tr("Měření ({0}): klikněte na {1} entitu", tr(FILTER_LABEL[selFilter]), measureSel.length ? tr("druhou") : tr("první"))
          : tr("Měření hotovo – kliknutím začnete nové · Esc ukončí")
        : gizmoOn
          ? tr("Táhněte šipkami gizma (posun) nebo oblouky (otočení) · R přepne režim · Esc ukončí")
        : asmLoading
          ? tr("Stavím komponenty…")
          : asmSel
            ? tr("Komponenta vybrána: G = gizmo přesunu, vazby Kontakt/Zarovnat/Vystředit · pravé tlačítko = nabídka · Ctrl+klik = více")
            : tr("Sestava · {0} komponent · filtr výběru: {1} · pravé tlačítko = nabídka", doc.components?.length ?? 0, tr(FILTER_LABEL[selFilter]))
    : planePick
    ? tr("Vyberte rovinnou plochu, na které se založí skica · Esc zruší")
    : measure
      ? measureSel.length < 2
        ? tr("Měření ({0}): klikněte na {1} entitu – bod, hranu, plochu nebo těleso · najetím na hranu se nabídnou koncové body, střed a střed kružnice", tr(FILTER_LABEL[selFilter]), measureSel.length ? tr("druhou") : tr("první"))
        : tr("Měření hotovo – kliknutím začnete nové · Esc ukončí")
      : gizmoOn
        ? tr("Táhněte šipkami gizma (posun 1 mm) nebo oblouky (otočení 15°) · R přepne režim · Hotovo potvrdí")
      : sketch
        ? tr("Skica na rovině {0} · kreslete myší; přesný bod napište jako x;y a Enter, víc bodů najednou: Body ze seznamu", planeLabel(sketch.plane))
        : active
          ? active.type === "fillet" || active.type === "chamfer"
            ? active.edges === "all"
              ? tr("Zaoblí/srazí se všechny hrany · Enter = OK, Esc = Storno")
              : tr("Vyberte hrany v modelu (vybráno {0}) · Enter = OK", active.edges.length)
            : active.type === "shell"
              ? tr("Vyberte plochy, které se otevřou · Enter = OK")
              : active.type === "draft"
                ? tr("Vyberte plochy pro úkos · Enter = OK")
                : active.type === "hole"
                  ? tr("Klikněte na plochu, kam se má vrtat · Enter = OK")
                  : featurePrompt(active)
          : selection.length
            ? (hintsOn ? tr("Popisky zapnuté (Ctrl+Shift+L) · ") : "") + tr("Vybráno: {0}× {1} · pravé tlačítko = příkazy pro výběr · Esc zruší", selection.length, tr(KIND_LABEL[selection[0].kind]).toLowerCase())
            : tr("Filtr výběru: {0} · klikněte na entitu · pravé tlačítko = nabídka", tr(FILTER_LABEL[selFilter]));

  const vpContext = (x: number, y: number, item: SelItem | null) => {
    if (item && !mate && !measure && !selection.some((x2) => sameSel(x2, item))) {
      setSelection([item]);
      if (isAsm && item.kind !== "feature") {
        const top = item.topId ?? item.compId;
        if (top) setAsmSel(top.split("/")[0]);
      }
    }
    const ent = entityMenu(item);
    const entries: RMenuEntry[] = [
      ...ent,
      ...(!isAsm && doc.drawings?.length && (item?.kind === "face" || item?.kind === "edge")
        ? ([{ id: "in-drw", label: tr("Ukázat na výkrese"), icon: "drawing", tone: "tool", onClick: () => showInDrawing(item.kind === "face" ? { faces: selFaces.length ? selFaces : [item.index] } : { edges: selEdges.length ? selEdges : [item.index] }) }] as RMenuEntry[])
        : []),
      ...(ent.length ? ([{ divider: true, label: tr("Zobrazení") }] as RMenuEntry[]) : []),
      ...(bodyHidden && !isAsm ? ([{ id: "v-show", label: tr("Zobrazit těleso"), icon: "showComp", onClick: () => setBodyHidden(false) }] as RMenuEntry[]) : []),
      { id: "v-fit", label: tr("Přizpůsobit"), icon: "fit", kbd: "F", onClick: () => vp.current?.fit() },
      { id: "v-iso", label: tr("Izometrie"), icon: "iso", kbd: "0", onClick: () => view("iso") },
      ...(!item
        ? ([
            { id: "v-front", label: tr("Přední"), icon: "front", kbd: "1", onClick: () => view("front") },
            { id: "v-top", label: tr("Horní"), icon: "top", kbd: "2", onClick: () => view("top") },
            { id: "v-right", label: tr("Pravý"), icon: "right", kbd: "3", onClick: () => view("right") },
            { divider: true, label: tr("Styl") },
            { id: "v-se", label: tr("Stínovaný s hranami"), icon: "shadedEdges", active: prefs.display === "shadedEdges", onClick: () => setPref("display", "shadedEdges") },
            { id: "v-wf", label: tr("Drátový"), icon: "wireframe", active: prefs.display === "wireframe", onClick: () => setPref("display", "wireframe") },
            { id: "v-xr", label: tr("Průhledný"), icon: "xray", active: prefs.display === "xray", onClick: () => setPref("display", "xray") },
            { divider: true, label: tr("Filtr výběru") },
            ...(Object.keys(FILTER_LABEL) as SelFilter[])
              .filter((f) => (isAsm ? f !== "feature" : f !== "component" && f !== "subasm"))
              .map((f) => ({ id: `flt-${f}`, label: FILTER_LABEL[f], icon: `flt-${f}` as CadIconName, active: selFilter === f, onClick: () => setSelFilter(f) })),
          ] as RMenuEntry[])
        : []),
      { divider: true },
      { id: "v-ms", label: measure ? tr("Ukončit měření") : tr("Měřit"), icon: "measure", tone: "tool", kbd: "M", disabled: !hasBody, onClick: toggleMeasure },
      { id: "v-sec", label: section ? tr("Zrušit řez") : tr("Řez"), icon: "section", tone: "tool", kbd: "X", disabled: !hasBody, onClick: toggleSection },
      ...(selection.length ? ([{ id: "v-clr", label: tr("Zrušit výběr ({0})", selection.length), icon: "selectNone", kbd: "Esc", onClick: () => { setSelection([]); setInspect(null); } }] as RMenuEntry[]) : []),
      ...(active ? ([{ divider: true }, { id: "v-ok", label: tr("OK – potvrdit prvek"), icon: "check", onClick: okEdit }, { id: "v-cancel", label: tr("Storno"), icon: "x", onClick: cancelEdit }] as RMenuEntry[]) : []),
    ];
    setCtx({ x, y, entries });
  };

  // vlna 27 (VM27-08): po návratu z výkresu označit v modelu hrany, ke kterým kóta / značka patří
  useEffect(() => {
    if (!showPlace || drawingOpen || !result?.mesh) return;
    const edges = edgesOfPlace(result.mesh, showPlace.place);
    setShowPlace(null);
    setSelection(edges.map((index) => ({ kind: "edge", index })));
    flash((edges.length ? tr("{0}: označeno v modelu", showPlace.title) : tr("{0}: v modelu na tom místě žádná hrana není", showPlace.title)) + (showPlace.labels.length ? tr(" · řídí {0}", showPlace.labels.join(", ")) : ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPlace, drawingOpen, result]);

  setNumScope(resolved.values); // kolo 18 gui: proměnné aktivního modelu pro vzorce ve všech číselných polích
  const paramCtx = useMemo(
    () => ({
      bindings: doc.bindings ?? {},
      values: resolved.values,
      setBinding: (key: string, expr: string | null) => {
        // NAV-07 / B42: zrušení vazby ponechá aktuální vyhodnocenou hodnotu
        if (expr == null) return commit(unbindParam(doc, key));
        commit({ ...doc, bindings: { ...(doc.bindings ?? {}), [key]: expr } });
      },
    }),
    [doc, resolved.values, commit],
  );

  // grafika jen platného měření; popisky kót (štítky ve 3D) v jednotkách a s desetinnými místy z Nastavení (QA3-B45, SETG-010)
  // ZV28-08: místo chyby z hlášky – najet na ně a nechat ho označené
  const spotNow = useShownSpot();
  const spotRef = useRef<() => void>(() => {});
  spotRef.current = () => {
    const s = spotNow?.spot;
    if (!s) return;
    const other = s.doc && s.doc !== doc.name ? docTabsRef.current.find((t) => t.kind !== "drawing" && t.title === s.doc) : undefined;
    if (other) activateTab(other.id);
    if (s.sheet?.[0].sheetId) return void openDrawing(s.sheet[0].sheetId);
    if (!s.model) return;
    setDrawingOpen(false);
    // po přepnutí záložky se model teprve kreslí
    const go = () => {
      const b = spotBall(s, (vp.current?.bounds().radius ?? 50) * 0.12);
      vp.current?.focus(b.center, b.radius * 1.6);
    };
    setTimeout(go, other || drawingOpen ? 600 : 0);
  };
  useEffect(() => spotRef.current(), [spotNow?.seq]);
  const spotLines = useMemo(() => (spotNow ? spotGfx(spotNow.spot, vp.current?.bounds().radius ?? 50) : null), [spotNow]);
  const measureGfx: MeasureGfx | null = measure && measureRes && measureOk ? { ...measureRes.gfx, labels: measureRes.gfx.labels.map((l) => ({ ...l, text: fmtResultText(l.text, prefs) })) } : null;

  const buildCommands = (): Command[] => {
    const out: Command[] = [];
    const tabLabel: Record<Tab, string> = { create: tr("Tvorba"), body: tr("Tělesa"), sketch: tr("Skica"), surface: tr("Plochy"), sheet: tr("Plech"), weld: tr("Svařence"), asm: tr("Sestava"), tools: tr("Nástroje"), view: tr("Zobrazení"), drawing: tr("Výkres"), data: tr("Data") };
    (Object.keys(groups) as Tab[]).forEach((t) => {
      for (const g of groups[t])
        for (const it of g.items) {
          if (it.menu) {
            for (const e of it.menu) if (!("divider" in e)) out.push({ id: `${t}.${it.id}.${e.id}`, label: e.label, group: `${tabLabel[t]} › ${it.label}`, icon: e.icon, tone: e.tone ?? it.tone, kbd: e.kbd, hint: e.hint, disabled: e.disabled || it.disabled, run: () => e.onClick?.() });
          } else out.push({ id: `${t}.${it.id}`, label: it.label, group: `${tabLabel[t]} › ${g.label}`, icon: it.icon, tone: it.tone, kbd: it.kbd, hint: it.hint, disabled: it.disabled, run: () => it.onClick?.() });
        }
    });
    out.push(
      { id: "p.library", label: tr("Knihovna normálií (šrouby, ložiska, ozubená kola, profily…)"), group: "Program", icon: "library", tone: "pattern", kbd: "Ctrl+L", run: () => setLibraryOpen({}) },
      { id: "p.settings", label: tr("Nastavení"), group: "Program", icon: "settings", kbd: "Ctrl+,", run: () => setSettingsOpen(true) },
      { id: "p.start", label: tr("Úvodní obrazovka"), group: "Program", icon: "home", run: () => setStartOpen(true) },
      { id: "p.help", label: tr("Klávesové zkratky a ovládání"), group: "Program", icon: "help", run: () => setNotice({ title: tr("Ovládání a zkratky"), body: helpText(prefs.shortcuts) }) },
      { id: "p.docs", label: tr("Dokumentace a návod k obsluze (web)"), group: "Program", icon: "docs", run: () => window.open(langMeta().docs, "_blank", "noopener") },
      { id: "p.pdf", label: tr("Příručka PDF – stáhnout"), group: "Program", icon: "pdfBook", run: () => window.open(CAD_LINKS.pdf, "_blank", "noopener") },
      { id: "p.assistants", label: tr("MCAD pro AI asistenty – instalace (web)"), group: "Program", icon: "assistant", run: () => window.open(cadAssistantsHref(getLang()), "_blank", "noopener") },
      { id: "p.share", label: tr("Sdílet odkazem (WhatsApp, e-mail, Teams…)"), group: "Program", icon: "share", run: () => openShare() },
      { id: "p.sharecode", label: tr("Otevřít sdílený dokument – zadat kód nebo odkaz"), group: "Program", icon: "shareOpen", run: () => setShareAsk({ value: "" }) },
      { id: "p.livestart", label: tr("Živá relace – založit (odkaz a QR kód)"), group: "Program", icon: "liveStart", run: () => void liveCtl.start() },
      ...(isAsm ? [{ id: "p.cloud", label: tr("Rychlé znovuotevření sestavy – uložit v zařízení nebo v cloudu"), group: "Program", icon: "asmCache" as const, run: showCloudCard }] : []),
      { id: "p.livejoin", label: tr("Připojit se k živé relaci – kód, odkaz nebo obrázek QR"), group: "Program", icon: "liveJoin", run: () => liveCtl.askJoin() },
      { id: "p.agent", label: tr("Textové příkazy – pro AI agenty a automatizaci"), group: "Program", icon: "terminal", kbd: "Ctrl+Shift+K", run: () => setAgentOpen(true) },
      { id: "p.hints", label: tr("Popisky pro výběr myší (F1 / E2 / V3) – {0}", hintsOn ? "vypnout" : "zapnout"), group: "Program", icon: "hintTags", kbd: "Ctrl+Shift+L", run: () => setHintsOn((v) => !v) },
      { id: "p.rfq", label: tr("Poptat výrobu (STEP + e-mail)"), group: "Program", icon: "rfq", run: toRfq },
    );
    return out;
  };

  // ---------- UI ----------
  // R26 (w26rodina): horní řada = díly a sestavy, pod ní soubory aktivního dílu (model, STEP, výkres, PDF, DXF)
  const family = useFamily({
    tabs: tabStrip,
    tabId,
    doc,
    docId: docId.current,
    stack: asmStack,
    stackOf: (k) => asmStacks.current.get(k),
    drawing: drawingOpen,
    hasBody,
    big: leaves.length > 150,
    prefs,
    applySettings,
    present: () => histRef.current.present,
    key: () => docId.current,
    busy: () => appRuns.busy() || buildBusy() || !!sketchId || !!engineBusy.current || pendingCount() > 0,
    runs: appRuns,
    exportDeps: (mime) => exportDepsRef.current(mime),
    extras: () => drawEnvRef.current,
    wait: (what, title) => waitOutputs(what, false, title),
    flush: () => flushPending("export"),
    run: (text) => runAgentRef.current(text),
    partOf: (n, w) => engineRef.current?.ws.findPart(n, w) ?? null,
    asmOf: (n) => asmEnvRef.current().asmOf?.(n) ?? null,
    activate: (id) => activateTab(id),
    close: (id) => closeTab(id),
    newMenu: () => newDocMenu({ part: newDoc, asm: () => newAssembly(false), draft: newDraft, open: () => fileInput.current?.click() }),
    toAsm: toAsmMenu,
    newDrawing,
    openDrawing: openDrawingTab,
    leave: () => void backToAssembly(),
    openDoc: (d) => openDocInTab(d),
    rename: (v) => live({ ...doc, name: v }),
    renameDone: () => commit(doc),
    commitWith: (fn) => commitWith(fn),
    liveWith,
    record: (k, fn) => (k === docId.current ? recordOutput(fn) : setDocTabs((l) => l.map((t) => (t.docId === k && t.kind !== "drawing" ? { ...t, hist: recordOutsideHistory(t.hist, fn) } : t)))),
    writeDrawings,
    exportModel,
    dots: (id) => <LiveTabDots ctl={liveCtl} tabId={id} />,
    flash,
  });
  familySaved.current = family.onSaved;
  familyRef.current = family;
  useFamilyKeys(family.keys);
  const outputsPanel = <OutputsPanel key={`${tabId}|${drawingOpen}`} doc={doc} analyses={staleNow} copies={copiesNow} onRecompute={recomputeAll} jobs={<ExportHistory />} />;

  /** pruh sdíleného dokumentu patří záložce s dokumentem z odkazu (i jejímu výkresu) */
  const sharedHere = !!shared && (tabId === shared.tabId || tabStrip.find((t) => t.id === tabId)?.srcTabId === shared.tabId);
  /** sdílený model s tolerancemi se čte (BD28-09): na mobilu pak lišta úprav nezakrývá model */
  const reading = !isAsm && !sketch && !active && !glError && sharedHere && !mbdOpen && (!!doc.functional?.length || !!doc.mbd?.general);
  return (
    <ParamContext.Provider value={paramCtx}>
      <RefPickContext.Provider value={refCtxValue}>
      <AsmPickContext.Provider value={asmPickCtx}>
      <PhoneBarCtx.Provider value={bar}>
      <div className="fixed inset-0 flex flex-col bg-[#e9edf1] font-sans text-[#1f2933] [--cad-top:calc(80px+var(--cad-pruhy,0px))] max-sm:[--cad-top:calc(88px+var(--cad-pruhy,0px))]" style={bar.files ? undefined : ({ "--cad-top": "var(--cad-pruhy, 0px)" } as React.CSSProperties)} onDragEnter={onDragOver} onDragOver={onDragOver} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropHint(false); }} onDrop={(e) => void onDrop(e)}>
        {dropHint && (
          <div className="pointer-events-none fixed inset-0 z-[90] grid place-items-center bg-[#1b191a]/40">
            <div className="rounded-2xl border-2 border-dashed border-white/80 bg-white/95 px-10 py-8 text-center shadow-2xl">
              <p className="text-[17px] font-semibold text-[#1f2933]">{tr("Pusťte soubor – otevře se v nové záložce CADu")}</p>
              <p className="mt-1 text-[12.5px] text-[#6b7785]">{tr("STEP, IGES, BREP, STL, OBJ, 3MF, glTF, PLY, DXF, .mcad · u nativních formátů (Parasolid, SolidWorks…) poradíme převod")}</p>
            </div>
          </div>
        )}
        <HelpLayer />
        {/* Titulní lišta */}
        <header className={cn("cad-icons-dark flex h-11 shrink-0 items-center gap-1 bg-[#272425] px-2 text-white/85 max-sm:gap-0 max-sm:px-1", !bar.files && "hidden")}>
          <Link href="/" prefetch={false} className="flex h-11 items-center gap-2 pr-2 max-sm:w-9 max-sm:justify-center max-sm:pr-0" title={tr("Zpět na web mnastrojarna.cz")}>
            <LogoMark className="h-6 w-6" />
            <span className="hidden font-display text-[14px] font-bold uppercase tracking-tight text-white sm:inline">
              {tr("Mnástrojárna")}{" "}<span data-logo className="text-brand">CAD</span>
            </span>
          </Link>
          <div className="mx-1 h-5 w-px bg-white/15 max-sm:hidden" />
          <div className="hidden items-center gap-1 sm:flex">
            <QBtn icon="new" title={tr("Nový díl")} onClick={newDoc} />
            <QBtn icon="asmNew" title={tr("Nová sestava")} onClick={() => newAssembly(false)} />
            <QBtn icon="open" title={tr("Otevřít / importovat (Ctrl+O)")} onClick={() => fileInput.current?.click()} />
            <QBtn icon="save" title={tr("Uložit projekt (Ctrl+S)")} onClick={() => void saveProject()} />
            <div className="mx-1 h-5 w-px bg-white/15" />
          </div>
          <QBtn icon="undo" title={tr("Zpět (Ctrl+Z)")} onClick={undo} disabled={!hist.past.length} />
          <QBtn icon="redo" title={tr("Znovu (Ctrl+Y)")} onClick={redo} disabled={!hist.future.length} />
          {/* záložky otevřených dokumentů (díly, sestavy, výkresy) – na mobilu ve vlastním řádku pod lištou */}
          {narrow ? (
            <span className="flex-1" />
          ) : (
            <FamilyCards {...family.cards} />
          )}
          {glError && (
            // stav PROSTŘEDÍ (vlna 22, bod 21): softwarový náhled běží – neutrálně, odděleně od stavu jádra a modelu vedle;
            // ztracený kontext bez náhledu by byl chyba, softwarové zobrazení je jen omezení prohlížeče
            <button
              type="button"
              data-env-status="soft"
              onClick={() => window.dispatchEvent(new Event(SOFT_WHY_EVENT))}
              title={softLimitsText()}
              className="hidden min-w-[26px] shrink-[999] items-center gap-1.5 overflow-hidden rounded border border-white/20 px-1.5 py-0.5 font-mono text-[10.5px] text-white/70 hover:border-white/50 hover:text-white lg:flex"
            >
              <CadIcon name="info" className="h-3 w-3 shrink-0" />
              <span className="min-w-0 truncate">
                {softStatusText()} <span className="text-white/45">· {tr("omezení")}</span>
              </span>
            </button>
          )}
          <span title={core === "ready" ? tr("OCCT · {0}", result ? `${result.ms} ms` : "připraveno") : undefined} data-core-status={core === "error" ? "error" : core === "loading" ? "loading" : busy ? "busy" : stale ? "stale" : "ready"} className={cn("hidden items-center gap-1.5 text-[11.5px] tabular-nums lg:flex", core === "error" ? "text-brand" : "text-white/55")}>
            <span className={cn("h-2 w-2 rounded-full", core === "ready" ? (busy ? "animate-pulse bg-amber-400" : "bg-emerald-400") : core === "loading" ? "animate-pulse bg-amber-400" : "bg-brand")} />
            {core === "loading" ? (
              tr("Načítám jádro OpenCascade…")
            ) : core === "error" ? (
              tr("Jádro se nenačetlo")
            ) : busy ? (
              tr("Přepočítávám…")
            ) : stale ? (
              <button type="button" data-recompute className="text-amber-300 underline decoration-dotted underline-offset-2 hover:text-white" title={tr("Výpočet byl zrušen – kliknutím se model přepočítá")} onClick={() => runBuild(buildDocView)}>
                {tr("Výpočet zrušen · přepočítat")}
              </button>
            ) : (
              // klidový stav: tečka s vysvětlivkou, místo patří kartám dílů (R26)
              <span className="sr-only">{tr("OCCT · {0}", result ? `${result.ms} ms` : "připraveno")}</span>
            )}
          </span>
          <ComputeStatus />
          <BillingChip onClick={() => setSettingsOpen("billing")} />
          <QBtn icon="commandSearch" title={tr("Paleta příkazů (Ctrl+K)")} onClick={() => setPaletteOpen(true)} />
          <QBtn icon="settings" title={tr("Nastavení (Ctrl+,)")} onClick={() => setSettingsOpen(true)} />
          <ShareCta
            compact
            onClick={() => openShare()}
            disabled={!docHasContent(doc)}
            title={tr("Sdílet odkazem (WhatsApp, e-mail, Teams…) – příjemce otevře díl v prohlížeči")}
          />
          <div className="relative">
            <button
              type="button"
              onClick={() => setHelpMenu((v) => !v)}
              title={tr("Nápověda: dokumentace a návod k obsluze, příručka PDF, klávesové zkratky")}
              aria-label={tr("Nápověda")}
              aria-expanded={helpMenu}
              className={cn("flex h-7 items-center gap-1 rounded px-1.5 text-[12px] font-medium text-white/85 hover:bg-white/10", helpMenu && "bg-white/10")}
            >
              <CadIcon name="help" className="h-7 w-7" />
              <span className="hidden min-[1700px]:inline">{tr("Nápověda")}</span>
            </button>
            {helpMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setHelpMenu(false)} />
                <Dropdown
                  close={() => setHelpMenu(false)}
                  className="left-auto right-0 z-50 w-[320px]"
                  entries={[
                    { divider: true, label: tr("Dokumentace") },
                    { id: "docs", label: tr("Dokumentace a návod k obsluze (web)"), icon: "docs", hint: tr("24 kapitol, postupy krok za krokem, FAQ – otevře se v nové záložce"), onClick: () => window.open(langMeta().docs, "_blank", "noopener") },
                    { id: "pdf", label: tr("Příručka PDF – stáhnout"), icon: "pdfBook", hint: tr("kompletní příručka k tisku a offline čtení"), onClick: () => window.open(CAD_LINKS.pdf, "_blank", "noopener") },
                    { divider: true, label: tr("Ovládání") },
                    { id: "help", label: tr("Klávesové zkratky a ovládání myší"), icon: "help", onClick: () => setNotice({ title: tr("Ovládání a zkratky"), body: helpText(prefs.shortcuts) }) },
                    { id: "palette", label: tr("Paleta příkazů"), icon: "commandSearch", kbd: "Ctrl+K", hint: tr("napište název příkazu („díra“, „výkres“, „zaoblit“…)"), onClick: () => setPaletteOpen(true) },
                    { id: "settings", label: tr("Nastavení…"), icon: "settings", kbd: "Ctrl+,", onClick: () => setSettingsOpen(true) },
                    { divider: true },
                    { id: "hints", label: tr("Popisky pro výběr myší (F1 / E2 / V3) – {0}", hintsOn ? "vypnout" : "zapnout"), icon: "hintTags", kbd: "Ctrl+Shift+L", active: hintsOn, hint: tr("štítky na plochách, hranách a vrcholech: klik na štítek = klik na entitu; pro AI agenty, automatizaci a dotyk"), onClick: () => setHintsOn((v) => !v) },
                    { id: "agent", label: tr("Textové příkazy – pro AI agenty i rychlé zadání"), icon: "terminal", kbd: "Ctrl+Shift+K", hint: tr("kvádr 100 60 20 · díra 8,5 skrz v 20 30 · zaoblit 2 hrany svislé · JSON dokumentu · window.mcad"), onClick: () => setAgentOpen(true) },
                    { id: "assistants", label: tr("MCAD pro AI asistenty – instalace (web)"), icon: "assistant", hint: tr("příkazy pro Claude, Codex a Gemini, aktuální verze – otevře se v nové záložce"), onClick: () => window.open(cadAssistantsHref(getLang()), "_blank", "noopener") },
                    { id: "report", label: tr("Nahlásit chybu nebo obtíž"), icon: "report", onClick: () => window.open(cadReportHref(getLang()), "_blank", "noopener") },
                    { id: "about", label: tr("O aplikaci – verze {0}", MCAD_VERSION), icon: "about", hint: tr("verze MCADu (stejná jako CLI), nasazená verze webu"), onClick: () => void aboutVersionText().then((body) => setNotice({ title: tr("O aplikaci MCAD"), body })) },
                    { id: "diag", label: tr("Zkopírovat diagnostiku (bez dat dokumentu)"), icon: "diag", hint: tr("verze programu, prohlížeč, WebGL, jádro, chyba – pro e-mail podpoře"), onClick: () => void copyDiagnostics() },
                    { id: "web", label: tr("Zpět na web mnastrojarna.cz"), icon: "web", onClick: () => window.location.assign("/") },
                  ]}
                />
              </>
            )}
          </div>
          <button type="button" onClick={toRfq} className="ml-2 whitespace-nowrap rounded bg-brand-600 px-3 py-1 text-[12px] max-sm:ml-0.5 max-sm:px-2 font-semibold text-white shadow hover:bg-brand-600">
            {tr("Poptat")}<span className="hidden sm:inline"> {tr("výrobu")}</span>
          </button>
          <input
            ref={fileInput}
            type="file"
            accept={`.mcad,.mncad,.json,${IMPORT_ACCEPT}`}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) openFile(f, { insert: false }); // Otevřít / Import, Ctrl+O: vždy otevřít (v sestavě v nové záložce)
              e.target.value = "";
            }}
          />
          <input
            ref={insertInput}
            type="file"
            accept={`.mcad,.mncad,.json,${IMPORT_ACCEPT}`}
            className="hidden"
            data-insert-input
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) openFile(f, { insert: true });
              e.target.value = "";
            }}
          />
        </header>
        {!bar.files ? null : narrow ? <FamilyPhone c={family.cards} p={family.strip} outputs={outputsPanel} /> : <FamilyStrip {...family.strip} outputs={outputsPanel} />}
        <InfoBars>
          <BillingBar onOpen={() => setSettingsOpen("billing")} />
          {viewerOn() && <ViewerBar view={viewDoc} onSave={() => void saveProjectAs()} onFlash={flash} />}
          {sharedHere && !viewerOn() && <SharedBar shared={shared!} run={(t) => runAgentRef.current(t, { protocol: "short" })} onSave={() => void saveProjectAs()} onClose={() => setShared(null)} />}
          {cloudViews.has(tabId) && <CloudViewBar key={tabId} view={cloudViews.get(tabId)!} />}
        </InfoBars>

        {/* Záložky pásu */}
        {/* řádek záložek pásu: na úzké obrazovce vodorovně posuvný (jen vodorovně – žádné svislé „plavání“) */}
        <div data-pas-karty className={cn("flex h-8 shrink-0 items-stretch gap-0.5 max-sm:h-11 overflow-x-auto overflow-y-hidden bg-[#dfe5eb] px-1 [scrollbar-width:none] [touch-action:pan-x]", bar.phone && "h-11", !bar.tabs && "hidden")}>
          <div ref={appMenuRef} className="relative shrink-0 border-b border-[#d5dbe2] py-1 max-sm:py-0">
            <button type="button" onClick={() => setAppMenu((v) => !v)} className="h-full rounded-sm bg-brand px-3 text-[12px] font-semibold text-white hover:bg-brand-600">
              {tr("Soubor")}
            </button>
            {appMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setAppMenu(false)} />
                <Dropdown
                  anchor={appMenuRef.current}
                  close={() => setAppMenu(false)}
                  className="z-50 w-[300px]"
                  entries={[
                    { id: "new", label: tr("Nový díl"), icon: "new", tone: "file", onClick: newDoc },
                    { id: "na", label: tr("Nová sestava"), icon: "asmNew", tone: "create", hint: tr("prázdná sestava: vložte do ní díly a spojte je vazbami"), onClick: () => newAssembly(false) },
                    { id: "new2d", label: tr("Nový 2D výkres"), icon: "new2d", tone: "file", hint: tr("2D CAD jako AutoCAD: hladiny, typy čar, příkazový řádek, DXF / DWG"), onClick: newDraft },
                    { id: "open", label: tr("Otevřít / importovat…"), icon: "open", tone: "file", kbd: "Ctrl+O", onClick: () => fileInput.current?.click() },
                    ...(toAsmMenu ? [{ divider: true as const, label: tr("Vložit do sestavy") }, ...toAsmMenu().filter((e) => !("divider" in e)), { divider: true as const }] : []),
                    { id: "save", label: tr("Uložit projekt (.mcad)"), icon: "save", tone: "file", kbd: "Ctrl+S", onClick: () => void saveProject() },
                    { id: "saveAs", label: tr("Uložit jako…"), icon: "saveAs", tone: "file", onClick: () => void saveProjectAs() },
                    { id: "share", label: tr("Sdílet odkazem…"), icon: "share", tone: "file", disabled: !docHasContent(doc), hint: tr("WhatsApp, e-mail, Teams – příjemce otevře díl v prohlížeči, platnost např. 10 dní"), onClick: () => openShare() },
                    { divider: true, label: tr("Export 3D") },
                    ...exportEntries,
                    { divider: true, label: tr("Výkres") },
                    { id: "drw", label: tr("Výkres PDF / DXF / DWG…"), icon: "drawingNew", tone: "file", disabled: !hasBody, onClick: openDrawingTab },
                    { divider: true },
                    { id: "sharecode", label: tr("Otevřít sdílený dokument…"), icon: "shareOpen", tone: "file", hint: tr("Zadejte kód (10 znaků) nebo vložte odkaz, který vám někdo poslal"), onClick: () => setShareAsk({ value: "" }) },
                    { id: "live-start", label: liveStatus === "live" ? tr("Živá relace – odkaz a QR kód…") : tr("Živá relace – založit…"), icon: "liveStart", tone: "file", hint: tr("Kolega nebo AI agent vidí model živě a může upravovat s vámi; dostanete odkaz a QR kód"), onClick: () => void liveCtl.start() },
                    { id: "live-join", label: tr("Připojit se k živé relaci…"), icon: "liveJoin", tone: "file", disabled: liveStatus === "live", hint: tr("Odkaz, kód nebo obrázek QR kódu od kolegy nebo od agenta – uvidíte jeho práci živě"), onClick: () => liveCtl.askJoin() },
                    { id: "cloud", label: tr("Rychlé znovuotevření sestavy…"), icon: "asmCache", tone: "file", disabled: !isAsm || !docHasContent(doc), hint: tr("Uloží zobrazení sestavy v tomto zařízení, případně zašifrované v cloudu – příště se otevře mnohem rychleji, i na jiném zařízení"), onClick: showCloudCard },
                    ...jobFileMenu(),
                    { divider: true, label: tr("Sestavy") },
                    { id: "mold", label: tr("Rám vstřikovací formy…"), icon: "moldFrame", tone: "create", onClick: () => setMoldOpen(true) },
                    { divider: true, label: tr("Ukázky") },
                    ...EXAMPLES.map((ex) => ({ id: ex.id, label: ex.label, icon: "example" as CadIconName, onClick: () => void loadExample(ex) })),
                    { divider: true },
                    { id: "library", label: tr("Knihovna normálií…"), icon: "library", tone: "pattern", kbd: "Ctrl+L", onClick: () => setLibraryOpen({}) },
                    { id: "settings", label: tr("Nastavení…"), icon: "settings", kbd: "Ctrl+,", onClick: () => setSettingsOpen(true) },
                    ...(billingLabel ? [{ id: "billing", label: billingLabel, icon: "account" as CadIconName, onClick: () => setSettingsOpen("billing") }] : []),
                    { id: "help", label: tr("Klávesové zkratky a ovládání"), icon: "help", onClick: () => setNotice({ title: tr("Ovládání a zkratky"), body: helpText(prefs.shortcuts) }) },
                    { id: "docs", label: tr("Dokumentace a návod k obsluze (web)…"), icon: "docs", onClick: () => window.open(langMeta().docs, "_blank", "noopener") },
                    { id: "pdf", label: tr("Příručka PDF – stáhnout"), icon: "pdfBook", onClick: () => window.open(CAD_LINKS.pdf, "_blank", "noopener") },
                  ]}
                />
              </>
            )}
          </div>
          {tabs.map(([t, l]) => (
            <button
              key={t}
              type="button"
              onClick={() => { setTab(t); if (!bar.shown) bar.show(); }}
              data-help={tabHelp(t)}
              className={cn(
                "mt-auto shrink-0 whitespace-nowrap rounded-t-md border px-3.5 py-1 text-[13px] font-medium",
                curTab === t ? "border-b-[#fbfcfd] border-x-[#d5dbe2] border-t-[#d5dbe2] bg-[#fbfcfd] text-[#1f2933]" : "border-x-transparent border-t-transparent border-b-[#d5dbe2] text-[#4a5664] hover:bg-white/50",
                t === "sketch" && "text-[#2563eb]",
              )}
            >
              {l}
            </button>
          ))}
          <div className="min-w-2 flex-1 border-b border-[#d5dbe2]" aria-hidden />
          <BarMore bar={bar} undo={undo} canUndo={!!hist.past.length} />
        </div>

        <BarTools bar={bar} covered={drawingOpen || isDraftDoc(doc)}>
        <Ribbon
          ctx={curTab}
          tight={sketch ? "keep" : false}
          groups={groups[curTab]}
          pinRight
          right={
            sketch ? (
              <div className="flex items-center gap-2 px-3">
                {/* QA3-U12: z názvu je jasné, které tlačítko jen uloží a které navíc založí vysunutí */}
                <button type="button" onClick={cancelSketch} data-sketch-close title={tr("Skica se uloží, editor se zavře – bez vysunutí.")} className="rounded border border-[#cfd6de] bg-white px-3 py-1.5 text-[12px] hover:bg-[#f3f6f9]">
                  {tr("Zavřít")}
                </button>
                <button type="button" onClick={finishSketch} data-sketch-finish className="flex items-center gap-1.5 rounded bg-[#16a34a] px-4 py-1.5 text-[12.5px] font-semibold text-white shadow hover:bg-[#15803d]">
                  <CadIcon name="check" className="h-4 w-4" /> {offeredExtrude(doc, sketch.id, prefs.autoExtrude) ? tr("Dokončit skicu a vysunout") : tr("Dokončit skicu")}
                </button>
              </div>
            ) : null
          }
        />
        </BarTools>

        <div className="relative flex min-h-0 flex-1">
          {/* Správce */}
          <aside className={cn("absolute inset-y-0 left-0 z-20 w-[270px] shrink-0 flex-col border-r border-[#d5dbe2] bg-white shadow-xl lg:static lg:order-[-2] lg:flex lg:shadow-none", panels ? "flex" : "hidden")}>
            {isAsm ? (
              <>
              {repick.panel}
              <LightInfo keys={leaves} missing={asmLoading || core !== "ready" ? 0 : viewLeaves.filter((l) => !l.hidden && !isLoaded(asmCache.current.get(l.key))).length} full={asmHeld > 0} onResume={() => { if (asmHeld) asmMem.current.extra++; setAsmReload((n) => n + 1); }} />
              <AsmTree doc={doc} selected={asmSel} picked={subPick.ids} onSelect={selectAsmComp} onSelectMany={(ids) => { setSelection(ids.map((id) => ({ kind: "component", compId: id, topId: id }))); setAsmSel(null); setHud(null); }} onCommit={(d) => { commit(d); if (d.mates !== doc.mates) void resolveMates(d); }} onContext={(x, y, entries) => setCtx({ x, y, entries })} menuFor={compMenu} mateStatus={mateStatus} mateState={hasMates ? mateState : undefined} onResolve={() => void resolveMates(doc)} onFreedom={async () => { const m = await import("@/cad/w26m1/volnosti"); const freedom = await m.assemblyFreedom(doc, asmEnvRef.current()); return { freedom, lines: m.freedomLines(freedom) }; }} onGears={async () => { const m = await import("@/cad/w28pohyb/gear-sense"); return { m, list: await m.gearSenses(doc, asmEnvRef.current()) }; }} onRepick={repick.start} onRepickSpring={repick.startSpring} repickMate={repick.active?.mate ?? null} onRun={(t) => void runAgentRef.current(t).then((out) => flash(springRunNote(out)), (e) => flash((e as Error).message))} />
              </>
            ) : (
              <Manager onPlane={sketch || active || refPick || isDraftDoc(doc) ? undefined : (name) => createSketch({ kind: "base", name, offset: 0 })} doc={doc} status={treeSt} activeId={activeId} sketchId={sketchId} onSelect={selectFeature} onShowInDrawing={doc.drawings?.length && !isAsm && doc.kind !== "draft" ? (f) => showInDrawing({ features: [f.id] }) : undefined} onCommit={commit} onContext={(x, y, entries) => setCtx({ x, y, entries })} bodies={result?.bodies} onActivateBody={(name) => commit({ ...doc, activeBody: name })} bodyMenu={bodyTools.listMenu} tab={mgrTab} onTab={setMgrTab} selectedIds={featSel ? Object.keys(featSel) : undefined} bodyHidden={bodyHidden} onToggleBody={result?.mesh ? () => setBodyHidden((v) => !v) : undefined} onRoll={doc.kind !== "assembly" && doc.kind !== "draft" ? rollTo : undefined} busy={busy} onMarkProfile={doc.kind !== "assembly" && doc.kind !== "draft" ? (f) => void runAgentRef.current(`funkční profil "${f.name.replace(/"/g, "")}"`).then((t) => flash(t.split("\n").find((l) => /^[✓✗]/.test(l.trim())) ?? t.split("\n")[0])) : undefined} />
            )}
          </aside>

          {/* Pracovní plocha */}
          <main
            ref={vpPane}
            className="relative min-w-0 flex-1 overflow-hidden"
            data-doc-key={docKeyNow}
            data-motor-highlight={isAsm && motorHl ? motorHl.comps.length : undefined}
            data-process-view={isAsm && motionShow.proc ? asmViews.filter((v) => v.key.startsWith("proc:")).length : undefined}
            data-process-combined={isAsm && motionShow.proc ? asmViews.filter((v) => /^proc:[^:]+:c\d+$/.test(v.key)).length : undefined}
            data-motor-axis={isAsm && motorHl?.label ? motorHl.label.text : undefined}
            data-compare-map={cmpShown?.colors ? docKeyNow : undefined}
            onPointerDownCapture={(e) => {
              lastPtr.current = { x: e.clientX, y: e.clientY };
              setHud(null);
            }}
            onWheelCapture={() => setHud(null)}
          >
            {cmpShown?.probe && <div ref={probeEl} hidden data-map-probe className="pointer-events-none fixed z-40 rounded border border-[#cfd6de] bg-white px-2 py-0.5 text-[13px] font-semibold tabular-nums text-[#26303b] shadow" />}
            {/* neplatný krok pohybové studie (vlna 22, bod 8): 3D ukazuje poslední platnou polohu – výrazně označeno (i bez WebGL) */}
            {isAsm && motionShow.invalid && (
              <div data-motion-invalid={motionShow.invalid.step} data-motion-shows={motionShow.invalid.shows} className="pointer-events-none absolute inset-0 z-20 border-4 border-brand">
                <span className="absolute left-2 top-2 rounded bg-brand px-2 py-0.5 text-[11.5px] font-semibold text-white">{tr("Neřešitelný krok {0} – zobrazena poslední platná poloha (krok {1})", motionShow.invalid.step, motionShow.invalid.shows)}</span>
              </div>
            )}
            <div className={cn("cad-obraz absolute inset-0", sketch && "invisible")} style={{ background: bg.css }}>
              <ViewportBoundary resetKey={glKey} onError={(error) => setGlError({ error, probe: probeWebGL() })}>
                <Viewport
                  key={glKey}
                  ref={vp}
                  onShownSel={liveCtl.setSel3d}
                  onRenderError={setGlError}
                  hints={hintsOn}
                  mesh={cmpShown?.mesh ?? bodyView.mesh}
                  sketches={sketchesForView}
                  datums={datums}
                  datumGfx={datumGfx}
                  pickMode={pickMode}
                  selectedEdges={active && (active.type === "fillet" || active.type === "chamfer") && active.edges !== "all" ? active.edges : extPicked("edges")}
                  selectedFaces={active && Array.isArray((active as { faces?: number[] }).faces) ? ((active as { faces?: number[] }).faces as number[]) : extPicked("faces")}
                  onPickEdge={onPickEdge}
                  onPickFace={onPickFace}
                  compName={(id) => doc.components?.find((c) => c.id === id || c.id === id.split("/")[0])?.name}
                  selFilter={refPick ? refFilter(refPick.want) : isAsm && asmPick ? pickFilter(asmPick.want) : isAsm && mate && isKinMode(mate.mode) ? kinFilter(mate) : isAsm && repick.want && repick.want !== "face" ? repick.want : selFilter}
                  snapPoints={measure || (!!refPick && (refPick.want === "point" || refPick.want === "vertex" || refPick.want === "any")) || (isAsm && !!asmPick && (asmPick.want === "point" || asmPick.want === "vertex"))}
                  selection={measure ? measureSel : mate ? mateSelection(mate, mateHover) : featSel ? [...new Set(Object.values(featSel).flat())].map((index): SelItem => ({ kind: "face", index })) : selection}
                  onPick={onPick}
                  onPickMany={!refPick && !asmPick && !mate && !boltPick && !planePick && active?.type !== "hole" && !(active?.type === "ext" && getExtUi(active.ext)?.onFacePick) ? onPickMany : undefined}
                  leftDrag={prefs.leftDrag}
                  boxResolve={selFilter === "feature" && !isAsm && !measure && pickMode !== "edges" && pickMode !== "faces" ? (items, changed) => boxOwners.resolve(result?.mesh, items, (f, pt) => cad.faceOwner(doc, f, pt), changed) : undefined}
                  measure={measureGfx ?? spotLines ?? motionOverlay(isAsm ? motionShow.trace : null, isAsm ? motorHl : null) ?? (isAsm ? gearGfx : null)}
                  gap={isAsm && motionShow.pose ? clearanceGapShow : null}
                  vertices={result?.vertices ?? null}
                  faceColors={bodyView.colors}
                  bodyHidden={bodyHidden}
                  bodyOpacity={bodyOpacity}
                  gizmo={cvG?.gizmo ?? gizmo}
                  onGizmo={cvG?.onGizmo ?? onGizmo}
                  surfOverlay={surfOverlayShown}
                  onContext={vpContext}
                  onCursor={setCursor}
                  onProbe={cmpShown?.probe ? probeTip : undefined}
                  display={prefs.display}
                  lightMotion={isAsm && light.motion}
                  onMotionFrame={motionFrame}
                  loading={isAsm && asmLoading > 0}
                  ortho={prefs.ortho}
                  section={section}
                  bodyColor={shownColor}
                  mouse={prefs.mouse}
                  vertexColors={cmpShown?.colors ?? vertexColors}
                  ghosts={cmpShown?.ghosts ?? (isAsm ? mirrorGhosts : tvaryGhosts)}
                  overlay={cmpShown?.overlay}
                  onGhostPick={cmpShown?.ghostPick}
                  surface={surface.mode === "zebra" ? "zebra" : "none"}
                  showGrid={showGrid}
                  showTriad={prefs.showTriad}
                  darkBg={!!bg.dark}
                  showViewCube={sketchViewCube(prefs.showViewCube, !!sketch)}
                  edgeWidth={prefs.edgeWidth}
                  zoomToCursor={prefs.zoomToCursor}
                  invertZoom={prefs.invertZoom}
                  assembly={isAsm && !cmpShown?.mesh ? asmViews : undefined}
                />
              </ViewportBoundary>
            </div>
            {glError && (
              <ViewportFallback
                hidden={!!sketch}
                failure={glError}
                core={core}
                scene={{ mesh: cmpShown?.mesh ?? result?.mesh ?? null, assembly: isAsm ? asmViews : undefined, color: shownColor, faceColors: weldFaceColors(doc, result?.bodies, measureColors(doc) ?? viewColors(doc)), vertexColors: isAsm ? null : (cmpShown?.colors ?? vertexColors), overlay: isAsm ? motionOverlay(motionShow.trace, motorHl) : null, display: prefs.display, section, hidden: bodyHidden, dark: bg.dark, bodyOpacity, edgeWidth: prefs.edgeWidth, showTriad: prefs.showTriad, zoomToCursor: prefs.zoomToCursor, invertZoom: prefs.invertZoom }}
                onRetry={() => {
                  setGlError(null);
                  setGlKey((k) => k + 1);
                }}
                onCopy={() => void copyDiagnostics()}
              />
            )}
            {sketch && (
              <>
                <Sketcher ref={sk} key={sketch.id} underlay={doc.underlays?.[sketch.id]} hints={hintsOn} sketch={sketch} onChange={setSketchPatch} selected={sketchSel} onSelect={setSketchSel} tool={tool} setTool={setTool} snapGrid={snapGrid} setSnapGrid={snapGridPref} gridStep={prefs.gridStep} showConstraints={prefs.showConstraints} showGrid={showGrid} onFinish={finishSketch} modelLines={result?.mesh?.lines ?? null} model={underKey ? (result?.mesh ?? null) : null} modelEdges={sketchEdges} />
                <SketchBadgeBar label={`${tr("Skica ·")} ${planeLabel(sketch.plane)}`} finishLabel={offeredExtrude(doc, sketch.id, prefs.autoExtrude) ? tr("Dokončit skicu a vysunout") : tr("Dokončit skicu")} onClose={cancelSketch} onFinish={finishSketch} hidden={panels} onFit={() => sk.current?.fit?.()} />
              </>
            )}

            {!isAsm && !sketch && !active && !glError && mbdTags.length > 0 && !!doc.functional?.length && <MbdTags key={`tags-${docKeyNow}`} doc={doc} groups={mbdTags} vp={getVp} onSelect={(faces) => setSelection(faces.map((index) => ({ kind: "face", index })))} />}
            {!isAsm && !sketch && !active && !glError && !mbdOpen && doc.mbd?.on && <LegendOverlay key={`leg-${docKeyNow}`} doc={doc} onSelect={(faces) => setSelection(faces.map((index) => ({ kind: "face", index })))} />}
            {reading && <MbdReader key={`read-${docKeyNow}`} doc={doc} sel={selFaces} onOpen={() => setMbdOpen(true)} />}
            {!sketch && <VisBar {...visBar()} />}
            {!isAsm && !glError && (
              <SketchPicks doc={doc} active={active} sketches={sketchesForView} busy={!!sketch || !!refPick || !!measure || !!planePick || !!gizmoOn} vp={getVp} box={getPane} pick={skPick} setPick={setSkPick} update={(id, p) => updateFeature(id, p)} taken={skTaken} run={(op) => addFeature(op)} onSketch={openSketch} />
            )}
            {!isAsm && !glError && <TvaryHost doc={doc} active={active} result={result} busy={!!sketch || !!refPick || !!measure || !!planePick || !!gizmoOn} vp={getVp} box={getPane} update={(id, p) => updateFeature(id, p)} />}
            {!isAsm && !sketch && !active && <StaleInserts names={bodyTools.stale} onRefresh={bodyTools.refresh} />}
            {/* Měření */}
            {measure && (
              <FloatPanel
                winId="measure"
                title={tr("Měření")}
                icon="measure"
                onClose={toggleMeasure}
                extra={
                  measureRes && measureOk ? (
                    <button
                      type="button"
                      title={tr("Kopírovat výsledky")}
                      onClick={() => navigator.clipboard?.writeText(measureRes.rows.map(([k, v]) => `${k}\t${fmtResultText(v, prefs)}`).join("\n")).then(() => flash(tr("Zkopírováno do schránky.")))}
                      className="rounded p-0.5 text-[#6b7785] hover:bg-[#eef2f6]"
                    >
                      <CadIcon name="copy" className="h-3.5 w-3.5" />
                    </button>
                  ) : null
                }
              >
                <FilterRow pf={pf} only={["all", "vertex", "edge", "face", "body"]} />
                {measureSel.map((it, i) => (
                  <Row key={i} k={`${i + 1}.`} v={measureItemLabel(it)} />
                ))}
                <span hidden data-measure-state={measureRes ? (measureOk ? "ok" : "stale") : "empty"} data-measure-doc={docKeyNow} />
                {measureOk && measureRes?.rows.map(([k, v], i) => <Row key={`r${i}`} k={k} v={fmtResultText(v, prefs)} strong={i === 0 && measureSel.length === 2} />)}
                {measureRes && !measureOk && (
                  // model (nebo sestava) se od měření změnil – staré hodnoty se neukazují jako platné
                  <div data-measure-stale data-vystraha="pozor" className="mt-1 rounded border border-[#f1d9a7] bg-[#fff8e6] px-2 py-1.5 text-[11.5px] leading-snug text-[#7a5600]">
                    {tr("Neplatí – model se od měření změnil.")}
                    <button type="button" data-measure-recheck onClick={() => void runMeasure(measureSel)} className="mt-1 block w-full rounded border border-[#cfd6de] bg-white py-0.5 text-[12px] text-[#26303b] hover:bg-[#f3f6f9]">
                      {tr("Změřit znovu")}
                    </button>
                  </div>
                )}
                {measureSel.length === 0 && <p className="text-[11.5px] leading-relaxed text-[#6b7785]">{tr("Klikněte na bod, hranu, plochu nebo těleso. Druhá entita změří vzdálenost a úhel mezi nimi.")}</p>}
                {measureSel.length > 0 && (
                  <button type="button" onClick={() => { setMeasureSel([]); dropMeasure(); }} className="mt-2 w-full rounded border border-[#cfd6de] py-1 text-[12px] hover:bg-[#f3f6f9]">
                    {tr("Nové měření")}
                  </button>
                )}
              </FloatPanel>
            )}

            {bodyHidden && !isAsm && !sketch && (
              <button type="button" data-body-hidden onClick={() => setBodyHidden(false)} className="absolute left-1/2 top-14 z-20 -translate-x-1/2 rounded-full border border-[#cfd6de] bg-white/95 px-3 py-1 text-[12px] shadow hover:border-brand">
                {tr("Těleso je skryté")} · <span className="font-semibold text-brand">{tr("Zobrazit")}</span>
              </button>
            )}
            {/* Inspektor entity */}
            {inspect && inspectOk && inspectOpen && !measure && !sketch && (
              <FloatPanel winId="info" tab={tr("Údaje")} end title={inspect.info.title} icon="info" onClose={() => setInspectOpen(false)}>
                {inspect.info.rows.map(([k, v], i) => (
                  <Row key={i} k={k} v={v} />
                ))}
                {selection.length > 1 && <p className="mt-1.5 text-[11px] text-[#6b7785]">{tr("Vybráno")}{" "}{selection.length} {tr("entit · Ctrl/Shift+klik přidá/odebere")}</p>}
              </FloatPanel>
            )}

            {/* Gizmo */}
            {gizmo && (
              <div data-gizmo-bar className="cad-pruh absolute left-1/2 top-14 z-20 flex -translate-x-1/2 items-center gap-1 rounded-md border border-[#cfd6de] bg-white/95 p-1 text-[12px] shadow-lg">
                <span className="px-2 font-semibold max-sm:hidden">{gizmoOn?.target === "component" ? tr("Přesun komponenty") : tr("Přesun tělesa")}</span>
                {(["translate", "rotate"] as const).map((md) => (
                  <button key={md} type="button" onClick={() => gizmoOn && setGizmoOn({ ...gizmoOn, mode: md })} className={cn("rounded px-2 py-1", gizmoOn?.mode === md ? "bg-[#1f2933] text-white" : "hover:bg-[#eef2f6]")}>
                    {md === "translate" ? tr("Posun (1 mm)") : tr("Otočení (15°)")}
                  </button>
                ))}
                <button type="button" onClick={() => { setGizmoOn(null); if (gizmoOn?.target === "body") okEdit(); }} className="rounded bg-[#15803d] px-2.5 py-1 font-semibold text-white hover:bg-[#166534]">
                  {tr("Hotovo")}
                </button>
              </div>
            )}

            {/* Řez */}
            {section && !sketch && (
              <FloatPanel winId="section" tab={tr("Řez")} title={tr("Řez modelem")} icon="section" onClose={() => setSection(null)} className="max-h-[calc(100%-96px)] overflow-y-auto">
                <SectionControls section={section} onChange={setSection} mesh={result?.mesh ?? null} assembly={isAsm ? asmViews : undefined} selection={selection} />
              </FloatPanel>
            )}

            {core === "loading" && (
              <div className="absolute inset-0 grid place-items-center bg-white/70 backdrop-blur-sm">
                <div className="text-center">
                  <span className="mx-auto block h-10 w-10 animate-spin rounded-full border-2 border-ink-700/10 border-t-brand" />
                  <p className="mt-4 text-[14px] font-semibold">{tr("Načítám CAD jádro OpenCascade")}</p>
                  <p className="mt-1 text-[12px] text-ink-700/55">{tr("Jen poprvé – poté se načítá z mezipaměti.")}</p>
                </div>
              </div>
            )}
            {core === "error" && (
              <div className="absolute inset-0 grid place-items-center bg-white/90">
                {coreRetry ? (
                  <div data-core-offline role="status" className="max-w-sm px-4 text-center text-[14px]">
                    <p className="font-semibold">{tr("CAD jádro se nestáhlo – chybí připojení k internetu")}</p>
                    <p className="mt-1 text-[13px]">{tr("Jakmile připojení naskočí, načte se samo. Práce zůstala beze změny.")}</p>
                    <button type="button" onClick={coreRetry} className="mt-3 min-h-11 rounded bg-brand px-4 font-semibold text-white hover:bg-brand-600">{tr("Zkusit znovu")}</button>
                  </div>
                ) : (
                  <p className="max-w-sm text-center text-[14px]">{tr("CAD jádro se nepodařilo načíst. Zkuste prosím aktuální Chrome, Edge, Firefox nebo Safari.")}</p>
                )}
              </div>
            )}

            <button type="button" className={cn("absolute top-3 z-30 rounded border border-[#cfd6de] bg-white p-2 shadow-sm max-sm:grid max-sm:h-11 max-sm:w-11 max-sm:place-items-center lg:hidden", panels ? "left-[17.5rem]" : "left-3")} onClick={() => setPanels((p) => !p)} aria-label={tr("Správce historie")}>
              <CadIcon name="tree" className="h-4 w-4" />
            </button>

            {parentAsm && (
              <div className="absolute left-1/2 top-14 z-30 flex -translate-x-1/2 items-center gap-3 rounded-md bg-[#272425] px-3 py-1.5 text-[12.5px] text-white shadow-lg">
                <span>
                  {doc.kind === "assembly" ? tr("Úprava podsestavy") : tr("Úprava dílu")} {tr("v sestavě „")}{parentAsm.asm.name}“{asmStack.length > 1 ? tr(" (úroveň {0})", asmStack.length) : ""}
                </span>
                <button type="button" data-back-to-asm onClick={() => void backToAssembly()} className="rounded bg-white px-2.5 py-0.5 text-[12px] font-semibold text-[#272425] hover:bg-[#eef2f6]">
                  {tr("← Zpět do sestavy")}
                </button>
              </div>
            )}
            {moldTools && !isAsm && (
              <MoldPanel
                bbox={m ? m.bbox : null}
                draft={draftSetup}
                setDraft={setDraftSetup}
                draftResult={draftResult}
                onShrink={(pct) => {
                  commit(applyShrinkage(doc, pct));
                  flash(tr("Smrštění {0} % přidáno do historie jako měřítko.", pct));
                }}
                onParting={() => {
                  if (!result?.mesh) return;
                  const pz = suggestPartingZ(result.mesh);
                  keepPartingZ(pz);
                  setSection({ axis: "Z", offset: pz.z, flip: false });
                }}
                partingZ={partingShown}
                onEjectors={addEjectors}
                ejectors={ejectors}
                ejOpts={ejOpts}
                setEjOpts={setEjOpts}
                ejLenAuto={ejLenAuto}
                onCooling={addCooling}
                surface={{ ...surface, info: analysis.info, range: analysis.range, soft: !!glError }}
                setSurface={setSurface}
                onClose={() => {
                  setMoldTools(false);
                  setDraftSetup((d) => ({ ...d, on: false }));
                  setSurface((x) => ({ ...x, mode: "none" }));
                }}
              />
            )}
            {surfSt.panel && !isAsm && <SurfAnalysisPanel doc={doc} selEdges={selEdges} surfaceMode={surface.mode} onSurface={(mode) => setSurface((x) => ({ ...x, mode }))} curv={{ info: analysis.info, range: analysis.range, soft: !!glError }} />}
            {mbdOpen && !isAsm && <MbdPanel key={`mbd-${docKeyNow}`} doc={doc} sel={selFaces} run={(t) => runAgentRef.current(t)} tags={mbdTags} onTags={setMbdTags} onSelect={(faces) => setSelection(faces.map((index) => ({ kind: "face", index })))} onClose={() => setMbdOpen(false)} />}
            {techOpen && (
              <FloatPanel winId="techCond" title={tr("Technické podmínky")} icon="techCond" onClose={() => setTechOpen(false)} width={typeof window === "undefined" ? 320 : Math.min(320, window.innerWidth - 16)}>
                <div className="max-h-[46vh] overflow-y-auto sm:max-h-[70vh]">
                  <TechPanel key={docKeyNow} doc={doc} run={(t) => runAgentRef.current(t)} sel={isAsm ? undefined : selFaces} />
                </div>
              </FloatPanel>
            )}
            {unrollOpen && !isAsm && (
              <FacePatternPanel key={docKeyNow} doc={buildDocView} faces={selFaces} onSelect={(faces) => setSelection(faces.map((index) => ({ kind: "face", index })))} onClose={() => { setUnrollOpen(false); setSelFilter("all"); }} />
            )}
            {dfmOpen && !isAsm && (
              <DfmPanel
                key={docKeyNow}
                doc={buildDocView}
                prefs={prefs.dfm}
                onPrefs={(dfm) => applySettings({ ...prefs, dfm })}
                onPick={(faces, at) => {
                  setSelection(faces.map((index) => ({ kind: "face", index })));
                  if (at) vp.current?.focus(at, m ? Math.max(4, 0.25 * Math.hypot(...[0, 1, 2].map((k) => m.bbox[1][k] - m.bbox[0][k]))) : 10);
                }}
                onClose={() => setDfmOpen(false)}
              />
            )}
            {heatOpen && !isAsm && (
              <HeatPanel
                key={`heat:${docKeyNow}`}
                doc={buildDocView}
                store={calcStore}
                faces={selFaces}
                run={(t) => runAgentRef.current(t)}
                onSelect={(faces) => setSelection(faces.map((index) => ({ kind: "face", index })))}
                onView={(v) => setHeatView(v && stampResult(v, resultId("compare", docKeyNow, buildDocView, { sig: geoKey(buildDocView) })))}
                onClose={() => setHeatOpen(false)}
              />
            )}
            {coupleOpen && !isAsm && doc.kind !== "draft" && (
              <CouplePanel
                key={`couple:${docKeyNow}`}
                doc={buildDocView}
                store={calcStore}
                faces={selFaces}
                run={(t) => runAgentRef.current(t)}
                onSelect={(faces) => setSelection(faces.map((index) => ({ kind: "face", index })))}
                onView={(v) => setCoupleView(v && stampResult(v, resultId("compare", docKeyNow, buildDocView, { sig: geoKey(buildDocView) })))}
                onFit={(c, r) => vp.current?.focus(c, r)}
                onClose={() => setCoupleOpen(false)}
              />
            )}
            {tunnelOpen && doc.kind !== "draft" && (
              <TunnelPanel
                key={`tunnel:${docKeyNow}`}
                doc={isAsm ? doc : buildDocView}
                store={calcStore}
                run={(t) => runAgentRef.current(t)}
                onView={(v) => setTunnelView(v && stampResult(v, resultId("compare", docKeyNow, isAsm ? doc : buildDocView, { sig: isAsm ? docAsmSig : geoKey(buildDocView) })))}
                onFit={(c, r) => vp.current?.focus(c, r)}
                onClose={() => setTunnelOpen(false)}
              />
            )}
            {channelOpen && !isAsm && doc.kind !== "draft" && (
              <ChannelPanel
                key={`channel:${docKeyNow}`}
                doc={buildDocView}
                store={calcStore}
                faces={selFaces}
                run={(t) => runAgentRef.current(t)}
                onSelect={(faces) => setSelection(faces.map((index) => ({ kind: "face", index })))}
                onView={(v) => setChannelView(v && stampResult(v, resultId("compare", docKeyNow, buildDocView, { sig: geoKey(buildDocView) })))}
                onClose={() => setChannelOpen(false)}
              />
            )}
            {materialsOpen && <MaterialsPanel doc={doc} run={(t) => runAgentRef.current(t)} onClose={() => setMaterialsOpen(false)} />}
            {beltOpen && <BeltPanel run={(t) => runAgentRef.current(t)} onClose={() => setBeltOpen(false)} />}
            {flowOpen && <FlowPanel doc={doc} run={(t) => runAgentRef.current(t)} onClose={() => setFlowOpen(false)} />}
            {hydroOpen && <HydroPanel run={(t) => runAgentRef.current(t)} onClose={() => setHydroOpen(false)} />}
            {pneuOpen && <PneuPanel doc={doc} picked={asmSel} run={(t) => runAgentRef.current(t)} onClose={() => setPneuOpen(false)} />}
            {wingLoadOpen && doc.kind !== "draft" && (
              <WingLoadPanel text={isAsm && doc.generator?.kind === "airframe" ? String(doc.generator.params.text ?? "") : null} run={(t) => runAgentRef.current(t)} onClose={() => setWingLoadOpen(false)} />
            )}
            {aeroOpen && doc.kind !== "draft" && (
              <AeroPanel
                key={`aero:${docKeyNow}`}
                text={isAsm && doc.generator?.kind === "airframe" ? String(doc.generator.params.text ?? "") : null}
                run={(t) => runAgentRef.current(t)}
                onView={(v) => setAeroView(v && stampResult(v, resultId("compare", docKeyNow, isAsm ? doc : buildDocView, { sig: isAsm ? docAsmSig : geoKey(buildDocView) })))}
                onFit={(c, r) => vp.current?.focus(c, r)}
                onClose={() => setAeroOpen(false)}
              />
            )}
            {airframeOpen && <AirframePanel open={doc.generator?.kind === "airframe" ? doc : null} assemblies={[doc, ...docTabs.filter((t) => t.id !== docEntryId(docTabs, tabIdRef.current)).map((t) => t.hist.present)].filter((d) => d.kind === "assembly" && d.generator?.kind !== "airframe").map((d) => d.name)} run={(t) => runAgentRef.current(t)} onClose={() => setAirframeOpen(false)} />}
            {circuitOpen && <CircuitPanel run={(t) => runAgentRef.current(t)} onClose={() => setCircuitOpen(false)} />}
            {systemOpen && <SystemPanel key={`system:${docKeyNow}`} run={(t) => runAgentRef.current(t)} fill={systemFill} onClose={() => setSystemOpen(false)} />}
            {flightOpen && <FlightPanel craft={isAsm && doc.generator?.kind === "airframe" ? doc : null} run={(t) => runAgentRef.current(t)} onClose={() => setFlightOpen(false)} />}
            {cockpitOpen && <CockpitPanel craft={isAsm && doc.generator?.kind === "airframe" ? doc : null} run={(t) => runAgentRef.current(t)} onClose={() => setCockpitOpen(false)} />}
            {turboOpen && <TurboPanel key={`turbo:${docKeyNow}`} run={(t) => runAgentRef.current(t)} part={turboPart} doc={isAsm ? doc : buildDocView} onClose={() => setTurboOpen(false)} />}
            {print3dOpen && !isAsm && doc.kind !== "draft" && (
              <PrintPanel
                key={`print3d:${docKeyNow}`}
                doc={buildDocView}
                faces={selFaces}
                run={(t) => runAgentRef.current(t)}
                onView={(v) => setPrintView(v && stampResult(v, resultId("compare", docKeyNow, buildDocView, { sig: geoKey(buildDocView) })))}
                onFit={(c, r) => vp.current?.focus(c, r)}
                onPick={(faces, at) => {
                  setSelection(faces.map((index) => ({ kind: "face", index })));
                  if (at) vp.current?.focus(at, m ? Math.max(4, 0.25 * Math.hypot(...[0, 1, 2].map((k) => m.bbox[1][k] - m.bbox[0][k]))) : 10);
                }}
                onClose={() => setPrint3dOpen(false)}
              />
            )}
            {strengthOpen && !isAsm && (
              <StrengthPanel
                key={`strength:${docKeyNow}`}
                doc={buildDocView}
                store={calcStore}
                faces={selFaces}
                onSelect={(faces) => setSelection(faces.map((index) => ({ kind: "face", index })))}
                onView={(v) => setStrengthView(v && stampResult(v, resultId("compare", docKeyNow, buildDocView, { sig: geoKey(buildDocView) })))}
                onClose={() => setStrengthOpen(false)}
              />
            )}
            {compareOpen && !isAsm && <CompareDialog doc={buildDocView} vp={vp} onView={showCmpView} onClose={() => setCompareOpen(false)} />}
            {isAsm && springPick.dialog}
            {isAsm && asmWeld.dialog}
            {motionOpen && isAsm && (
              <MotionPanel
                doc={doc}
                env={() => asmEnvRef.current()}
                engineBusy={() => engineBusy.current > 0}
                onDoc={commit}
                onClose={() => setMotionOpen(false)}
                flash={flash}
                // kolo 7b, bod 14: pohledy videa živě a synchronně v panelu (softwarový vykreslovač, WebGL i bez něj)
                liveViews={<MotionLiveViews views={(doc.motion?.video?.views ?? []).map((r) => findStudyView(doc.motion, r)).filter((v): v is NonNullable<typeof v> => !!v)} scene={{ mesh: null, assembly: asmViews, display: prefs.display === "wireframe" ? "shadedEdges" : prefs.display }} />}
                // vlna 22 (body 13–14): pohledy studie a export snímků – kamera a řez okna, sejmutí plátna 3D okna / softwarového náhledu
                player={{
                  camera: () => vp.current?.viewState?.() ?? null,
                  setCamera: (c) => vp.current?.setViewState?.(c),
                  setView: (v) => vp.current?.setView(v),
                  bounds: () => vp.current?.bounds() ?? { center: [0, 0, 0], radius: 100 },
                  section: () => sectionRef.current,
                  setSection: (s) => setSection(s),
                  frame: () => vp.current?.frame?.() ?? null,
                  background: () => bg.css,
                }}
              />
            )}
            {isAsm && explode > 0 && (
              <FloatPanel winId="explode" title={tr("Rozložený pohled")} icon="explodeAsm" onClose={() => setExplode(0)}>
                <input type="range" title={tr("Jak daleko se díly sestavy od sebe rozestoupí")} min={0} max={3} step={0.05} value={explode} onChange={(e) => setExplode(Number(e.target.value))} className="w-full accent-[#E03930]" />
                <Row k={tr("Rozložení")} v={`${Math.round(explode * 100)} %`} />
              </FloatPanel>
            )}
            {isAsm && clashOpen && (
              <ClashPanel onRun={(t) => void runAgentRef.current(t)} key={docKeyNow} doc={doc} docKey={docKeyNow} state={clashState} entry={clashEntry} id={resultIdOf(clashEntry)} busy={clashBusy === docKeyNow} progress={clashProgress} onStop={() => (clashStop.current = true)} top={explode > 0 ? 150 : 12} onRecheck={() => void runInterference()} onClose={() => setClashOpen(false)} onSelect={setAsmSel} onFocus={focusClash} focused={clashFocus} onRules={(add, del) => commit(add.reduce((d, r) => withRule(d, r), del ? withoutRule(doc, del) : doc))} onTol={(mm) => commit({ ...doc, clashTol: mm })} />
            )}
            <CloudCard doc={doc} docKey={docKeyNow} ready={isAsm && core === "ready" && !asmLoading && !asmHeld && leaves.length > 0 && leaves.every((l) => asmCache.current.has(l.key))} resultOf={(k) => asmCache.current.get(k)} />
            {spotNow && <StackSlot name="note"><SpotBar spot={spotNow.spot} /></StackSlot>}
            {isAsm && <StackSlot name="note"><LightViewBar docKey={docKeyNow} hidden={lightHidden} focusName={(light.focus && doc.components?.find((c) => c.id === light.focus)?.name) || null} /></StackSlot>}
            {bigAsm && <StackSlot name="question2"><SlowCard docKey={docKeyNow} active={core === "ready" && !asmLoading} held={asmHeld} std={stdCount} pick={lightPick} onDisk={showCloudCard} /></StackSlot>}
            {bigAsm && <StackSlot name="note"><GpuNote parts={leaves.length} active={core === "ready" && !asmLoading} /></StackSlot>}
            <UnsentCard />
            <Toast text={toast} />
            {!sketch && prefs.showChips && (
              <div data-info-chips data-stale={viewStale && !isAsm ? "1" : undefined} className={cn("pointer-events-none absolute bottom-2 left-24 right-24 flex flex-wrap justify-center gap-1.5 max-sm:bottom-1 max-sm:left-2 max-sm:right-2 max-sm:gap-1 text-[11.5px] font-medium tabular-nums", bg.dark ? "text-white/80" : "text-[#26303b]")}>
                {/* B10e (U8): během přepočtu jsou rozměry, objem a hmotnost z předchozího výpočtu – zešednou a ukáže se „Počítám…“ */}
                {viewStale && !isAsm && m && (
                  <Chip dark={bg.dark}>
                    <span data-chips-computing className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />{tr("Počítám…")}</span>
                  </Chip>
                )}
                {isAsm ? (
                  <>
                    <Chip dark={bg.dark}><span data-asm-counts>{asmCnt.subs ? tr("{0} vložených · {1} výskytů dílů ·", asmCnt.inserted, asmCnt.occ) : `${asmCnt.inserted} ${tr("komponent ·")}`}{" "}{bom.length} {tr("položek kusovníku")}</span></Chip>
                    <Chip dark={bg.dark}><span data-mass-chip={bomMass(bom).unknown || undefined}>{tr("Hmotnost")}{" "}{bomMass(bom).unknown ? "≥ " : ""}{fmtNum(bomMass(bom).kg, 2)} kg{bomMass(bom).unknown ? ` · ${tr("neúplná")}` : ""}</span></Chip>
                    {asmLoading > 0 && <Chip dark={bg.dark}>{tr("Stavím komponenty…")}</Chip>}
                  </>
                ) : m ? (
                  <span className={cn("contents", viewStale && "[&>*]:opacity-45")} data-chips-values>
                    {/* QA3-B45: v palcích (Nastavení → Obecné) i obálka a objem dílu v patičce okna */}
                    <Chip dark={bg.dark}>
                      <span data-bbox-chip>
                        {prefs.units === "inch"
                          ? fmtResultText(`${fmtNum(m.bbox[1][0] - m.bbox[0][0], 3)} / ${fmtNum(m.bbox[1][1] - m.bbox[0][1], 3)} / ${fmtNum(m.bbox[1][2] - m.bbox[0][2], 3)} mm`, prefs).replace(/ \/ /g, " × ")
                          : `${fmtNum(m.bbox[1][0] - m.bbox[0][0], 1)} × ${fmtNum(m.bbox[1][1] - m.bbox[0][1], 1)} × ${fmtNum(m.bbox[1][2] - m.bbox[0][2], 1)} mm`}
                      </span>
                    </Chip>
                    <Chip dark={bg.dark}>
                      <span data-volume-chip={m.solids === 0 ? "none" : "solid"}>V {m.solids === 0 ? "–" : prefs.units === "inch" ? fmtResultText(`${fmtNum(m.volume, 2)} mm³`, prefs) : `${fmtNum(m.volume / 1000, 1)} cm³`}</span>
                    </Chip>
                    <Chip dark={bg.dark}>
                      {materialChip(doc)} {m.solids === 0 ? "–" : partKg === undefined ? tr("hmotnost neznámá") : `${fmtNum(partKg, 3)} kg`}
                    </Chip>
                  </span>
                ) : (
                  <Chip dark={bg.dark}>{tr("Prázdný model")}</Chip>
                )}
                {errors.length > 0 && <Chip warn><BadFeatureChip kind="error" states={errors} features={doc.features} onOpen={selectFeature}>{errors.length} {tr("prvek s chybou")}</BadFeatureChip></Chip>}
                {warnings.length > 0 && (
                  <Chip warn>
                    <span data-warn-chip title={warnings.map((w) => guiAdvice(w.warning)).join("\n")}>
                      <BadFeatureChip kind="warn" states={warnings} features={doc.features} onOpen={selectFeature}>{warnings.length} {warnings.length === 1 ? tr("prvek s upozorněním") : tr("prvky s upozorněním")}</BadFeatureChip>
                    </span>
                  </Chip>
                )}
                {geomUnchecked && (
                  <Chip dark={bg.dark}>
                    <span data-geom-unchecked title={tr("Geometrie: {0}{1}", geometryText(result!.metrics!), "")}>{tr("platnost nezkontrolována")}</span>
                  </Chip>
                )}
                {/* která kontrola platnosti proběhla + přesná kontrola na klik (vlna 22, bod 22a – validity-chip.tsx) */}
                {!isAsm && !geomBad && typeof result?.metrics?.valid === "boolean" && <ValidityChip doc={doc} fast={result.metrics.valid} exact={result.metrics.validCheck === "exact"} dark={bg.dark} />}
                {geomBad && (
                  <Chip warn>
                    <span data-geom-chip title={tr("Výsledné těleso není platné (sebeprotínající plochy) nebo nemá žádný solid – export STEP může selhat. Opravte prvek označený ⚠ v historii.")}>{result!.metrics!.solids === 0 ? tr("bez objemového tělesa") : tr("neplatná geometrie")}</span>
                  </Chip>
                )}
              </div>
            )}
          </main>
          {/* ukotvený panel pohybové studie (kolo 7, bod 14): sloupec vedle 3D okna – okno se zúží, model se nepřekrývá */}
          {motionOpen && isAsm && <MotionDockSlot />}

          {/* Formulář prvku (jako „Options“ v ZW3D) */}
          {isAsm && asmSel && doc.components?.find((c) => c.id === asmSel) && (
            <CommandWindow sheet={{ title: tr("Komponenta"), icon: "cube", tone: "create" }} over expand={mate?.compId === asmSel} onClose={() => setAsmSel(null)}>
              <CommandHead icon="cube" tone="create" title={tr("Komponenta")} name={doc.components.find((c) => c.id === asmSel)!.name} onClose={() => setAsmSel(null)} />
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                <AsmProps
                  c={doc.components.find((c) => c.id === asmSel)!}
                  onChange={(p) => {
                    const nextDoc = followPattern(doc, { ...doc, components: (doc.components ?? []).map((c) => (c.id === asmSel ? { ...c, ...p } : c)) });
                    commit(nextDoc);
                    const before = doc.components?.find((c) => c.id === asmSel)?.placement;
                    if (p.placement && (doc.mates?.length || springComps(doc).length)) void resolveMates(nextDoc, asmSel, before ? { edit: { id: asmSel, before } } : {});
                  }}
                  doc={doc}
                  onDoc={(d) => {
                    commit(d);
                    if (d.mates !== doc.mates) void resolveMates(d);
                  }}
                  onMate={(mode) => startMate(asmSel, mode)}
                  mate={mate?.compId === asmSel ? mate : null}
                  onMatePatch={(p) => setMate((m) => (p && m ? { ...m, ...p } : null))}
                  onMateFace={(leafId, face) => void onMateFace(leafId, face)}
                  onMateConfirm={(value, patch) => mate && finishMate({ ...mate, ...patch, value })}
                  onFaceHover={setMateHover}
                  onPattern={patternSelected}
                  onMirror={mirrorSelected}
                  mirrorPreview={mirrorPreview}
                  onMirrorGhost={onMirrorGhost}
                  onBolt={(o) => {
                    setMate(null);
                    setBoltPick((b) => (b ? null : o));
                    flash(tr("Klikněte na válcovou plochu díry (strana kliknutí = hlava šroubu)."));
                  }}
                  bolting={!!boltPick}
                  onRun={(t) => void runAgentRef.current(t).then((out) => flash(springRunNote(out)), (e) => flash((e as Error).message))}
                  partOf={(n, w) => engineRef.current?.ws.findPart(n, w) ?? null}
                  asmOf={(n) => (engineRef.current ? asmOfWs(engineRef.current.ws)(n) : null)}
                />
              </div>
              <div className="cad-okno-pata">
                <button type="button" disabled={doc.components.find((c) => c.id === asmSel)!.source.kind !== "part"} onClick={() => editPartInContext(doc.components!.find((c) => c.id === asmSel)!)} className="cad-okno-hlavni">
                  {tr("Upravit díl")}
                </button>
                <button type="button" className="cad-okno-btn" title={tr("Odebrat")} onClick={() => { commit(removeComponents(doc, [asmSel]).doc); setAsmSel(null); }}>
                  <CadIcon name="trash" className="h-6 w-6" />
                </button>
              </div>
            </CommandWindow>
          )}
          {(active || (sketch && sketchSel && tool === "select")) && ( /* při kreslení a úpravách skici okno entity nezavazí */
            <CommandWindow sheet={{ title: active ? featureLabel(active) : tr("Entita skici"), icon: active ? featureIcon(active) : "sketch", tone: ((active && featureTone(active)) ?? FEATURE_TONE[active?.type ?? "sketch"] ?? "create") as Tone }} over={!active} folded={!!active && (formPeek !== null || !!refPick)} onFold={active ? (on) => { if (!on) setRefPick(null); setFormPeek(on ? "" : null); } : undefined} onClose={() => (active ? cancelEdit() : setSketchSel(null))} onKeyDown={featureFormKeyDown}>
              <CommandHead icon={active ? featureIcon(active) : "sketch"} tone={((active && featureTone(active)) ?? FEATURE_TONE[active?.type ?? "sketch"] ?? "create") as Tone} title={active ? featureLabel(active) : tr("Entita skici")} name={active?.name} onName={(name) => active && updateFeature(active.id, { name })} onClose={() => (active ? cancelEdit() : setSketchSel(null))} peek={active ? formPeek !== null : undefined} onPeek={() => setFormPeek(formPeek === null ? "" : null)}>
                {active && (refPick || formPeek !== null) && <CommandOk small onOk={okEdit} missing={!!featureMissingInput(active)} wait={okWait === active.id} />}
              </CommandHead>
              {/* A8 (U4): chyba / upozornění prvku má vyhrazené místo pevné výšky – objevení hlášky formulář neposune
                  (delší text se v okénku posouvá); B10e (U8): během přepočtu „Počítám…“ a předchozí hláška zešedne */}
              {active && (
                <div data-form-missing={featureMissingInput(active) ? "1" : undefined} data-form-status={featureMissingInput(active) ? "missing" : viewStale ? "computing" : statusOf(formResult, active.id)?.ok === false ? "error" : statusOf(formResult, active.id)?.warning ? "warning" : formUnknown ? (formLast?.ok === false ? "error" : "pending") : "ok"} className={cn("cad-stav mx-3 shrink-0", featureMissingInput(active) ? "min-h-[3.75rem]" : "h-[3.75rem] overflow-y-auto", (refPick || formPeek !== null) && "max-sm:hidden")}>
                  {featureMissingInput(active) ? (
                    <p className="rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[12px] text-amber-800">{tr("Doplňte výběr: {0}", featureMissingInput(active, { noBody: !result?.metrics?.faces })!)}</p>
                  ) : statusOf(formResult, active.id) && !statusOf(formResult, active.id)!.ok ? (
                    <div data-vystraha="chyba" className={cn("rounded border border-brand/30 bg-brand/10 px-2.5 py-1.5 text-[12px] text-brand-600", viewStale && "opacity-50")}>{guiAdvice(statusOf(formResult, active.id)!.error)}{!viewStale && <FeatureAdviceBox f={active} doc={doc} error={statusOf(formResult, active.id)!.error} onPatch={(x) => updateFeature(active.id, x)} />}</div>
                  ) : statusOf(formResult, active.id)?.ok && statusOf(formResult, active.id)?.warning ? (
                    <div data-form-warning data-vystraha="pozor" className={cn("rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[12px] text-amber-800", viewStale && "opacity-50")}><ShapeHint f={active} result={formResult} text={guiAdvice(statusOf(formResult, active.id)!.warning)} onPlace={(x) => updateFeature(active.id, x)} />{!viewStale && <FeatureAdviceBox f={active} doc={doc} error={statusOf(formResult, active.id)!.warning} onPatch={(x) => updateFeature(active.id, x)} />}</div>
                  ) : formUnknown && formLast?.ok === false ? (
                    <p data-form-last data-vystraha="chyba" className={cn("rounded border border-brand/30 bg-brand/10 px-2.5 py-1.5 text-[12px] text-brand-600", viewStale && "opacity-50")}>{tr("Při poslední stavbě: {0} Po OK se ověří znovu.", guiAdvice(formLast.error ?? ""))}</p>
                  ) : (
                    <p className="px-1 py-1.5 text-[11.5px] text-[#8a95a3]">{viewStale ? "" : formUnknown ? tr("Náhled ukazuje model před tímto prvkem.") : tr("Prvek je v pořádku.")}</p>
                  )}
                  {viewStale && <p className="mt-0.5 flex items-center gap-1.5 px-1 text-[11.5px] text-[#8a6d1f]" data-form-computing><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />{tr("Počítám…")}</p>}
                  {okWait === active.id && <p className="mt-0.5 px-1 text-[11.5px] text-[#15803d]" data-form-ok-wait>{tr("OK přijato – formulář se zavře po dokončení výpočtu prvku (Storno = vrátit).")}</p>}
                </div>
              )}
              {/* Q26-15 (telefon): čeká-li pole odkazu na klik v modelu, spodní list se sbalí na záhlaví a výzvu – jinak formulář
                  model zakrývá a není kam klepnout. Obsah zůstává připojený (pole si drží stav výběru), jen se skryje. */}
              {refPick && (
                <div data-pick-peek className="flex items-center gap-2 px-3 py-2 sm:hidden">
                  <p className="min-w-0 flex-1 text-[12.5px] text-[#1f2933]">{tr("{0} – klepněte v modelu nad tímto panelem.", refPick.label)}</p>
                  <button type="button" data-pick-peek-cancel className="shrink-0 rounded border border-[#cfd6de] px-3 py-1.5 text-[12.5px] hover:bg-[#f3f6f9]" onClick={() => setRefPick(null)}>
                    {tr("Zpět do formuláře")}
                  </button>
                </div>
              )}
              {active && formPeek !== null && !refPick && (formPeek || featureMissingInput(active)) && (
                <div data-form-peek-strip className="flex items-center gap-2 px-3 py-2 sm:hidden">
                  <p className="min-w-0 flex-1 text-[12.5px] text-[#1f2933]">{featureMissingInput(active) ? tr("Doplňte výběr: {0}", featureMissingInput(active, { noBody: !result?.metrics?.faces })!) : formPeek} {tr("Klepejte v modelu nad tímto panelem.")}</p>
                  <button type="button" className="min-h-[40px] shrink-0 rounded border border-[#cfd6de] px-3 text-[12.5px] hover:bg-[#f3f6f9]" onClick={() => setFormPeek(null)}>
                    {tr("Zpět do formuláře")}
                  </button>
                </div>
              )}
              <div className={cn("min-h-0 flex-1 overflow-y-auto p-4", (refPick || (active && formPeek !== null)) && "max-sm:hidden")}>
                {active && <ProfilePanel f={active} doc={doc} onChange={(p) => updateFeature(active.id, p)} onZoom={(o, s) => zoomSpot(vp.current, o.sketch, s)} onFix={(o, s) => fixProfile(active, o, s)} onSurface={() => toSurface(active)} onSketch={openSketch} />}
                {active && <FeatureProps f={active} doc={doc} onChange={(p) => updateFeature(active.id, p)} />}
                {sketch &&
                  sketchSel &&
                  (() => {
                    const e = sketch.entities.find((x) => x.id === sketchSel);
                    return e ? (
                      <>
                        <EntityProps e={e} onChange={(n) => setSketchEntities(sketch.entities.map((x) => (x.id === n.id ? n : x)))} />
                        <button
                          type="button"
                          className="mt-5 w-full rounded border border-[#cfd6de] py-2 text-[12.5px] text-brand hover:bg-brand/5"
                          onClick={() => {
                            setSketchEntities(sketch.entities.filter((x) => x.id !== e.id));
                            setSketchSel(null);
                          }}
                        >
                          {tr("Smazat entitu")}
                        </button>
                      </>
                    ) : null;
                  })()}
              </div>
              {active && (
                <div className={cn("cad-okno-pata", (refPick || formPeek !== null) && "max-sm:hidden")}>
                  <CommandOk onOk={okEdit} missing={!!featureMissingInput(active)} wait={okWait === active.id} />
                  <button type="button" title={tr("Storno (Esc)")} className="cad-okno-storno" onClick={cancelEdit}>
                    {tr("Storno")}
                  </button>
                  <button type="button" className="cad-okno-btn" title={tr("Smazat prvek")} onClick={() => void deleteSelection()}>
                    <CadIcon name="trash" className="h-6 w-6" />
                  </button>
                </div>
              )}
            </CommandWindow>
          )}
        </div>

        {/* Řádek příkazů / stav */}
        <footer className={cn("cad-status flex h-7 shrink-0 max-sm:h-11 items-center gap-3 border-t border-[#c9d1da] bg-[#eef2f6] px-3 text-[11.5px] text-[#3c4856] max-sm:gap-1.5 max-sm:px-2", active && formPeek === null && !refPick && "max-sm:hidden", low && "hidden")} >
          <span className="font-semibold text-brand">»</span>
          <span className="min-w-0 flex-1 truncate">{prompt}</span>
          {!sketch && (
            <FilterStatus pf={pf} isAsm={isAsm} />
          )}
          {selection.length > 0 && <span className="rounded bg-brand/10 px-1.5 text-[11.5px] font-medium text-brand-600">{tr("vybráno")}{" "}{selection.length}</span>}
          {cursor && !sketch && <span data-status-xyz className="hidden text-[11.5px] tabular-nums text-[#5b6776] md:inline">X {fmtNum(cursor[0] / duScale(prefs), prefs.decimals)} {tr("· Y")}{" "}{fmtNum(cursor[1] / duScale(prefs), prefs.decimals)} {tr("· Z")}{" "}{fmtNum(cursor[2] / duScale(prefs), prefs.decimals)}</span>}
          {/* skutečná projekce: softwarový náhled (bez WebGL) kreslí VŽDY pravoúhle – nastavená perspektiva platí jen ve WebGL (vlna 22 kolo 6, bod 21) */}
          <span data-projection={glError || prefs.ortho ? "ortho" : "persp"} className="hidden text-[11.5px] text-[#5b6776] sm:inline"><span data-status-unit>{duUnit(prefs)}</span>{" ·"}{" "}{glError && !prefs.ortho ? tr("pravoúhlá (perspektiva jen ve WebGL)") : prefs.ortho || glError ? tr("pravoúhlá") : tr("perspektiva")}</span>
          <span className="hidden text-[11.5px] text-[#5b6776] xl:inline" data-mouse-hint title={boxHelpText()}>{mouseHint(prefs.mouse, prefs.leftDrag)}</span>
          {!narrow && <VersionBadge />}
        </footer>

        {ctx && <ContextMenu x={ctx.x} y={ctx.y} entries={ctx.entries} close={() => setCtx(null)} />}
        {hud && !active && !sketch && !ctx && !measure && !refPick && !unrollOpen && !mbdOpen && !(narrow && reading) && (
          <HudBar
            x={hud.x}
            y={hud.y}
            entries={entityMenu(hud.item)}
            below={bodyTools.nameOf(hud.item) ? <BodyRow name={bodyTools.nameOf(hud.item)!} items={bodyTools.menuFor(bodyTools.nameOf(hud.item)!)} onClose={() => setHud(null)} /> : null}
            onClose={() => setHud(null)}
            onMore={() => {
              const h = hud;
              setHud(null);
              vpContext(h.x, h.y, h.item);
            }}
          />
        )}

        {/* Hmotnostní vlastnosti (v sestavě součet přes díly s jejich materiály a umístěním, těžiště) */}
        {massOpen && isAsm && <AsmMassDialog name={doc.name} leaves={leaves} onClose={() => setMassOpen(false)} />}
        {massOpen && !isAsm && m && (
          <Modal capture title={tr("Hmotnostní vlastnosti")} icon="mass" onClose={() => setMassOpen(false)}>
            <label className="mb-3 block">
              <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#6b7785]">{tr("Materiál")}</span>
              <select value={classValue(doc)} onChange={(e) => commit(withClass(doc, e.target.value))} className="w-full rounded border border-[#cfd6de] bg-white px-2 py-1.5 text-[13px]">
                <UnknownOption doc={doc} />
                {MATERIALS.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label} ({x.density} {tr("g/cm³)")}
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-2 block">
              <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#6b7785]">{tr("Označení materiálu (razítko)")}</span>
              <input
                type="text"
                defaultValue={doc.materialName ?? ""}
                key={`mn-${doc.materialName ?? ""}`}
                placeholder={mat.label}
                title={tr("Volný text do razítka výkresu, např. ČSN 11 423 nebo 1.0503 – pozná-li se z něj třída (ocel, nerez, hliník…), nastaví i hustotu; jinak hustota zůstává podle třídy výše (⚠)")}
                onBlur={(e) => {
                  // jedno pravidlo s textovým příkazem `materiál …` (material-designation.ts, vlna 22 kolo 6)
                  const next = withDesignation(doc, e.target.value);
                  if (next !== doc && (next.materialName !== doc.materialName || next.material !== doc.material || next.density !== doc.density)) commit(next);
                }}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                className="w-full rounded border border-[#cfd6de] bg-white px-2 py-1.5 text-[12.5px] outline-none focus:border-brand"
              />
              <MaterialNoteLine doc={doc} />
            </label>
            <button type="button" className="mt-1 min-h-8 text-[12px] font-medium text-brand underline underline-offset-2" onClick={() => setMaterialsOpen(true)}>{tr("Vybrat z materiálové knihovny…")}</button>
            <MassFields doc={doc} onChange={commit} />
            <Row k={tr("Hmotnost")} v={m.solids === 0 ? tr("– (žádné objemové těleso)") : partKg === undefined ? tr("neznámá") : `${fmtNum(partKg, 4)} kg`} strong />
            <Row k={tr("Objem")} v={m.solids === 0 ? tr("– (žádné objemové těleso)") : prefs.units === "inch" ? fmtResultText(`${fmtNum(m.volume, 2)} mm³`, prefs) : `${fmtNum(m.volume, 2)} mm³ (${fmtNum(m.volume / 1000, 3)} cm³)`} />
            <Row k={tr("Povrch")} v={prefs.units === "inch" ? fmtResultText(`${fmtNum(m.area, 2)} mm²`, prefs) : `${fmtNum(m.area, 2)} mm² (${fmtNum(m.area / 100, 2)} cm²)`} />
            <Row k={tr("Hustota")} v={densityLabel(doc)} />
            <Row k={tr("Rozměry (X × Y × Z)")} v={fmtResultText(`${fmtNum(m.bbox[1][0] - m.bbox[0][0], 3)} / ${fmtNum(m.bbox[1][1] - m.bbox[0][1], 3)} / ${fmtNum(m.bbox[1][2] - m.bbox[0][2], 3)} mm`, prefs).replace(/ \/ /g, " × ")} />
            <Row k={tr("Min. bod")} v={m.bbox[0].map((v) => fmtNum(v, 3)).join(" ; ")} />
            <Row k={tr("Max. bod")} v={m.bbox[1].map((v) => fmtNum(v, 3)).join(" ; ")} />
            <Row k={tr("Topologie")} v={`${m.faces} ploch · ${m.edges} hran`} />
          </Modal>
        )}

        {bomOpen && (
          <Modal capture title={tr("Kusovník – {0}", doc.name)} icon="bom" width="max-w-4xl" onClose={() => setBomOpen(false)}>
            <div className="mb-3 flex gap-1 rounded bg-[#eef2f6] p-0.5 text-[12px]">
              {[
                [true, tr("Plochý (všechny díly)")],
                [false, tr("Strukturovaný (podsestavy)")],
              ].map(([v, l]) => (
                <button key={String(v)} type="button" onClick={() => setBomFlat(v as boolean)} className={cn("flex-1 rounded py-1", bomFlat === v ? "bg-white font-semibold shadow-sm" : "text-[#5b6776]")}>
                  {l as string}
                </button>
              ))}
            </div>
            <BomTable
              rows={bom}
              assumed={assumedDensityParts(doc)}
              notes={bomNotesOf(doc, bom, (n, w) => engineRef.current?.ws.findPart(n, w) ?? null, (n) => (engineRef.current ? asmOfWs(engineRef.current.ws)(n) : null))}
              onRefresh={() => void (doc.drawings?.length ? recomputeAll() : runAgentRef.current(`sestava obnovit vše`)).then((out) => flash(springRunNote(out)), (e) => flash((e as Error).message))}
              onPartDrawings={() => void runAgentRef.current("výkresy dílů").then((out) => flash(partDrawingsNote(out)), (e) => flash((e as Error).message))}
              onPartDrawingsPlan={() => runAgentRef.current("výkresy dílů plán").then(partDrawingsNote)}
              onCsv={() => download(`${safeName(doc.name)}_kusovnik.csv`, bomCsv(bom), "text/csv;charset=utf-8")}
              onDrawing={() => {
                setBomOpen(false);
                openDrawingTab();
              }}
            />
          </Modal>
        )}
        {dxfImp && sketch && <SketchDxfImportDialog file={dxfImp} sketchName={sketch.name} onClose={() => setDxfImp(null)} onImport={(ents, msg) => { setSketchEntities([...sketch.entities, ...ents]); setDxfImp(null); flash(msg); }} />}
        {moldOpen && (
          <Modal capture title={tr("Rám vstřikovací formy")} icon="moldFrame" onClose={() => setMoldOpen(false)}>
            <MoldWizard
              initial={isAsm ? moldParamsOf(doc) : null}
              onRebuild={
                isAsm && moldParamsOf(doc)
                  ? (p) => {
                      setMoldOpen(false);
                      // stejná záložka, jeden krok historie; komponenty se přestaví z nových parametrů (vlastní úpravy desek se ztratí)
                      const nb = moldBase(p, doc.name);
                      commit({ ...doc, components: nb.components, mates: nb.mates ?? [], material: nb.material, generator: nb.generator, props: { ...doc.props, note: nb.props?.note } });
                      flash(tr("Rám přestavěn na {0}×{1} – krok Zpět vrátí původní.", p.width, p.length));
                    }
                  : undefined
              }
              onCreate={(p) => {
                setMoldOpen(false);
                // nová záložka (jako příkaz „rám formy“); rozpracovaný dokument zůstane – prázdná záložka se použije
                openDocInTab(moldBase(p, tr("Rám formy {0}×{1}", p.width, p.length)));
                flash(tr("Stavím rám formy…"));
                setTimeout(() => vp.current?.setView("iso"), 2500);
              }}
            />
          </Modal>
        )}
        {libraryOpen && (
          <LibraryDialog
            isAssembly={isAsm}
            initialQuery={libraryOpen.query}
            onClose={() => setLibraryOpen(null)}
            asBody={libraryOpen.asBody}
            onInsertPart={(d) => {
              setLibraryOpen(null);
              if (libraryOpen.asBody) return bodyTools.insertDoc(d, "library");
              openDocInTab({ ...d, kind: "part" });
              setTab("create");
              flash(tr("{0} otevřen jako nový díl.", d.name));
              setTimeout(() => vp.current?.setView("iso"), 900);
            }}
            onInsertComponent={(d, group, line) => {
              setLibraryOpen(null);
              if (line) return void runAgentRef.current(line); // válec: těleso a pístnice s vazbami (PN28-01)
              insertPart(d, group || tr("Normálie"));
              flash(tr("{0} vložen do sestavy.", d.name));
            }}
            onOpenSprings={(fam, v) => {
              setLibraryOpen(null);
              void springFromTable({ doc, isAsm, commit, openDocInTab, insertPart, flash }, libraryToSpring(fam, v));
            }}
            onOpenGears={(o) => {
              setLibraryOpen(null);
              void openGears(extActionApi(), o);
            }}
          />
        )}
        {openLoad && <OpenCard load={openLoad} />}
        <TaskStack onCancel={cancelCompute} />
        <AskHost />
        {settingsOpen && <SettingsDialog start={settingsOpen === "billing" ? "billing" : undefined} settings={prefs} onChange={applySettings} onClose={() => setSettingsOpen(false)} backgrounds={BACKGROUNDS} onLangHandoff={langHandoff} />}
        {updateOpen && <UpdateDialog run={(t) => runAgentRef.current(t).then(String)} onClose={closeUpdate} />}
        {shareOpen && <ShareDialog doc={doc} tabs={engineRef.current?.ws} shapes={shapesFor} limitOf={limitOf} view={drawingOpen ? "drawing" : "model"} onClose={() => setShareOpen(false)} onFlash={flash} onQrSheet={(u, pos) => void runAgentRef.current(`výkres qr odkaz "${u}"${pos ? ` ${pos}` : ""}`, { protocol: "short" })} />}
        <JobMenuHost doc={doc} tabs={engineRef.current?.ws} run={(t, signal) => runAgentRef.current(t, { protocol: "json", ...(signal ? { signal } : {}) })} />
        <LivePanel ctl={liveCtl} onFlash={flash} />
        <LiveJoinDialog ctl={liveCtl} onFlash={flash} />
        <LiveCursors ctl={liveCtl} tabId={tabId} screenOf={(p) => vp.current?.screenOfPoint?.(p) ?? null} />
        <LiveMarks ctl={liveCtl} tabId={tabId} />
        <LiveViewSel ctl={liveCtl} tabId={tabId} target={() => vp.current} />
        <LivePings ctl={liveCtl} tabId={tabId} screenOf={(p) => vp.current?.screenOfPoint?.(p) ?? null} />
        {shareAsk && <ShareCodeDialog key={`${shareAsk.value}|${shareAsk.error ?? ""}`} initial={shareAsk.value} error={shareAsk.error} onOpen={openShareInput} onClose={() => setShareAsk(null)} />}
        {agentOpen && <AgentConsole onClose={() => setAgentOpen(false)} run={(t, o) => runAgentRef.current(t, o)} getDocJson={() => JSON.stringify(histRef.current.present, null, 1)} status={agentStatus} />}
        {scriptLink && <ScriptLinkDialog key={"code" in scriptLink ? scriptLink.code : scriptLink.data} link={scriptLink} onClose={() => setScriptLink(null)} deps={{ kernel: cad, onProgress: cad.onProgress, cancelKernel: () => cancelRef.current(), idle: () => buildIdleRef.current(), open: async (d) => void (await engineRef.current!.ws.openInTab(d)), restoreKernel: () => restoreKernelRef.current() }} />}
        {sharePass && (
          <Modal
            title={tr("Sdílený dokument je chráněný heslem")}
            icon="lock"
            tone="file"
            onClose={() => setSharePass(null)}
            width="max-w-md"
            footer={
              <>
                <Btn onClick={() => setSharePass(null)}>{tr("Zrušit")}</Btn>
                <Btn primary disabled={!!sharePass.busy || !sharePass.value} onClick={() => void unlockShared()}>
                  {tr("Otevřít")}
                </Btn>
              </>
            }
          >
            <p className="text-[12.5px] text-[#26303b]">{tr("Zadejte heslo, které vám odesílatel poslal zvlášť (SMS, telefon…).")}</p>
            <input
              type="password"
              autoFocus
              value={sharePass.value}
              onChange={(e) => setSharePass({ ...sharePass, value: e.target.value, error: undefined })}
              onKeyDown={(e) => e.key === "Enter" && void unlockShared()}
              aria-label={tr("Heslo sdíleného dokumentu")}
              className="mt-2 w-full rounded border border-[#cfd6de] px-2 py-1.5 text-[12.5px] outline-none focus:border-brand"
            />
            {sharePass.error && <p className="mt-1 text-[12px] text-brand">{sharePass.error}</p>}
          </Modal>
        )}
        {paletteOpen && (
          <CommandPalette
            commands={buildCommands()}
            initial={paletteQuery}
            onClose={() => {
              setPaletteOpen(false);
              setPaletteQuery("");
            }}
            extra={(q) => {
              if (!/^[a-zá-ž]+\s+\S/i.test(q) && !/^[[{]/.test(q)) return [];
              if (!textReady) return []; // rozbor příkazů se s otevřením palety teprve stahuje (VE28-11)
              const p = parseAgentText(q);
              return p.ops.length && !p.errors.length ? [{ id: "agent-run", label: tr("Provést příkaz: {0}", q), group: "Textové příkazy", icon: "terminal" as CadIconName, hint: tr("textový příkaz (Nápověda → Textové příkazy)"), run: () => void runAgentRef.current(q).then((log) => flash(log.split("\n")[0] ?? tr("Hotovo"))) }] : [];
            }}
          />
        )}
        {startSample && <SampleDialog sample={startSample} onClose={() => setStartSample(null)} />}
        {startOpen && (
          <StartScreen
            actions={[
              { id: "part", label: tr("Nový díl"), desc: tr("Prázdný díl: skica → vysunutí → prvky. Parametrická historie."), short: tr("Skica, vysunutí, prvky"), art: "part", run: () => { setStartOpen(false); newDoc(); } },
              { id: "asm", label: tr("Nová sestava"), desc: tr("Prázdná sestava: komponenty, vazby, podsestavy, kusovník."), short: tr("Díly, vazby, kusovník"), art: "asm", run: () => { setStartOpen(false); newAssembly(false); } },
              { id: "drawing", label: tr("Nový výkres"), desc: tr("Otevřete díl nebo sestavu (.mcad, STEP…) a rovnou vznikne výkres s pohledy a razítkem."), short: tr("Z hotového dílu nebo sestavy"), art: "drawing", run: () => { setStartOpen(false); drawAfterImport.current = true; fileInput.current?.click(); } },
              { id: "draft", label: tr("Nový 2D výkres"), desc: tr("2D CAD jako AutoCAD: hladiny, typy čar, příkazový řádek, uchopení, DXF / DWG – myší i textem."), short: tr("Čáry a kóty, DXF a DWG"), art: "draft", run: () => { setStartOpen(false); newDraft(); } },
              { id: "open", label: tr("Otevřít / importovat"), desc: tr("STEP, IGES, BREP, STL, OBJ, 3MF, glTF, DXF, .mcad"), short: tr("STEP, IGES, STL, DXF, projekt"), art: "open", kbd: "Ctrl+O", run: () => { setStartOpen(false); fileInput.current?.click(); } },
            ]}
            secondary={[
              { id: "gears", label: tr("Kola a ozubení"), desc: tr("Ozubené kolo, hřeben, řetězové kolo, řemenice, soukolí – vyplníte tabulku a máte díl."), art: "gears", run: () => { setStartOpen(false); void openGears(extActionApi()); } },
              { id: "lib", label: tr("Knihovna normálií"), desc: tr("141 rodin: šrouby, ložiska, ozubená kola, řemeny, profily, normálie forem… Stačí napsat „M8x30“."), art: "library", kbd: "Ctrl+L", run: () => { setStartOpen(false); setLibraryOpen({}); } },
              { id: "palette", label: tr("Paleta příkazů"), desc: tr("Napište, co chcete udělat – „díra“, „výkres“, „zaoblit“…"), art: "palette", kbd: "Ctrl+K", run: () => { setStartOpen(false); setPaletteOpen(true); } },
              { id: "agent", label: tr("Textové příkazy (AI)"), desc: tr("Díl zadaný textem nebo JSON – pro AI agenty, automatizaci i rychlé modelování."), art: "agent", kbd: "Ctrl+Shift+K", run: () => { setStartOpen(false); setAgentOpen(true); } },
              { id: "assistants", label: tr("Pro AI asistenty"), desc: tr("Jak MCAD připojit k asistentům Claude, Codex a Gemini: příkazy ke zkopírování (otevře se v nové záložce)."), art: "assist", run: () => window.open(cadAssistantsHref(getLang()), "_blank", "noopener") },
              { id: "live", label: tr("Živá spolupráce"), desc: tr("Připojit se k živé relaci kolegy nebo agenta kódem či odkazem – práci vidíte a upravujete společně."), art: "live", run: () => { setStartOpen(false); liveCtl.askJoin(); } },
              { id: "settings", label: tr("Nastavení"), desc: tr("Myš jako ZW3D/SolidWorks, jednotky, zkratky, výkresy."), art: "settings", run: () => { setStartOpen(false); setSettingsOpen(true); } },
              { id: "docs", label: tr("Dokumentace"), desc: tr("Kompletní návod k obsluze: 24 kapitol, postupy, FAQ (otevře se v nové záložce)."), art: "docs", run: () => window.open(langMeta().docs, "_blank", "noopener") },
              { id: "pdf", label: tr("Příručka PDF"), desc: tr("Celá dokumentace jako PDF k tisku a offline čtení."), art: "pdf", run: () => window.open(CAD_LINKS.pdf, "_blank", "noopener") },
            ]}
            examples={[...START_SAMPLES.map((ex) => ({ id: ex.id, label: ex.label, short: ex.short, art: `ex-${ex.id}` as const, run: () => setStartSample(ex) })), ...EXAMPLES.map((ex) => ({ id: ex.id, label: ex.label, short: ex.short, art: `ex-${ex.id}` as const, run: () => { setStartOpen(false); void loadExample(ex); } }))]}
            onOpenShare={openShareInput}
            onOpenRecent={(r) => {
              void readRecentDoc(r.id).then(async (json) => {
                if (!json) return flash(tr("Soubor už není v paměti prohlížeče – otevřete ho ze souboru .mcad."));
                try {
                  const d = internBlobs(JSON.parse(json) as CadDoc);
                  const lost = await loadDocBlobs(d).catch((bug0) => quiet(bug0, "cad-app.lost.2", [])); // data importů z úložiště (vault-blobs.ts)
                  setStartOpen(false);
                  openDocInTab(d, { docId: r.id });
                  if (lost.length) setNotice({ title: tr("Data importovaných souborů chybí"), body: lostImportsText(lost) });
                } catch (e) {
                  flash(tr("Soubor se nepodařilo načíst."));
                  reportGuiError("open.recent", e);
                }
              });
            }}
            onClose={() => setStartOpen(false)}
            onDisable={() => setPref("startScreen", false)}
          />
        )}
        {notice && (
          <Modal capture title={notice.title} icon="info" onClose={() => setNotice(null)}>
            <div className="whitespace-pre-line text-[13px] leading-relaxed text-[#26303b]">{notice.body}</div>
          </Modal>
        )}

        {isDraftDoc(doc) && !drawingOpen && (
          <>
            <DraftWorkspace key={doc.draft.id} doc={doc} onCommit={commit} onUndo={undo} onRedo={redo} canUndo={hist.past.length > 0} canRedo={hist.future.length > 0} onOpenDoc={(d) => void openDocInTab(d)} onSave={() => void saveProject()} onShare={() => openShare()} onFlash={flash} onSquash={squashTo} models={() => engineRef.current?.ws.listDocs().map((x) => x.doc) ?? []} onPart={(p) => void partFromDraft(p)} />
          </>
        )}
        {drawingOpen && (isAsm || result?.metrics) && (
          <DrawingWorkspace
            doc={doc}
            onShare={() => openShare()}
            onMaterialChange={(v) => {
              // pole Materiál v razítku výkresu: totéž pravidlo jako příkaz `materiál …` (material-designation.ts)
              const next = withDesignation(doc, v);
              if (next !== doc && (next.materialName !== doc.materialName || next.material !== doc.material || next.density !== doc.density)) commit(next);
            }}
            massKg={isAsm ? asmMass(doc, bomAt?.("parts").bom ?? bom).massKg : densityConfirmed(doc) ? partKg : undefined}
            failed={failedNow}
            open={openNow}
            materialLabel={isAsm ? tr("dle kusovníku") : doc.materialName?.trim() || sheetMaterial(mat.label)}
            bom={isAsm ? bom.map(bomItemOf) : undefined}
            drawings={doc.drawings}
            balloons={balloonItems()}
            bomLevel={bomFlat ? "parts" : "subs"}
            bomAt={bomAt}
            docKey={docId.current}
            onDrawingsChange={(d, o) => writeDrawings(d, o)}
            onDrawingsCommit={(d) => commitWith((cur) => ({ ...cur, drawings: d }))}
            onModelEdit={(fn) => commitWith(fn)}
            onExported={(e) => recordOutput((cur) => recordExport(cur, e).doc)}
            onRecomputeAll={() => void recomputeAll().then((t) => flash(t.split("\n").find((l) => l.includes("Zbývá")) ?? tr("Přepočteno")))}
            onRefindMarks={doc.kind !== "assembly" && doc.kind !== "draft" ? () => void runAgentRef.current("funkční dohledat").then((t) => flash(t.split("\n").find((l) => /^\s*(→|✗)/.test(l)) ?? t.split("\n")[0])) : undefined}
            staleCopies={copiesNow}
            partDrawings={asmStaleNow.partDrawings}
            onRunText={(t) => runAgentRef.current(t)}
            bbox={m ? m.bbox : undefined}
            onShowInModel={isAsm ? undefined : showInModel}
            find={drwFind}
            onFound={() => setDrwFind(null)}
            camera3d={() => {
              const c = vp.current?.camera?.() as { p?: Vec3; t?: Vec3 } | null | undefined;
              return c?.p && c.t ? [c.p[0] - c.t[0], c.p[1] - c.t[1], c.p[2] - c.t[2]] : null;
            }}
            onPropsChange={(p, o) => {
              // GUI16-07 (kolo 16): nad aktuálním dokumentem; beze změny žádný krok; v relaci pole razítka bez nového kroku
              const fn = (cur: CadDoc): CadDoc => (Object.entries(p).every(([k, v]) => (cur.props as Record<string, unknown> | undefined)?.[k] === v) ? cur : { ...cur, props: { ...cur.props, ...p } });
              if (o?.record === false) liveWith(fn);
              else commitWith(fn);
            }}
            onTitleTemplates={(t) => commitWith((cur) => ({ ...cur, titleTemplates: t?.length ? t : undefined }))}
            onClose={() => {
              const t = docTabs.find((x) => x.id === tabId);
              if (t?.kind === "drawing") closeTab(t.id);
              else setDrawingOpen(false);
            }}
          />
        )}
      </div>
      </PhoneBarCtx.Provider>
      </AsmPickContext.Provider>
      </RefPickContext.Provider>
    </ParamContext.Provider>
  );
}

/** Řádek nápovědy při úpravě prvku: co se právě vybírá v modelu a jak jinak to lze zadat (seznam, pravidlo, pole formuláře). */
function featurePrompt(f: Feature): string {
  const picked = (n: number, what: "faces" | "edges") =>
    what === "faces" ? tr("{0}: klikáním vyberte plochy v modelu (vybráno {1}) · nebo „Ze seznamu / pravidlem…“ ve formuláři · Enter = OK, Esc = Storno", featureLabel(f), n) : tr("{0}: klikáním vyberte hrany v modelu (vybráno {1}) · nebo „Ze seznamu / pravidlem…“ ve formuláři · Enter = OK, Esc = Storno", featureLabel(f), n);
  if (f.type === "ext") {
    const own = getExtUi(f.ext)?.prompt?.(f);
    if (own) return own;
    const pick = extPickOf(f);
    if (pick) return picked(Array.isArray((f.data ?? {})[pick.key]) ? ((f.data ?? {})[pick.key] as unknown[]).length : 0, pick.kind);
  }
  if (f.type === "pushPull" || f.type === "offsetFace" || f.type === "deleteFace" || f.type === "thicken") return picked(f.faces.length, "faces");
  if (f.type === "mirror") return tr("Zrcadlení: rovinu zvolte ve formuláři – základní rovinu, nebo plochu modelu tlačítkem Vybrat v poli Rovina zrcadlení · Enter = OK, Esc = Storno");
  if (f.type === "pattern") return tr("Pole: počet, rozteč a směr zadejte ve formuláři – směr podél hrany nebo osy válce vyberete tlačítkem Vybrat v poli směru · Enter = OK, Esc = Storno");
  return tr("{0}: upravte parametry · Enter = OK, Esc = Storno", featureLabel(f));
}

/** Nápověda k ovládání: klávesy podle aktuálního nastavení (3D i skica) a zkratky prvků rozšíření, v jazyce rozhraní. */
function helpText(shortcuts: Record<string, string> | null | undefined): string {
  const k = (id: string) => shortcutOf(shortcuts, id) || "—";
  const sketch = Object.keys(DEFAULT_SKETCH_SHORTCUTS)
    .map((id) => `${k(id)} ${tr(SHORTCUT_LABELS[id] ?? id).toLowerCase()}`)
    .join(" · ");
  const ext = visibleExt()
    .filter((d) => d.kbd)
    .map((d) => `${d.kbd} ${d.label.toLowerCase()}`)
    .join(" · ");
  return [
    tr("Myš (lze přepnout na kartě Zobrazení → Ovládání myši):"),
    tr("• ZW3D: pravé tlačítko táhnout = otáčení, prostřední = posun, kolečko = zoom k kurzoru, pravý klik = nabídka"),
    tr("• SolidWorks: prostřední = otáčení, Ctrl+prostřední = posun"),
    tr("• Touchpad: levé = otáčení, pravé = posun"),
    "",
    tr("Klávesy ve 3D (lze změnit v Nastavení → Klávesové zkratky):"),
    tr("{0} izometrie · {1} přední · {2} horní · {3} pravý · {4} zadní · {5} spodní · {6} levý", k("view.iso"), k("view.front"), k("view.top"), k("view.right"), k("view.back"), k("view.bottom"), k("view.left")),
    tr("{0} přizpůsobit · {1} pravoúhlá / perspektiva · {2} měření · {3} řez", k("view.fit"), k("view.ortho"), k("tool.measure"), k("tool.section")),
    tr("{0} vysunutí · {1} díra · {2} zaoblení · {3} sražení (vybrané hrany se použijí rovnou) · {4} nová skica (na vybrané ploše, jinak nabídne roviny)", k("feature.extrude"), k("feature.hole"), k("feature.fillet"), k("feature.chamfer"), k("sketch.new")),
    tr("Enter = OK · Esc = Storno · Delete = smazat prvek · G = posun komponenty v sestavě · R = přepnout posun / otočení u gizma"),
    tr("Ctrl+Z / Ctrl+Y zpět / znovu · Ctrl+S uložit · Ctrl+O otevřít"),
    tr("Alt+Page Up / Page Down předchozí / další karta · Alt+Shift+Page Up / Page Down model / výkres · Alt+Home o úroveň výš"),
    tr("Ctrl+K paleta příkazů · Ctrl+L knihovna normálií · Ctrl+, nastavení · Ctrl+Shift+K textové příkazy · Ctrl+Shift+L popisky entit"),
    ...(ext ? [tr("Prvky rozšíření: {0}", ext)] : []),
    "",
    tr("Skica (lze změnit v Nastavení → Klávesové zkratky, skupina Skica):"),
    sketch,
    tr("Dotyk ve skice: dlouhý stisk = kontextová nabídka, dva prsty = posun a zoom."),
    "",
    tr("Parametry: do pole lze psát výrazy (25/2) nebo vazby na proměnné (=d1*2)."),
  ].join("\n");
}

function statusOf(result: BuildResult | null, id: string) {
  return result?.status.find((s) => s.id === id);
}

// ---------- drobné komponenty ----------

/** true na úzké obrazovce (< 640 px) – přepočítá se při otočení / změně velikosti */
function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return narrow;
}

function QBtn({ icon, title, onClick, disabled }: { icon: CadIconName; title: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick} disabled={disabled} className="cad-icons-dark rounded p-1 text-white/75 hover:bg-white/10 hover:text-white disabled:opacity-30">
      <CadIcon name={icon} className="h-7 w-7" />
    </button>
  );
}

function Chip({ children, warn, dark }: { children: React.ReactNode; warn?: boolean; dark?: boolean }) {
  return <span className={cn("rounded-md border px-2 py-0.5 backdrop-blur", warn ? "border-brand/40 bg-brand/15 text-brand-600" : dark ? "border-white/15 bg-black/30" : "border-[#c9d1da] bg-white/85")}>{children}</span>;
}

/** Zmenší snímek 3D okna (data URL) na náhled 160×120 (JPEG) pro seznam nedávných souborů. */
function thumbnail(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = 160;
      c.height = 120;
      const g = c.getContext("2d");
      if (!g) return reject(new Error("canvas"));
      const sc = Math.max(160 / img.width, 120 / img.height);
      const w = img.width * sc;
      const h = img.height * sc;
      g.fillStyle = "#dfe5eb";
      g.fillRect(0, 0, 160, 120);
      g.drawImage(img, (160 - w) / 2, (120 - h) / 2, w, h);
      resolve(c.toDataURL("image/jpeg", 0.7));
    };
    img.onerror = () => reject(new Error("img"));
    img.src = dataUrl;
  });
}

/**
 * Překryv 3D okna pohybové studie: stopa bodu a osa motoru se šipkou směru a popiskem (vlna 22, bod 10) – stejná data dostane
 * WebGL i softwarový náhled (měřicí překryv), takže osa je vidět i bez WebGL.
 */
function motionOverlay(trace: Vec3[] | null, hl: { lines: [Vec3, Vec3][]; label: { pos: Vec3; text: string } | null } | null) {
  if (!trace && !hl) return null;
  const lines: [Vec3, Vec3][] = [...(trace ? trace.slice(1).map((p, i) => [trace[i], p] as [Vec3, Vec3]) : []), ...(hl?.lines ?? [])];
  const points: Vec3[] = trace ? [trace[trace.length - 1]] : [];
  return { points, lines, labels: hl?.label ? [hl.label] : [] };
}
