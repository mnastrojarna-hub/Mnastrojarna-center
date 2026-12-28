/**
 * Vlna 24, kolo 8 (xb, RES7-XV-PRUZINA): přesné hrany broušených konců tlačné pružiny už při stavbě.
 *
 * Proč: broušený konec = tažení drátu (B-spline plocha) oříznuté rovinou z = 0 / z = L booleovskou operací. Průsečnice
 * roviny s tažením je aproximace: 3D křivka leží od plochy drátu až 3,4e-7 mm a p-křivka na ploše drátu se od 3D křivky
 * odchyluje 1e-7…7e-7 mm; tolerance hrany 5e-6 mm to v modelu kryje (model je přesně platný). Soubor STEP ale tolerance
 * hran nenese – čtečka je odhadne z 23 bodů na hranu a mezi nimi leží větší odchylka, takže 1–2 plochy drátu po zpětném
 * načtení přesnou kontrolou neprojdou (d 2 De 20 L0 50 n 8 → 2/9, d 2 De 16 L0 38 n 6 → 1/9).
 *
 * Oprava v modelu (stejný postup jako záplata setbacku, feat/fillet-shapes exactOrRetol):
 *  1. hranám na rovinných plochách (dosedací plochy, čela drátu) se uloží p-křivka na rovině – booleovská operace ji
 *     neukládá (dopočítá se za běhu), a zpřesnění průsečnice pak nemá co vyměnit;
 *  2. `refinePcurves` nejprve projde hrany s vyšší tolerancí a podle potřeby ověří všechny hrany. Průsečnicím dá novou 3D křivku z přesných bodů
 *     průsečnice a obě p-křivky, ostatním hranám p-křivku z průmětu 3D křivky;
 *  3. hustá kontrola (1 000 bodů na hranu a plochu) – největší odchylka 3D křivky od plochy přes p-křivku musí být pod
 *     mezí, kterou čtečka STEP spolehlivě pokryje (8e-8 mm; čtečka dá nejméně 1e-7). Výsledek se vrací s touto odchylkou,
 *     aby stavba mohla zkusit přesnější tažení.
 * Tvar ploch, topologie a pořadí ploch a hran se nemění (objem v rámci šumu výpočtu jádra).
 */
import * as r from "replicad";
import { exactCheck } from "../check";
import { refinePcurves } from "../formats/step-pcurves";
import type { Shape } from "./registry";
import { noteBug } from "../w28hlaseni/quiet";

/** odchylka, kterou čtečka STEP (nejméně 1e-7 mm z 23 bodů) pokryje i mezi body */
export const SPRING_EDGE_DEV = 8e-8;

/** p-křivky hran na rovinných plochách uložit do hran (BRepLib::BuildPCurveForEdgeOnPlane) – počet hran */
export function storePlanePcurves(shape: r.AnyShape): number {
  const o = r.getOC() as any;
  let n = 0;
  for (const f of (shape as unknown as { faces: { geomType: string; wrapped: unknown }[] }).faces) {
    if (f.geomType !== "PLANE") continue;
    const face = o.TopoDS.Face(f.wrapped);
    const ex = new o.TopExp_Explorer();
    try {
      ex.Init(face, o.TopAbs_ShapeEnum.TopAbs_EDGE, o.TopAbs_ShapeEnum.TopAbs_SHAPE);
      for (; ex.More(); ex.Next()) {
        const e = o.TopoDS.Edge(ex.Current());
        if (o.BRep_Tool.Degenerated(e)) continue;
        o.BRepLib.BuildPCurveForEdgeOnPlane(e, face);
        n++;
      }
    } finally {
      ex.delete();
    }
  }
  return n;
}

/**
 * Největší odchylka 3D křivky hrany od plochy přes p-křivku (všechny hrany všech ploch, `samples` + 1 bodů na hranu) –
 * hustě, ne jen v 23 bodech jako čtečka STEP. Nevyhodnotitelná hrana = Infinity.
 */
export function maxEdgeDeviation(shape: r.AnyShape, samples = 1000): number {
  const o = r.getOC() as any;
  let worst = 0;
  const P = new o.gp_Pnt(0, 0, 0);
  const S = new o.gp_Pnt(0, 0, 0);
  const P2 = new o.gp_Pnt2d(0, 0);
  try {
    for (const f of (shape as unknown as { faces: { wrapped: unknown }[] }).faces) {
      const face = o.TopoDS.Face(f.wrapped);
      const sa = new o.BRepAdaptor_Surface(face, false);
      const ex = new o.TopExp_Explorer();
      try {
        ex.Init(face, o.TopAbs_ShapeEnum.TopAbs_EDGE, o.TopAbs_ShapeEnum.TopAbs_SHAPE);
        for (; ex.More(); ex.Next()) {
          const e = o.TopoDS.Edge(ex.Current());
          if (o.BRep_Tool.Degenerated(e)) continue;
          let c3: any = null;
          let c2: any = null;
          try {
            c3 = new o.BRepAdaptor_Curve(e);
            c2 = new o.BRepAdaptor_Curve2d(e, face);
            const a = c3.FirstParameter() as number;
            const b = c3.LastParameter() as number;
            for (let k = 0; k <= samples; k++) {
              const t = a + ((b - a) * k) / samples;
              c3.D0(t, P);
              c2.D0(t, P2);
              sa.D0(P2.X(), P2.Y(), S);
              const d = Math.hypot(P.X() - S.X(), P.Y() - S.Y(), P.Z() - S.Z());
              if (d > worst) worst = d;
            }
          } catch {
            worst = Infinity;
          } finally {
            c3?.delete();
            c2?.delete();
          }
        }
      } finally {
        ex.delete();
        sa.delete();
      }
    }
  } finally {
    P.delete();
    S.delete();
    P2.delete();
  }
  return worst;
}

/**
 * Přesné hrany tělesa pružiny (viz hlavička): vrací tvar se zpřesněnými hranami (nebo původní, když zpřesnění nic
 * nezměnilo / neprošlo přesnou kontrolou modelu) a největší hustě změřenou odchylku hran.
 */
export function exactSpringEdges(solid: Shape): { shape: Shape; dev: number } {
  try {
    storePlanePcurves(solid);
    const usual = refinePcurves(solid);
    if (usual) {
      if (exactCheck(usual.shape).valid) {
        const dev = maxEdgeDeviation(usual.shape);
        if (dev <= SPRING_EDGE_DEV) return { shape: usual.shape as Shape, dev };
      }
      usual.shape.delete();
    }
    const ref = refinePcurves(solid, undefined, { tolSkip: 0 });
    if (ref) {
      if (exactCheck(ref.shape).valid) return { shape: ref.shape as Shape, dev: maxEdgeDeviation(ref.shape) };
      ref.shape.delete();
    }
  } catch (bug0) {
    noteBug(bug0, "springs-exact.exactSpringEdges");
    /* zpřesnění se nepovedlo – původní tvar s jeho odchylkou */
  }
  return { shape: solid, dev: maxEdgeDeviation(solid) };
}
