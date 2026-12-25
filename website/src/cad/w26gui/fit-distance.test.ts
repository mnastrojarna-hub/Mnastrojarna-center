/**
 * Noční oprava 24. 12. (stopa gui, nález při Q26-15 na telefonu): „Přizpůsobit“ na displeji na výšku ořízlo model.
 * Vzdálenost kamery se počítala jen ze svislého zorného úhlu – v okně užším než vyšším (telefon, 390 × ~600 px) je
 * vodorovný úhel menší a model přesáhl okraje, takže rohy dílu nešlo vybrat. Model (koule o poloměru r) se musí vejít
 * do okna v OBOU směrech.
 */
import { describe, expect, it } from "vitest";
import { fitDistance } from "./fit-distance";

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
