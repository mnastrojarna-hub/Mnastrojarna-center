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

it("O-kroužek je pryž s označením směsi, závlačky i nad Ø8 (LT28-19)", () => {
  const o = makeFromText("O-kroužek 250x5")!.doc;
  expect([o.material, o.materialName]).toEqual(["pryz", "NBR 70"]);
  expect(makeFromText("závlačka 10x200")?.doc.name).toBe("Závlačka 10×200");
  expect(makeFromText("závlačka 8x80")?.doc.name).toBe("Závlačka 8×80");
});

it("pojistný kroužek: ouška hřídelového nad drážkou, děrového uvnitř díry (LT28-19)", () => {
  for (const [q, outside] of [["DIN 471 50", true], ["DIN 472 50", false]] as const) {
    const r = makeFromText(q)!.result;
    const [d, g] = [50, outside ? 47 : 53];
    const ears = makeFromText(q)!.doc.features.filter((f) => f.type === "cylinder" && f.mode === "add") as { radius: number; position: number[] }[];
    expect(ears, r.designation).toHaveLength(2);
    for (const e of ears) {
      const at = Math.hypot(e.position[0], e.position[1]);
      if (outside) expect(at - e.radius, q).toBeGreaterThanOrEqual(g / 2 - 1e-9);
      else expect(at + e.radius, q).toBeLessThanOrEqual(g / 2 + 1e-9);
      expect(outside ? at + e.radius > d / 2 : at - e.radius < d / 2, q).toBe(true);
    }
  }
});
