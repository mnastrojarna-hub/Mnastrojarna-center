import { expect, it } from "vitest";
import { testKit } from "../w26vykres/testkit";
import { buildDoc } from "../build";
import { exactCheck } from "../check";
import { familyById, makeFromText, search } from "../library";
import { BEARINGS } from "../library/tables";
import { boltCircleCmd } from "../w26menu/panel-cmd";

it("MO28-02: díry na kružnici z opačného konce začínají na dolním čele", async () => {
  const run = await testKit();
  const vol = async (cmd: string) => {
    const { ws, errors } = await run(['nový díl "Příruba"', "válec 90 40 osa X", cmd]);
    expect(errors).toEqual([]);
    const b = await run.kernel.build(ws.listDocs()[0].doc, "normal" as never);
    const V = b.mesh!.vertices; // body na stěně první díry (střed y 30, z 0, r 4,5)
    const x = Array.from({ length: V.length / 3 }, (_, i) => [V[3 * i], V[3 * i + 1], V[3 * i + 2]]).filter((p) => Math.abs(Math.hypot(p[1] - 30, p[2]) - 4.5) < 1e-3).map((p) => Math.round(p[0]) + 0);
    return { volume: b.metrics!.volume, at: [Math.min(...x), Math.max(...x)] };
  };
  const b = { d: 9, pitch: 60, count: 6, start: 0, depth: 10, axis: "X" as const };
  const plus = await vol(`${boltCircleCmd(b)} dno ploché`);
  const minus = await vol(`${boltCircleCmd({ ...b, fromMinus: true })} dno ploché`);
  const want = (Math.PI / 4) * (90 ** 2 * 40 - 6 * 9 ** 2 * 10);
  expect(plus.volume).toBeCloseTo(want, 0);
  expect(minus.volume).toBeCloseTo(want, 0);
  // zadní díra je jen na čele x = 0, přední jen na x = 40 (síť: vrcholy dna díry)
  expect(plus.at).toEqual([30, 40]);
  expect(minus.at).toEqual([0, 10]);
}, 60_000);

it("MO28-02: rotace profilu přes osu řekne, co změnit", async () => {
  const run = await testKit();
  const { r } = await run(['nový díl "Hřídel"', "skica XZ: čára -50 0 200 0 200 30 -50 30 uzavřít", "rotovat"]);
  expect(JSON.stringify(r.entries)).toMatch(/obou stranách osy rotace/);
}, 60_000);

it("MO28-02: neznámé ložisko ani závit se potichu nenahradí jiným", () => {
  const top = (q: string) => search(q, 1)[0];
  expect(top("ložisko 6030")).toMatchObject({ values: { code: "6030" } });
  expect(top("ložisko 6030").missing).toBeUndefined();
  expect(top("ložisko 6099").missing).toBe("6099");
  expect(makeFromText("ložisko 6099")).toBeNull();
  expect(top("ložisko 6205").missing).toBeUndefined();
  expect(top("matice m17").missing).toBe("M17");
  expect(top("matice m16").missing).toBeUndefined();
  expect(top("ložisko").missing).toBeUndefined();
});

it("MO28-92: každé kuličkové ložisko katalogu projde přesnou kontrolou tělesa", async () => {
  await testKit();
  const f = familyById("bearing6")!;
  const bad: string[] = [];
  for (const code of Object.keys(BEARINGS)) {
    const doc = f.make({ code, seal: "", balls: true });
    // dvě kuličky stačí: vada byla u každé stejná
    const features = doc.features.map((x) => (x.type === "pattern" ? { ...x, count: 2, angle: 40 } : x));
    const { body, metrics } = await buildDoc({ ...doc, features });
    if (!body || !exactCheck(body).valid || metrics?.solids !== 1) bad.push(code);
  }
  expect(bad).toEqual([]);
}, 240_000);
