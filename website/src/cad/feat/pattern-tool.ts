/**
 * MAT-O1 (vlna 25, kolo 2): pole z pole. Pole samo nástrojové těleso nemělo, takže `pole 3 rozteč 6` + `pole kruhové 4`
 * skončilo ✗ „Prvek „Pole 1“ nelze opakovat…“ a model zůstal na 3 kusech.
 *
 * Teď pole po stavbě zaregistruje svůj nástroj: složené těleso (compound) ze zdrojových nástrojů a všech jejich kopií,
 * se stejnou operací (přidat / odebrat). Další pole nebo zrcadlení vybraných prvků ho opakuje jako každý jiný nástroj.
 *  * Jen když mají všechny zdroje stejnou operaci (add/new nebo cut); průnik a smíšené operace se neregistrují (zůstane
 *    srozumitelná chyba).
 *  * Mez velikosti: nástroj se uloží jen do `PATTERN_TOOL_MAX_FACES` ploch (kopie × plochy zdrojů). Velká pole (oběžná kola
 *    se složitými lopatkami) tak nezdraží kontrolní body stavby (build.ts klonuje nástroje do kontrolních bodů); nad mezí
 *    zůstane dnešní chyba s důvodem.
 */
import * as r from "replicad";
import { countSub } from "../check";
import type { BoolMode } from "../types";
import type { FeatCtx } from "./registry";

type Shape = r.Shape3D;
type Tool = { tool: Shape; mode: BoolMode; verified?: boolean; joinMethod?: number };

/** nejvýš ploch složeného nástroje pole (všechny kopie dohromady) */
export const PATTERN_TOOL_MAX_FACES = 20_000;

/** zaregistruje nástroj pole `id` do `ctx.tools`; vrací true, když se nástroj uložil */
export function registerPatternTool(id: string, ctx: Pick<FeatCtx, "tools">, sources: readonly Tool[], copies: readonly ((s: Shape) => Shape)[]): boolean {
  if (!sources.length || !copies.length) return false;
  const norm = (m: BoolMode) => (m === "new" ? "add" : m);
  const mode = norm(sources[0].mode);
  if (mode === "intersect" || sources.some((t) => norm(t.mode) !== mode)) return false;
  const faces = sources.reduce((a, t) => a + countSub(t.tool, "FACE"), 0) * (copies.length + 1);
  if (faces > PATTERN_TOOL_MAX_FACES) return false;
  const parts: Shape[] = [];
  for (const t of sources) {
    parts.push(t.tool.clone() as Shape);
    for (const xf of copies) parts.push(xf(t.tool.clone() as Shape));
  }
  ctx.tools.set(id, { tool: r.makeCompound(parts) as unknown as Shape, mode });
  return true;
}
