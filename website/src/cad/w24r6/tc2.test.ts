/**
 * Vlna 24, kolo 6 – stopa tc2 (textové cesty: GUI × text, meze, živá relace, mapa rozhraní, drobnosti). Rychlé testy bez
 * jádra (falešné jádro – rozhoduje tok příkazů a hlášky, ne geometrie). Geometrii (tělesa číslem, zrcadlení s dírou, zkrut,
 * formařské nástroje, kusovník zrcadlení) ověřuje tc2-kernel.test.ts, živou relaci tc2-live.test.ts, hledání tc2-help.test.ts.
 */
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { parseSettingsCommand, type SettingsCmd } from "../agent-settings";
import { engineRun, finishRun, type OutputPolicy, type RunHooks } from "../cli/job";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatShort, ReportBuilder } from "../engine/protocol";
import { runScript } from "../engine/run";
import { isSketchOnly } from "../engine/run-summary";
import { spacingModePatch } from "../pattern-spacing";
import { patternCountError, scaleFactorError, SKETCH_PATTERN_MAX } from "../sketch-ops";
import type { BuildResult, CadDoc } from "../types";

/** jádro bez geometrie: díl jen se skicami nemá těleso (metrics null), jinak kvádr 10 × 10 × 10 */
const solidOf = (d: CadDoc) => d.features.some((f) => f.type !== "sketch");
const result = (d: CadDoc): BuildResult =>
  ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: solidOf(d) ? { volume: 1000, area: 600, bbox: [[0, 0, 0], [10, 10, 10]], faces: 6, edges: 12, valid: true, solids: 1 } : null, ms: 1 }) as unknown as BuildResult;
const kernel = {
  generation: () => 1,
  build: async (d: CadDoc) => result(d),
  check: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), paramErrors: [], solid: solidOf(d) }),
  asmParts: async () => [],
  stepSplit: async () => null,
  exportFile: async () => new TextEncoder().encode("ISO-10303-21;").buffer,
  exportStats: async () => {
    const st = { solids: 1, volume: 1000, bbox: [[0, 0, 0], [10, 10, 10]] as [[number, number, number], [number, number, number]] };
    return { model: st, file: st };
  },
} as unknown as KernelApi;
const host = (): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => 0 });
const run = (text: string) => runScript(new MemoryWorkspace(), text, host());
const errs = (r: Awaited<ReturnType<typeof run>>) => r.entries.filter((e) => e.level === "error").map((e) => `${e.line} ${e.text}`);

