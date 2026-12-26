/** Karta „Výkres“ (DD27-07): každé tlačítko skladby existuje, má návod a každé vlastní tlačítko něco spustí. */
import { describe, expect, it } from "vitest";
import "@/cad/draft/index";
import { findCommand } from "@/cad/draft/commands";
import { emptyDraftDoc, newDraftModel } from "@/cad/draft/doc";
import { sessionFor } from "@/cad/draft/session";
import { draftCoreRibbon } from "../draft-ribbon";
import type { DraftRibbonTab, DraftUiApi } from "../ui-ext";
import { UI_EXTS } from "../ui-exts";
import type { RGroup } from "../../ribbon";
import { composeHome, HOME, homeUi } from "./home-ribbon";

const noop = () => undefined;
const model = newDraftModel({ units: "mm" });
const calls: string[] = [];
const api = { doc: { ...emptyDraftDoc("T"), draft: model }, model, session: sessionFor(model), command: (n: string) => calls.push(n), run: async () => [], commit: noop, select: noop, flash: noop, view: () => null, setView: noop, zoomExtents: () => calls.push("fit"), space: "model", setSpace: noop, openPanel: noop, download: noop, openDoc: noop, redraw: noop, setNav: (n: string) => calls.push(`nav ${n}`), openWin: (w: string) => calls.push(`win ${w}`) } as unknown as DraftUiApi;

describe("karta Výkres", () => {
  it("skladba karty má všechna tlačítka a žádné dvakrát", () => {
    const g = draftCoreRibbon({ model, panel: null, activeCmd: null, command: noop, selectAll: noop, selectNone: noop, setPanel: noop, commit: noop, layerOfSel: noop, currentFromSel: noop, save: noop, share: noop });
    for (const x of UI_EXTS) for (const [t, l] of Object.entries(x.ribbon?.(api) ?? {}) as [DraftRibbonTab, RGroup[]][]) g[t].push(...l);
    const want = HOME.flatMap(([, big, small]) => [...big, ...small]);
    expect(new Set(want).size).toBe(want.length);
    const home = composeHome(g);
    expect(home.flatMap((x) => x.items.map((i) => i.id))).toEqual(want);
    expect(home.every((x) => x.label && x.items.every((i) => i.icon && (i.onClick || i.menu)))).toBe(true);
  });
  it("každé vlastní tlačítko spustí příkaz, okno nebo pohled", () => {
    for (const i of homeUi.ribbon!(api).home!.flatMap((x) => x.items)) {
      calls.length = 0;
      i.onClick!();
      expect(calls.length, i.id).toBe(1);
      if (/^[A-Z]+$/.test(calls[0])) expect(findCommand(calls[0]), calls[0]).toBeTruthy();
    }
  });
});
