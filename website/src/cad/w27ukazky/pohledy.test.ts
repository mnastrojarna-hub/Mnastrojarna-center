/**
 * Vlna 27 (UK27-08): hotové pohledy výkresu ukázek (public/cad/ukazky/*.mnv). Hlídá, že patří k modelu v .mnu, že se z nich list
 * nakreslí celý bez jádra (i v jiném jazyce a s jiným razítkem) a že změněný model je nepoužije.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { bomOf, flattenLeaves } from "../asm-flatten";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import { bomItemOf, partInfo } from "../engine/asm-status";
import { setLang } from "../i18n";
import type { CadDoc } from "../types";
import type { BomLevel } from "../w26podsestavy/bom-level";
import { balloonItemsOf } from "../w26vykres/asm-items";
import { examplePart, openExample } from "./pack";
import { modelPrint, openSheets, replaySheet } from "./sheets";
import { taped, tapeMissed, tapeShape } from "./tape";

const bytes = (f: string) => new Uint8Array(readFileSync(path.resolve(__dirname, "../../../public/cad/ukazky", f)));

describe("UK27-08: hotové pohledy výkresu", () => {
  afterEach(() => setLang("cs"));

  it.each(["prevodovka"])("%s: list se nakreslí z hotových pohledů, změněný model ne", async (f) => {
    const { doc, blocks } = await openExample(bytes(`${f}.mnu`));
    const file = await openSheets(bytes(`${f}.mnv`));
    expect(file.print).toBe(modelPrint(doc));
    // převod ozubení při otevření doplní natočení – model je stále týž, hotové pohledy platí
    expect(modelPrint({ ...doc, mates: doc.mates!.map((m) => ({ ...m, phase: [1, 2, 1] })) })).toBe(file.print);
    const cache = new Map((await Promise.all(blocks.map(examplePart))).map((p) => [p!.key, p!.result] as const));
    const at = (l: BomLevel) => {
      const b = bomOf(doc, l === "parts", (c) => partInfo(cache, c));
      return { bom: b.map(bomItemOf), balloons: balloonItemsOf(doc, b, flattenLeaves(doc), (k) => cache.get(k)?.metrics?.bbox) };
    };
    const s = doc.drawings![0];
    const o = sheetOptions(s);
    const meta = sheetMeta(doc, s, 0, { ...at("parts"), level: "parts", atLevel: at });
    const cs = replaySheet(file, doc, meta, o);
    expect(cs!.views.length).toBeGreaterThanOrEqual(3);
    expect(cs!.balloons!.length).toBeGreaterThan(5);
    expect(cs!.warnings).toEqual([]);
    setLang("de");
    const de = replaySheet(file, doc, { ...meta, name: "Prüfung", author: "QA" }, { ...o, balloons: false });
    expect(de!.svg).toContain("Prüfung");
    // posunutý díl nebo pohled, který v souboru není → počítá jádro
    const moved = { ...doc, components: doc.components!.map((c, i) => (i ? c : { ...c, placement: { ...c.placement, position: [1, 2, 3] } })) } as CadDoc;
    expect(replaySheet(file, moved, meta, o)).toBeNull();
    expect(replaySheet(file, doc, meta, { ...o, views: { ...o.views, back: true } })).toBeNull();
  }, 60_000);

  it("chybějící záznam se pozná, i když ho volající spolkne", () => {
    const s = tapeShape<{ faces: unknown[] }>({ a: 1 });
    expect(taped(s, "a", () => 2)).toBe(1);
    expect(tapeMissed(s)).toEqual([]);
    expect(() => taped(s, "b", () => 2)).toThrow();
    expect(() => s.faces).toThrow();
    expect(tapeMissed(s)).toEqual(["b", ".faces"]);
  });
});
