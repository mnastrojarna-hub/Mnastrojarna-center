/**
 * Vlna 24, kolo 4, stopa a2 – textové cesty se skutečným jádrem přes engine (cesta textem = CLI / HTTP / konzole):
 *  – MES-001: `měřit E1` vrátí jako text tytéž údaje, které tlačítko Kopírovat výsledky dá do schránky (panel měření),
 *  – CAT-002…006: `katalog …` provede engine sám (i bez aplikace), `normálie …` přibude do nedávno použitých,
 *  – ZO-015/018/019, NA-003: bez 3D okna ℹ ui.no-view; TV-035 `smazat výběr` bez aplikace ✗ host.app-only (nikdy tiše),
 *  – SK-BG: `podklad …` jde cestou úprav skici i v CLI (skica bez podkladu → „=“ výpis / ✗ s návodem).
 */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { loadLibRecent } from "../library";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const nums = (s: string) => [...s.replace(/−/g, "-").matchAll(/-?\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(",", ".")));

describe("a2 (kolo 4): textové cesty přes engine se skutečným jádrem", async () => {
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  // záznamy řádku (i sloučené „L3,L4,L5 ×3“); text + podrobnosti (lokalizované řádky měření / výpisu)
  const at = (r: Awaited<ReturnType<typeof runScript>>, line: number) => r.entries.filter((e) => e.line === line || e.lines?.includes(line)).map((e) => ({ ...e, text: [e.text, e.detail ?? ""].join("\n") }));

  it("MES-001: měřit E1 = údaje panelu měření (Kopírovat výsledky) jako text", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, ["nový díl Kvádr", "kvádr 20 34 20 v 0 -34 0", "měřit E1"].join("\n"), host());
    expect(r.entries.filter((e) => e.level === "error"), JSON.stringify(r.entries)).toEqual([]);
    const text = at(r, 3).map((e) => e.text).join("\n");
    expect(text).toMatch(/E1: úsečka · délka 20 mm · z \[0; -34; 0\] do \[0; -34; 20\]/);
    // panel měření (cad.measureEnt) nad týmž tělesem: řádky, které tlačítko kopíruje „klíč<TAB>hodnota“
    await kernel.build(ws.present());
    const gui = await kernel.measureEnt({ src: { kind: "part" }, ref: { kind: "edge", index: 0 } }, null);
    const copy = new Map(gui.rows.map(([k, v]) => [k, v]));
    expect(nums(copy.get("Délka") ?? "")).toEqual([20]);
    const tn = nums(text);
    for (const k of ["Začátek", "Konec"]) for (const v of nums(copy.get(k) ?? "")) expect(tn.some((t) => Math.abs(t - v) < 1e-6), `${k} ${v} v „${text}“`).toBe(true);
  }, 240_000);

  it("CAT: katalog bez aplikace (engine), normálie přibude do nedávno použitých", async () => {
    const r = await runScript(new MemoryWorkspace(), ["katalog hledat m8x30", "katalog kategorie ložiska", "katalog oblíbené přidat ISO 4762", "katalog oblíbené", "normálie M8x30", "katalog nedávné", "katalog oblíbené odebrat iso4762"].join("\n"), host());
    expect(r.entries.filter((e) => e.level === "error"), JSON.stringify(r.entries)).toEqual([]);
    expect(at(r, 1).map((e) => e.text).join("\n")).toMatch(/id iso4762/);
    expect(at(r, 2).map((e) => e.text).join("\n")).toMatch(/kategorie „Ložiska“/);
    expect(at(r, 3).map((e) => e.text).join("\n")).toMatch(/přidána rodina/);
    expect(at(r, 4).map((e) => e.text).join("\n")).toMatch(/id iso4762/);
    expect(at(r, 6).map((e) => e.text).join("\n")).toMatch(/ISO 4762 – M8×30/);
    expect(loadLibRecent()[0].designation).toMatch(/ISO 4762 – M8×30/);
  }, 240_000);

  it("bez 3D okna: volby zobrazení a filtr ℹ ui.no-view, smazat výběr ✗ host.app-only", async () => {
    const r = await runScript(new MemoryWorkspace(), ["nový díl K", "kvádr 10 10 10", "zobraz pravoúhlá", "zobraz pozadí bílé", "zobraz myš touchpad", "filtr plocha", "smazat výběr"].join("\n"), host());
    for (const l of [3, 4, 5, 6]) expect(at(r, l).map((e) => e.code), `řádek ${l}`).toContain("ui.no-view");
    const del = at(r, 7);
    expect(del.map((e) => e.code)).toContain("host.app-only");
    expect(del.find((e) => e.code === "host.app-only")?.level).toBe("error");
    expect(del.map((e) => e.text).join(" ")).toMatch(/smazat <prvek>.*deleteFace/);
  }, 240_000);

  it("SK-BG: podklad v CLI jde cestou úprav skici (skica bez podkladu: výpis „=“, změna ✗ s návodem)", async () => {
    const r = await runScript(new MemoryWorkspace(), ["nový díl S", "skica XY: obdélník 24 12", "podklad", "podklad posun 5 0"].join("\n"), host());
    expect(at(r, 3).map((e) => e.text).join(" ")).toMatch(/nemá podklad – vložíte ho ve skicáři tlačítkem Podklad/);
    const e4 = at(r, 4);
    expect(e4.some((e) => e.level === "error" && /nemá podklad/.test(e.text)), JSON.stringify(e4)).toBe(true);
  }, 240_000);
});
