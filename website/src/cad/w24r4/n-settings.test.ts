/**
 * Vlna 24 r4, stopa n: textová cesta ke každé volbě okna Nastavení (SETG-*, SETV-010, SETM-*, SETS-*, SETD-*, SETF-001,
 * SETA-001…003, KSET-001/004). Jeden obecný příkaz `nastavení …` – rozbor (cs / en / de), kontrola hodnot společná
 * s window.mncad.setSettings (žádná tichá oprava), provedení enginem (falešné jádro – geometrie tu nerozhoduje) a účinek
 * na nový díl / nový list výkresu.
 */
import { afterEach, describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { AGENT_SETTINGS_KEYS, applySettingsPatch } from "../agent-api";
import { parseCombo, parseSettingsCommand, settingsStep, type SettingsCmd } from "../agent-settings";
import { newSheet } from "../drawing-agent";
import { setLang } from "../i18n";
import { DEFAULT_SETTINGS, SHORTCUT_GROUPS, exportSettings, loadSettings, reservedShortcut, saveSettings, shortcutMatch, withDefaultShortcuts, type Settings } from "../settings";
import { emptyDoc, type BuildResult, type CadDoc } from "../types";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";

const fresh = (): Settings => ({ ...DEFAULT_SETTINGS, shortcuts: withDefaultShortcuts() });
afterEach(() => {
  saveSettings(fresh());
  setLang("cs");
});
const P = (line: string) => parseSettingsCommand(line.match(/"[^"]*"|\S+/g)!.map((t) => t.replace(/^"|"$/g, ""))) as SettingsCmd;

const kernel = {
  generation: () => 1,
  build: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: null, ms: 1 }) as unknown as BuildResult,
  check: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), paramErrors: [], solid: true }),
} as unknown as KernelApi;
const host = (files: Record<string, Uint8Array> = {}, ui?: (s: Settings) => void): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource(files), now: () => 0, ...(ui ? { ui: { settings: ui } } : {}) });
const run = async (text: string, h = host()) => {
  const r = await runScript(new MemoryWorkspace(), text, h);
  return { r, text: r.console ?? "", h };
};

