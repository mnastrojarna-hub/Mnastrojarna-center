/**
 * Vlna 24, kolo 3, stopa z1 – QA3-B01 / TV-031: odkazy na plochu / hranu / vrchol NEAKTIVNÍHO tělesa se řeší na správném
 * tělese – `Ref.body` (název tělesa + místní číslo, jak je ukládá výběr v prohlížeči) i globální číslo složeného tvaru bez
 * `body` (číslování, které vidí agent v textu a JSON): tečná rovina k plášti válce jiného tělesa, rovina na ploše jiného tělesa,
 * posun z bodu do bodu mezi tělesy.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import type { Ref } from "../refs";
import "../ext/index";
import "../feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

const doc = (features: Feature[]): CadDoc => ({ ...emptyDoc("Test"), features });
const box = (id: string, size: [number, number, number], position: [number, number, number], extra: Partial<Feature> = {}): Feature => ({ id, name: id, type: "box", size, position, centered: false, mode: "add", ...extra }) as Feature;
/** kvádr (aktivní „Těleso 1“) a samostatné těleso „Válec“ (Ø20, osa Z, střed v [−50; 0]) – aktivní zůstane kvádr */
const base = (): Feature[] => [
  box("b", [40, 40, 20], [0, 0, 0], { mode: "new" }),
  { id: "c", name: "c", type: "cylinder", radius: 10, height: 20, position: [-50, 0, 0], axis: "Z", mode: "new", body: "Válec" } as Feature,
  box("b2", [5, 5, 5], [0, 0, 20], { body: "Těleso 1" }),
];
const datum = (id: string, planeDef: unknown): Feature => ({ id, name: id, type: "datum", origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0], size: 50, planeDef }) as Feature;

async function cylFace() {
  const res = await buildDoc(doc(base()));
  expect(res.status.every((s) => s.ok)).toBe(true);
  const bs = res.bodies!;
  expect(bs.map((b) => [b.name, b.active])).toEqual([["Těleso 1", true], ["Válec", false]]);
  const v = bs[1];
  // plášť válce v tělese „Válec“ (místní číslo) – plocha s největší plochou mezi jeho 3 plochami
  const cyl = (res as unknown as { body: r.Shape3D }).body.faces.slice(v.faceStart, v.faceStart + v.faceCount).findIndex((f) => f.geomType === "CYLINDRE");
  expect(cyl).toBeGreaterThanOrEqual(0);
  return { global: v.faceStart + cyl, local: cyl, res };
}

describe("QA3-B01: odkaz na entitu neaktivního tělesa", () => {
  it("tečná rovina k plášti válce jiného tělesa – s `body` i globálním číslem bez `body` (dřív „plocha už v modelu není“)", async () => {
    const { global, local } = await cylFace();
    for (const face of [{ kind: "face", index: local, body: "Válec" }, { kind: "face", index: global }] as Ref[]) {
      const res = await buildDoc(doc([...base(), datum("d", { kind: "tangentCyl", face, through: { kind: "csys", axis: "Y" } })]));
      const st = res.status[res.status.length - 1];
      expect(st.ok, JSON.stringify([face, st.error])).toBe(true);
      // tečná rovina ∥ XZ k válci se středem y = 0, r = 10 → y = ±10, osa válce v x = −50
      const d = res.resolved?.datums?.d ?? null;
      if (d) expect(Math.abs(Math.abs(d.origin[1]) - 10)).toBeLessThan(1e-6);
    }
  });
  it("posun z bodu do bodu mezi tělesy (TV-031): z rohu kvádru do středu horní hrany válce jiného tělesa", async () => {
    const { res } = await cylFace();
    const v = res.bodies![1];
    const body = (res as unknown as { body: r.Shape3D }).body;
    // kruhová horní hrana válce (z = 20) v tělese „Válec“
    const edges = body.edges.slice(v.edgeStart, v.edgeStart + v.edgeCount);
    const top = edges.findIndex((e) => e.geomType === "CIRCLE" && Math.abs(e.startPoint.z - 20) < 1e-6);
    expect(top).toBeGreaterThanOrEqual(0);
    const t: Feature = { id: "t", name: "t", type: "transform", translate: [0, 0, 0], rotateAxis: "Z", rotateAngle: 0, scale: 1, translateRef: { a: { kind: "xyz", p: [0, 0, 20] }, b: { kind: "edge", index: top, at: "center", body: "Válec" } } } as Feature;
    const out = await buildDoc(doc([...base(), t]));
    const st = out.status[out.status.length - 1];
    expect(st.ok, st.error).toBe(true);
    const moved = out.bodies!.find((b) => b.name === "Těleso 1")!;
    expect(moved).toBeTruthy();
    // kvádr 40 × 40 × 20 (+5³) posunut o (−50, 0, 0): obálka složeného tvaru začíná na x = −60 (válec) a kvádr je v x ∈ ⟨−50; −10⟩
    const bb = (out as unknown as { body: r.Shape3D }).body.boundingBox.bounds;
    expect(bb[1][0]).toBeCloseTo(-10, 6);
    // globální číslo hrany bez `body` funguje stejně
    const g = { ...t, translateRef: { a: { kind: "xyz", p: [0, 0, 20] }, b: { kind: "edge", index: v.edgeStart + top, at: "center" } } } as Feature;
    const out2 = await buildDoc(doc([...base(), g]));
    expect(out2.status[out2.status.length - 1].ok, out2.status[out2.status.length - 1].error).toBe(true);
    expect((out2 as unknown as { body: r.Shape3D }).body.boundingBox.bounds[1][0]).toBeCloseTo(-10, 6);
  });
  it("neexistující těleso v odkazu = srozumitelná chyba, ne tichý odkaz na aktivní těleso", async () => {
    const res = await buildDoc(doc([...base(), datum("d", { kind: "face", ref: { kind: "face", index: 0, body: "Neexistuje" } })]));
    const st = res.status[res.status.length - 1];
    expect(st.ok).toBe(false);
    expect(st.error).toMatch(/Těleso „Neexistuje“ odkazu v dílu není/);
  });
});
