/**
 * VE28-11: práce jádra, kterou první jednoduchý díl nepotřebuje – výkresy, sestavy, kontroly, měření, vývoz, prvky rozšíření.
 * Vlákno si ji stáhne s prvním požadavkem, který ji chce, nebo v klidu po startu; dřív kvůli ní čekal na síti i první kvádr.
 */
import "../ext/index";
import "../feat/index";
export { clearInterferenceCache, interference } from "../asm-clash";
export { asmEnvelope, asmOpBegin, assemblyStepNames, cachedBody, clearPartCache, dropPart, dropPartData, ensureBody, exactForMain, findCylFace, knowSource, mateEdgeInfo, mateFaceInfo, mateFaceMesh, mateVertexInfo, paintStepOf, partEntry, partExact, shapeOfDoc, sourceDoc } from "../asm-kernel";
export { clashDetail, clearClashDetailCache } from "../clash-detail";
export { clashAdvice } from "../w28vazba/kolize-op";
export { clearance, clearClearanceCache } from "../clearance-kernel";
export { clearCompareCache, compareTransferables, compareWithReference } from "../compare";
export { featureNames, withoutFaces } from "../dim-brep";
export { makeDrawing, warmViews } from "../drawing";
export { featureAnchors, withAnchors } from "../drawing-anchors";
export { makeSmartDrawing } from "../drawing-dims";
export { partGeom } from "../drawing-dims-geom";
export { drawingDoc, springOnlyBodies } from "../drawing-doc";
export { markFreeArcs } from "../drawing-free-arcs";
export { drawingMeta } from "../drawing-meta";
export { clearDrawingModels, drawingBody, drawingModelShapes, realPartGeom } from "../drawing-models";
export { hasWelds, weldBodyNames, weldMarksOf } from "../drawing-welds";
export { asmPartJob, exportStats, stepStats } from "../export-verify";
export { kernelLayout } from "../ext/sheetmetal-flat-kernel";
export { exportShape, nameStepProducts, stepStageText } from "../formats/export";
export { splitStepAssembly } from "../formats/step-assembly";
export { measureQuery } from "../measure";
export { clearProcessCache, processOp } from "../process-kernel";
export { surfQuery } from "../surf-query";
export { markCurveArcs } from "../w25replay/curve-arcs";
export { withExactProgress } from "../w26pohyb/exact-progress";
export { dfmOfDoc } from "../w26vyroba/dfm-kernel";
export { unrollOfDoc } from "../w27rozvin/face-kernel";
export { tapeBody, taped, tapeRecording } from "../w27ukazky/tape";
export { onDrawStep } from "../w27velky/progress";
export { curveFaces } from "../w27vykres/curve-faces";
export { setCurve } from "../w27vykres/curve-seams";
export { withSlantDims } from "../w27vykres/slant-dims";
export { assemblyGLB } from "../w28motor/glb-asm";
export { textFaces } from "../w28motor/text-faces";
export { modelEdges } from "../w28nacrt/edge2d";
export { strengthOfDoc } from "../w28pevnost/job";
export { heatOfDoc } from "../w28teplo/job";
export { letGo } from "../w28pamet/let-go";
export { hasTubes, tubeFaces } from "../w28trubky/tube-faces";
export { prepareStruts } from "../w28vykresy2/strut-bodies";
export { validityOfDoc } from "../validity-kernel";