describe("rozbor: jeden příkaz pro všechny volby okna Nastavení", () => {
  it("každý klíč okna (kromě jazyka, úložiště a zkratek) jde zadat textem a projde kontrolou", () => {
    const sample: Record<string, string> = { units: "palce", decimals: "3", angleDecimals: "2", defaultMaterial: "hliník", author: '"J. Novák"', sheet: "A0", projection: "A", tolerance: '"ISO 2768-fH"', confirmDelete: "ano", autoExtrude: "ne", autoConstraints: "vyp", snapGrid: "zap", gridStep: "5", display: "drátový", ortho: "ano", showGrid: "ano", bg: "tmavý", mouse: "solidworks", leftDrag: "otáčení", microTips: "ne", startScreen: "ne", showViewCube: "ne", showTriad: "ne", showChips: "ne", edgeWidth: "silné", zoomToCursor: "ne", invertZoom: "ano", showConstraints: "ne", recentLimit: "20", roughness: '"Ra 1,6"', edges: '"ISO 13715 -0,5"', titleTemplate: "kompaktní", titleTemplateDefault: "žádná", autoRecompute: "ano", askWhereToSave: "ne", familyAuto: "ne", familyParts: "ano", meshQuality: "jemná", theme: "tmavý" };
    for (const k of AGENT_SETTINGS_KEYS) {
      expect(sample[k], k).toBeDefined();
      const c = P(`nastavení ${k} ${sample[k]}`);
      expect(c, k).toMatchObject({ op: "set", key: k });
    }
    expect(P("nastavení jednotky palce")).toEqual({ kind: "settings", op: "set", key: "units", value: "inch" });
    expect(P("nastavení desetinná místa úhlu 2")).toMatchObject({ key: "angleDecimals", value: 2 });
    expect(P("nastavení desetinná místa 3")).toMatchObject({ key: "decimals", value: 3 });
    expect(P("nastavení kvalita sítě hrubá")).toMatchObject({ key: "meshQuality", value: "draft" });
    expect(P("nastavení přiblížení ke kurzoru vyp")).toMatchObject({ key: "zoomToCursor", value: false });
    expect(P("nastavení obrátit kolečko ano")).toMatchObject({ key: "invertZoom", value: true });
    expect(P("nastavení razítko kompaktní")).toMatchObject({ key: "titleTemplate", value: "compact" });
    expect(P("nastavení formát A0")).toMatchObject({ key: "sheet", value: "A0" });
    expect(P("nastavení krok mřížky 2,5mm")).toMatchObject({ key: "gridStep", value: 2.5 });
    expect(P("nastavení materiál 1.2311")).toMatchObject({ key: "defaultMaterial", value: "1.2311" });
    expect(P("nastavení")).toEqual({ kind: "settings", op: "list" });
    expect(P("nastavení výpis")).toEqual({ kind: "settings", op: "list" });
    expect(P("nastavení jednotky")).toEqual({ kind: "settings", op: "list", key: "units" });
    expect(P("nastavení výchozí")).toEqual({ kind: "settings", op: "reset" });
    expect(P("nastavení jednotky výchozí")).toEqual({ kind: "settings", op: "reset", key: "units" });
    expect(P("nastavení export")).toEqual({ kind: "settings", op: "export" });
    expect(P('nastavení import "moje.json"')).toEqual({ kind: "settings", op: "import", file: "moje.json" });
  });
  it("anglicky a německy", () => {
    expect(P("settings units inch")).toMatchObject({ key: "units", value: "inch" });
    expect(P("einstellungen einheiten zoll")).toMatchObject({ key: "units", value: "inch" });
    expect(P("settings meshQuality fine")).toMatchObject({ key: "meshQuality", value: "fine" });
    expect(P("einstellungen netzqualität grob")).toMatchObject({ key: "meshQuality", value: "draft" });
    expect(P("settings reset")).toEqual({ kind: "settings", op: "reset" });
  });
  it("žádná tichá oprava: neplatná hodnota = chyba s možnostmi (B50: záporný krok mřížky)", () => {
    expect(() => P("nastavení krok mřížky -5")).toThrow(/gridStep.*0 = automaticky/);
    expect(() => P("nastavení desetinná místa 7")).toThrow(/1 \| 2 \| 3 \| 4/);
    expect(() => P("nastavení jednotky yardy")).toThrow(/mm \| inch/);
    expect(() => P("nastavení potvrzovat mazání možná")).toThrow(/ano \| ne/);
    expect(() => P("nastavení nedávné 31")).toThrow(/1–30/);
    expect(() => P("nastavení materiál zlato")).toThrow(/ocel/);
    expect(() => P("nastavení barva modrá")).toThrow(/neznámý klíč „barva“/);
    // stejná kontrola platí pro window.mncad.setSettings (rozšířené klíče)
    expect(() => applySettingsPatch(DEFAULT_SETTINGS, { recentLimit: 0 })).toThrow(/1–30/);
    expect(applySettingsPatch(DEFAULT_SETTINGS, { microTips: false, zoomToCursor: false, titleTemplate: "compact" })).toMatchObject({ microTips: false, zoomToCursor: false, titleTemplate: "compact" });
  });
  it("příkaz projde celým rozborem textu bez chyby a varování (cs / en / de)", () => {
    for (const [lang, lines] of [
      ["cs", ["nastavení jednotky palce", "nastavení výpis", "nastavení zkratka feature.fillet Ctrl+Shift+B", "nastavení export"]],
      ["en", ["settings units inch", "settings list", "settings shortcut feature.fillet Ctrl+Shift+B"]],
      ["de", ["einstellungen einheiten zoll", "einstellungen liste", "einstellungen kürzel feature.fillet Strg+Umschalt+B"]],
    ] as const) {
      setLang(lang);
      for (const l of lines) {
        const p = parseAgentText(l);
        expect(p.errors, `${lang}: ${l}`).toEqual([]);
        expect(p.ops[0], `${lang}: ${l}`).toMatchObject({ k: "api", cmd: { kind: "settings" } });
      }
    }
  });
});

