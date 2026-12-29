/**
 * Vlna 26 (hlášení z fronty): text s otáčkami, místní tolerancí nebo zákazem povrchových vad není údaj razítka ani materiál –
 * ani v zakázce s přísným režimem, na výkresu z modelu i v samostatném 2D výkresu.
 */
import { describe, expect, it } from "vitest";
import { testKit } from "../w26vykres/testkit";

const NOTES = ["Vyvážit při 12 345 ot/min", "Rozměr 24,5 ±0,05 měřit při 20 °C", "Úhel 30° ±0,2° dle šablony", "Osa díry 1 ±0,02 k ploše A"];
const DEFECT = "Povrch bez rysek, otlaků a stop";
/** vlna 27: další slova zákazu vad (dřív ✗ povrchová úprava) */
const DEFECTS = [DEFECT, "Bez povrchových vad", "Povrch bez trhlin a vrypů", "Odlitek bez pórů"];

describe("poznámky v přísném režimu zakázky", async () => {
  const kit = await testKit();
  const bad = (x: Awaited<ReturnType<typeof kit>>) => x.r.entries.filter((e) => /note-|title|tolerance/.test(e.code ?? "") && e.level !== "ok").map((e) => `${e.code} ${e.text}`);

  for (const strict of [false, true])
    it(`výkres z modelu${strict ? " (přísně)" : ""}`, async () => {
      for (const n of [...NOTES, ...DEFECTS]) {
        const x = await kit(['zakázka začít model "Kryt"', ...(strict ? ["přísně"] : []), 'nový díl "Kryt"', "kvádr 60 40 10", "materiál 1.0577", "výkres A4", `výkres poznámka "${n}"`]);
        expect(bad(x), `${n}`).toEqual([]);
        expect(x.r.entries.some((e) => /stop/.test(e.code ?? ""))).toBe(false);
        const d = x.doc!.drawings![0];
        expect(JSON.stringify(d)).toContain(n);
        expect((d.meta as { tolerance?: string }).tolerance ?? "").not.toMatch(/0,05|0,2|0,02/);
      }
    }, 300_000);

  it("samostatný 2D výkres (přísně)", async () => {
    for (const n of [...NOTES, ...DEFECTS]) {
      const x = await kit(['zakázka začít "Kryt"', "přísně", '2d nový "Kryt" mm', "2d obdélník 0,0 80,50", `2d text 5,60 3 0 "${n}"`, "2d kružnice 20,25 6"]);
      expect(bad(x), `${n}`).toEqual([]);
      const s = JSON.stringify(x.doc!.draft);
      expect(s).toContain(n);
      expect(s).toContain('"type":"circle"'); // běh se na textu nezastavil
    }
  }, 300_000);

  it("skutečný údaj razítka se v přísném režimu dál hlásí", async () => {
    const x = await kit(['zakázka začít model "Kryt"', 'nový díl "Kryt"', "kvádr 60 40 10", "výkres A4", 'výkres poznámka "Materiál 11 523, kalit na 58 HRC"']);
    expect(bad(x).length).toBeGreaterThan(0);
  }, 200_000);
});
