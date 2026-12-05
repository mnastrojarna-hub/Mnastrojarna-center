/**
 * Vlna 24, kolo 10 – stopa s: pravidla zápisu nad skutečným jádrem. Vlastní neutrální geometrie (kvádry, pružina z tabulky).
 *
 *  * VER6-PRUZINA-MATERIAL – `pružina … materiál 1.4310` v dílu s prvky z oceli: ⚠ spring.material-mismatch s návrhem
 *    (CZ / EN / DE); prázdný díl materiál převezme (bez ⚠), shodná třída bez ⚠.
 *  * VER6-SVAR-UHEL – jedna mez úhlu úpravy (jádro grooveError = text dílu = `sestava svar … úhel` = kontrola načtené značky):
 *    α (V, Y, X) ≤ 150°, β (½V, ½Y, K, U, 2U, J, 2J) ≤ 75°; ✗ při zápisu, ne až stavba.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { weldAngleMax, weldAngleOk, weldSymProblems } from "../asm-weld-check";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { entryLines, formatFull } from "../engine/protocol";
import { runScript } from "../engine/run";
import { grooveAngleMax, grooveError, PREPS, type GroovePrep } from "../ext/weld-calc";
import { setLang } from "../i18n";
import { springMaterialMismatch } from "../springs/material-check";
import { emptyDoc, type Feature } from "../types";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const err = (t: string) => parseAgentText(t).errors[0]?.message ?? "";
const at = (r: Awaited<ReturnType<typeof runScript>>, code: string) => r.entries.filter((e) => e.code === code).flatMap((e) => entryLines(e).map((l) => `${l} ${e.level}`));

describe("VER6-PRUZINA-MATERIAL – pružina z nerezu v ocelovém dílu", () => {
  it("text CZ / EN / DE: ⚠ spring.material-mismatch s návrhem; prázdný díl převezme materiál, shodná třída bez ⚠", async () => {
    const r = await runScript(
      new MemoryWorkspace(),
      [
        'nový díl "Blok"', // 1
        "kvádr 10 10 10",
        "pružina tlačná d 2 De 20 L0 50 n 8 materiál 1.4310", // 3 ⚠
        'nový díl "Jen pružina"',
        "pružina tlačná d 2 De 20 L0 50 n 8 materiál 1.4310", // 5 prázdný díl → nerez, bez ⚠
        'nový díl "Ocelový"',
        "kvádr 10 10 10",
        "pružina tlačná d 2 De 20 L0 50 n 8", // 8 SH = ocel, bez ⚠
        'nový díl "EN"',
        "kvádr 10 10 10",
        "spring compression d 2 De 20 L0 50 n 8 material 1.4310", // 11 ⚠
        'nový díl "DE"',
        "kvádr 10 10 10",
        "feder druck d 2 De 20 L0 50 n 8 werkstoff 1.4310", // 14 ⚠
        'nový díl "Nerezový"',
        "kvádr 10 10 10",
        "materiál nerez",
        "pružina tlačná d 2 De 20 L0 50 n 8 materiál 1.4310", // 18 shodná třída, bez ⚠
      ].join("\n"),
      host(),
    );
    expect(r.entries.filter((e) => e.level === "error" && e.code !== "out.reload-invalid").map((e) => `${e.line} ${e.code} ${e.text}`)).toEqual([]);
    expect(at(r, "spring.material-mismatch")).toEqual(["3 warn", "11 warn", "14 warn"]);
    const w = r.entries.find((e) => e.code === "spring.material-mismatch")!;
    expect(w.text).toBe(
      "pružina „Tlačná pružina 1“ je z materiálu nerez 1.4310 (EN 10270-3), díl má materiál Ocel – hmotnost i razítko dílu počítají s materiálem Ocel; návrh: pružinu jako samostatný díl (nový díl + pružina …, materiál převezme), nebo celý díl: materiál nerez",
    );
    // prázdný díl převzal materiál pružiny (RPL-SPRING-01) – proto bez ⚠
    expect(formatFull(r)).toMatch(/✓ L5 materiál „EN 10270-3-1\.4310“ = označení do razítka, třída „Nerez“/);
  }, 240_000);

  it("springMaterialMismatch: díl s prvky × prázdný díl × sestava; disk 51CrV4 v hliníku", () => {
    const spring = (material: string, ext = "spring.compression") => ({ id: "s1", name: "P", type: "ext", ext, data: { d: 2, De: 20, L0: 50, n: 8, material } }) as unknown as Feature;
    const box = { id: "b1", name: "Kvádr 1", type: "box", size: [10, 10, 10], position: [0, 0, 0], centered: false, mode: "new" } as unknown as Feature;
    const s = spring("1.4310");
    expect(springMaterialMismatch({ ...emptyDoc("X"), features: [box, s] }, s)).toEqual({ spring: "1.4310", springClass: "nerez", part: "ocel" });
    expect(springMaterialMismatch({ ...emptyDoc("X"), features: [s] }, s)).toBeNull();
    expect(springMaterialMismatch({ ...emptyDoc("X"), material: "nerez", features: [box, s] }, s)).toBeNull();
    expect(springMaterialMismatch({ ...emptyDoc("X"), material: "1.4301", features: [box, s] }, s)).toBeNull();
    const sh = spring("SH");
    expect(springMaterialMismatch({ ...emptyDoc("X"), material: "1.2311", features: [box, sh] }, sh)).toBeNull();
    expect(springMaterialMismatch({ ...emptyDoc("X"), material: "hlinik", features: [box, sh] }, sh)).toEqual({ spring: "SH", springClass: "ocel", part: "hlinik" });
    expect(springMaterialMismatch({ ...emptyDoc("X"), kind: "assembly", features: [box, s] }, s)).toBeNull();
  });
});

describe("VER6-SVAR-UHEL – jedna mez úhlu úpravy", () => {
  it("mez textu a značky = mez jádra pro každou úpravu (hranice projde, o 1° víc ✗ v jádře i v textu)", () => {
    for (const p of PREPS) {
      const max = grooveAngleMax(p.v);
      if (max === null) continue; // I úhel nemá
      const spec = (angle: number) => ({ prep: p.v as GroovePrep, t: 20, c: 1, g: 2, angle, R: 6, cap: 1, root: 0, backing: false, overlap: 1 });
      expect(grooveError(spec(max)), p.v).toBeNull();
      expect(grooveError(spec(max + 1)), p.v).toMatch(new RegExp(`0–${max}°`));
      expect(weldAngleMax(p.v), p.v).toBe(max);
      expect(weldAngleOk(max, p.v), p.v).toBe(true);
      expect(weldAngleOk(max + 1, p.v), p.v).toBe(false);
      expect(weldAngleOk(0, p.v), p.v).toBe(false);
    }
    // značky sestavy: ½V… = β 75°, V / Y / X = α 150°; 0 = bez údaje
    expect(weldSymProblems({ kind: "halfV", size: 5, prefix: "s", angle: 80 }).join()).toMatch(/úhel 80 – úhel úpravy ½V \(úkos β\) je 0 \(bez údaje\) až 75°/);
    expect(weldSymProblems({ kind: "V", size: 5, prefix: "s", angle: 151 }).join()).toMatch(/úhel 151 – úhel úpravy V \(rozevření α\) je 0 \(bez údaje\) až 150°/);
    expect(weldSymProblems({ kind: "V", size: 5, prefix: "s", angle: 150 })).toEqual([]);
    expect(weldSymProblems({ kind: "halfV", size: 5, prefix: "s", angle: 0 })).toEqual([]);
  });

  it("zápis textem: díl CZ / EN / DE i sestava ✗ s mezí jádra; hranice 150° / 75° projde", () => {
    expect(err("svar tupý V 179 otupení 1 mezera 2 plocha +X")).toBe("svar: úhel úpravy V (rozevření α) je větší než 0 a nejvýš 150°, ne 179");
    expect(err("svar tupý ½V 80 plocha -X")).toBe("svar: úhel úpravy ½V (úkos β) je větší než 0 a nejvýš 75°, ne 80");
    expect(err("weld butt V 151 root face 1 gap 2 face +Y")).toMatch(/nejvýš 150°, ne 151$/);
    expect(err("naht stumpf V 160 steg 1 spalt 2 fläche +Y")).toMatch(/nejvýš 150°, ne 160$/);
    expect(err("svar tupý úhel 80 ½V plocha -X")).toMatch(/½V \(úkos β\) .* nejvýš 75°, ne 80$/); // úprava až za úhlem
    expect(err("svar tupý V úhel 0 plocha +Y")).toMatch(/větší než 0 a nejvýš 150°, ne 0$/);
    expect(err("svar tupý V 150 otupení 1 mezera 2 plocha +X")).toBe("");
    expect(err("svar tupý ½V 75 plocha -X")).toBe("");
    expect(err("sestava svar 1 úhel 179")).toMatch(/^svar: úhel úpravy je 0 \(bez údaje\) až 150° .*, ne 179$/);
    expect(err('sestava svar "Deska" "Sloupek" ½V s5 úhel 80')).toBe("svar: úhel úpravy ½V (úkos β) je 0 (bez údaje) až 75°, ne 80");
    expect(err('sestava svar "Deska" "Sloupek" V s5 úhel 150')).toBe("");
  });

  it("sestava: úprava úhlu uložené značky ½V nad 75° = ✗ při zápisu (typ má uložená značka); stavba V 150 bez ✗", async () => {
    const r = await runScript(
      new MemoryWorkspace(),
      [
        'nový díl "Deska"', // 1
        "kvádr 60 40 10",
        "svar tupý V 150 otupení 1 mezera 2 plocha +X", // 3 – hranice: jádro postaví
        'nový díl "Sloupek"',
        "kvádr 10 10 40",
        'nová sestava "Svarek"',
        'vložit "Deska" ukotvit',
        'vložit "Sloupek" v 25 15 10',
        'sestava svar "Deska" "Sloupek" ½V s5 úhel 45 délka 20', // 9
        "sestava svar 1 úhel 100", // 10 ✗
        "sestava svar 1 úhel 75", // 11 ✓
        "sestava svary",
      ].join("\n"),
      host(),
    );
    const errs = r.entries.filter((e) => e.level === "error" && e.code !== "out.reload-invalid").map((e) => `${e.line} ${e.text}`);
    expect(errs).toEqual([expect.stringMatching(/^10 .*svar: úhel úpravy ½V \(úkos β\) je 0 \(bez údaje\) až 75°, ne 100$/)]);
    expect(r.entries.some((e) => e.code === "feature.failed")).toBe(false);
    expect(formatFull(r)).toMatch(/1 „Svar 1“ #1 Deska × #2 Sloupek · ½V svar s5 75°/);
  }, 240_000);
});