describe("KSET-001 / KSET-004 – klávesové zkratky textem", () => {
  it("kombinace ve tvaru zápisu stiskem (B53: Ctrl+Shift+B ≠ Ctrl+B)", () => {
    expect(parseCombo("ctrl+shift+b")).toBe("Ctrl+Shift+B");
    expect(parseCombo("Shift+B")).toBe("Shift+B");
    expect(parseCombo("q")).toBe("Q");
    expect(parseCombo("f5")).toBe("F5");
    expect(parseCombo("Strg+Umschalt+B")).toBe("Ctrl+Shift+B");
    expect(() => parseCombo("Shift+1")).toThrow(/Shift\+1 = !/);
    expect(() => parseCombo("Ctrl+")).toThrow();
    expect(() => parseCombo("Ctrl+Alt")).toThrow(/chybí klávesa/);
  });
  it("přidělit, konflikt jen s „přeřadit“, vrátit výchozí, bez klávesy", () => {
    let s = fresh();
    s = settingsStep(P("nastavení zkratka feature.fillet Ctrl+Shift+B"), s).next!;
    expect(s.shortcuts["feature.fillet"]).toBe("Ctrl+Shift+B");
    expect(shortcutMatch(s.shortcuts["feature.fillet"], "Ctrl+Shift+B", false)).toBe(true);
    expect(shortcutMatch(s.shortcuts["feature.fillet"], "Ctrl+B", false)).toBe(false);
    // H patří Díře – bez „přeřadit“ chyba, nic se nezmění
    expect(() => settingsStep(P("nastavení zkratka Zaoblení H"), s)).toThrow(/patří příkazu feature.hole/);
    s = settingsStep(P("nastavení zkratka Zaoblení H přeřadit"), s).next!;
    expect([s.shortcuts["feature.fillet"], s.shortcuts["feature.hole"]]).toEqual(["H", ""]);
    s = settingsStep(P("nastavení zkratka feature.fillet výchozí"), s).next!;
    expect(s.shortcuts["feature.fillet"]).toBe("B");
    s = settingsStep(P("nastavení zkratka feature.hole výchozí"), s).next!;
    expect(s.shortcuts["feature.hole"]).toBe("H");
    s = settingsStep(P("nastavení zkratka sketch.point žádná"), s).next!;
    expect(s.shortcuts["sketch.point"]).toBe("");
    // stejná klávesa ve 3D a ve skice není konflikt (jiný kontext): L = Úsečka ve skice
    expect(settingsStep(P("nastavení zkratka feature.fillet L"), s).next!.shortcuts["feature.fillet"]).toBe("L");
    const list = settingsStep(P("nastavení zkratky"), s).log.join("\n");
    expect(list).toContain("sketch.point = bez klávesy · Bod (výchozí B)");
    expect(list.split("\n").filter((l) => / = /.test(l))).toHaveLength(SHORTCUT_GROUPS.reduce((n, g) => n + Object.keys(g.defaults).length, 0));
  });
  it("pevně obsazená kombinace (Ctrl+Y / Ctrl+Shift+Y = Znovu, Ctrl+S …) se nepřiřadí – ✗ místo nefunkční klávesy", () => {
    const s = fresh();
    expect(() => settingsStep(P("nastavení zkratka feature.fillet Ctrl+Shift+Y"), s)).toThrow(/Ctrl\+Shift\+Y je v aplikaci pevně obsazená \(„Znovu“\)/);
    expect(() => settingsStep(P("nastavení zkratka sketch.line Ctrl+S"), s)).toThrow(/pevně obsazená \(„Uložit“\)/);
    for (const c of ["Ctrl+Z", "Ctrl+Alt+O", "Ctrl+K", "Ctrl+Shift+L", "Ctrl+,"]) expect(reservedShortcut("feature.fillet", c), c).toBeTruthy();
    for (const c of ["Ctrl+Shift+B", "Alt+Y", "Shift+Y", "Y", "Ctrl+F5"]) expect(reservedShortcut("feature.fillet", c), c).toBeNull();
    // příkaz, který tu funkci sám je, svou klávesu mít smí
    expect(reservedShortcut("edit.redo", "Ctrl+Y")).toBeNull();
    expect(s.shortcuts["feature.fillet"] ?? "B").toBe("B");
  });
});

describe("SETA-001…003 – obnovit výchozí, export, import", () => {
  it("výchozí vrátí volby i zkratky, uložené šablony hlavičky zůstanou", () => {
    const cur: Settings = { ...fresh(), units: "inch", decimals: 4, shortcuts: { ...withDefaultShortcuts(), "feature.fillet": "Q" }, titleTemplates: [{ name: "Firma", template: "compact" } as never] };
    const r = settingsStep(P("nastavení výchozí"), cur);
    expect(r.next).toMatchObject({ units: "mm", decimals: 2 });
    expect(r.next!.shortcuts["feature.fillet"]).toBe("B");
    expect(r.next!.titleTemplates).toHaveLength(1);
    expect(r.log[0]).toMatch(/změněno 2 klíčů \(units, decimals\), zkratek 1/);
  });
  it("export = soubor jako tlačítko Export; import ho načte a hodnoty projdou kontrolou", () => {
    const cur: Settings = { ...fresh(), units: "inch", author: "A. B." };
    const ex = settingsStep(P("nastavení export"), cur);
    expect(ex.file?.name).toBe("mnastrojarna-cad-nastaveni.json");
    expect(ex.file?.text).toBe(exportSettings(cur));
    const im = settingsStep(P('nastavení import "x.json"'), fresh(), ex.file!.text);
    expect(im.next).toMatchObject({ units: "inch", author: "A. B." });
    expect(im.log[0]).toMatch(/změněno 2 klíčů/);
    // poškozený nebo cizí soubor = chyba, nastavení se nezmění
    expect(() => settingsStep(P('nastavení import "x.json"'), fresh(), "{")).toThrow(/není platný JSON/);
    expect(() => settingsStep(P('nastavení import "x.json"'), fresh(), JSON.stringify({ app: "jiná" }))).toThrow(/není nastavení/);
    const bad = JSON.stringify({ app: "mnastrojarna-cad-settings", version: 2, settings: { decimals: 9 } });
    expect(() => settingsStep(P('nastavení import "x.json"'), fresh(), bad)).toThrow(/1 \| 2 \| 3 \| 4/);
  });
});

