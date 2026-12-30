/**
 * VE28-11: náhrada „replicad“ na webu (scripts/rezy-startu.mjs). Knihovna replicad má přes půl megabajtu.
 * Stránka tyhle funkce nikdy nevolá, jen je mají její moduly v importech – knihovnu geometrie si drží až výpočetní vlákno, které
 * jména při svém startu naplní (`fill`, cad.worker.ts). Chybějící jméno hlídá rezy.test.ts.
 */
import type * as M from "replicad";

export let Compound: typeof M.Compound;
export let CompoundSketch: typeof M.CompoundSketch;
export let Curve2D: typeof M.Curve2D;
export let DistanceQuery: typeof M.DistanceQuery;
export let Drawing: typeof M.Drawing;
export let DrawingPen: typeof M.DrawingPen;
export let Edge: typeof M.Edge;
export let Face: typeof M.Face;
export let FaceFinder: typeof M.FaceFinder;
export let Plane: typeof M.Plane;
export let ProjectionCamera: typeof M.ProjectionCamera;
export let Shell: typeof M.Shell;
export let Sketch: typeof M.Sketch;
export let Sketcher: typeof M.Sketcher;
export let Sketches: typeof M.Sketches;
export let Solid: typeof M.Solid;
export let Transformation: typeof M.Transformation;
export let Vector: typeof M.Vector;
export let Vertex: typeof M.Vertex;
export let Wire: typeof M.Wire;
export let _3DShape: typeof M._3DShape;
export let assembleWire: typeof M.assembleWire;
export let basicFaceExtrusion: typeof M.basicFaceExtrusion;
export let cast: typeof M.cast;
export let complexExtrude: typeof M.complexExtrude;
export let deserializeShape: typeof M.deserializeShape;
export let downcast: typeof M.downcast;
export let draw: typeof M.draw;
export let drawCircle: typeof M.drawCircle;
export let drawProjection: typeof M.drawProjection;
export let drawRectangle: typeof M.drawRectangle;
export let drawText: typeof M.drawText;
export let genericSweep: typeof M.genericSweep;
export let getFont: typeof M.getFont;
export let getOC: typeof M.getOC;
export let importSTEP: typeof M.importSTEP;
export let isShape3D: typeof M.isShape3D;
export let iterTopo: typeof M.iterTopo;
export let loadFont: typeof M.loadFont;
export let loft: typeof M.loft;
export let makeAx1: typeof M.makeAx1;
export let makeBSplineApproximation: typeof M.makeBSplineApproximation;
export let makeBaseBox: typeof M.makeBaseBox;
export let makeBox: typeof M.makeBox;
export let makeCircle: typeof M.makeCircle;
export let makeCompound: typeof M.makeCompound;
export let makeCylinder: typeof M.makeCylinder;
export let makeFace: typeof M.makeFace;
export let makeHelix: typeof M.makeHelix;
export let makeLine: typeof M.makeLine;
export let makeNewFaceWithinFace: typeof M.makeNewFaceWithinFace;
export let makeNonPlanarFace: typeof M.makeNonPlanarFace;
export let makeOffset: typeof M.makeOffset;
export let makePlane: typeof M.makePlane;
export let makePolygon: typeof M.makePolygon;
export let makeProjectedEdges: typeof M.makeProjectedEdges;
export let makeSolid: typeof M.makeSolid;
export let makeSphere: typeof M.makeSphere;
export let makeThreePointArc: typeof M.makeThreePointArc;
export let makeVertex: typeof M.makeVertex;
export let measureArea: typeof M.measureArea;
export let measureDistanceBetween: typeof M.measureDistanceBetween;
export let measureLength: typeof M.measureLength;
export let measureShapeVolumeProperties: typeof M.measureShapeVolumeProperties;
export let measureVolume: typeof M.measureVolume;
export let revolution: typeof M.revolution;
export let setOC: typeof M.setOC;
/** v typech replicadu nejsou, za běhu ano (fastbox.ts) */
export let Shape: unknown;
export let BoundingBox: unknown;

export function fill(m: typeof M): void {
  ({ Shape, BoundingBox } = m as unknown as Record<string, unknown>);
  ({ Compound, CompoundSketch, Curve2D, DistanceQuery, Drawing, DrawingPen, Edge, Face, FaceFinder, Plane, ProjectionCamera, Shell, Sketch, Sketcher, Sketches, Solid, Transformation, Vector, Vertex, Wire, _3DShape, assembleWire, basicFaceExtrusion, cast, complexExtrude, deserializeShape, downcast, draw, drawCircle, drawProjection, drawRectangle, drawText, genericSweep, getFont, getOC, importSTEP, isShape3D, iterTopo, loadFont, loft, makeAx1, makeBSplineApproximation, makeBaseBox, makeBox, makeCircle, makeCompound, makeCylinder, makeFace, makeHelix, makeLine, makeNewFaceWithinFace, makeNonPlanarFace, makeOffset, makePlane, makePolygon, makeProjectedEdges, makeSolid, makeSphere, makeThreePointArc, makeVertex, measureArea, measureDistanceBetween, measureLength, measureShapeVolumeProperties, measureVolume, revolution, setOC } = m);
}
