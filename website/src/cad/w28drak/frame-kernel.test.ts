/** LT28-15 – konstrukce draku ve skutečném jádře: všechny díly platné, 0 průniků, hmotnost celků proti zjednodušenému modelu, STEP */
import { expect, it } from "vitest";
import { testKit } from "../w26vykres/testkit";

const PLANE = 'drak "Zkušební trup"; trup délka 14 m průměr 2,2 m příď 2,5 m záď 4 m stěna 3; křídlo v 5 m 0,7 m -0,6 m hloubka 2,2 m profil 2412 stěna 4; úsek 4 m hloubka 1,3 m šíp 10 vzepětí 5; nosníky; klapka "K" od 30 do 70 hloubka 25 meze 0 35';
const num = (s: string) => Number(s.replace(/[\s\u00a0\u202f]/g, "").replace(",", "."));
const kg = (t: string, group: string) => {
  const m = new RegExp(`^ *${group} \\| \\d+ \\| ([\\d ,\\u00a0\\u202f]+) (kg|t) \\| ([\\d ,\\u00a0\\u202f]+ (?:kg|t)|–)`, "m").exec(t)!;
  const one = (v: string, u: string) => num(v) * (u === "t" ? 1000 : 1);
  return one(m[1], m[2]) + (m[3] === "–" ? 0 : one(m[3].replace(/ (kg|t)$/, ""), m[3].endsWith("kg") ? "kg" : "t"));
};

it("zkušební letoun po dílech: bez průniku, celky váží jako zjednodušený do 5 %, STEP se zapíše ověřený", async () => {
  const run = await testKit();
  const plain = await run([`${PLANE}; bez kolizí`]);
  const r = await run([`${PLANE}; konstrukce 2 přepážky 900 podélníky 260`, 'export step "drak.step"', "kusovník"]);
  expect(r.errors).toEqual([]);
  expect(r.txt).toContain("VYHOVUJE");
  expect(r.txt).not.toMatch(/⚠.*kolize/);
  for (const g of ["Trup", "Křídlo"]) expect(Math.abs(kg(r.txt, g) / kg(plain.txt, g) - 1), g).toBeLessThan(0.05);
  for (const n of ["Oblouk přepážky", "Podélník", "Panel potahu", "Žebro křídla", "Podlahový nosník"]) expect(r.txt).toContain(n);
  expect(r.files.has("drak.step")).toBe(true);
}, 1_500_000);
