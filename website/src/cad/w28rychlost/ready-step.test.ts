import { beforeEach, describe, expect, it } from "vitest";
import { clearPartCache, partExact } from "../asm-kernel";
import { clearBuildCache } from "../build";
import { projectJson } from "../engine/project-json";
import { setLang } from "../i18n";
import { sourceKey } from "../assembly";
import type { BuildResult, CadDoc } from "../types";
import { testKit } from "../w26vykres/testkit";
import { forgetShapes, noteShapes, packOnePart, partShape } from "./file-shapes";
import { readyOf } from "./ready-body";

const box = { id: "p", type: "box", name: "Kvádr 1", size: [300, 200, 20], position: [0, 0, 0], centered: false, mode: "new" };
const hole = (id: string, x: number, y: number, radius = 4) => ({ id, type: "cylinder", name: `Válec ${id}`, radius, height: 30, position: [x, y, -5], axis: "Z", mode: "cut" });
/** deska se skicou, vysunutím a otvory */
const plate = (name: string, r: number, more: unknown[] = []): CadDoc =>
  ({
    app: "mnastrojarna-cad",
    version: 2,
    material: "ocel",
    name,
    kind: "part",
    features: [
      box,
      { id: "s", type: "sketch", name: "Skica 1", plane: { kind: "base", name: "XY", offset: 20 }, entities: [{ id: "o", type: "circle", cx: 150, cy: 100, r: 30 }] },
      { id: "e", type: "extrude", name: "Vysunutí 1", sketchId: "s", distance: 15, direction: "normal", mode: "add" },
      ...Array.from({ length: 12 }, (_, i) => hole(`d${i}`, 20 + i * 22, 20, r)),
      ...more,
    ],
  }) as unknown as CadDoc;
/** výsledek bez časů a sbalených těles */
const facts = (r: BuildResult) => ({ status: r.status.map(({ ms: _ms, ...s }) => (void _ms, s.effect ? { ...s, effect: { ...s.effect, dV: +s.effect.dV.toFixed(6), tool: +(s.effect.tool ?? 0).toFixed(6) } } : s)), metrics: r.metrics, resolved: r.resolved, bodies: r.bodies?.map((b) => ({ ...b, volume: +(b.volume ?? 0).toFixed(6) })), tri: r.mesh!.triangles.length, faces: r.mesh!.faceGroups.length });
/** shoda; objem a plocha na miliontiny (načtené těleso je sčítá v jiném pořadí, liší se poslední číslice) */
const near = (a: BuildResult, b: BuildResult) => {
  const [x, y] = [facts(a), facts(b)];
  expect({ ...x, metrics: null }).toEqual({ ...y, metrics: null });
  expect(x.metrics!.volume).toBeCloseTo(y.metrics!.volume, 6);
  expect(x.metrics!.area).toBeCloseTo(y.metrics!.area, 6);
  expect([x.metrics!.faces, x.metrics!.edges, x.metrics!.solids, x.metrics!.valid]).toEqual([y.metrics!.faces, y.metrics!.edges, y.metrics!.solids, y.metrics!.valid]);
};
const minus = (r: number, h = 20) => Math.PI * r * r * h;