describe("R4O2-10 / R4O2-11: pole a měřítko skici – stejné meze v textu i v GUI (sketch-ops.ts), nic tiše", () => {
  it("společné kontroly: celé číslo 2–500 v jednom směru, nejvýš 5000 kusů celkem; měřítko kladné", () => {
    expect(patternCountError(1)).toBe("pole: počet kusů včetně originálu musí být aspoň 2");
    expect(patternCountError(0)).toBe("pole: počet kusů včetně originálu musí být aspoň 2");
    expect(patternCountError(2.5)).toBe("pole: počet kusů musí být celé číslo (zadáno 2,5)");
    expect(patternCountError(SKETCH_PATTERN_MAX)).toBeNull();
    expect(patternCountError(99999)).toBe("pole: nejvýš 500 kusů v jednom směru (zadáno 99999) – jako kopírovat (1 až 500 kopií)");
    expect(patternCountError(100, 51)).toBe("pole: nejvýš 5000 kusů celkem (zadáno 100 × 51)");
    expect(patternCountError(3)).toBeNull();
    expect(scaleFactorError(0)).toBe("měřítko musí být kladné (zadáno 0)");
    expect(scaleFactorError(-2)).toBe("měřítko musí být kladné (zadáno -2)");
    expect(scaleFactorError(0.5)).toBeNull();
  });
  it("text: `pole e1 1|2,5|99999 …`, mřížka nad mez, kruhové 501 a `měřítko e1 0|-2` = ✗ se stejnou hláškou; platné pole projde", async () => {
    const r = await run(
      'nový díl "P"\nskica XY: obdélník 20 10\npole e1 1 krok 10 0\npole e1 2,5 krok 10 0\npole e1 99999 krok 0,001 0\npole e1 3 krok 25 0\npole e1 3 krok 0 15 3000 krok 0 30\npole e1 kruhové 501\nměřítko e1 0\nměřítko e1 -2',
    );
    expect(errs(r)).toEqual([
      "3 chyba zápisu: pole: počet kusů včetně originálu musí být aspoň 2 ← „pole e1 1 krok 10 0“",
      "4 chyba zápisu: pole: počet kusů musí být celé číslo (zadáno 2,5) ← „pole e1 2,5 krok 10 0“",
      "5 chyba zápisu: pole: nejvýš 500 kusů v jednom směru (zadáno 99999) – jako kopírovat (1 až 500 kopií) ← „pole e1 99999 krok 0,001 0“",
      "7 chyba zápisu: pole: nejvýš 500 kusů v jednom směru (zadáno 3000) – jako kopírovat (1 až 500 kopií) ← „pole e1 3 krok 0 15 3000 krok 0 30“",
      "8 chyba zápisu: pole: nejvýš 500 kusů v jednom směru (zadáno 501) – jako kopírovat (1 až 500 kopií) ← „pole e1 kruhové 501“",
      "9 chyba zápisu: měřítko musí být kladné (zadáno 0) ← „měřítko e1 0“",
      "10 chyba zápisu: měřítko musí být kladné (zadáno -2) ← „měřítko e1 -2“",
    ]);
    expect(r.entries.find((e) => e.line === 6 && e.code === "op.accepted")?.text).toMatch(/pole lineární 3 ks po \[25; 0\] z e1 → nové entity e2, e3/);
  });
});

describe("VER4-ux-U6 / REG4-3-4: lineární pole – přepnutí Rozteč ↔ Celková délka převede hodnotu", () => {
  /** polohy kusů jako stavba (cad/feat/pattern.ts linearInstances) – jen délky podél směrů */
  const pos = (f: { count: number; spacing: number; count2?: number; spacing2?: number; spacingMode?: "step" | "total" }) => {
    const n1 = f.count;
    const n2 = f.count2 ?? 1;
    const total = f.spacingMode === "total";
    const sp2 = f.spacing2 ?? f.spacing;
    const s1 = total ? (n1 > 1 ? f.spacing / (n1 - 1) : 0) : f.spacing;
    const s2 = total ? (n2 > 1 ? sp2 / (n2 - 1) : 0) : sp2;
    return Array.from({ length: n1 * n2 }, (_, i) => [Math.floor(i / n2) * s1, (i % n2) * s2].map((v) => Math.round(v * 1e6) / 1e6).join(";"));
  };
  it("5 ks s roztečí 20 = celková délka 80 (ne 20) a zpět rozteč 20; polohy kusů se nezmění", () => {
    const f = { count: 5, spacing: 20 };
    const t = spacingModePatch(f, "total");
    expect(t).toEqual({ spacingMode: "total", spacing: 80 });
    expect(pos({ ...f, ...t })).toEqual(pos(f));
    const back = spacingModePatch({ ...f, ...t }, "step");
    expect(back).toEqual({ spacingMode: "step", spacing: 20 });
    expect(spacingModePatch(f, "step")).toEqual({ spacingMode: "step" }); // bez změny režimu nic nepřepočítat
  });
  it("mřížka: směr 2 bez vlastní hodnoty dostane převedenou hodnotu zvlášť (bere hodnotu směru 1)", () => {
    const f = { count: 4, spacing: 10, count2: 3 };
    const t = spacingModePatch(f, "total");
    expect(t).toEqual({ spacingMode: "total", spacing: 30, spacing2: 20 });
    expect(pos({ ...f, ...t })).toEqual(pos(f));
    const g = { count: 4, spacing: 30, count2: 3, spacing2: 20, spacingMode: "total" as const };
    expect(pos({ ...g, ...spacingModePatch(g, "step") })).toEqual(pos(g));
  });
});

