/** Typy projektu bez závislosti na zbytku CADu – používá je i lehký rozbor příkazu (cmd.ts). */
import type { CadDoc } from "../types";

export type ItemType = "assembly" | "part" | "drawing" | "draft";
export type ProjectItem = {
  /** klíč výběru; stejný díl ve více větvích má tentýž */
  key: string;
  /** místo ve stromu, jedinečné */
  path: string;
  parent: string | null;
  depth: number;
  name: string;
  type: ItemType;
  number?: string;
  /** kusů v nadřazené sestavě */
  count: number;
  /** poslední známá změna (vydání nebo přepočet výkresu, export modelu); chybí = dokument ji nenese */
  changed?: number;
  /** listů výkresu */
  sheets?: number;
  /** výkres je starší než model */
  stale?: boolean;
  /** normálie nebo nakupovaný díl */
  bought?: boolean;
  /** dokument položky – až když je potřeba (převod souboru na díl) */
  doc: () => CadDoc;
};

export type ProjectFormats = {
  model: ("step" | "stl" | "mncad")[];
  drawing: ("pdf" | "dxf" | "dwg")[];
  draft: ("dxf" | "dwg" | "mncad")[];
  /** kusovník každé vybrané sestavy */
  bom: boolean;
};
export const DEFAULT_FORMATS: ProjectFormats = { model: ["step"], drawing: ["pdf"], draft: ["dxf"], bom: true };

/** položka a celá větev pod ní */
export const branchKeys = (items: readonly ProjectItem[], path: string): string[] => items.filter((x) => x.path === path || x.path.startsWith(`${path}/`)).map((x) => x.key);
