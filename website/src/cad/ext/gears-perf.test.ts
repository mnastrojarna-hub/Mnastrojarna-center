/**
 * Kola a ozubení – výkon (štědré meze ze zadání, stroj se 4 jádry sdílený s dalšími agenty). Měří se `buildDoc` = stavba
 * prvku + síť pro zobrazení, tedy to, na co uživatel čeká. Mezipaměť těles kol se před každým měřením vyprázdní.
 */
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc, buildShape } from "../build";
import { gearProfile, gearValidate, type GearData } from "../gears";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import { clearGearCache } from "./gears";
import "./index";
import "../feat/index";
import { cpuTimeAsync, machineLoad, measureAgainstBudget, perfText, timeOnce } from "../w25mcpx/perf-budget";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

let n = 0;
const doc = (ext: string, data: GearData): CadDoc => ({ ...emptyDoc(`Výkon ${++n}`), features: [{ id: `p${n}`, name: "Kolo", type: "ext", ext, data } as unknown as Feature] });
/**
 * kolo 12 (mcpx): STROJOVÝ čas hlavního vlákna (process.threadCpuUsage) místo nástěnného – pod zátěží celé sady čeká vlákno ve frontě plánovače
 * a nástěnný čas jedné stavby roste i 3×; meze `budget(ms)` se navíc přepočtou zátěží stroje (kalibrace, nejvýš 4×).
 * Skutečné zpomalení stavby strojový čas zvýší → test padne (umělé zpomalení: w25mcpx/perf-budget.test.ts).
 */
let load = 1;
const budget = (ms: number) => ms * load;
beforeEach(() => {
  load = machineLoad();
});
async function timed(ext: string, data: GearData) {
  clearGearCache();
  const { ms, value: res } = await cpuTimeAsync(() => buildDoc(doc(ext, data)));
  expect(res.status.every((s) => s.ok), JSON.stringify(res.status)).toBe(true);
  console.info(`výkon ${ext} ${JSON.stringify(data)}: ${ms.toFixed(0)} ms strojového času (zátěž ${load.toFixed(2)}×), ${res.metrics?.faces ?? "?"} ploch`);
  return ms;
}
/** jen stavba prvku (bez sítě pro zobrazení) – to, co měří revize jako „Vytvořit“ */
async function timedBuild(ext: string, data: GearData) {
  clearGearCache();
  const { ms, value: res } = await cpuTimeAsync(() => buildShape(doc(ext, data), Infinity, { noCache: true }));
  expect(res.status.every((s) => s.ok), JSON.stringify(res.status)).toBe(true);
  console.info(`výkon stavby ${ext} ${JSON.stringify(data)}: ${ms.toFixed(0)} ms strojového času (zátěž ${load.toFixed(2)}×)`);
  return ms;
}

describe("výkon stavby kol (stavba + síť)", () => {
  it("čelní m 2 z 200 b 20 < 5 s; z 24 < 1 s", async () => {
    expect(await timed("gear.spur", { z: 200 })).toBeLessThan(budget(5000));
    expect(await timed("gear.spur", { z: 24 })).toBeLessThan(budget(1000));
  }, 60_000);
  it("šikmé β 20°: z 60 < 10 s, z 200 < 10 s", async () => {
    expect(await timed("gear.helical", { z: 60, beta: 20 })).toBeLessThan(budget(10_000));
    expect(await timed("gear.helical", { z: 200, beta: 20 })).toBeLessThan(budget(10_000));
  }, 120_000);
  it("řetězové 08B z 60 triplex < 5 s, kotouč cykloreduktoru N 40 < 3 s, šnekové kolo z 30 < 10 s", async () => {
    expect(await timed("gear.sprocket", { chain: "08B", z: 60, rows: 3 })).toBeLessThan(budget(5000));
    expect(await timed("gear.cyclodisc", { N: 40, pinCircle: 120, pinD: 6, e: 1 })).toBeLessThan(budget(3000));
    // šnekové kolo: dřív se hrdlo (toroid) odebíralo booleovskou operací přes všechny boky – stavba ~8 s. Vlna 24 kolo 4 (x3b):
    // obálka šneku, vnější obrys hrdla leží rovnou v řezech záplat – bez booleovské operace, stavba ~1–3 s
    expect(await timedBuild("gear.wormwheel", {})).toBeLessThan(budget(10_000));
  }, 120_000);
  it("stavba výchozího šikmého, šípového, kuželového, hypoidního kola a šneku (bez sítě) < 2,5 s – bez integrace objemu přes B-splinové boky", async () => {
    // nález revize: 2,2–2,9 s jen za stavbu – dvakrát integrace objemu (orientace sešitého pláště a kontrola tělesa) po ~0,5 s;
    // teď 0,5–1 s na stroji se zátěží 3–6
    for (const ext of ["gear.helical", "gear.herringbone", "gear.bevel", "gear.hypoid", "gear.worm"]) expect(await timedBuild(ext, {}), ext).toBeLessThan(budget(2500));
  }, 120_000);
  it("vnitřní soukolí: řešení včetně 2D kontroly záběru a hledání zkrácení hlavy věnce < 1 s", async () => {
    const { solvePair } = await import("../gears");
    for (const values of [{}, { z1: 25, z2: 40 }, { z1: 30, z2: 140, m: 1 }]) {
      const ms = timeOnce(() => solvePair({ kind: "internal", values }));
      console.info(`výkon soukolí vnitřní ${JSON.stringify(values)}: ${ms.toFixed(0)} ms`);
      expect(ms).toBeLessThan(budget(1000));
    }
  });
  it("matematika (kontrola + výpočet + profil) pro živý náhled < 5 ms (medián, mez přepočtená zátěží stroje)", () => {
    // kolo 12 (mcpx): dřív průměr 20 opakování proti absolutním 5 ms – pod zátěží celého vitestu 5,08–5,39 ms (GC, plánovač).
    // Medián strojového času 31 opakování prokládaných kalibrací (w25mcpx/perf-budget.ts); skutečné zpomalení chytí perf-budget.test.ts.
    for (const [ext, data] of [["gear.spur", { z: 24 }], ["gear.helical", { z: 60 }], ["gear.sprocket", { z: 19 }], ["gear.cycloid", {}], ["gear.hypoid", {}]] as const) {
      const res = measureAgainstBudget(() => {
        gearValidate(ext, data);
        gearProfile(ext, data);
      }, 5);
      console.info(`výkon matematiky ${perfText(ext, res)}`);
      expect(res.median, perfText(ext, res)).toBeLessThan(res.limit);
    }
  });
});
