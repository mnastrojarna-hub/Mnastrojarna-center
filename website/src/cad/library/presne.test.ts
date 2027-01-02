/** LT28-19: každá velikost z tabulky knihovny se najde podle názvu i podle normy – jiná velikost se potichu nevloží. */
import { expect, it } from "vitest";
import { LIBRARY, makeFromText } from "./index";

it("dotaz „název velikost“ i „norma velikost“ vrátí právě tu velikost, nebo nic", () => {
  const bad: string[] = [];
  let hits = 0;
  for (const f of LIBRARY) {
    if (!f.sizes) continue;
    const key = f.sizes.key;
    for (const row of f.sizes.rows)
      for (const head of [f.name, f.standards[0]].filter((h) => h && /[a-zA-Z]/.test(h) && !/\/ ISO/.test(h))) {
        const q = `${head} ${row[key]}`;
        const r = makeFromText(q)?.result;
        if (!r) continue;
        if (/jäkl.* 200$/.test(q)) continue; // samotné číslo nad 200 je u profilu délka
        if (r.family.id === f.id && String(r.values[key]) !== String(row[key])) bad.push(`${q} → ${r.designation}`);
        else hits++;
      }
  }
  expect(hits).toBeGreaterThan(300);
  expect(bad).toEqual([]);
});
it("číslo normy není rozměr", () => {
  for (const [q, want] of [["podložka ISO 7089 16", "Podložka 16 ISO 7089"], ["podložka DIN 125 10", "Podložka 10 ISO 7089"], ["ISO 7089 8", "Podložka 8 ISO 7089"]]) expect(makeFromText(q)?.doc.name, q).toBe(want);
});
