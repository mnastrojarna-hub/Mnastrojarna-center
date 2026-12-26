/**
 * Vlna 25 a15b – R8 pro kruhová pole (ISO 129-1: jeden výskyt + „n× … rovnoměrně“), poznámka „tvar … dle 3D modelu“
 * a ⚠ přerušení přes osu díry. Syntetická geometrie s neutrálními rozměry vymyšlenými pro tento test.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ringCalloutOk, ringText } from "../dim-pattern";
import { shapeByModelNoted } from "../dim-freeform";
import { freeStretch } from "../drawing-break-axes";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import type { DrawingAnnotation } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

describe("popis kruhového pole – čisté funkce", () => {
  const ring = { n: 12, name: "Pole 1", c: [0, 0, 0], dir: [0, 0, 1] } as never;
  // drážka: boky 63,435° k čelu (polovina šířky 1, hloubka 2) → V = 2·atan(1/2) = 53,13°
  const flank = (Math.atan2(2, 1) * 180) / Math.PI;
  const profile = { depth: 2, flank, vee: 180 - 2 * flank };
  const q = { pattern: { n: 12, c: [0, 0, 0], dir: [0, 0, 1], text: "", boxes: [[[12, -1, 0], [30, 1, 2]]], faces: [1], profile } } as never;
  const view = { key: "top", x0: 0, y0: 0, w: 100, h: 100, cam: { d: [0, 0, -1], x: [1, 0, 0] } } as never;
  const ann = (lines: string[], tip: [number, number]): DrawingAnnotation => ({ id: "x", type: "callout", view: "top", tip, at: [40, 0], lines }) as never;
  it("text popisu nese počet, profil a rovnoměrně", () => {
    expect(ringText({ ring, profile })).toBe("12× V 53,13° ↧2 rovnoměrně");
    expect(ringText({ ring })).toBe("12× rovnoměrně");
  });
  it("splněno jen se správným počtem, hloubkou, úhlem a šipkou na výskytu", () => {
    expect(ringCalloutOk(q, ann(["12× V 53,13° ↧2 rovnoměrně"], [20, 0]), [view])).toBe(true);
    expect(ringCalloutOk(q, ann(["12× V 53,13° ↧2 EQS"], [20, 0]), [view])).toBe(true);
    expect(ringCalloutOk(q, ann(["11× V 53,13° ↧2 rovnoměrně"], [20, 0]), [view])).toBe(false);
    expect(ringCalloutOk(q, ann(["12× V 60° ↧2 rovnoměrně"], [20, 0]), [view])).toBe(false);
    expect(ringCalloutOk(q, ann(["12× V 53,13° ↧2,5 rovnoměrně"], [20, 0]), [view])).toBe(false);
    expect(ringCalloutOk(q, ann(["12× V 53,13° ↧2"], [20, 0]), [view])).toBe(false);
    expect(ringCalloutOk(q, ann(["12× V 53,13° ↧2 rovnoměrně"], [5, 20]), [view])).toBe(false);
  });
  it("poznámka tvaru dle 3D modelu smí mít mezi slovy až dvě slova (cs/en/de)", () => {
    expect(shapeByModelNoted(["Tvar lopatek dle 3D modelu"])).toBe(true);
    expect(shapeByModelNoted(["Tvar dle 3D modelu"])).toBe(true);
    expect(shapeByModelNoted(["Shape of blades per 3D model"])).toBe(true);
    expect(shapeByModelNoted(["Form der Schaufeln nach 3D-Modell"])).toBe(true);
    expect(shapeByModelNoted(["tvar a b c dle 3D modelu"])).toBe(false);
    expect(shapeByModelNoted(["Hrany dle 3D modelu"])).toBe(false);
  });
  it("volný úsek přerušení mezi průřezy děr", () => {
    expect(freeStretch([{ c: 30, r: 6 }, { c: 70, r: 4 }], 30, 70)).toEqual([37, 65]);
    expect(freeStretch([{ c: 50, r: 30 }], 30, 70)).toBeNull();
  });
});

describe("jádro: pole drážek a přerušení přes osu díry", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  const text = (r: Awaited<ReturnType<typeof runScript>>, line: number) => r.entries.filter((e) => e.line === line).map((e) => `${e.text}\n${e.detail ?? ""}`).join("\n");

  const DISC = [
    'nový díl "Kotouč D"',
    "skica XZ: čára 8 0 30 0 30 10 8 10 uzavřít",
    "rotovat 360",
    "skica YZ odsazení 12: čára -1 0 1 0 0 2 uzavřít",
    "vysunout 18 odebrat",
    "pole kruhové 12 osa Z",
    "výkres A3 řez XZ",
    "výkres dokótovat",
    "výkres stav",
  ];
  it("dokótovat doplní „12× V 53,13° ↧2 rovnoměrně“ (hodnoty z modelu), R8 projde; bez popisu R8 chybí", async () => {
    const r = await runScript(new MemoryWorkspace(), DISC.join("\n"), host());
    const st = text(r, 9);
    // nezávisle ze skici: polovina šířky 1, hloubka 2 → V = 2·atan(1/2)
    const vee = ((2 * Math.atan(1 / 2) * 180) / Math.PI).toFixed(2).replace(".", ",");
    expect(st).toContain(`12× V ${vee}° ↧2 rovnoměrně`);
    expect(r.entries.some((e) => e.code === "drawing.dims-incomplete")).toBe(false);
    expect(st).not.toMatch(/×45°/); // průniky boků s čelem nejsou sražení
    const id = new RegExp(`(a\\d+) 12× V ${vee}`).exec(st)?.[1];
    expect(id).toBeTruthy();
    const r2 = await runScript(new MemoryWorkspace(), [...DISC, `výkres smazat ${id}`, "výkres stav"].join("\n"), host());
    const st2 = text(r2, 11);
    expect(r2.entries.some((e) => e.line === 11 && e.code === "drawing.dims-incomplete"), st2).toBe(true);
    expect(st2).toMatch(/12× V 53,13° ↧2 rovnoměrně/);
  });

  it("přerušení přes osy děr → ⚠ s radou volného úseku; přerušení mezi dírami bez ⚠", async () => {
    const base = ['nový díl "Deska B"', "kvádr 100 60 20", "díra 12 skrz v 30 30", "díra 8 skrz v 70 15", "díra 8 skrz v 70 45", "výkres A3 na šířku pohledy přední,horní"];
    const r = await runScript(new MemoryWorkspace(), [...base, "výkres přerušení přední x od 30 do 70"].join("\n"), host());
    const w = r.entries.filter((e) => e.line === 7 && e.level === "warn").map((e) => e.text).join("\n");
    expect(w).toMatch(/osou díry Ø12 \(x 30\), 2× Ø8 \(x 70\)/);
    expect(w).toMatch(/výkres přerušení smazat 1 a výkres přerušení přední x od 37 do 65/);
    const ok = await runScript(new MemoryWorkspace(), [...base, "výkres přerušení přední x od 40 do 60"].join("\n"), host());
    expect(ok.entries.filter((e) => e.line === 7 && e.level === "warn")).toEqual([]);
  });
}, 600_000);