describe("provedení enginem (CLI i aplikace)", () => {
  it("CLI: změna platí v běhu (nový díl, nový list), volby okna dají ℹ ui.no-view – nikdy tiše", async () => {
    const { text, r } = await run('nastavení materiál hliník\nnastavení autor "J. Novák"\nnastavení promítání A\nnastavení tolerance "ISO 2768-fH"\nnastavení formát A0\nnastavení jednotky palce\nnový díl "Deska"');
    expect(text).toContain("✓ nastavení defaultMaterial = hlinik (bylo ocel)");
    expect(text).toContain("✓ nastavení units = inch (bylo mm) · Délkové jednotky");
    expect(r.entries.some((e) => e.code === "ui.no-view" && e.line === 6)).toBe(true);
    expect(r.entries.some((e) => e.code === "ui.no-view" && e.line === 1)).toBe(false);
    expect(loadSettings()).toMatchObject({ defaultMaterial: "hlinik", author: "J. Novák", projection: "A", tolerance: "ISO 2768-fH", sheet: "A0", units: "inch" });
    // B46 / SETG-019: nový díl textem má výchozí materiál z Nastavení; B55 / SETD-001/003/009/010: nový list předvolby
    const s = newSheet(emptyDoc("Deska"));
    expect(s.options).toMatchObject({ sheet: "A0", projection: "A" });
    expect(s.meta).toMatchObject({ author: "J. Novák", tolerance: "ISO 2768-fH" });
    expect(r.entries.filter((e) => e.level === "error")).toEqual([]);
  });
  it("nový díl textem dostane výchozí materiál z Nastavení", async () => {
    saveSettings({ ...fresh(), defaultMaterial: "hlinik" });
    const ws = new MemoryWorkspace();
    await runScript(ws, 'nový díl "Kryt"', host());
    expect(ws.listDocs().find((x) => x.doc.name === "Kryt")?.doc.material).toBe("hlinik");
  });
  it("aplikace: nové nastavení dostane háček settings (jako OK v okně), chyba nic nezmění", async () => {
    const got: Settings[] = [];
    const { text, r } = await run("nastavení potvrzovat mazání ano\nnastavení nabídnout vysunutí ne\nnastavení krok mřížky -5", host({}, (s) => (got.push(s), saveSettings(s))));
    expect(got.map((s) => [s.confirmDelete, s.autoExtrude])).toEqual([[true, DEFAULT_SETTINGS.autoExtrude], [true, false]]);
    expect(r.entries.some((e) => e.code === "ui.no-view")).toBe(false);
    expect(r.entries.some((e) => e.level === "error" && e.line === 3)).toBe(true);
    expect(text).toMatch(/gridStep/);
  });
  it("výpis všech klíčů s hodnotou a možnostmi; export do souboru a import z přiloženého", async () => {
    saveSettings({ ...fresh(), units: "inch" });
    const { text, h } = await run("nastavení výpis\nnastavení export");
    expect(text).toContain("units = inch · Délkové jednotky · mm | inch");
    expect(text).toContain("zoomToCursor = true · Přiblížení ke kurzoru · true | false");
    expect(text).toContain("✓ nastavení exportováno: mnastrojarna-cad-nastaveni.json");
    const file = h.files.files.get("mnastrojarna-cad-nastaveni.json")!;
    saveSettings(fresh());
    const { text: t2 } = await run('nastavení import "mnastrojarna-cad-nastaveni.json"', host({ "mnastrojarna-cad-nastaveni.json": file.data }));
    expect(t2).toContain("✓ nastavení načteno ze souboru „mnastrojarna-cad-nastaveni.json“: změněno 1 klíčů (units)");
    expect(loadSettings().units).toBe("inch");
    const { r: r3 } = await run('nastavení import "chybí.json"');
    expect(r3.entries.some((e) => e.level === "error")).toBe(true);
  });
});
