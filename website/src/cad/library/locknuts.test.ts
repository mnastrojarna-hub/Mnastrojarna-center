import { pitchNote } from "../thread-spec";
import { beforeAll, expect, it } from "vitest";
import { realKernel } from "../w26drobnosti/real-run";
import { makeFromText } from "./index";
import { KM, MB } from "./locknuts";
import { TAPERED } from "./bearings2";

beforeAll(async () => void (await realKernel()), 60_000);
const kg = async (q: string) => {
  const m = makeFromText(q);
  expect(m, q).not.toBeNull();
  const b = (await (await realKernel()).build(m!.doc)).metrics!;
  expect(b.valid, q).toBe(true);
  return { kg: (b.volume * 7.85) / 1e6, name: m!.result.designation, b };
};
it("tabulky: řady jsou úplné, rostou a podložka patří ke své matici", () => {
  expect(Object.keys(KM)).toHaveLength(38);
  expect(Object.keys(MB)).toHaveLength(38);
  for (const [k, r] of Object.entries(KM)) {
    const w = MB[k.replace("KM", "MB")];
    expect([k, w.D1, w.D4]).toEqual([k, r.d, r.D4]);
    expect(Object.values(r).every((x) => x > 0) && r.d < r.D4 && r.D4 < r.D3, k).toBe(true);
    expect(w.K < w.D1 && w.D5 > r.D3, k).toBe(true);
  }
  for (const [k, b] of Object.entries(TAPERED)) expect(b.d < b.D && b.T >= b.B && b.T > b.C, k).toBe(true);
});
it("KM 5: objem = mezikruží − sražení − čtyři drážky", async () => {
  const c = 3 * Math.tan(Math.PI / 6), ro = 19, ri = (25 - 1.0825 * 1.5) / 2;
  const cone = Math.PI * ro * ro * c - (Math.PI * c * (ro * ro + ro * 16 + 256)) / 3;
  const area = 5 * 2 - (5 * ro - (2.5 * Math.sqrt(ro * ro - 6.25) + ro * ro * Math.asin(2.5 / ro))); // drážka po oblouk obvodu
  const r = await kg("KM 5");
  // drážka u čela zasahuje i do sražení, proto jen mez
  const full = Math.PI * (ro * ro - ri * ri) * 7 - cone;
  expect(r.b.volume).toBeLessThan(full - 4 * area * (7 - c));
  expect(r.b.volume).toBeGreaterThan(full - 4 * area * 7);
}, 120_000);
// hmotnosti z tabulky výrobce matic a podložek; sražení hran a tvar závitu model zjednodušuje; malé matice (KM 0–10) má tabulka zaokrouhlené, proto se neporovnávají
it.each([["matice KM 15", 0.287], ["KM20", 0.698], ["pojistná matice KM 28", 1.56], ["KM 40", 3.69], ["MB 5", 0.0064], ["podložka MB 20", 0.0765], ["MB28", 0.142], ["MB 40", 0.293]])("%s váží podle katalogu %f kg", async (q, want) => {
  const r = await kg(q);
  expect(r.b.solids).toBe(1);
  expect(Math.abs(r.kg / want - 1), `${q} ${r.name} ${r.kg.toFixed(4)}`).toBeLessThan(0.13);
}, 120_000);
it.each([["kuželíkové ložisko 32028", "32028X", 140, 210, 45], ["ložisko 32028 X", "32028X", 140, 210, 45], ["ložisko 30228", "30228", 140, 250, 45.75], ["kuželíkové ložisko 32205", "32205", 25, 52, 19.25]])("%s", async (q, code, d, D, T) => {
  const r = await kg(`${q}`);
  expect(r.name).toContain(`${code} (${d}×${D}×${T})`);
  expect(r.b.bbox[1][2] - r.b.bbox[0][2]).toBeCloseTo(T, 2);
  expect(r.b.bbox[1][0]).toBeCloseTo(D / 2, 2);
}, 120_000);
it("velikost mimo řadu se nenahradí", () => {
  for (const q of ["KM 35", "KM 41", "MB 37", "kuželíkové ložisko 32023"]) expect(makeFromText(q)?.result.designation ?? null, q).toBeNull();
});

it("závit každé matice KM je v ISO 261 – díl z knihovny nehlásí nenormalizovaný závit", () => {
  for (const [code, r] of Object.entries(KM)) expect([code, pitchNote({ d: r.d, pitch: r.P, name: code })]).toEqual([code, null]);
});
