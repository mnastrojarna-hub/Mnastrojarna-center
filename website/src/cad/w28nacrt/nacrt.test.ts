import { describe, expect, it } from "vitest";
import { buildDoc } from "../build";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import type { CadDoc, Feature, SketchEntity } from "../types";
import { adoptModel, isLinked, modelEntity, modelId, type ModelEdge } from "./model-refs";

const PLANE = { kind: "base", name: "XY", offset: 20 } as const;
type Sk = Extract<Feature, { type: "sketch" }>;

async function part(text: string): Promise<CadDoc> {
  const ws = new MemoryWorkspace();
  await runReal(text, {}, ws);
  return ws.listDocs().at(-1)!.doc;
}
const circleOf = (es: { entity: ModelEdge["entity"]; flat: boolean }[]) => es.filter((e) => e.flat && e.entity.type === "circle");

describe("NA28: skica na modelu", () => {
  it("promítne hrany přesně: horní obrys, díru jako kružnici, bez švů", async () => {
    const k = await realKernel();
    const doc = await part(`nový díl "Deska"\nkvádr 100 60 20\nválec ⌀12 h40 v 20 10 -5 odebrat`);
    const es = await k.sketchEdges(doc, PLANE);
    expect(es.filter((e) => e.flat && e.entity.type === "line")).toHaveLength(4);
    const c = circleOf(es);
    expect(c).toHaveLength(1);
    expect(c[0].entity).toMatchObject({ cx: 20, cy: 10, r: 6 });
    // z boku je válcová díra jen dvojice úseček (obě ústí), šev ani jiná čára tam není
    const side = await k.sketchEdges(doc, { kind: "base", name: "XZ", offset: 0 });
    expect(side.every((e) => e.entity.type === "line" || e.entity.type === "point")).toBe(true);
  }, 60_000);

  it("koule a válec nemají na obrazovce čáru švu; číslování hran se nemění", async () => {
    await realKernel();
    const ball = await buildDoc(await part(`nový díl "Koule"\nkoule ⌀40`));
    expect(ball.mesh!.lines.length).toBe(0);
    expect(ball.metrics!.edges).toBeGreaterThan(0);
    const cyl = await buildDoc(await part(`nový díl "Válec"\nválec ⌀40 h30`));
    expect(cyl.mesh!.edgeGroups.length / 3).toBe(2);
  }, 60_000);

  it("kóta k hraně modelu vloží pevnou pomocnou čáru a po změně modelu ji skica sleduje", async () => {
    const k = await realKernel();
    const base = await part(`nový díl "Deska"\nkvádr 100 60 20`);
    const right = (await k.sketchEdges(base, PLANE)).find((e) => e.flat && e.entity.type === "line" && e.entity.a[0] > 49 && e.entity.b[0] > 49)!;
    const hole: SketchEntity = { id: "h", type: "circle", cx: 80, cy: 0, r: 5 };
    const map = new Map([[modelId(right.link), modelEntity(right)]]);
    const s = adoptModel({ entities: [hole], constraints: [], dims: [{ id: "d", type: "distance", refs: [{ e: "h", k: "center" }, { e: modelId(right.link), k: "self" }], value: 20, driving: true }] }, map);
    expect(s.entities).toHaveLength(2);
    expect(isLinked(s.entities[1], s.constraints)).toBe(true);
    expect(s.entities[1].construction).toBe(true);
    expect(s.dims[0].refs[1].e).toBe(s.entities[1].id);
    // druhé použití téže hrany nic nepřidá
    expect(adoptModel({ ...s, dims: [...s.dims, { ...s.dims[0], id: "d2", refs: [{ e: modelId(right.link), k: "self" }] }] }, map).entities).toHaveLength(2);

    const sketch: Sk & { id: string; name: string } = { id: "sk", name: "Skica", type: "sketch", plane: PLANE, ...s } as never;
    const wide = await part(`nový díl "Deska"\nkvádr 140 60 20`);
    const out = await buildDoc({ ...wide, features: [...wide.features, sketch as Feature] } as CadDoc);
    const got = out.resolved!.sketches!.sk;
    expect(got.entities.find((e) => e.id === "h")).toMatchObject({ cx: 120 });
    // beze změny modelu se skica nepřepisuje
    expect((await buildDoc({ ...base, features: [...base.features, sketch as Feature] } as CadDoc)).resolved?.sketches).toBeUndefined();
  }, 60_000);

  it("zmizelá hrana se ohlásí a skica zůstane na posledním místě", async () => {
    const k = await realKernel();
    const base = await part(`nový díl "Deska"\nkvádr 100 60 20\nválec ⌀12 h40 v 20 10 -5 odebrat`);
    const c = circleOf(await k.sketchEdges(base, PLANE))[0] as ModelEdge;
    const s = adoptModel({ entities: [], constraints: [{ id: "c", type: "concentric", refs: [{ e: modelId(c.link), k: "self" }, { e: modelId(c.link), k: "self" }] }], dims: [] }, new Map([[modelId(c.link), modelEntity(c)]]));
    const sketch = { id: "sk", name: "Skica", type: "sketch", plane: PLANE, entities: s.entities, constraints: [s.constraints[0]], dims: [] } as unknown as Feature;
    const plain = await part(`nový díl "Deska"\nkvádr 100 60 20`);
    const out = await buildDoc({ ...plain, features: [...plain.features, sketch] } as CadDoc);
    expect(JSON.stringify(out.status)).toContain("Navažte ji znovu");
    expect(out.resolved?.sketches).toBeUndefined();
  }, 60_000);
});

describe("NA28-01: podklad skici z modelu", () => {
  it("plocha v rovině je zvlášť, záběr je podle ní a zakrytá strana se nekreslí dvakrát", async () => {
    const { backdropOf } = await import("./backdrop");
    // stupeň: spodek 10×10 v rovině z=0, vršek posunutý v z=5 (větší)
    const m = {
      vertices: new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0, -50, 0, 5, 50, 0, 5, 0, 50, 5]),
      triangles: new Uint32Array([0, 1, 2, 3, 4, 5, 3, 5, 4]),
      lines: new Float32Array([0, 0, 0, 10, 0, 0, -50, 0, 5, 50, 0, 5, 0, 0, 0, 0, 0, 5]),
    };
    const b = backdropOf(m, { kind: "base", name: "XY", offset: 0 });
    expect(b.face.match(/M/g)).toHaveLength(1);
    expect(b.shade.match(/M/g)).toHaveLength(1);
    expect(b.flat.match(/M/g)).toHaveLength(1);
    expect(b.lines.match(/M/g)).toHaveLength(1); // svislá hrana je bod – nekreslí se
    expect(b.bounds).toEqual([[0, 0], [10, 10]]);
  });
});
