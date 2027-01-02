/** ZV28-07/08: místa chyb (kolize, překryv na listu) se souřadnicemi a obrázek s kroužkem bez prohlížeče. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatShort } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { setHostAssets } from "../host-assets";
import { setLang } from "../i18n";
import { makeKernelClient } from "../kernel-client";
import { decodePng } from "../title-logo";
import type { SheetPlace } from "./mista-listu";
import { pointsIn, spotsOf } from "./misto";
import { parseShowLine } from "./ukazat-zapis";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

/** deska s kótou ručně odsazenou přes text druhé (jako w25drw6/overlap-fix.test.ts) */
const LIST = ['nový díl "Deska"', "kvádr 60 40 8", "díra 3 skrz v 5 5", "díra 3 skrz v 9 5", "díra 3 skrz v 13 5", "díra 3 skrz v 5 9", "díra 3 skrz v 9 9", "díra 3 skrz v 13 9", "díra 4 skrz v 30 20", "díra 4 skrz v 34 20", "výkres A4 měřítko 1:1 pohledy přední,horní", "výkres dokótovat", 'výkres poznámka "Odmastit"', "výkres měřítko 1:2", "výkres A2", 'výkres upravit a9 posun="20 -10"', "výkres upravit a7 odsazení=12"];

/** červené body obrázku PNG a jejich obálka */
async function red(png: Uint8Array): Promise<{ w: number; h: number; n: number; box: [number, number, number, number] }> {
  const { w, h, rgba } = await decodePng(png);
  let n = 0;
  const box: [number, number, number, number] = [w, h, 0, 0];
  for (let i = 0; i < w * h; i++) {
    if (rgba[4 * i] !== 224 || rgba[4 * i + 1] !== 57 || rgba[4 * i + 2] !== 48) continue;
    const [x, y] = [i % w, Math.floor(i / w)];
    n++;
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  }
  return { w, h, n, box };
}

it("zápis příkazu a souřadnice ve větě", () => {
  expect(parseShowLine("ukázat chybu")).toEqual({});
  expect(parseShowLine("show error 2")).toEqual({ no: 2 });
  expect(parseShowLine("zeigen fehler 1")).toEqual({ no: 1 });
  expect(parseShowLine("ukázat rovinu")).toBeNull();
  expect(() => parseShowLine("ukázat chybu abc")).toThrow(/číslo místa/);
  expect(pointsIn("místo vady: F1 válec u [-36; 0; 9,5]")).toEqual([[-36, 0, 9.5]]);
});

describe("ukázat chybu", async () => {
  setLang("cs");
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (t: string, ws = new MemoryWorkspace(), strict = false) => {
    const files = memoryFileSink();
    const host: EngineHost = { kernel, files, inputs: memoryFileSource({}), now: () => Date.now() };
    const r = await runReport(ws, t, host, { strict });
    return { r, ws, files: files.files, short: formatShort(r, { budget: Infinity, notes: true }) };
  };

  it("kolize: souřadnice a obrázek s kroužkem; další běh téhož okna ji ukáže znovu", async () => {
    const a = await run(`nový díl "Deska"
kvádr 60 60 10
nový díl "Kostka"
kvádr 20 20 20
nová sestava "S"
vložit "Deska" ukotvit
vložit "Kostka" v 10 5 6
kolize
ukázat chybu`);
    const spots = spotsOf(a.r.entries);
    expect(spots.length, a.short).toBeGreaterThan(0);
    const c = spots.find((s) => s.code === "clash.real")!;
    expect(c.model![0].at[0]).toBeCloseTo(20, 1); // kostka 20 × 20 od rohu v [10; 5]
    expect(a.short).toMatch(/= L9 spots n=\d+/);
    expect(a.short).toMatch(/no=1 code=clash\.real line=8 doc="S" at=20,15,\d/);
    const png = [...a.files].find(([n]) => /chyba-1\.png$/.test(n))![1].data;
    if (process.env.ZV28_OUT) fs.writeFileSync(path.join(process.env.ZV28_OUT, "kolize.png"), png);
    const p = await red(png);
    expect([p.w, p.h]).toEqual([1600, 800]);
    expect(p.n).toBeGreaterThan(300);
    // vpravo je místo přiblížené: kroužek má střed uprostřed pravé poloviny
    const again = await run("ukázat chybu 1", a.ws);
    expect(again.short).toMatch(/no=1 code=clash\.real/);
    expect([...again.files.keys()].some((n) => /chyba-1\.png$/.test(n))).toBe(true);
    expect((await run("ukázat chybu 99", a.ws)).short).toMatch(/n=\d+/);
  }, 120_000);

  it("přísný běh zastavený chybou ukáže místo i tak (řádka je až za chybou)", async () => {
    const a = await run('nový díl "V"\nkvádr 40 30 10\nzkosit 7\nukázat chybu', undefined, true);
    expect(a.short).toMatch(/STOP/);
    expect(a.short).toMatch(/= L4 spots n=1/);
    expect([...a.files.keys()]).toEqual(["V_chyba-1.png"]);
  }, 60_000);

  it("výkres: překryv má list, pohled, polohu a obrázek listu s kroužkem na tomtéž místě", async () => {
    const a = await run([...LIST, "výkres stav", "ukázat chybu"].join("\n"));
    const e = a.r.entries.find((x) => x.code === "drawing.overlap" && (x.data as { places?: unknown })?.places);
    expect(e, a.short).toBeTruthy();
    const pl = (e!.data as { places: SheetPlace[] }).places;
    expect(pl[0]).toMatchObject({ sheet: expect.any(String), x: expect.any(Number), y: expect.any(Number) });
    expect(e!.text).toMatch(/místa na listu „.+“ \(mm zleva; shora\): 1\) .*\[\d+(,\d)?; \d+(,\d)?\]/);
    const no = spotsOf(a.r.entries).find((s) => s.sheet)!.no;
    const png = [...a.files].find(([n]) => n.endsWith(`chyba-${no}.png`))![1].data;
    if (process.env.ZV28_OUT) fs.writeFileSync(path.join(process.env.ZV28_OUT, "list.png"), png);
    const p = await red(png);
    expect(p.w).toBe(2400);
    expect(p.n).toBeGreaterThan(300);
  }, 120_000);

  it("běh bez chyby to řekne", async () => {
    expect((await run('nový díl "D"\nkvádr 10 10 10\nukázat chybu')).short).toMatch(/spots n=0/);
  }, 60_000);
});
