/**
 * Vlna 24, kolo 6, stopa tc1 – nastavení jednou cestou (R4O2-7, R4O2-8, R4O2-9):
 *  - import souboru nastavení (CLI `nastavení import`, tlačítko Import v okně) = tatáž kontrola jako `nastavení <klíč>`:
 *    záporný krok mřížky, pevně obsazená zkratka (Ctrl+Z, Ctrl+S) a kolizní zkratka = ✗ s výčtem, nic se nezmění;
 *  - `zobraz pravoúhlá | pozadí … | myš …` a `uchopení mřížka | vazby …` v CLI zapíšou tentýž klíč jako `nastavení …`;
 *  - `nastavení kreslil ""` vyprázdní autora (ne výpis klíče).
 * Falešné jádro – geometrie tu nerozhoduje.
 */
import { afterEach, describe, expect, it } from "vitest";
import { importSettingsChecked, parseSettingsCommand, settingsStep, type SettingsCmd } from "../agent-settings";
import { setLang } from "../i18n";
import { DEFAULT_SETTINGS, exportSettings, loadSettings, saveSettings, withDefaultShortcuts, type Settings } from "../settings";
import type { BuildResult, CadDoc } from "../types";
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
const host = (files: Record<string, Uint8Array> = {}, ui?: (s: Settings) => void): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource(files), now: () => 0, ...(ui ? { ui: { settings: ui } } : {}) });
const run = async (text: string, h = host()) => {
  const r = await runScript(new MemoryWorkspace(), text, h);
  return { r, text: r.console ?? "" };
};
const BAD = JSON.stringify({ app: "mnastrojarna-cad-settings", version: 2, settings: { gridStep: -5, shortcuts: { "feature.fillet": "Ctrl+Z", "feature.chamfer": "B", "sketch.line": "Ctrl+S" } } });

describe("R4O2-7 – import souboru = tatáž kontrola jako text, nic se tiše neopraví", () => {
  it("neplatný krok mřížky, pevně obsazené a kolizní zkratky = chyba s výčtem všech nálezů", () => {
    let msg = "";
    try {
      importSettingsChecked(BAD, fresh(), "bad.json");
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg).toMatch(/^nastavení import „bad\.json“: 3 neplatných hodnot – nic se nezměnilo: /);
    expect(msg).toMatch(/gridStep/);
    expect(msg).toContain("zkratka feature.fillet = Ctrl+Z: kombinace je v aplikaci pevně obsazená");
    expect(msg).toContain("zkratka sketch.line = Ctrl+S: kombinace je v aplikaci pevně obsazená");
    // B je výchozí klávesa zaoblení – soubor ji zaoblení bere (Ctrl+Z), takže pro sražení je volná; kolize = klávesa jiného příkazu
    expect(msg).not.toContain("feature.chamfer");
    const clash = JSON.stringify({ app: "mnastrojarna-cad-settings", version: 2, settings: { shortcuts: { "feature.chamfer": "B" } } });
    expect(() => importSettingsChecked(clash, fresh(), "c.json")).toThrow(/zkratka feature\.chamfer = B: klávesa už patří příkazu feature\.fillet/);
    // tatáž hodnota textem = stejná chyba (jedna kontrola)
    expect(() => settingsStep(P("nastavení krok mřížky -5"), fresh())).toThrow(/gridStep/);
  });
  it("CLI: ✗ na řádku importu, krok mřížky ze L1 zůstane, zkratky výchozí", async () => {
    const { r, text } = await run('nastavení krok mřížky 7\nnastavení import "bad.json"\nnastavení krok mřížky', host({ "bad.json": new TextEncoder().encode(BAD) }));
    expect(r.entries.some((e) => e.level === "error" && e.line === 2)).toBe(true);
    expect(text).not.toContain("nastavení načteno ze souboru");
    expect(text).toContain("gridStep = 7");
    const s = loadSettings();
    expect(s.gridStep).toBe(7);
    expect(s.shortcuts["feature.fillet"]).toBe(withDefaultShortcuts()["feature.fillet"]);
    expect(s.shortcuts["sketch.line"]).toBe(withDefaultShortcuts()["sketch.line"]);
  });
  it("platný soubor (export) projde a vrátí změněné klíče; neznámý příkaz zkratky se přeskočí, klávesa ne-text = chyba", () => {
    const cur: Settings = { ...fresh(), units: "inch", gridStep: 2.5, author: "A. B.", shortcuts: { ...withDefaultShortcuts(), "feature.fillet": "Ctrl+Shift+F" } };
    const r = importSettingsChecked(exportSettings(cur), fresh(), "ok.json");
    expect(r.next).toMatchObject({ units: "inch", gridStep: 2.5, author: "A. B." });
    expect(r.next.shortcuts["feature.fillet"]).toBe("Ctrl+Shift+F");
    expect(r.changed).toEqual(expect.arrayContaining(["units", "gridStep", "author"]));
    const unknown = JSON.stringify({ app: "mnastrojarna-cad-settings", version: 2, settings: { shortcuts: { "nic.takového": "Ctrl+Shift+Q" } } });
    expect(() => importSettingsChecked(unknown, fresh(), "u.json")).not.toThrow();
    const num = JSON.stringify({ app: "mnastrojarna-cad-settings", version: 2, settings: { shortcuts: { "feature.fillet": 5 } } });
    expect(() => importSettingsChecked(num, fresh(), "n.json")).toThrow(/zkratka feature\.fillet: klávesa je text/);
    const arr = JSON.stringify({ app: "mnastrojarna-cad-settings", version: 2, settings: { shortcuts: ["B"] } });
    expect(() => importSettingsChecked(arr, fresh(), "a.json")).toThrow(/zkratky \(„shortcuts“\) jsou objekt/);
  });
  it("anglicky: tytéž nálezy přeložené", () => {
    setLang("en");
    expect(() => importSettingsChecked(BAD, fresh(), "bad.json")).toThrow(/settings import “bad\.json”: 3 invalid values – nothing was changed/);
  });
});

