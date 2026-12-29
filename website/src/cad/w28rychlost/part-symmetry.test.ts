import { beforeAll, describe, expect, it } from "vitest";
import { testKit } from "../w26vykres/testkit";
import type { CadDoc } from "../types";
import { partSymmetry, symmetricKey } from "./part-symmetry";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);
const doc = async (lines: string[]) => (await run(['nový díl "D"', ...lines])).ws.present() as CadDoc;

const DISC = ["skica XZ: čára -10 20 10 20 10 60 -10 60 uzavřít", "rotovat osa X"];
describe("souměrnost dílu z postupu", () => {
  it("disk s drážkami a dírami = největší společný počet výsečí", async () => {
    expect(partSymmetry(await doc(DISC))).toEqual({ axis: 0, n: 0 });
    const d = await doc([...DISC, "kvádr 40 6 20 v -20 -3 50 odebrat", "pole kruhové 12 osa X", "válec 5 40 v -20 0 30 osa X odebrat", "pole kruhové 8 osa X"]);
    expect(partSymmetry(d)).toEqual({ axis: 0, n: 4 });
  });
  it("co není jisté, není souměrné", async () => {
    const box = "kvádr 40 6 20 v -20 -3 50 odebrat";
    expect(partSymmetry(await doc([...DISC, box]))).toBeNull(); // jedna drážka
    expect(partSymmetry(await doc([...DISC, box, "pole kruhové 6 osa X", box]))).toBeNull(); // drážka navíc
    const d = await doc([...DISC, box, "pole kruhové 6 osa X"]);
    expect(partSymmetry(d)?.n).toBe(6);
    const p = (x: object): CadDoc => ({ ...d, features: d.features.map((f) => (f.type === "pattern" ? { ...f, ...x } : f)) as CadDoc["features"] });
    expect(partSymmetry(p({ skip: [2] }))).toBeNull();
    expect(partSymmetry(p({ angle: 180 }))).toBeNull();
    expect(partSymmetry(p({ center: [0, 1, 0] }))).toBeNull();
    expect(partSymmetry({ ...d, bindings: { "x:count": "n" } })).toBeNull();
  });
  it("klíč polohy: stejný po celé výseči, jiný jinde", () => {
    // souměrný díl je A (těleso obíhá kolem něj), nebo B (otáčí se na místě) – opačná poloha
    const pose = (deg: number, r = 100, side = false): number[] => {
      const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
      return side ? [1, 0, 0, 0, c, s, 0, -s, c, -7, 0, -r] : [1, 0, 0, 0, c, -s, 0, s, c, 7, -s * r, c * r];
    };
    for (const side of [false, true]) {
      const key = (deg: number, r?: number) => symmetricKey(pose(deg, r, side), { axis: 0, n: 12 }, side);
      for (let k = 0; k < 12; k++) for (const o of [0, 11.5]) expect(key(o + k * 30)).toBe(key(o));
      expect(key(10)).not.toBe(key(0));
      expect(key(30, 100.001)).not.toBe(key(0));
      expect(symmetricKey(pose(17.3, 100, side), { axis: 0, n: 0 }, side)).toBe(symmetricKey(pose(201, 100, side), { axis: 0, n: 0 }, side));
    }
  });
});

const BLADE = ['nový díl "Lopatka"', "kvádr 18 5.8 40 v -9 -2.9 51"];
const asm = (blade: string[], disc: string[]) => [...blade, 'nový díl "Disk"', ...disc, 'nová sestava "Kolo"', 'vložit "Lopatka" v 0 0 0', 'sestava pole "Lopatka" kruhové 12 osa X', 'vložit "Disk" v 0 0 0'];
const SLOTS = [...DISC, "kvádr 40 6 20 v -20 -3 50 odebrat", "pole kruhové 12 osa X"];
describe("kolize souměrného dílu", () => {
  const both = async (lines: string[]) => {
    const { interference, clearInterferenceCache } = await import("../asm-kernel");
    const d = (await run(lines)).ws.present();
    const slow = await interference(d, 1e-3, { full: true });
    clearInterferenceCache();
    return { slow, fast: await interference(d) };
  };
  const list = (r: { a: string; b: string; volume: number; at?: number[]; box?: number[][] }[]) => r.map((x) => [x.a, x.b, x.volume.toFixed(3), x.at?.map((v) => (Math.round(v * 1e3) / 1e3 || 0).toFixed(3)).join(), x.box?.flat().map((v) => (Math.round(v * 1e2) / 1e2 || 0).toFixed(2)).join()]);
  it("lopatky v drážkách: jeden výpočet místo dvanácti, žádná kolize", async () => {
    const q = await both(asm(BLADE, SLOTS));
    expect(list(q.fast)).toEqual(list(q.slow));
    expect(q.fast).toHaveLength(0);
    expect(q.fast.stats.exact + (q.fast.stats.meshed ?? 0)).toBeLessThanOrEqual(3);
  }, 90000);
  it("širší lopatka: všech dvanáct kolizí se stejným objemem i místem jako po jedné", async () => {
    const q = await both(asm(['nový díl "Lopatka"', "kvádr 18 7 40 v -9 -3.5 51"], SLOTS));
    expect(q.fast.filter((x) => x.volume > 1)).toHaveLength(12);
    expect(list(q.fast)).toEqual(list(q.slow));
    expect(q.fast.stats.exact).toBeLessThanOrEqual(3);
  }, 90000);
  it("disk vložený dřív než lopatky a jedna drážka chybí → kolize jen u ní", async () => {
    const odd = [...DISC, ...[...Array(11)].map((_, i) => `kvádr 40 6 20 v -20 -3 50 odebrat`).slice(0, 1), "pole kruhové 12 osa X 330"];
    const q = await both(asm(BLADE, odd));
    expect(list(q.fast)).toEqual(list(q.slow));
  }, 90000);
});
