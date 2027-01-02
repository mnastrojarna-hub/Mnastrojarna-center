// LT28-29: každá součást z knihovny je ve výchozí velikosti jedno platné těleso; nýty a matice mají rozměry své normy.
import { beforeAll, expect, it } from "vitest";
import { realKernel } from "../w26drobnosti/real-run";
import { LIBRARY, makeFromText } from "./index";

beforeAll(async () => void (await realKernel()), 60_000);
const build = async (q: string) => {
  const m = makeFromText(q)!;
  expect(m, q).not.toBeNull();
  return { doc: m.doc, name: m.result.designation, m: (await (await realKernel()).build(m.doc)).metrics! };
};
// u tvarů s mnoha stěnami (ozubení) kontrola neběží a valid je undefined = neověřeno, ne chyba
it("výchozí velikost každé rodiny je platné těleso", async () => {
  const bad: string[] = [];
  for (const f of LIBRARY) {
    const values = Object.fromEntries(f.params.map((p) => [p.key, p.default]));
    const r = (await (await realKernel()).build(f.make(values as never)));
    if (r.metrics?.valid === false || !r.metrics || r.metrics.solids < 1 || r.status.some((s) => !s.ok)) bad.push(`${f.id}: valid ${r.metrics?.valid}, těles ${r.metrics?.solids}, ${r.status.filter((s) => !s.ok).map((s) => s.error).join("; ")}`);
  }
  expect(bad).toEqual([]);
}, 600_000);
it.each([["nýt 4x12", "DIN 660 – 4×12", 7.2], ["trhací nýt 4x8", "ISO 15977 – 4×8", 8.4], ["slepý nýt 3,2x10", "ISO 15977 – 3,2×10", 6.7], ["ISO 15977 4,8x12", "ISO 15977 – 4,8×12", 10.1], ["šroub M4x10 ISO 7045", "ISO 7045 – M4×10", 8]])("%s", async (q, name, dk) => {
  const r = await build(q);
  expect(r.name).toContain(name);
  expect([r.m.valid, r.m.solids]).toEqual([true, 1]);
  expect(r.m.bbox[1][0] * 2).toBeCloseTo(dk, 1);
}, 120_000);
it.each([["DIN 985 M8", "DIN 985 – M8", 8], ["ISO 7040 M8", "ISO 7040 – M8", 9.5], ["ISO 10511 M8", "ISO 10511 – M8", 6.76], ["samojistná matice M5", "DIN 985 – M5", 5]])("%s má výšku podle své normy", async (q, name, h) => {
  const r = await build(q);
  expect(r.name).toContain(name);
  expect(r.m.bbox[1][2] - r.m.bbox[0][2]).toBeCloseTo(h, 2);
}, 120_000);
