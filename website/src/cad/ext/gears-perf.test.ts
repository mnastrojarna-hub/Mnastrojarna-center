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
import { measureRatio, measureRatioAsync, ratioText } from "../w25msg4/perf-ratio";
import { median } from "../w25mcpx/perf-budget";
import { judgePerf, perfBudget, perfKey, PERF_SLOWDOWN, recordPerf, repeatAsync, repeatSync, type PerfVerdict } from "../w25stab/gear-perf-ref";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

let n = 0;
const doc = (ext: string, data: GearData): CadDoc => ({ ...emptyDoc(`Výkon ${++n}`), features: [{ id: `p${n}`, name: "Kolo", type: "ext", ext, data } as unknown as Feature] });
/**
 * kolo 13 (msg4, bod 10): NORMOVANÝ čas = strojový čas hlavního vlákna ÷ souběžná kalibrace (táž CPU práce těsně před a po
 * stavbě, medián) × klidný referenční stav (w25msg4/perf-ratio.ts). Zátěž stroje zpomalí stavbu i kalibraci stejně → normovaný
 * čas se nemění. Kolo 14 (stab, bod 2): meze ze zadání (5 s, 10 s …) byly 2–7× nad skutečným časem – 2× zpomalení by prošlo.
 * Rozpočet je teď 1,5× referenčního normovaného času každého případu (w25stab/gear-perf-ref.ts, nejvýš mez ze zadání),
 * měří se medián 3 stavby a test hlídá i to, že 2× naměřený čas rozpočet překročí. `MCAD_PERF_SLOWDOWN=2` provede každou
 * měřenou práci 2× a očekává překročení u KAŽDÉHO případu (doklad zkoušky zpomalení).
 * Časový limit testu it(…, 600 s) NENÍ mez rychlosti, jen detektor zaseknutí (pod zátěží souběžných běhů trvá měření
 * 3× medián s kalibrací minuty). Rychlost hlídá výhradně referenční rozpočet výše: vlna 25 kolo 15 (drw6, bod 10) ověřeno
 * během `MCAD_PERF_SLOWDOWN=2 npx vitest run src/cad/ext/gears-perf.test.ts` – 6/6 testů prošlo, tj. každé `within`
 * (v režimu zpomalení ok = norm ≥ rozpočet) zachytilo 2× zpomalení u KAŽDÉHO případu. Kdo rozpočet uvolní, musí tuto
 * zkoušku zopakovat; když některý případ zpomalení nezachytí, test v tomto režimu selže.
 */
const RUNS = 3;
async function measured(key: string, specMs: number, build: () => Promise<{ status: { ok: boolean }[] }>) {
  const budget = perfBudget(key, specMs);
  const runs: { norm: number; text: string }[] = [];
  for (let i = 0; i < RUNS; i++) {
    clearGearCache();
    const r = await measureRatioAsync(() => repeatAsync(PERF_SLOWDOWN, build, clearGearCache), budget);
    expect(r.value.status.every((s) => s.ok), JSON.stringify(r.value.status)).toBe(true);
    // krátká kalibrace umí chytit chvilkové zrychlení procesoru, které dlouhá stavba nemá (1. 1. 2027: stavba 465–505 ms strojově,
    // nejrychlejší ze všech běhů, normovaně 552–672); přepočet proto čas jen zkracuje, 2× pomalejší kód dál neprojde
    runs.push({ norm: Math.min(r.norm, r.cpu), text: ratioText(key, r) });
  }
  const norm = median(runs.map((x) => x.norm));
  const v = judgePerf(key, norm, budget);
  recordPerf({ ...v, samples: runs.map((x) => x.norm) });
  console.info(`výkon ${key}: medián ${norm.toFixed(0)} ms / rozpočet ${budget.toFixed(0)} ms – ${v.reason} | ${runs.map((x) => x.text).join(" | ")}`);
  return v;
}
/** stavba + síť pro zobrazení (to, na co uživatel čeká) */
const timed = (ext: string, data: GearData, specMs: number) => measured(perfKey("doc", ext, data), specMs, () => buildDoc(doc(ext, data)));
/** jen stavba prvku (bez sítě pro zobrazení) – to, co měří revize jako „Vytvořit“ */
const timedBuild = (ext: string, data: GearData, specMs: number) => measured(perfKey("shape", ext, data), specMs, () => buildShape(doc(ext, data), Infinity, { noCache: true }));
const within = async (p: Promise<PerfVerdict>, what = "") => {
  const v = await p;
  expect(v.ok, `${what} ${v.key}: ${v.reason}`).toBe(true);
};

