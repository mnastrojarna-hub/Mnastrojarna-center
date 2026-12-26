/**
 * Tloušťka čáry ze zadání – JEDNO pravidlo pro vlastnosti entity, hladinu i kótovací styl (DIMLWD / DIMLWE).
 * Vlna 24, kolo 6 (RPL-2D-DIMLWD-NUM): kótovací styl dřív bral libovolné číslo (−2 uložil a export DXF ho tiše zapsal
 * jako 0 = 0,00 mm, 35 jako 2,11 mm); teď platí totéž co jinde: 0–2,11 mm, ByLayer / ByBlock / Default a kódy DXF
 * −1 / −2 / −3 (ByLayer / ByBlock / Default – význam proměnných DIMLWD, DIMLWE, CELWEIGHT), jiné číslo = chyba.
 */
import { tr } from "../i18n";
import { snapLineweight, type DraftLw } from "./model";
import { evalNumber } from "./units";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** kódy tloušťky v DXF (370 / 371 / 372) */
export const LW_CODES: Record<number, Exclude<DraftLw, number>> = { [-1]: "ByLayer", [-2]: "ByBlock", [-3]: "Default" };

/** tloušťka čáry ze zadání (mm, ByLayer, ByBlock, Default, kód DXF −1 / −2 / −3); chyba = výjimka s možnostmi */
export function parseLw(t: string | undefined): DraftLw {
  const f = fold(t ?? "");
  if (["bylayer", "dlehladiny", "vonlayer", "layer"].includes(f)) return "ByLayer";
  if (["byblock", "dlebloku", "vonblock", "block"].includes(f)) return "ByBlock";
  if (["default", "vychozi", "vorgabe", "standard"].includes(f)) return "Default";
  const v = evalNumber((t ?? "").replace(/mm$/i, ""), true);
  if (LW_CODES[v]) return LW_CODES[v];
  if (!Number.isFinite(v) || v < 0 || v > 2.11) throw new Error(tr("tloušťka čáry: 0–2,11 mm, ByLayer, ByBlock nebo Default – ne „{0}“", t ?? ""));
  return snapLineweight(v);
}
