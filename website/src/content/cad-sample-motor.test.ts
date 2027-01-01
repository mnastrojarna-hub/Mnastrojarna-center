import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MOTOR_COPY, MOTOR_FILE, MOTOR_GROUPS, MOTOR_PIECES, motorShaft } from "./cad-sample-motor";

type Node = { name?: string; mesh?: number; children?: number[]; extensions?: { EXT_mesh_gpu_instancing?: { attributes: Record<string, number> } } };
const file = readFileSync(path.join(process.cwd(), "public", MOTOR_FILE));
const gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString("utf8")) as { nodes: Node[]; scenes: { nodes: number[] }[]; accessors: { count: number }[] };
const count = (i: number): number => {
  const n = gltf.nodes[i];
  const inst = n.extensions?.EXT_mesh_gpu_instancing;
  return (n.mesh == null ? 0 : inst ? gltf.accessors[Object.values(inst.attributes)[0]].count : 1) + (n.children ?? []).reduce((s, c) => s + count(c), 0);
};
const root = gltf.nodes[gltf.scenes[0].nodes[0]];

describe("proudový motor na úvodní stránce", () => {
  it("nabídka pokrývá přesně podsestavy v souboru", () => {
    expect(root.children!.map((i) => gltf.nodes[i].name).sort()).toEqual(MOTOR_GROUPS.flatMap((g) => g.nodes as readonly string[]).sort());
  });
  it("počet kusů v textu odpovídá modelu", () => {
    expect(count(gltf.scenes[0].nodes[0])).toBe(MOTOR_PIECES);
    expect(MOTOR_COPY.cs.text).toContain("3 558 kusů");
    expect(MOTOR_COPY.en.text).toContain("3,558");
    expect(MOTOR_COPY.de.text).toContain("3.558");
    expect(new Set(gltf.nodes.filter((n) => n.mesh != null).map((n) => n.mesh)).size).toBe(111);
  });
  it("točí se jen rotory, každý na své hřídeli", () => {
    expect(motorShaft("fan", "Lopatka ventilátoru")).toBe(1);
    expect(motorShaft("hpt", "Disk VTT 1. stupně")).toBe(2);
    expect(motorShaft("lpt", "Lopatka NTT 6. stupně")).toBe(1);
    for (const [g, p] of [["hpc", "Rozváděcí lopatka VTK 1. stupně"], ["middle", "Výstupní lopatka obtoku"], ["lpt", "Skříň NTT"], ["gearbox", "Hřídel vstupního kola"]]) expect(motorShaft(g, p), p).toBe(0);
  });
  it("model se vejde do 2,5 MB a nenese staré jméno", () => {
    expect(file.length).toBeLessThan(2.5e6);
    expect(file.includes("MNCAD")).toBe(false);
  });
});