describe("R4O2-14: formařské analýzy jen pro 3D okno = ℹ ui.no-view v CLI (ne ✗ host.app-only)", () => {
  it("analýza zebra / vyp, analyze off, analyse aus – běh neselže", async () => {
    const r = await run('nový díl "F"\nkvádr 100 60 20\nanalýza zebra\nanalýza vyp\nanalyze off\nanalyse aus\nanalýza skrýt');
    expect(r.counts.errors).toBe(0);
    expect(formatShort(r, { notes: true }).split("\n").filter((l) => l.includes("ui.no-view"))).toEqual([
      'ℹ L3 ui.no-view "F": bez 3D okna nemá příkaz účinek: zebra pruhy (návaznost ploch)',
      'ℹ L4,L5,L6 ×3 ui.no-view "F": bez 3D okna nemá příkaz účinek: vypnutí barevných analýz',
      'ℹ L7 ui.no-view "F": bez 3D okna nemá příkaz účinek: barvy hran a hřebeny křivosti',
    ]);
    expect(r.entries.some((e) => e.code === "host.app-only")).toBe(false);
  });
});

describe("R4O2-15: `2d export svg|png|pdf` radí příkaz, který jde provést (2d tisk …)", () => {
  it("✗ s radou 2d tisk; 2d tisk svg zapíše výkres", async () => {
    const r = await run("2d nový Mapa\n2d obdélník 0,0 @100,50\n2d export svg\n2d export png\n2d export pdf\n2d export stl\n2d tisk svg");
    expect(errs(r)).toEqual([
      "3 EXPORT: export: SVG výkresu zapisuje tisk – 2d tisk svg (export umí jen DXF a DWG)",
      "4 EXPORT: export: PNG výkresu zapisuje tisk – 2d tisk png (export umí jen DXF a DWG)",
      "5 EXPORT: export: PDF výkresu zapisuje tisk – 2d tisk pdf (export umí jen DXF a DWG)",
      "6 EXPORT: export: dxf nebo dwg (SVG, PNG a PDF výkresu: 2d tisk svg | png | pdf)",
    ]);
    expect(r.entries.find((e) => e.line === 7)?.level).toBe("ok");
  });
});

describe("RPL-N-SKICA-STAV: `skica stav` vypíše stav, neznámé slovo v hlavičce skici = ✗ (nikdy tichá prázdná skica)", () => {
  it("rozbor: skica stav = výpis stavu; skica s neznámým slovem = chyba zápisu s návodem", () => {
    expect(parseAgentText("skica stav").ops.map((o) => o.k)).toEqual(["status"]);
    expect(parseAgentText("sketch status").ops.map((o) => o.k)).toEqual(["status"]);
    const ok = parseAgentText("skica XY: obdélník 10 10");
    expect(ok.errors).toEqual([]);
    expect(ok.ops.map((o) => o.k)).toEqual(["feature", "entities"]);
    const bad = parseAgentText("skica blbost: obdélník 10 10");
    expect(bad.errors.map((e) => e.message)).toEqual(["skica: neznámé slovo „blbost“ – skica XY|XZ|YZ [odsazení N] [název \"…\"]: entity …; skica plocha F3 | rovina \"…\"; výpis skic: skica stav"]);
    expect(bad.ops).toEqual([]);
  });
  it("běh: po skice a zaoblení `skica stav` nezaloží Skica 2, vysunutí pak pracuje s původní skicou", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, 'nový díl "S"\nskica XY: obdélník 40 30\nskica stav\nvysunout 5', host());
    expect(r.counts.errors).toBe(0);
    expect(r.entries.find((e) => e.line === 3)).toMatchObject({ level: "measure", code: "status" });
    expect(ws.present().features.map((f) => f.name)).toEqual(["Skica 1", "Vysunutí 1"]);
  });
});