describe("výkon stavby kol (stavba + síť)", () => {
  it("čelní m 2 z 200 b 20 < 5 s; z 24 < 1 s", async () => {
    await within(timed("gear.spur", { z: 200 }, 5000));
    await within(timed("gear.spur", { z: 24 }, 1000));
  }, 600_000);
  it("šikmé β 20°: z 60 < 10 s, z 200 < 10 s", async () => {
    await within(timed("gear.helical", { z: 60, beta: 20 }, 10_000));
    await within(timed("gear.helical", { z: 200, beta: 20 }, 10_000));
  }, 600_000);
  it("řetězové 08B z 60 triplex < 5 s, kotouč cykloreduktoru N 40 < 3 s, šnekové kolo z 30 < 10 s", async () => {
    await within(timed("gear.sprocket", { chain: "08B", z: 60, rows: 3 }, 5000));
    await within(timed("gear.cyclodisc", { N: 40, pinCircle: 120, pinD: 6, e: 1 }, 3000));
    // šnekové kolo: dřív se hrdlo (toroid) odebíralo booleovskou operací přes všechny boky – stavba ~8 s. Vlna 24 kolo 4 (x3b):
    // obálka šneku, vnější obrys hrdla leží rovnou v řezech záplat – bez booleovské operace, stavba ~1–3 s
    await within(timedBuild("gear.wormwheel", {}, 10_000));
  }, 600_000);
  it("stavba výchozího šikmého, šípového, kuželového, hypoidního kola a šneku (bez sítě) < 2,5 s – bez integrace objemu přes B-splinové boky", async () => {
    // nález revize: 2,2–2,9 s jen za stavbu – dvakrát integrace objemu (orientace sešitého pláště a kontrola tělesa) po ~0,5 s;
    // teď 0,5–1 s na stroji se zátěží 3–6
    for (const ext of ["gear.helical", "gear.herringbone", "gear.bevel", "gear.hypoid", "gear.worm"]) await within(timedBuild(ext, {}, 2500), ext);
  }, 600_000);
  it("vnitřní soukolí: řešení včetně 2D kontroly záběru a hledání zkrácení hlavy věnce < 1 s", async () => {
    const { solvePair } = await import("../gears");
    // kolo 14: medián 9 dávek prokládaných kalibrací (dřív jedno měření – rozptyl 0,4–2,2× u téhož případu)
    for (const values of [{}, { z1: 25, z2: 40 }, { z1: 30, z2: 140, m: 1 }]) {
      const key = perfKey("pair", "", values);
      const budget = perfBudget(key, 1000);
      const r = measureRatio(repeatSync(PERF_SLOWDOWN, () => solvePair({ kind: "internal", values })), budget, { n: 9, warmup: 1 });
      const v = judgePerf(key, r.norm, budget);
      recordPerf({ ...v, samples: r.ratios.map((x) => x * (r.norm / r.ratio)) });
      console.info(`výkon ${ratioText(`soukolí vnitřní ${JSON.stringify(values)}`, r)} – ${v.reason}`);
      expect(v.ok, `${key}: ${v.reason}`).toBe(true);
    }
  }, 120_000);
  it("matematika (kontrola + výpočet + profil) pro živý náhled < 5 ms (medián normovaného času, bez přepočtu zátěží)", () => {
    // kolo 12 (mcpx): dřív průměr 20 opakování proti absolutním 5 ms – pod zátěží celého vitestu 5,08–5,39 ms (GC, plánovač).
    // Kolo 13 (msg4): medián poměru ke kalibraci prokládané ve stejném vlákně (w25msg4/perf-ratio.ts); 2× zpomalení chytí perf-ratio.test.ts.
    for (const [ext, data] of [["gear.spur", { z: 24 }], ["gear.helical", { z: 60 }], ["gear.sprocket", { z: 19 }], ["gear.cycloid", {}], ["gear.hypoid", {}]] as const) {
      const key = perfKey("math", ext, undefined);
      const budget = perfBudget(key, 5);
      const res = measureRatio(
        repeatSync(PERF_SLOWDOWN, () => {
          gearValidate(ext, data);
          gearProfile(ext, data);
        }),
        budget,
      );
      const v = judgePerf(key, res.norm, budget);
      recordPerf({ ...v, samples: res.ratios.map((x) => x * (res.norm / res.ratio)) });
      console.info(`výkon matematiky ${ratioText(ext, res)} – ${v.reason}`);
      expect(v.ok, `${key}: ${v.reason}`).toBe(true);
    }
  }, 60_000);
});
