/** LT28-19 (skutečné jádro): podsestava otáčená jako celek – kolize uvnitř jsou v každé poloze tytéž a znovu se nepočítají */
import { beforeAll, expect, it } from "vitest";
import { clearInterferenceCache, interference } from "../asm-clash";
import { emptyDoc, type AsmComponent, type CadDoc } from "../types";
import { realKernel } from "../w26drobnosti/real-run";
import { box, comp, cyl, part } from "../w26pohyb/clash-fixture";

beforeAll(async () => void (await realKernel()), 60_000);

it("kroky pohybu podsestavy převezmou všechny vnitřní dvojice z první polohy", async () => {
  // devět kolíků v liště na kružnici kolem osy X (jako lišty v kole podvozku) – obecné úhly, na hraně zaokrouhlení klíče dvojice
  const ring = (d: CadDoc, r: number, n: number, x = 0) => Array.from({ length: n }, (_, i) => comp(`${d.name}${i}`, d, [x, -r * Math.sin((i * 2 * Math.PI) / n), r * Math.cos((i * 2 * Math.PI) / n)], [(i * 360) / n, 0, 0]));
  const inner = { ...emptyDoc("Kolo"), kind: "assembly", components: [...ring(part("L", [box("b", [-60, -10, -6], [120, 20, 12]), cyl("d", [0, 0, -7], 4, 20, "cut")]), 249.5, 9), ...ring(part("S", [cyl("c", [0, 0, -12], 4.3, 30)]), 249.50000005, 9, 1.00000005)] } as unknown as CadDoc;
  const nested: CadDoc = { ...emptyDoc("Obal"), kind: "assembly", components: [{ id: "v", name: "Vnitřní", source: { kind: "asm", doc: inner }, placement: { position: [13.7, -8.1, 2.9], rotation: [0, 33.3, 0] } } as AsmComponent] };
  const at = (deg: number): CadDoc => ({ ...emptyDoc("S"), kind: "assembly", components: [{ id: "p", name: "Noha", source: { kind: "asm", doc: nested }, placement: { position: [2200 * Math.sin((deg * Math.PI) / 180), 0, 2200 * (1 - Math.cos((deg * Math.PI) / 180))], rotation: [0, -deg, 0] } } as AsmComponent] });
  clearInterferenceCache();
  const first = await interference(at(0));
  expect(first.length).toBeGreaterThan(0);
  expect(first.stats.exact).toBeGreaterThan(0);
  const vols = first.map((x) => x.volume);
  const angles = [5, 10, 15, 20, 25, 30, 35, 40, 45];
  // obálky podle světových os se s natočením mění, v první řadě poloh smí přibýt pár dvojic poprvé (jen vyloučené sítí)
  for (const deg of angles) expect((await interference(at(deg))).map((x) => x.volume), `${deg}°`).toEqual(vols);
  for (const deg of angles) {
    const r = await interference(at(deg + 0.5));
    expect(r.stats.exact + (r.stats.meshed ?? 0), `${deg}°`).toBe(0);
    expect(r.map((x) => x.volume)).toEqual(vols);
  }
}, 120_000);
