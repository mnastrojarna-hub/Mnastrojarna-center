/**
 * Noční oprava 24. 12. (stopa gui, nález při Q26-15 na telefonu): „Přizpůsobit“ na displeji na výšku ořízlo model.
 * Vzdálenost kamery se počítala jen ze svislého zorného úhlu – v okně užším než vyšším (telefon, 390 × ~600 px) je
 * vodorovný úhel menší a model přesáhl okraje, takže rohy dílu nešlo vybrat. Model (koule o poloměru r) se musí vejít
 * do okna v OBOU směrech.
 */
import { describe, expect, it } from "vitest";
import { fitDistance, fitView } from "./fit-distance";

const half = (fov: number) => (fov * Math.PI) / 360;
/** vejde se koule o poloměru r do zorného pole ve vzdálenosti d? (vodorovně i svisle) */
const fits = (r: number, d: number, fov: number, aspect: number) => {
  const v = half(fov);
  const h = Math.atan(Math.tan(v) * aspect);
  return d * Math.sin(v) >= r - 1e-9 && d * Math.sin(h) >= r - 1e-9;
};

describe("fitDistance – model se vejde do okna na šířku i na výšku", () => {
  it("okno na šířku (PC): stejná vzdálenost jako dřív (svislý úhel rozhoduje)", () => {
    const d = fitDistance(50, 35, 1440 / 700);
    expect(d).toBeCloseTo((50 / Math.sin(half(35))) * 1.12, 9);
    expect(fits(50, d, 35, 1440 / 700)).toBe(true);
  });
  it("okno na výšku (telefon): rozhoduje vodorovný úhel – dřívější vzorec model ořízl", () => {
    const aspect = 390 / 600;
    const old = (50 / Math.sin(half(35))) * 1.12;
    expect(fits(50, old, 35, aspect)).toBe(false); // důkaz vady
    const d = fitDistance(50, 35, aspect);
    expect(d).toBeGreaterThan(old);
    expect(fits(50, d, 35, aspect)).toBe(true);
  });
  it("čtvercové okno a neplatný poměr stran se chovají jako dřív", () => {
    const base = (10 / Math.sin(half(40))) * 1.12;
    expect(fitDistance(10, 40, 1)).toBeCloseTo(base, 9);
    expect(fitDistance(10, 40, 0)).toBeCloseTo(base, 9);
    expect(fitDistance(10, 40, NaN)).toBeCloseTo(base, 9);
  });
  it("vlastní okraj", () => {
    expect(fitDistance(10, 40, 2, 1)).toBeCloseTo(10 / Math.sin(half(40)), 9);
  });
});

it("MO28-02: hřídel od konce vyplní okno, z boku a u kostky se nic nemění", () => {
  const half = [1000, 150, 150] as const;
  const r = Math.hypot(...half);
  const sphere = fitDistance(r, 35, 1.6);
  const end = fitView(half, [1, 0, 0], [0, 0, 1], r, 35, 1.6);
  // výška průmětu 300 zabere 80 % výšky okna u bližšího čela i v pravoúhlém zobrazení
  const tan = Math.tan((35 * Math.PI) / 360);
  expect(150 / ((end.dist - 1000) * tan)).toBeCloseTo(0.8, 6);
  expect((150 * end.zoom) / (end.dist * tan)).toBeCloseTo(0.8, 6);
  expect(end.dist).toBeLessThan(sphere);
  expect(fitView(half, [0, 0, 1], [0, 1, 0], r, 35, 1.6).dist).toBeLessThanOrEqual(sphere);
  expect(fitView([50, 50, 50], [1, -1.15, 0.85], [0, 0, 1], Math.hypot(50, 50, 50), 35, 1.6)).toEqual({ dist: fitDistance(Math.hypot(50, 50, 50), 35, 1.6), zoom: 1 });
  // pohled přesně ve směru „nahoru“ nemá vodorovnou osu – zůstane koule
  expect(fitView(half, [0, 0, 1], [0, 0, 1], r, 35, 1.6)).toEqual({ dist: sphere, zoom: 1 });
});
