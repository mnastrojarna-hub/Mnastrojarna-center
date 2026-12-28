import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SAMPLE_FILE, SAMPLE_GLASS, SAMPLE_GROUPS, SAMPLE_PIECES } from "./cad-sample";

type Gltf = { nodes: { name?: string; mesh?: number; children?: number[] }[]; scenes: { nodes: number[] }[]; scene?: number };
const file = readFileSync(path.join(process.cwd(), "public", SAMPLE_FILE));
const gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString("utf8")) as Gltf;
const names = new Set(gltf.nodes.map((n) => n.name ?? ""));
const has = (code: string) => [...names].some((n) => n === code || n.startsWith(code));

describe("ukázková sestava na úvodní stránce", () => {
  it("má všechny podsestavy z nabídky a průhledné díly", () => {
    for (const g of SAMPLE_GROUPS) for (const code of g.nodes) expect(has(code), code).toBe(true);
    for (const code of Object.keys(SAMPLE_GLASS)) expect(has(code), code).toBe(true);
  });
  it("počet kusů v textu odpovídá modelu", () => {
    const count = (i: number): number => (gltf.nodes[i].mesh != null ? 1 : 0) + (gltf.nodes[i].children ?? []).reduce((s, c) => s + count(c), 0);
    expect(gltf.scenes[gltf.scene ?? 0].nodes.reduce((s, n) => s + count(n), 0)).toBe(SAMPLE_PIECES);
  });
  it("nenese staré jméno programu", () => {
    expect(file.includes("MNCAD")).toBe(false);
  });
});
