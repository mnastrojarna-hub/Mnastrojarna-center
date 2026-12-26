/**
 * Vlna 25, stopa a18 (A18): inventář všech příkazů a ovládacích prvků je celý zařazený v matici.
 *
 *  - každá hlava textového příkazu (AGENT_COMMANDS), každý příkaz 2D výkresu, každé tlačítko / položka nabídky
 *    (TIP_MANIFEST), tlačítko pásu 2D výkresu a klávesová zkratka je v zařazení (classes.ts) a ve snímku
 *    testdata/matice/a18-inventory.json – přibude-li nebo zmizí položka, test spadne (A18_WRITE=1 snímek přepíše,
 *    zařazení v classes.ts ale musíte doplnit ručně);
 *  - modelovací hlava má scénář matice (scripts/cad-a18-lib.mjs) nebo vedenou mezeru (MODEL_GAPS);
 *  - modelovací prvek GUI (karta Tvorba) má scénář s receptem v e2e/cad-w25-a18.e2e.cjs nebo důvod (GUI_MODEL).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../draft/index";
import { commands } from "../draft/commands";
import { newDraftModel, emptyDraftDoc } from "../draft/doc";
import { runScript as runDraft } from "../draft/commands";
import { sessionFor } from "../draft/session";
import type { DraftModel } from "../draft/model";
import { draftCoreRibbon, ribbonItemIds } from "@/components/cad/draft/draft-ribbon";
import { UI_EXTS } from "@/components/cad/draft/ui-exts";
import type { DraftUiApi } from "@/components/cad/draft/ui-ext";
import { setLang } from "../i18n";
import { SCENARIOS } from "../../../scripts/cad-a18-lib.mjs";
import { commandHeads, guiControls, type GuiControl } from "./inventory";
import { CAT_TESTS, FIRST_WORD, GUI_AREA, GUI_MODEL, KBD_PREFIX, MODEL_GAPS, type Cat } from "./classes";

const ROOT = path.resolve(__dirname, "../../..");
const SNAP = path.join(ROOT, "testdata/matice/a18-inventory.json");
const E2E = path.join(ROOT, "e2e/cad-w25-a18.e2e.cjs");

const noop = () => undefined;
function draftRibbonIds(model: DraftModel, space: string): string[] {
  const core = draftCoreRibbon({ model, panel: null, activeCmd: null, command: noop, selectAll: noop, selectNone: noop, setPanel: noop, commit: noop, layerOfSel: noop, currentFromSel: noop, save: noop, share: noop });
  const session = sessionFor(model);
  session.space = space as typeof session.space;
  const doc = { ...emptyDraftDoc("Test"), draft: model };
  const api = { doc, model, session, command: noop, run: async () => [], commit: noop, select: noop, flash: noop, view: () => null, setView: noop, zoomExtents: noop, space, setSpace: noop, openPanel: noop, download: noop, openDoc: noop, redraw: noop } as unknown as DraftUiApi;
  const ids = ribbonItemIds(core);
  for (const ext of UI_EXTS) ids.push(...ribbonItemIds(ext.ribbon?.(api) ?? {}));
  return ids;
}

const heads = commandHeads();
const gui = guiControls();
const scenarioHeads = new Map<string, string[]>();
for (const s of SCENARIOS) for (const h of s.heads) scenarioHeads.set(h, [...(scenarioHeads.get(h) ?? []), s.id]);

const headCat = (h: string): Cat | undefined => FIRST_WORD[h.split(" ")[0]];
function guiCat(g: GuiControl): Cat | undefined {
  if (g.source === "kbd") return KBD_PREFIX[g.id.slice(4).split(".")[0]];
  const area = g.where.split(" › ")[0].replace(/\s*\(.*\)$/, "");
  return GUI_AREA[area];
}

function liveSnapshot() {
  setLang("cs");
  const m0 = newDraftModel({ units: "mm" });
  const withLayout = runDraft(m0, sessionFor(m0), "rozvržení nové A A3").model;
  const lay = withLayout.layouts?.[0];
  const ribbon = [...new Set([...draftRibbonIds(m0, "model"), ...draftRibbonIds(withLayout, `layout:${lay!.id}`)])].sort();
  const cmds: Record<string, { cat: Cat | null; scenarios: string[]; gap?: string; rows: number }> = {};
  for (const [h, rows] of heads) {
    const cat = headCat(h) ?? null;
    cmds[h] = { cat, scenarios: scenarioHeads.get(h) ?? [], ...(MODEL_GAPS[h] ? { gap: MODEL_GAPS[h] } : {}), rows: rows.length };
  }
  const controls: Record<string, { cat: Cat | null; where: string; cmd?: string; scenarios?: string[]; gap?: string }> = {};
  for (const g of gui) {
    const cm = GUI_MODEL[g.id];
    controls[g.id] = { cat: guiCat(g) ?? null, where: g.where, ...(g.cmd ? { cmd: g.cmd } : {}), ...(Array.isArray(cm) ? { scenarios: cm } : typeof cm === "string" ? { gap: cm } : {}) };
  }
  return {
    generated: "A18_WRITE=1 npx vitest run src/cad/w25a18/a18-inventory.test.ts",
    commands: cmds,
    draftCommands: commands().map((c) => c.id).sort(),
    controls,
    draftRibbon: ribbon,
  };
}

describe("A18 inventář příkazů a ovládacích prvků", () => {
  const live = liveSnapshot();
  if (process.env.A18_WRITE === "1") fs.writeFileSync(SNAP, JSON.stringify(live, null, 1) + "\n");

  it("inventář je vytažený z kódu a není prázdný", () => {
    expect(Object.keys(live.commands).length).toBeGreaterThan(300);
    expect(live.draftCommands.length).toBeGreaterThan(50);
    expect(Object.keys(live.controls).length).toBeGreaterThan(300);
    expect(live.draftRibbon.length).toBeGreaterThan(100);
  });

  it("každá hlava textového příkazu má kategorii (první slovo v FIRST_WORD) a žádné slovo není navíc", () => {
    expect([...heads.keys()].filter((h) => !headCat(h)), "nezařazené hlavy → doplňte FIRST_WORD v classes.ts").toEqual([]);
    const used = new Set([...heads.keys()].map((h) => h.split(" ")[0]));
    expect(Object.keys(FIRST_WORD).filter((w) => !used.has(w)), "zastaralé položky FIRST_WORD").toEqual([]);
  });

  it("každá modelovací hlava má scénář matice nebo vedenou mezeru; scénáře a mezery neodkazují na neexistující hlavy", () => {
    const model = [...heads.keys()].filter((h) => headCat(h) === "model");
    expect(model.filter((h) => !scenarioHeads.has(h) && !MODEL_GAPS[h]), "modelovací hlava bez scénáře → scripts/cad-a18-lib.mjs nebo MODEL_GAPS").toEqual([]);
    expect(Object.keys(MODEL_GAPS).filter((h) => headCat(h) !== "model" || !heads.has(h) || scenarioHeads.has(h)), "zastaralé MODEL_GAPS").toEqual([]);
    expect([...scenarioHeads.keys()].filter((h) => !heads.has(h)), "scénář s neexistující hlavou").toEqual([]);
  });

  it("každý ovládací prvek GUI a klávesová zkratka má kategorii; prvky karty Tvorba mají scénář GUI nebo důvod", () => {
    expect(gui.filter((g) => !guiCat(g)).map((g) => `${g.id} (${g.where})`), "nezařazené prvky → GUI_AREA / KBD_PREFIX").toEqual([]);
    const tvorba = gui.filter((g) => g.source === "tip" && guiCat(g) === "model").map((g) => g.id);
    expect(tvorba.filter((id) => !(id in GUI_MODEL)), "prvek karty Tvorba bez zařazení → GUI_MODEL").toEqual([]);
    expect(Object.keys(GUI_MODEL).filter((id) => !tvorba.includes(id)), "zastaralé GUI_MODEL").toEqual([]);
  });

  it("scénář uvedený u prvku GUI existuje a má recept v e2e/cad-w25-a18.e2e.cjs", () => {
    const ids = new Set(SCENARIOS.map((s) => s.id));
    const e2e = fs.readFileSync(E2E, "utf8");
    const listed = Object.values(GUI_MODEL).filter(Array.isArray).flat();
    expect(listed.filter((s) => !ids.has(s)), "neznámý scénář v GUI_MODEL").toEqual([]);
    expect([...new Set(listed)].filter((s) => !new RegExp(`\\bRECIPES\\b[\\s\\S]*["']${s}["']\\s*:`).test(e2e)), "scénář bez receptu v e2e").toEqual([]);
    // scénář bez tlačítka karty Tvorba (nástroj skicáře, nápověda prvku) nese `noGui` s důvodem – nesmí být zároveň v GUI_MODEL
    expect(SCENARIOS.filter((s) => !listed.includes(s.id) && !s.noGui).map((s) => s.id), "scénář bez ovládacího prvku GUI (nebo noGui s důvodem)").toEqual([]);
    expect(SCENARIOS.filter((s) => s.noGui !== undefined && (listed.includes(s.id) || s.noGui.length < 20)).map((s) => s.id), "noGui = jen s důvodem a mimo GUI_MODEL").toEqual([]);
  });

  it("odkazy na jiné testy v CAT_TESTS existují", () => {
    const missing: string[] = [];
    for (const [cat, pats] of Object.entries(CAT_TESTS)) for (const p of pats) if (!fs.globSync(p, { cwd: ROOT }).length) missing.push(`${cat}: ${p}`);
    expect(missing).toEqual([]);
  });

  it("snímek testdata/matice/a18-inventory.json odpovídá kódu (přibylo/zmizelo → zařaďte a A18_WRITE=1)", () => {
    const snap = JSON.parse(fs.readFileSync(SNAP, "utf8")) as ReturnType<typeof liveSnapshot>;
    const diff = (a: string[], b: string[]) => ({ přibylo: a.filter((x) => !b.includes(x)), zmizelo: b.filter((x) => !a.includes(x)) });
    expect(diff(Object.keys(live.commands), Object.keys(snap.commands)), "textové příkazy").toEqual({ přibylo: [], zmizelo: [] });
    expect(diff(live.draftCommands, snap.draftCommands), "příkazy 2D").toEqual({ přibylo: [], zmizelo: [] });
    expect(diff(Object.keys(live.controls), Object.keys(snap.controls)), "ovládací prvky").toEqual({ přibylo: [], zmizelo: [] });
    expect(diff(live.draftRibbon, snap.draftRibbon), "pás 2D").toEqual({ přibylo: [], zmizelo: [] });
    expect(snap).toEqual(live);
  });
});
