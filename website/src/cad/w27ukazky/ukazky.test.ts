/**
 * Vlna 27 (UK27): soubory velkých ukázek (public/cad/ukazky/*.mnu). Hlídá, že sítě v souboru patří k dokumentu (jinak by se
 * díly po otevření znovu počítaly), že ukázka má slíbený obsah a že se soubor na webu nerozroste.
 */
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { flattenLeaves } from "../asm-flatten";
import { sourceKey } from "../assembly";
import { EXAMPLES } from "../defaults";
import type { CadDoc } from "../types";
import { examplePart, openExample, packExample } from "./pack";

const DIR = path.resolve(__dirname, "../../../public/cad/ukazky");
const files = EXAMPLES.filter((e) => e.file);
const read = (f: string) => openExample(new Uint8Array(readFileSync(path.join(DIR, `${f}.mnu`))));

describe("UK27: soubory ukázek", () => {
  it.each(files.map((e) => [e.file!, e] as const))("%s: každý díl má v souboru svou síť", async (f) => {
    const { doc, blocks } = await read(f);
    const keys = new Set(doc.kind === "assembly" ? flattenLeaves(doc).map((l) => l.key) : [sourceKey({ kind: "part", doc })]);
    const got = new Map((await Promise.all(blocks.map(examplePart))).map((p) => [p!.key, p!.result] as const));
    expect([...keys].filter((k) => !got.has(k))).toEqual([]);
    expect(got.size).toBe(keys.size);
    for (const [k, r] of got) {
      expect(r.mesh!.triangles.length, k).toBeGreaterThan(0);
      expect(r.status.filter((s) => !s.ok || s.warning), k).toEqual([]);
    }
  }, 60_000);

  it("ukázky dohromady nezaberou na webu víc než 40 MB, největší 25 MB", () => {
    const mb = files.map((e) => statSync(path.join(DIR, `${e.file}.mnu`)).size / 1e6);
    expect(Math.max(...mb)).toBeLessThan(25);
    expect(mb.reduce((a, b) => a + b, 0)).toBeLessThan(40);
  });

  it("postupový nástroj a převodovka mají vazby, motory pohybu a výkres; nic není z importu", async () => {
    for (const [f, dilu, motoru] of [["postupovy-nastroj", 200, 5], ["prevodovka", 50, 1]] as const) {
      const { doc } = await read(f);
      expect(flattenLeaves(doc).length, f).toBeGreaterThan(dilu);
      expect(doc.mates!.length, f).toBeGreaterThanOrEqual(5);
      expect(doc.motion!.motors.length, f).toBe(motoru);
      expect(doc.drawings?.length, f).toBeGreaterThan(0);
      expect(JSON.stringify(doc)).not.toMatch(/"type":"import"/);
    }
  }, 60_000);

  it("poškozený soubor skončí chybou, ne prázdným modelem", async () => {
    const b = await packExample({ version: 1, name: "X", features: [] } as unknown as CadDoc, [], "normal");
    expect((await openExample(b)).doc.name).toBe("X");
    await expect(openExample(b.subarray(0, b.length - 3))).rejects.toThrow();
    await expect(openExample(new TextEncoder().encode("<!doctype html><p>404</p>"))).rejects.toThrow();
  });
});
