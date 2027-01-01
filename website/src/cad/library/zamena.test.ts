import { expect, it } from "vitest";
import { makeFromText, search } from "./index";

it("LT28-19: velikost, kterou knihovna nemá, se potichu nenahradí jinou", () => {
  for (const q of ["KM 41", "pojistná matice KM 35", "kuželíkové ložisko 140", "kuželíkové ložisko 32023", "gufero 170", "T8x2", "ložisko 6099"]) expect(makeFromText(q)?.result.designation ?? null, q).toBeNull();
});
it("běžné zápisy dál fungují", () => {
  const bad = ["M8x30", "M8x30 8.8", "šroub M16x150", "matice M16", "podložka 16", "ložisko 6204", "6204-2RS", "ložisko 6010", "kuželíkové ložisko 30206", "pero 8x7x40", "ISO 4762 M10x40", "DIN 912 M6x20", "kolík 8x30", "HGR20 L500", "příruba PN16 DN80", "šikmé kolo m2 z30 β15", "vodicí sloupek Z00 24x150", "O-kroužek 20x2", "gufero 30x47x7", "pojistný kroužek 20", "IPE 200", "jekl 40x40x3", "ložisko 20x47x14", "válec ISO 15552 50x100", "UCP205", "řemenice HTD 5M z30", "profil 40x40"].filter((q) => !makeFromText(q)).map((q) => `${q} → ${search(q, 1)[0]?.designation} [${search(q, 1)[0]?.score}]`);
  expect(bad).toEqual([]);
});