describe("RPL-SK_01 / REG4-1-3: díl jen se skicou – ne ✗ build.failed; CLI zapíše .mncad a ⚠ out.no-body (nikdy tiše)", () => {
  const pol = (o: Partial<OutputPolicy> = {}): OutputPolicy => ({ formats: "auto", allDocs: false, noOutputOnError: false, share: false, ...o });
  const hooks: RunHooks = { opStart: () => undefined, opEnd: () => undefined };
  const cli = async (script: string, p: Partial<OutputPolicy> = {}) => {
    const ws = new MemoryWorkspace();
    const h = host();
    const rb = new ReportBuilder({ lang: "cs", lines: script.split("\n").length, strict: false });
    await engineRun(ws, script, h, rb, { strict: false, open: [] }, hooks);
    await finishRun(ws, h, rb, pol(p), hooks);
    return { rb, files: [...h.files.files.keys()] };
  };
  it("isSketchOnly: skici a pomocná geometrie ano, těleso / prázdný díl / sestava ne", () => {
    const d = (types: string[]) => ({ app: "mnastrojarna-cad", version: 2, name: "X", material: "ocel", features: types.map((type, i) => ({ id: `f${i}`, name: type, type })) }) as unknown as CadDoc;
    expect(isSketchOnly(d(["sketch"]))).toBe(true);
    expect(isSketchOnly(d(["sketch", "datum"]))).toBe(true);
    expect(isSketchOnly(d(["sketch", "extrude"]))).toBe(false);
    expect(isSketchOnly(d([]))).toBe(false);
  });
  it("formáty auto: ⚠ out.no-body, .mncad zapsán, běh OK; výslovné --formats step = ✗", async () => {
    const a = await cli('nový díl "A"\nskica XY: kružnice 10');
    expect(a.rb.entries.filter((e) => e.code === "build.failed")).toEqual([]);
    expect(a.rb.entries.filter((e) => e.code === "out.no-body").map((e) => `${e.level} ${e.text}`)).toEqual(["warn díl bez tělesa (jen skici / pomocná geometrie) – nezapsáno: STEP; těleso: vysunout / rotovat …"]);
    expect(a.rb.count("error")).toBe(0);
    expect(a.files).toEqual(["A.mncad"]);
    const b = await cli('nový díl "B"\nskica XY: kružnice 10', { formats: ["step"] });
    expect(b.rb.entries.find((e) => e.code === "out.no-body")?.level).toBe("error");
    expect(b.files).toEqual([]);
  });
});

describe("R4O2-17: volby SET* z MAPA_ROZHRANI mají textovou cestu `nastavení <klíč> <hodnota>` (kód je v pořádku, mapa je zastaralá)", () => {
  const P = (line: string) => parseSettingsCommand(line.match(/"[^"]*"|\S+/g)!.map((t) => t.replace(/^"|"$/g, ""))) as SettingsCmd;
  it("české popisky řádků SETS-001, SETV-010, SETG-013, SETF-001, SETD-012 → klíč a hodnota", () => {
    expect(P("nastavení přichytávat k mřížce ne")).toMatchObject({ kind: "settings", op: "set", key: "snapGrid", value: false });
    expect(P("nastavení kvalita sítě jemná")).toMatchObject({ kind: "settings", op: "set", key: "meshQuality", value: "fine" });
    expect(P("nastavení potvrzovat mazání ne")).toMatchObject({ kind: "settings", op: "set", key: "confirmDelete", value: false });
    expect(P("nastavení ptát se ne")).toMatchObject({ kind: "settings", op: "set", key: "askWhereToSave", value: false });
    expect(P("nastavení razítko kompaktní")).toMatchObject({ kind: "settings", op: "set", key: "titleTemplate", value: "compact" });
  });
});