describe("R4O2-8 – zobraz / uchopení v CLI zapíší tentýž klíč jako nastavení", () => {
  it("uchopení mřížka vyp / vazby vyp → snapGrid / autoConstraints false; výpis uchopení ukáže stav", async () => {
    const { r, text } = await run("uchopení mřížka vyp\nuchopení vazby vyp\nnastavení přichytávat\nuchopení\nuchopení koncový bod");
    const s = loadSettings();
    expect(s.snapGrid).toBe(false);
    expect(s.autoConstraints).toBe(false);
    expect(text).toContain("✓ nastavení snapGrid = false");
    expect(text).toContain("snapGrid = false");
    expect(text).toMatch(/= uchopení \(bez okna – volby Nastavení\): Přichytit k mřížce vyp \(nastavení snapGrid\) · .* vyp \(nastavení autoConstraints\)/);
    expect(r.entries.filter((e) => e.level === "error")).toEqual([]);
    // bodová uchopení jsou stav okna – ℹ s odkazem na zápis bodu textem
    expect(r.entries.some((e) => e.code === "ui.no-view" && e.line === 5 && /e1\.b/.test(String(e.args?.[0] ?? e.text ?? "")))).toBe(true);
  });
  it("zobraz pravoúhlá / pozadí bílé / myš touchpad → ortho, bg, mouse; ℹ platí v aplikaci", async () => {
    const { r, text } = await run("zobraz pravoúhlá\nzobraz pozadí bílé\nzobraz myš touchpad\nnastavení pravoúhlé\nnastavení pozadí\nnastavení myš");
    const s = loadSettings();
    expect(s.ortho).toBe(true);
    expect(s.mouse).toBe("simple"); // Touchpad = „simple“ + levé tažení otáčí (jako položka nabídky)
    expect(s.leftDrag).toBe("orbit");
    expect(s.bg).not.toBe(DEFAULT_SETTINGS.bg);
    expect(text).toContain("ortho = true");
    expect(text).toContain("mouse = simple");
    expect(r.entries.some((e) => e.code === "ui.no-view" && e.line === 1)).toBe(true);
    expect(r.entries.filter((e) => e.level === "error")).toEqual([]);
  });
  it("view mouse simple (EN) → mouse simple + leftDrag orbit, stejně jako v okně", async () => {
    await run("view mouse simple");
    expect(loadSettings()).toMatchObject({ mouse: "simple", leftDrag: "orbit" });
  });
  it("háček settings bez okna dostane nové nastavení (jako `nastavení`); s oknem (ui.api) provede příkaz aplikace", async () => {
    const got: Settings[] = [];
    const { r } = await run("uchopení mřížka vyp", host({}, (s) => (got.push(s), saveSettings(s))));
    expect(got.map((s) => s.snapGrid)).toEqual([false]);
    expect(r.entries.some((e) => e.code === "ui.no-view")).toBe(false);
    saveSettings(fresh());
    const calls: string[] = [];
    const h = { ...host(), ui: { settings: () => calls.push("settings"), api: async (c: { kind: string }) => (calls.push(c.kind), { log: ["✓ okno"] }) } } as unknown as EngineHost;
    const { text } = await run("uchopení mřížka vyp\nzobraz pravoúhlá", h);
    expect(calls).toEqual(["snap", "viewPref"]);
    expect(text).toContain("✓ okno");
    expect(loadSettings().snapGrid).toBe(DEFAULT_SETTINGS.snapGrid);
  });
});

describe("R4O2-9 – prázdná hodnota textového klíče", () => {
  it('nastavení kreslil "" vyprázdní autora (ne výpis)', async () => {
    expect(P('nastavení kreslil ""')).toMatchObject({ op: "set", key: "author", value: "" });
    saveSettings({ ...fresh(), author: "Tester" });
    const { text } = await run('nastavení kreslil ""\nnastavení kreslil');
    expect(loadSettings().author).toBe("");
    expect(text).not.toContain("author = Tester");
  });
});
