/**
 * Kolo 18 (fronta, NS18-05): pružina z `sestava pružina nová` je NORMÁLIE (tlačná pružina DIN 2095, katalog), ne vyráběný
 * díl. Dřív díl nesl jen třídu „ocel“: kusovník ji vedl jako vyráběnou s radou „materiál 1.2379“, `výkresy dílů` jí zakládal
 * výrobní výkres a list sestavy zůstal PRACOVNÍ (bom.make-incomplete). Teď: druh normálie, norma a rozměr, materiál = drát.
 */
import type { CadDoc } from "../types";
import { materialLabel } from "../springs/materials";
import type { SpringMaterialId } from "../springs/materials";

const f = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");

export function springSupplyProps(s: { d: number; De: number; L0: number; n: number; material?: string }): Pick<CadDoc, "materialName" | "supply" | "props"> {
  const size = `${f(s.d)}×${f(s.De)}×${f(s.L0)} n ${f(s.n)}`;
  const mat = (s.material ?? "SH") as SpringMaterialId;
  return {
    materialName: materialLabel(mat),
    supply: { kind: "standard", standard: "DIN 2095", size, grade: String(mat) },
    props: { number: `DIN 2095 – ${size} – ${mat}` },
  };
}
