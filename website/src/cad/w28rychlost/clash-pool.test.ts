import { describe, expect, it } from "vitest";
import { clearInterferenceCache } from "../asm-clash";
import type { AsmComponent, BuildResult, CadDoc } from "../types";
import { testKit } from "../w26vykres/testkit";
import type { ClashOpts } from "../w26pohyb/clash-opts";
import { clashTogether, helperParts, nextLot, shareOf, type ClashHelper } from "./clash-pool";

const base = { app: "mnastrojarna-cad", version: 2, material: "ocel" } as const;
const box = (name: string, size: number[]): CadDoc => ({ ...base, name, kind: "part", features: [{ id: "p", type: "box", name: "Kvádr 1", size, position: [0, 0, 0], centered: false, mode: "new" }] }) as unknown as CadDoc;
const pin = (name: string, radius: number): CadDoc => ({ ...base, name, kind: "part", features: [{ id: "v", type: "cylinder", name: "Válec 1", radius, height: 40, position: [0, 0, -10], axis: "Z", mode: "new" }] }) as unknown as CadDoc;
let n = 0;
const comp = (doc: CadDoc, position: number[]): AsmComponent => ({ id: `k${++n}`, name: `${doc.name} ${n}`, source: { kind: "part", doc }, placement: { position, rotation: [0, 0, 0] } }) as unknown as AsmComponent;

/** deska, 24 čepů v ní (každý v jiné poloze) a 6 čepů mimo */
const assembly = (): CadDoc => {
  const d = box("Deska", [260, 80, 20]);
  const kinds = [pin("Čep A", 4), pin("Čep B", 5.5), pin("Čep C", 3)];
  const comps = [comp(d, [0, 0, 0])];
  for (let i = 0; i < 24; i++) comps.push(comp(kinds[i % 3], [10 + i * 10 + i * 0.013, i % 2 ? 20 : 60.7, i % 4]));
  for (let i = 0; i < 6; i++) comps.push(comp(kinds[i % 3], [20 + i * 30, 200, 0]));
  return { ...base, name: "S", kind: "assembly", features: [], components: comps } as unknown as CadDoc;
};
const list = (r: { aPath?: string[]; bPath?: string[]; volume: number }[]) => r.map((h) => `${h.aPath}|${h.bPath}|${h.volume.toFixed(4)}`).sort();

/** VE28-09: kolize velké sestavy na víc jádrech – stejný výsledek jako na jednom */
describe("kolize na víc výpočetních jádrech", () => {
  it("podíly pokryjí každou jednotku právě jednou, bez ohledu na pořadí, a žádná není přetížená", () => {
    const units = Array.from({ length: 200 }, (_, i) => ({ a: "skříň", b: `p${i % 7}`, unit: `u${i % 150}-${i % 7}` }));
    const s = shareOf(units, 3);
    expect(s.size).toBe(new Set(units.map((u) => u.unit)).size);
    const load = [0, 1, 2].map((k) => [...s.values()].filter((v) => v === k).length);
    expect(Math.max(...load)).toBeLessThan((s.size / 3) * 1.1);
    // lopatky jedné skříně zůstanou v sousedních dávkách
    const two = shareOf(Array.from({ length: 60 }, (_, i) => ({ a: i % 2 ? "A" : "B", b: `p${i % 2}${i % 6}`, unit: `u${i}` })), 4);
    const lotsOf = (k: number) => new Set([...two].filter(([u]) => +u.slice(1) % 2 === k).map(([, l]) => l));
    expect([lotsOf(0).size, lotsOf(1).size]).toEqual([2, 2]);
    expect([...shareOf([...units].reverse(), 3)].sort().map(([u]) => u)).toEqual([...s].sort().map(([u]) => u));
  });

  it("další dávka: sousední, jinak prostředek největšího volného úseku", () => {
    expect(nextLot([true, true, true, true], -1)).toBe(0);
    expect(nextLot([false, true, true, true], -1)).toBe(2);
    expect(nextLot([false, true, false, true], 0)).toBe(1);
    expect(nextLot([true, false, false, true, true, true], 2)).toBe(3);
    expect(nextLot([false, false], 0)).toBe(-1);
  });

  it("sestavu rozdělí a složí stejný seznam; spadlé pomocné jádro nic neztratí", async () => {
    const { kernel } = await testKit();
    const doc = assembly();
    clearInterferenceCache();
    const one = list(await kernel.interference(doc, { full: false } as ClashOpts));
    expect(one.length).toBe(24);
    for (const broken of [false, true]) {
      // v testu běží všechna jádra v jednom procesu: podíly se počítají po sobě a mezi nimi se zapomene vše spočtené
      let turn = Promise.resolve() as Promise<unknown>;
      const shares: number[] = [];
      const alone = (d: CadDoc, o?: ClashOpts) => {
        const r = turn.then(async () => {
          clearInterferenceCache();
          const x = await kernel.interference(d, { ...o, ...(o?.share ? { ms: undefined } : {}) } as ClashOpts);
          if (o?.share) shares.push(x.length);
          return x;
        });
        turn = r.catch(() => {});
        return r;
      };
      let shut = 0;
      const make = (): ClashHelper => ({ asmKnow: async () => { if (broken) throw new Error("paměť"); }, interference: alone, shutdown: () => void shut++ });
      const parts = helperParts(doc, () => undefined as unknown as BuildResult);
      expect(parts.length).toBe(4);
      const left: number[] = [];
      const res = await clashTogether({ main: { interference: alone }, doc, parts, helpers: 2, make, stopped: () => false, onLeft: (x) => left.push(x) });
      expect(shut).toBe(2);
      // hlavní jádro na konci dopočítá, co chybí (tady po zapomenutí i svůj vlastní podíl)
      let all = res;
      while (all.stats?.openCount) all = await kernel.interference(doc, { ms: 1500 });
      expect(list(all)).toEqual(one);
      expect(shares.length).toBeGreaterThanOrEqual(36);
      expect(shares.reduce((a, x) => a + x, 0)).toBe(24);
      if (!broken) {
        expect(res.stats?.seeded ?? 0).toBeGreaterThan(8);
        expect(left.at(-1)).toBe(0);
      }
    }
  }, 120_000);

  it("„Přerušit“ skončí hned, i když pomocné jádro ještě počítá", async () => {
    const doc = assembly();
    let stop = false;
    const done = Object.assign([], { stats: { pairs: 0, culled: 0, exact: 0, reused: 0, undetermined: 0 } });
    const t0 = Date.now();
    setTimeout(() => (stop = true), 50);
    await clashTogether({ main: { interference: async () => done }, doc, parts: [], helpers: 1, make: () => ({ asmKnow: async () => {}, interference: () => new Promise(() => {}), shutdown: () => {} }), stopped: () => stop });
    expect(Date.now() - t0).toBeLessThan(1500);
  });
});
