/** MG27-09: druhý základní tvar z okna musí těleso vždy změnit – ve všech operacích a u všech tvarů. */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { newExtFeature, newFeature } from "../defaults";
import { emptyDoc, type CadDoc, type Feature, type Vec3 } from "../types";
import "./prims";
import { followMode, isShape, shapePos, startShape } from "./start";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

const KINDS = ["box", "cylinder", "tube", "cone", "sphere", "prim.prism", "prim.pyramid", "prim.wedge", "prim.torus"];
const make = (d: CadDoc, k: string): Feature => (k.startsWith("prim.") ? newExtFeature(d, k, {}) : newFeature(d, k as never));
const withMode = (f: Feature, mode: string): Feature => (f.type === "ext" ? { ...f, data: { ...f.data, mode } } : ({ ...f, mode } as Feature));

describe("výchozí poloha tvaru přidaného z okna", () => {
  it.each(KINDS)("%s na stejný tvar i na kvádr: Přidat, Odebrat i Průnik těleso změní a výsledek je platný", async (k) => {
    for (const first of new Set([k, "box"])) {
      const d0: CadDoc = { ...emptyDoc("t") };
      const base = { ...d0, features: [make(d0, first)] };
      const b0 = await buildDoc(base);
      const { f, start } = startShape(make(base, k), b0.metrics!.bbox);
      expect(start).not.toBeNull();
      for (const mode of ["add", "cut", "intersect"]) {
        const g = mode === "add" ? f : followMode(f, withMode(f, mode), start);
        const res = await buildDoc({ ...base, features: [...base.features, g] });
        const st = res.status[1];
        expect([first, mode, st.ok, st.warning ?? "", st.error ?? "", res.metrics?.valid !== false], `${k} na ${first}: ${mode}`).toEqual([first, mode, true, "", "", true]);
        expect(Math.abs(res.metrics!.volume - b0.metrics!.volume), `${k} na ${first}: ${mode}`).toBeGreaterThan(1);
      }
    }
  }, 60_000);
  it("první tvar zůstává v počátku; přepnutí tam a zpět vrátí polohu; ručně posunutý tvar se nepřesadí; jiný prvek beze změny", () => {
    const d = emptyDoc("t");
    const box: [Vec3, Vec3] = [[0, 0, 0], [60, 40, 20]];
    const f = newFeature(d, "cylinder");
    expect(startShape(f, null)).toEqual({ f, start: null });
    const s = startShape(f, box);
    expect(shapePos(s.f)).toEqual([30, 20, 20]);
    const cut = followMode(s.f, withMode(s.f, "cut"), s.start);
    expect(shapePos(cut)).toEqual([30, 20, 10]);
    expect(shapePos(followMode(cut, withMode(cut, "add"), s.start))).toEqual([30, 20, 20]);
    const own = { ...s.f, position: [5, 5, 0] } as Feature;
    expect(shapePos(followMode(own, withMode(own, "cut"), s.start))).toEqual([5, 5, 0]);
    const h = newFeature(d, "hole");
    expect(isShape(h)).toBe(false);
    expect(startShape(h, box).f).toBe(h);
  });
});
