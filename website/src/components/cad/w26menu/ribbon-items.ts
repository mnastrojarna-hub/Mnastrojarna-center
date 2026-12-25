/**
 * Vlna 26, AU26-06: tlačítka zakázky, předání, kontrol, předlohy, seznamů děr a děr na kružnici v pásu karet. Rozmístění
 * podle postupu konstruktéra (CAD-W26-MENU.md): zadání a předání u souboru (Data), kontroly a seznamy u analýzy
 * (Nástroje), zdroje kót a předloha u výkresu, díry na kružnici hned vedle díry (Tvorba). cad-app volá jen `withJobMenus`.
 */
import { tr } from "@/cad/i18n";
import { UI } from "@/cad/w26menu/gui-advice-job";
import type { RGroup, RItem, RMenuEntry } from "../ribbon";
import { setBoltOpen, toggleJobPanel, type JobTab } from "./store";

type Ctx = { isAsm: boolean; isDraft: boolean; hasBody: boolean; hasDrawing: boolean; tab: JobTab | null };

const item = (tab: JobTab, o: Omit<RItem, "id" | "onClick" | "active">, c: Ctx): RItem => ({ id: `job.${tab}`, ...o, active: c.tab === tab, onClick: () => toggleJobPanel(tab) });

/** doplní skupiny pásu dané karty */
export function withJobMenus(card: string, groups: RGroup[], c: Ctx): RGroup[] {
  const body = { disabled: !c.hasBody, why: tr("Nejdřív vytvořte nebo vložte těleso – model je zatím prázdný.") };
  if (card === "data")
    return [
      {
        label: tr("Zakázka"),
        items: [
          item("job", { label: UI.job(), icon: "table", tone: "file", hint: tr("začít, zadání, stav, deník") }, c),
          item("handover", { label: UI.handover(), icon: "check", tone: "file", hint: tr("předat, předávací zpráva, blokovat") }, c),
        ],
      },
      ...groups,
    ];
  if (card === "tools") {
    const mine: RGroup = {
      label: tr("Ověření"),
      items: [
        item("checks", { label: UI.checks(), icon: "check", tone: "tool", hint: tr("přesná kontrola, STEP, sestava, výkres, odkaz, původ") }, c),
        item("lists", { label: UI.lists(), icon: "measure", tone: "tool", ...body, hint: tr("všechny díry, válce a pomocné prvky s rozměry") }, c),
      ],
    };
    return [...groups.slice(0, 1), mine, ...groups.slice(1)];
  }
  if (card === "drawing")
    return [
      ...groups,
      {
        label: tr("Kóty a předloha"),
        items: [
          item("dims", { label: UI.sources(), icon: "dimension", tone: "ref", disabled: !c.hasDrawing, why: tr("Dokument zatím nemá výkres – vytvořte ho tlačítkem Nový výkres."), hint: tr("odkud každá kóta je a co potvrdí zákazník") }, c),
          item("template", { label: UI.template(), icon: "copy", tone: "file", hint: tr("překreslit nebo vymodelovat podle výkresu zákazníka") }, c),
        ],
      },
    ];
  if (card === "create")
    return groups.map((g) => {
      const i = g.items.findIndex((x) => x.id === "hole");
      if (i < 0) return g;
      const circle: RItem = { id: "holeCircle", label: UI.holeCircle(), icon: "patternCircular", tone: "cut", ...body, hint: tr("celá roztečná kružnice jedním zadáním"), onClick: () => setBoltOpen(true) };
      return { ...g, items: [...g.items.slice(0, i + 1), circle, ...g.items.slice(i + 1)] };
    });
  return groups;
}

/** položky nabídky Soubor */
export const jobFileMenu = (): RMenuEntry[] => [
  { divider: true, label: tr("Zakázka") },
  { id: "job.job", label: tr("Zakázka a zadání…"), icon: "table", tone: "file", onClick: () => toggleJobPanel("job") },
  { id: "job.handover", label: tr("Předání výsledku…"), icon: "check", tone: "file", onClick: () => toggleJobPanel("handover") },
];
