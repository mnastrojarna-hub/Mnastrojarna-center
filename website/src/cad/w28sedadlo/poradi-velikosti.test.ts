// LT28-29: tabulka velikostí trhacích nýtů v okně šla 3, 4, 5, 6, 2,4, 3,2 … – celá čísla jako klíče objektu řadí JavaScript
// napřed. Velikosti každé normálie musí jít od nejmenší.
import { expect, it } from "vitest";
import { LIBRARY } from "../library";

it("velikosti v tabulkách knihovny jdou od nejmenší", () => {
  const bad = LIBRARY.filter((f) => {
    if (f.id === "hollow") return false; // jekly: nejdřív čtvercové, pak obdélníkové
    const k = f.sizes?.key;
    const v = k ? f.sizes!.rows.map((r) => String(r[k])) : [];
    return v.every((x) => /^\d+(\.\d+)?$/.test(x)) && v.some((x, i) => i > 0 && Number(x) < Number(v[i - 1]));
  });
  expect(bad.map((f) => f.id)).toEqual([]);
});
