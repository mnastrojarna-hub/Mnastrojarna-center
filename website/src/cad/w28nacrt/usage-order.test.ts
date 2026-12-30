/** NA28-05: lišty od nejpoužívanějšího příkazu vlevo – nic se neztratí a žádné tlačítko nestojí mimo tabulku. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "@/cad/draft/index";
import { draftCoreRibbon } from "@/components/cad/draft/draft-ribbon";
import type { DraftRibbonTab, DraftUiApi } from "@/components/cad/draft/ui-ext";
import { UI_EXTS } from "@/components/cad/draft/ui-exts";
import { composeHome } from "@/components/cad/draft/w27vykres2d/home-ribbon";
import type { RGroup, RItem } from "@/components/cad/ribbon";
import { sketchRibbon } from "@/components/cad/sketcher";
import { emptyDraftDoc, newDraftModel } from "../draft/doc";
import { sessionFor } from "../draft/session";
import { visibleExt } from "../ext/index";
import { FAMILIES, collapseGroups } from "../w26gui/variants";
import { USAGE, orderByUsage, usageName } from "./usage-order";

const noop = () => undefined;
const it0 = (id: string, o: Partial<RItem> = {}): RItem => ({ id, label: id, icon: "cube", ...o });
const draft = () => {
  const model = newDraftModel({ units: "mm" });
  const api = { doc: { ...emptyDraftDoc("T"), draft: model }, model, session: sessionFor(model), command: noop, run: async () => [], commit: noop, space: "model" } as unknown as DraftUiApi;
  const g = draftCoreRibbon({ model, panel: null, activeCmd: null, command: noop, selectAll: noop, selectNone: noop, setPanel: noop, commit: noop, layerOfSel: noop, currentFromSel: noop, save: noop, share: noop });
  for (const x of UI_EXTS) for (const [t, l] of Object.entries(x.ribbon?.(api) ?? {}) as [DraftRibbonTab, RGroup[]][]) g[t].push(...l);
  g.home = composeHome(g);
  return g;
};
const full = (): Record<string, RGroup[]> => ({
  sketch: sketchRibbon({ tool: "select", setTool: noop, snapGrid: false, setSnapGrid: noop, onExportDxf: noop, onImportDxf: noop, snaps: {} as never, setSnap: noop }),
  ...Object.fromEntries(Object.entries(draft()).map(([t, g]) => [`draft:${t}`, g])),
  ...Object.fromEntries(["surface", "sheet", "weld"].map((t) => [t, [{ label: t, items: visibleExt().filter((d) => d.tab === t).map((d) => it0(d.ext)) }]])),
});

describe("pořadí příkazů v liště", () => {
  it("skupiny i příkazy stojí podle tabulky, velká před malými, neznámé až na konci, stejné skupiny jsou jedna", () => {
    const g: RGroup[] = [
      { label: "Kreslení", big: 1, items: [it0("nove"), it0("circle"), it0("line")] },
      { label: "Úpravy", items: [it0("move"), it0("trim")] },
      { label: "Cizí", items: [it0("x")] },
      { label: "Kóty", items: [it0("dimension")] },
      { label: "Úpravy", items: [it0("corner")] },
    ];
    expect(orderByUsage(g, "sketch").map((x) => [x.label, x.big, x.items.map((i) => i.id)])).toEqual([
      ["Kreslení", 3, ["line", "circle", "nove"]],
      ["Kóty", 1, ["dimension"]],
      ["Úpravy", 2, ["trim", "corner", "move"]],
      ["Cizí", 1, ["x"]],
    ]);
    expect(orderByUsage(g, "neznama")).toBe(g);
  });
  it("každé tlačítko skici, 2D výkresu, ploch, plechu a svařenců je v tabulce a po seřazení žádné nechybí", () => {
    for (const [ctx, g] of Object.entries(full())) {
      const c = collapseGroups(g, ctx, {});
      const names = c.flatMap((x) => x.items.map(usageName));
      expect(names.filter((n) => !USAGE[ctx].has(n)), ctx).toEqual([]);
      expect(orderByUsage(c, ctx).flatMap((x) => x.items.map(usageName)).sort(), ctx).toEqual([...names].sort());
    }
  });
  it("každá skupina variant má v tabulce své místo (lišty 3D se v testu nestaví celé)", () => {
    const built = full();
    for (const [ctx, list] of Object.entries(FAMILIES)) if (USAGE[ctx] && !built[ctx]) expect(list.map((f) => f.id).filter((id) => !USAGE[ctx].has(id)), ctx).toEqual([]);
  });
  it("v tabulce není žádné jméno navíc (překlep) ani dvakrát", () => {
    const dir = path.resolve(__dirname, "../../components/cad");
    const src = ["cad-app.tsx", "drawing-workspace.tsx", "w26menu/ribbon-items.ts", "w27tvary/use-bodies.tsx"].map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
    const ext = new Set(visibleExt().map((d) => d.ext));
    const known = full();
    for (const [ctx, t] of Object.entries(USAGE)) {
      const fam = new Set((FAMILIES[ctx] ?? []).map((f) => f.id));
      const here = new Set(known[ctx] ? collapseGroups(known[ctx], ctx, {}).flatMap((g) => g.items.map(usageName)) : []);
      const ok = (n: string) => (known[ctx] ? here.has(n) : fam.has(n) || ext.has(n) || src.includes(`"${n}"`) || src.includes(`"${n.replace(/^(ann|vt|job)[-.]/, "")}"`));
      expect([...t.keys()].filter((n) => !ok(n)), ctx).toEqual([]);
      expect(Math.max(...[...t.values()].map((x) => x.rank)) + 1, `${ctx}: dvakrát`).toBe(t.size);
    }
  });
});
