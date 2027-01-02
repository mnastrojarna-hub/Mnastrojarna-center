// Druhé otevření téhož souboru v relaci: nečte se znovu, změněný soubor ano (VE28-13).
import { beforeEach, describe, expect, it } from "vitest";
import { emptyDoc } from "../types";
import { forgetShapes } from "./file-shapes";
import { openProject } from "./open-again";
import { packProject } from "./pack-file";
import { sameRows } from "./same-rows";

const file = (name: string, extra: object = {}) => new Blob([JSON.stringify({ ...emptyDoc(name), pad: "x".repeat(600_000), ...extra })]);
beforeEach(() => forgetShapes());

describe("openProject", () => {
  it("stejný obsah = tentýž dokument; jiný obsah se přečte; malý soubor se nepamatuje", async () => {
    const a = await openProject(file("Skříň"));
    expect((await openProject(file("Skříň"))).doc).toBe(a.doc);
    const b = await openProject(file("Skříň", { material: "hliník" }));
    expect(b.doc).not.toBe(a.doc);
    expect(b.doc.material).toBe("hliník");
    const small = () => new Blob([JSON.stringify(emptyDoc("Malý"))]);
    expect((await openProject(small())).doc).not.toBe((await openProject(small())).doc);
  });
  it("zabalený soubor: změna uvnitř se pozná podle kontrolního součtu na konci", async () => {
    const noise = Array.from({ length: 900_000 }, (_, i) => String.fromCharCode(33 + ((i * 7919 + (i >> 3) * 104729 + ((i * i) % 8191)) % 90))).join("").replace(/["\\]/g, "_");
    const pack = async (pad: string) => new Blob([(await packProject(new TextEncoder().encode(JSON.stringify({ ...emptyDoc("Motor"), pad })), 1)) as BlobPart]);
    const [f, g] = [await pack(noise), await pack(`${noise.slice(0, 450_000)}QQ${noise.slice(450_002)}`)];
    expect(f.size).toBeGreaterThan(512 * 1024);
    const a = await openProject(f);
    expect((await openProject(f)).doc).toBe(a.doc);
    expect((await openProject(g)).doc).not.toBe(a.doc);
  });
  it("tvary, které už v paměti nejsou, se z téhož souboru načtou znovu; cizí soubor se odmítne", async () => {
    const shapes = { app: "x", parts: { k1: "AAAA" } };
    const a = await openProject(file("S tvary", { shapes }));
    expect(a.raw).not.toHaveProperty("shapes"); // tvary se nedrží dvakrát
    expect((await openProject(file("S tvary", { shapes }))).doc).toBe(a.doc);
    forgetShapes();
    expect((await openProject(file("S tvary", { shapes }))).doc).not.toBe(a.doc);
    await expect(openProject(new Blob(['{"app":"jiny"}']))).rejects.toThrow();
  });
});
describe("sameRows", () => {
  it("beze změny vrátí předchozí pole", () => {
    const t = [{ id: 1, h: {} }, { id: 2, h: {} }];
    expect(sameRows(t, t.map((x) => ({ ...x })))).toBe(t);
    const n = [{ ...t[0], id: 3 }, t[1]];
    expect(sameRows(t, n)).toBe(n);
    expect(sameRows(t, [t[0]])).not.toBe(t);
  });
});