/** VE28-08: samostatně otevřený těžký díl se nestaví znovu */
describe("hotový konec stavby samostatného dílu", () => {
  beforeEach(() => forgetShapes());
  const fresh = async (doc: CadDoc) => {
    clearBuildCache();
    const { kernel } = await testKit();
    return kernel.build(doc);
  };

  it("jádro začne uloženým tělesem, výsledek je stejný jako ze stavby; navázaný prvek také", async () => {
    const { kernel } = await testKit();
    const doc = plate("Deska A", 4);
    const built = await fresh(doc);
    const exact = await partExact(doc, 0);
    expect(exact!.length).toBeGreaterThan(500);
    const key = sourceKey({ kind: "part", doc });
    const next = plate("Deska A", 4, [hole("n", 150, 150, 9)]);
    const pattern = plate("Deska A", 4, [{ id: "k", type: "pattern", name: "Pole 1", featureId: "d0", kind: "linear", count: 3, spacing: 25, direction: [0, 1, 0] }]);
    const [wantNext, wantPattern] = [await fresh(next), await fresh(pattern)];
    expect(wantPattern.status.every((s) => s.ok)).toBe(true);

    clearBuildCache();
    await kernel.asmKnow([{ key, source: { kind: "part", doc }, ready: readyOf({ ...built, exact: exact! }) }]);
    const again = await kernel.build(doc);
    near(again, built);
    // časy prvků jsou z uložené stavby = nic se nestavělo
    expect(again.status.map((s) => s.ms)).toEqual(built.status.map((s) => s.ms));
    expect(await partExact(doc, 0)).toEqual(exact);
    near(await kernel.build(next), wantNext);
    near(await kernel.build(doc), built);
    near(await kernel.build(pattern), wantPattern); // pole potřebuje nástroj dřívějšího prvku → celá stavba
    // původce plochy se zjišťuje z mezistavů, které soubor nenese
    clearBuildCache();
    await kernel.build(doc);
    const owners = async () => Promise.all([0, 3, 6, 8, 12].map((f) => kernel.faceOwner(doc, f)));
    const own = await owners();
    // totéž bez uloženého tělesa
    clearBuildCache();
    clearPartCache();
    expect(own.some(Boolean)).toBe(true);
    expect(own).toEqual(await owners());
  }, 180_000);

  it("jiný postup, poškozené těleso ani těleso bez kroku se nepoužije", async () => {
    const { kernel } = await testKit();
    const [a, b] = [plate("Deska B", 3), plate("Deska B", 5)];
    const [ra, rb] = [await fresh(a), await fresh(b)];
    clearBuildCache();
    await kernel.build(a);
    const ready = readyOf({ ...ra, exact: (await partExact(a, 0))! })!;
    expect(rb.metrics!.volume).toBeCloseTo(ra.metrics!.volume - 12 * (minus(5) - minus(3)), 3);
    for (const bad of [ready, { ...ready, exact: ready.exact.slice(0, 300) }, { ...ready, faces: ready.faces + 1 }]) {
      clearBuildCache();
      // i kdyby se těleso dílu A dostalo pod klíč dílu B, nesmí se ukázat
      await kernel.asmKnow([{ key: sourceKey({ kind: "part", doc: b }), source: { kind: "part", doc: b }, ready: bad }]);
      near(await kernel.build(b), rb);
    }
  }, 180_000);

  it("soubor těžkého dílu těleso nese a po otevření ho dostane jádro; jiná verze ani díl s nálezem ne", async () => {
    const doc = plate("Deska C", 2.5);
    const built = await fresh(doc);
    const shapes = await packOnePart(doc, built, 0, (d) => partExact(d, 0));
    expect(Object.keys(shapes!.bodies!)).toHaveLength(1);
    const raw = JSON.parse(projectJson(doc, 1, [], shapes).json) as CadDoc;
    noteShapes(raw);
    const got: string[] = [];
    const know = async (p: { key: string; ready?: unknown; box?: unknown }[]) => void got.push(...p.map((x) => `${x.key}:${!!x.ready}:${!!x.box}`));
    expect(await partShape(doc, know)).not.toBeNull();
    expect(got).toEqual([`${sourceKey({ kind: "part", doc })}:true:true`]);
    expect(await partShape(plate("Deska C", 2.6), know)).toBeNull();
    noteShapes({ shapes: { ...shapes!, app: "jina" } });
    await partShape(doc, know);
    expect(got).toHaveLength(1);
    const wrong = plate("Deska D", 2.5, [{ id: "x", type: "fillet", name: "Zaoblení 1", radius: 500, edges: { mode: "all" } }]);
    expect((await fresh(wrong)).status.at(-1)!.ok).toBe(false);
    expect(await partExact(wrong, 0)).toBeNull();
    expect(await partExact(doc)).toBeNull(); // rychlý díl těleso nenese
  }, 180_000);

  it("3470b995: jediné upozornění u prvku nesmí znamenat stavbu celého dílu po každém otevření", async () => {
    const { kernel } = await testKit();
    const doc = plate("Deska E", 3, [{ id: "w", type: "cylinder", name: "Válec uvnitř", radius: 3, height: 5, position: [200, 150, 8], axis: "Z", mode: "add" }]);
    const built = await fresh(doc);
    expect(built.status.filter((s) => s.warning).map((s) => s.id)).toEqual(["w"]);
    const exact = await partExact(doc, 0);
    expect(exact).not.toBeNull();
    const ready = readyOf({ ...built, exact: exact! });
    const open = async () => {
      clearBuildCache();
      clearPartCache();
      await kernel.asmKnow([{ key: sourceKey({ kind: "part", doc }), source: { kind: "part", doc }, ready }]);
      return kernel.build(doc);
    };
    const again = await open();
    near(again, built); // i s upozorněním
    expect(again.status.map((s) => s.ms)).toEqual(built.status.map((s) => s.ms));
    // upozornění je česky – v angličtině se díl postaví a řekne to anglicky
    setLang("en");
    try {
      expect((await open()).status.at(-1)!.warning).not.toBe(built.status.at(-1)!.warning);
    } finally {
      setLang("cs");
    }
  }, 180_000);
});
