/**
 * Kola a ozubení – výkon (štědré meze ze zadání, stroj se 4 jádry sdílený s dalšími agenty). Měří se `buildDoc` = stavba
 * prvku + síť pro zobrazení, tedy to, na co uživatel čeká. Mezipaměť těles kol se před každým měřením vyprázdní.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc, buildShape } from "../build";
import { gearProfile, gearValidate, type GearData } from "../gears";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import { clearGearCache } from "./gears";
import "./index";
import "../feat/index";
import { measureRatio, measureRatioAsync, normOnce, ratioText } from "../w25msg4/perf-ratio";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

let n = 0;
const doc = (ext: string, data: GearData): CadDoc => ({ ...emptyDoc(`Výkon ${++n}`), features: [{ id: `p${n}`, name: "Kolo", type: "ext", ext, data } as unknown as Feature] });
/**
 * kolo 13 (msg4, bod 10): NORMOVANÝ čas = strojový čas hlavního vlákna ÷ souběžná kalibrace (táž CPU práce těsně před a po
 * stavbě, medián) × klidný referenční stav (w25msg4/perf-ratio.ts). Zátěž stroje zpomalí stavbu i kalibraci stejně → normovaný
 * čas se nemění a rozpočty ze zadání platí BEZ násobení zátěží (kolo 12: mez × zátěž až 4× – na zatíženém stroji prošlo i 2–4×
 * pomalejší kód). Skutečné zpomalení stavby kalibraci nezmění → normovaný čas roste (2× zpomalení: w25msg4/perf-ratio.test.ts).
 * Časový limit testu (it(…, ms)) je druhá, hrubá mez rychlosti; globální testTimeout je jen detektor zaseknutí.
 */
async function timed(ext: string, data: GearData, budgetMs: number) {
  clearGearCache();
  const r = await measureRatioAsync(() => buildDoc(doc(ext, data)), budgetMs);
  expect(r.value.status.every((s) => s.ok), JSON.stringify(r.value.status)).toBe(true);
  console.info(`výkon ${ratioText(`${ext} ${JSON.stringify(data)}`, r)}, ${r.value.metrics?.faces ?? "?"} ploch`);
  return r;
}
/** jen stavba prvku (bez sítě pro zobrazení) – to, co měří revize jako „Vytvořit“ */
async function timedBuild(ext: string, data: GearData, budgetMs: number) {
  clearGearCache();
  const r = await measureRatioAsync(() => buildShape(doc(ext, data), Infinity, { noCache: true }), budgetMs);
  expect(r.value.status.every((s) => s.ok), JSON.stringify(r.value.status)).toBe(true);
  console.info(`výkon stavby ${ratioText(`${ext} ${JSON.stringify(data)}`, r)}`);
  return r;
}
const within = async (p: Promise<{ norm: number; budget: number; ok: boolean }>, what = "") => {
  const r = await p;
  expect(r.norm, `${what} normovaný ${r.norm.toFixed(0)} ms ≥ ${r.budget} ms`).toBeLessThan(r.budget);
};

describe("výkon stavby kol (stavba + síť)", () => {
  it("čelní m 2 z 200 b 20 < 5 s; z 24 < 1 s", async () => {
    await within(timed("gear.spur", { z: 200 }, 5000));
    await within(timed("gear.spur", { z: 24 }, 1000));
  }, 60_000);
  it("šikmé β 20°: z 60 < 10 s, z 200 < 10 s", async () => {
    await within(timed("gear.helical", { z: 60, beta: 20 }, 10_000));
    await within(timed("gear.helical", { z: 200, beta: 20 }, 10_000));
  }, 120_000);
  it("řetězové 08B z 60 triplex < 5 s, kotouč cykloreduktoru N 40 < 3 s, šnekové kolo z 30 < 10 s", async () => {
    await within(timed("gear.sprocket", { chain: "08B", z: 60, rows: 3 }, 5000));
    await within(timed("gear.cyclodisc", { N: 40, pinCircle: 120, pinD: 6, e: 1 }, 3000));
    // šnekové kolo: dřív se hrdlo (toroid) odebíralo booleovskou operací přes všechny boky – stavba ~8 s. Vlna 24 kolo 4 (x3b):
    // obálka šneku, vnější obrys hrdla leží rovnou v řezech záplat – bez booleovské operace, stavba ~1–3 s
    await within(timedBuild("gear.wormwheel", {}, 10_000));
  }, 120_000);
  it("stavba výchozího šikmého, šípového, kuželového, hypoidního kola a šneku (bez sítě) < 2,5 s – bez integrace objemu přes B-splinové boky", async () => {
    // nález revize: 2,2–2,9 s jen za stavbu – dvakrát integrace objemu (orientace sešitého pláště a kontrola tělesa) po ~0,5 s;
    // teď 0,5–1 s na stroji se zátěží 3–6
    for (const ext of ["gear.helical", "gear.herringbone", "gear.bevel", "gear.hypoid", "gear.worm"]) await within(timedBuild(ext, {}, 2500), ext);
  }, 120_000);
  it("vnitřní soukolí: řešení včetně 2D kontroly záběru a hledání zkrácení hlavy věnce < 1 s", async () => {
    const { solvePair } = await import("../gears");
    for (const values of [{}, { z1: 25, z2: 40 }, { z1: 30, z2: 140, m: 1 }]) {
      const r = normOnce(() => solvePair({ kind: "internal", values }), 1000);
      console.info(`výkon ${ratioText(`soukolí vnitřní ${JSON.stringify(values)}`, r)}`);
      expect(r.norm, ratioText("soukolí", r)).toBeLessThan(r.budget);
    }
  }, 20_000);
  it("matematika (kontrola + výpočet + profil) pro živý náhled < 5 ms (medián normovaného času, bez přepočtu zátěží)", () => {
    // kolo 12 (mcpx): dřív průměr 20 opakování proti absolutním 5 ms – pod zátěží celého vitestu 5,08–5,39 ms (GC, plánovač).
    // Kolo 13 (msg4): medián poměru ke kalibraci prokládané ve stejném vlákně (w25msg4/perf-ratio.ts); 2× zpomalení chytí perf-ratio.test.ts.
    for (const [ext, data] of [["gear.spur", { z: 24 }], ["gear.helical", { z: 60 }], ["gear.sprocket", { z: 19 }], ["gear.cycloid", {}], ["gear.hypoid", {}]] as const) {
      const res = measureRatio(() => {
        gearValidate(ext, data);
        gearProfile(ext, data);
      }, 5);
      console.info(`výkon matematiky ${ratioText(ext, res)}`);
      expect(res.norm, ratioText(ext, res)).toBeLessThan(res.budget);
    }
  }, 30_000);
});
