/**
 * Karta „Výkres“ (DD27-07): nejčastější práce s výkresem z dílny pohromadě, velkými ikonami. Nová tlačítka má rozšíření `homeUi`,
 * ostatní se berou z hotových karet podle id (`composeHome`) – žádná funkce není dvakrát.
 */
import { tr } from "@/cad/i18n";
import type { CadIconName } from "../../cad-icons";
import type { RGroup, RItem } from "../../ribbon";
import type { DraftRibbonTab, DraftUiApi, DraftUiExt } from "../ui-ext";

const LABEL = {
  view: () => tr("Zobrazit"),
  meas: () => tr("Změřit"),
  dim: () => tr("Kóty"),
  draw: () => tr("Kreslit"),
  edit: () => tr("Upravit"),
  scale: () => tr("Měřítko"),
  layers: () => tr("Vrstvy"),
  out: () => tr("Výstup"),
};
/** skladba karty: [skupina, velká tlačítka, vedlejší]; id nová i z ostatních karet */
export const HOME: [keyof typeof LABEL, string[], string[]][] = [
  ["view", ["zoomFit"], ["zoomWin", "pan", "zoomPrev", "views2d", "bgToggle"]],
  ["meas", ["meas"], ["measAngle", "measArea", "mass2d"]],
  ["dim", ["an-dim", "qdim"], ["an-dimdiameter", "an-dimangular", "an-dimradius", "an-dimcontinue", "dimTol"]],
  ["draw", ["line", "circle", "hole2d"], ["rect", "text", "slot2d", "table2d"]],
  ["edit", ["erase"], ["move", "trim", "copy2d", "paste2d"]],
  ["scale", ["scaleFix"], []],
  ["layers", ["lm"], ["layIso", "layUniso"]],
  ["out", ["use3d", "pdf2d", "convert2d"], []],
];

const it = (id: string, label: string, icon: CadIconName, onClick: () => void, hint?: string, active = false): RItem => ({ id, label, icon, onClick, active, ...(hint ? { hint } : {}) });

export const homeUi: DraftUiExt = {
  id: "home",
  ribbon: (api: DraftUiApi) => ({
    home: [
      {
        label: "",
        items: [
          it("zoomFit", tr("Celý výkres"), "fit2d", () => api.zoomExtents()),
          it("zoomWin", tr("Lupa oknem"), "zoomWin", () => api.setNav?.("zoom"), undefined, api.nav === "zoom"),
          it("pan", tr("Posun pohledu"), "pan", () => api.setNav?.(api.nav === "pan" ? null : "pan"), undefined, api.nav === "pan"),
          it("meas", tr("Změřit"), "meas2d", () => api.command("MEASUREGEOM"), tr("čára, kružnice nebo dva body")),
          it("measAngle", tr("Úhel"), "measAngle", () => api.command("MEASUREGEOM", ["_angle"])),
          it("measArea", tr("Plocha"), "measArea", () => api.command("MEASUREGEOM", ["_area"])),
          it("scaleFix", tr("Opravit měřítko"), "scaleFix", () => api.openWin?.("scale"), tr("podle míry, kterou znáte")),
          it("use3d", tr("Skica do 3D"), "draft3d", () => api.openWin?.("sketch"), tr("obrys rovnou vysunout nebo rotovat")),
          it("pdf2d", "PDF", "pdf2d", () => api.openWin?.("pdf"), tr("náhled, papír, měřítko")),
          it("convert2d", tr("Převést DWG / DXF"), "convert2d", () => api.openWin?.("convert"), tr("i víc souborů najednou")),
        ],
      },
    ],
  }),
};

/** jeden klik = rovnou příkaz: varianty (2 body, tečna…) zůstávají na kartách Kreslení a Poznámky */
const plain = (i: RItem): RItem => (i.menu && i.onClick ? { ...i, menu: undefined } : i);

/** složí kartu z nových tlačítek a z hotových karet; chybějící id = chyba skladby (hlídá test) */
export function composeHome(groups: Record<DraftRibbonTab, RGroup[]>): RGroup[] {
  const all = new Map<string, RItem>();
  for (const gs of Object.values(groups)) for (const g of gs) for (const i of g.items) if (!all.has(i.id)) all.set(i.id, plain(i));
  return HOME.map(([k, big, small]) => ({ label: LABEL[k](), big: big.length, items: [...big, ...small].map((id) => all.get(id)).filter((x): x is RItem => !!x) })).filter((g) => g.items.length);
}
