/**
 * Vlna 28 (MT28-17): „těleso platné“ smí říct až přesná kontrola. Rychlá kontrola po prvku měří odchylku hrany od plochy jen v několika
 * bodech a pustila sedlo s dutinou a rám s dírou skrz konce trubek; vada se ukázala až při exportu STEP.
 *
 *  - konečné těleso do `EXACT_AUTO_FACES` ploch projde po každé stavbě přesnou kontrolou (jednou – po prvcích zůstává rychlá),
 *  - neprojde-li, najde se půlením uložených kroků prvek, po kterém vada vznikla (`blameExact`),
 *  - větší těleso a výpočet nad `BUDGET_MS` zůstanou „zběžně platné“.
 */
import * as r from "replicad";
import { countSub, type ExactCheck } from "../check";
import { tr } from "../i18n";
import { EXACT_AUTO_FACES } from "../validity";
import { exactSound } from "../w28audit/heal";
import { noteBug } from "../w28hlaseni/quiet";

type Shape = r.Shape3D;
type Oc = {
  BRepCheck_Analyzer: new (s: unknown, geom: boolean, parallel?: boolean, exact?: boolean) => { IsValid(): boolean; delete(): void };
  TopExp_Explorer: new () => { Init(s: unknown, find: unknown, avoid: unknown): void; More(): boolean; Next(): void; Current(): { delete?: () => void }; delete(): void };
  TopAbs_ShapeEnum: Record<string, unknown>;
};
type Handle = { IsSame(s: unknown): boolean };

/** nejdelší doba kontroly po stavbě [ms]; pár těžkých spline ploch nesmí zdržet každou úpravu modelu */
const BUDGET_MS = 4000;

/** poslední zkontrolované těleso: přísný režim ho staví po prvku a znovu na konci */
let last: { oc: unknown; shape: Shape; res: ExactCheck | null } | null = null;

/**
 * Přesná kontrola tělesa, které už prošlo rychlou: stačí vazba hrana × plocha po jednotlivých plochách (w26pohyb/exact-progress.ts).
 * null = nad mezí ploch nebo času, platí jen rychlá kontrola.
 */
export async function finalExact(body: Shape, o: { budget?: number } = {}): Promise<ExactCheck | null> {
  const faces = countSub(body, "FACE");
  if (!faces || faces > EXACT_AUTO_FACES || !countSub(body, "SOLID")) return null;
  // těleso z předchozího jádra (po obnově jádra) nejde porovnat ani uvolnit – jen se zapomene
  const oc = r.getOC();
  if (last && last.oc !== oc) last = null;
  if (last && (last.shape.wrapped as unknown as Handle).IsSame(body.wrapped)) return last.res;
  const res = await byFaces(body, faces, o.budget ?? BUDGET_MS);
  try {
    last?.shape.delete();
  } catch (bug0) {
    noteBug(bug0, "final-exact.last");
  }
  last = { oc, shape: body.clone() as Shape, res };
  return res;
}

/** zapomene držené těleso (vyprázdnění mezipaměti stavby, nové jádro) */
export function forgetFinal(): void {
  try {
    if (last && last.oc === r.getOC()) last.shape.delete(); // těleso předchozího jádra zaniklo s ním
  } catch (bug0) {
    noteBug(bug0, "final-exact.forgetFinal");
  }
  last = null;
}

async function byFaces(body: Shape, faces: number, budget: number): Promise<ExactCheck | null> {
  const oc = r.getOC() as unknown as Oc;
  const E = oc.TopAbs_ShapeEnum;
  const t0 = Date.now();
  const ex = new oc.TopExp_Explorer();
  try {
    for (ex.Init(body.wrapped, E.TopAbs_FACE, E.TopAbs_SHAPE); ex.More(); ex.Next()) {
      const face = ex.Current();
      const a = new oc.BRepCheck_Analyzer(face, true, false, true);
      const ok = a.IsValid();
      a.delete();
      face.delete?.();
      if (!ok) return await exactSound(body); // verdikt a čísla vadných ploch dá kontrola celku
      if (Date.now() - t0 > budget) return null;
    }
    return { valid: true, faces, badFaces: 0, ms: Date.now() - t0 };
  } catch (bug0) {
    noteBug(bug0, "final-exact.byFaces");
    return null;
  } finally {
    ex.delete();
  }
}

/** dodatek k varování prvku: vadu viděla jen přesná kontrola */
export const exactOnlyText = (c: ExactCheck): string =>
  tr("Našla ji přesná kontrola: vadných ploch {0} z {1}{2}. Rychlá kontrola těleso pustila.", c.badFaces, c.faces, c.badFaceIds?.length ? ` (${c.badFaceIds.slice(0, 6).map((i) => `F${i}`).join(", ")}${c.badFaceIds.length > 6 ? "…" : ""})` : "");
