/** Vlna 26 N20-08: přesná kontrola velkého dílu hlásí rostoucí počet prověřených ploch a verdikt je stejný jako kontrola celku. */
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { countSub, exactCheck, exactCheckBySolid, isValidShape } from "../check";
import { booleanOnce } from "../fastbool";
import { ProgressTicker } from "../w25pravda19/timeout-detail";
import { withExactProgress } from "./exact-progress";
import { setHostAssets } from "../host-assets";
import { setLang } from "../i18n";
import type { CadProgress } from "../kernel-client";

beforeAll(async () => {
  setLang("cs");
  setHostAssets({ font: async (n) => new Uint8Array(fs.readFileSync(path.resolve(__dirname, "../../../public/fonts", n))).buffer });
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

/** hřídel s drážkou, jejíž vada je vidět jen přesnou metodou (převzato z w24/f-exact.test.ts) */
const keyedShaft = () => {
  const rev = r.draw([-80, 0]).lineTo([-80, 10]).lineTo([-50, 10]).lineTo([-50, 12]).lineTo([50, 12]).lineTo([50, 10]).lineTo([80, 10]).lineTo([80, 0]).close().sketchOnPlane("XY").revolve([1, 0, 0]) as r.Shape3D;
  const cut = booleanOnce("Cut", rev, [r.drawRoundedRectangle(30, 8, 4).sketchOnPlane("XY", 8).extrude(4) as r.Shape3D]);
  const oc = r.getOC() as unknown as { ShapeUpgrade_UnifySameDomain: new (s: unknown, e: boolean, f: boolean, c: boolean) => { SetAngularTolerance(t: number): void; Build(): void; Shape(): unknown } };
  const u = new oc.ShapeUpgrade_UnifySameDomain(cut.wrapped, true, true, true);
  u.SetAngularTolerance(0.001);
  u.Build();
  return r.cast(u.Shape() as never) as unknown as r.Shape3D;
};
/** děrovaná deska n × n válcových děr (n² + 6 ploch) */
const plate = (n: number, x0 = 0) => {
  const box = r.makeBox([x0, 0, 0], [x0 + n * 10, n * 10, 5]) as r.Shape3D;
  const holes = Array.from({ length: n * n }, (_, i) => r.makeCylinder(3, 5, [x0 + 5 + 10 * (i % n), 5 + 10 * Math.floor(i / n), 0], [0, 0, 1]) as unknown as r.Shape3D);
  return booleanOnce("Cut", box, holes);
};
const watched = async <T>(run: () => T) => {
  const seen: [number, number][] = [];
  const v = await withExactProgress((d, t) => seen.push([d, t]), async () => run());
  return { v, seen };
};

describe("N20-08 průběh přesné kontroly", () => {
  it("díl s 400+ plochami: počet ploch roste od 0 do celku a výsledek je stejný", async () => {
    const s = plate(21);
    const faces = countSub(s, "FACE");
    expect(faces).toBeGreaterThan(400);
    const t0 = performance.now();
    const whole = exactCheck(s);
    const t1 = performance.now();
    const { v, seen } = await watched(() => exactCheck(s));
    const t2 = performance.now();
    console.log(JSON.stringify({ faces, celekMs: Math.round(t1 - t0), poPlochachMs: Math.round(t2 - t1), zprav: seen.length }));
    expect({ ...v, ms: 0 }).toEqual({ ...whole, ms: 0 });
    expect(seen[0]).toEqual([0, faces]);
    expect(seen.at(-1)).toEqual([faces, faces]);
    for (let i = 1; i < seen.length; i++) expect(seen[i][0]).toBeGreaterThanOrEqual(seen[i - 1][0]);
  }, 120_000);
  it("vada viditelná jen přesnou metodou se po plochách neztratí (verdikt i čísla ploch stejná)", async () => {
    const both = r.makeCompound([plate(9), keyedShaft().translate(0, 0, 100)]) as unknown as r.Shape3D;
    expect(countSub(both, "FACE")).toBeGreaterThan(64);
    expect(isValidShape(both)).toBe(true);
    const whole = exactCheck(both);
    expect(whole.valid).toBe(false);
    expect({ ...(await watched(() => exactCheck(both))).v, ms: 0 }).toEqual({ ...whole, ms: 0 });
  }, 120_000);
  it("sestava po tělesech: čísla rostou přes celý tvar", async () => {
    const both = r.makeCompound([plate(9), plate(9, 200)]) as unknown as r.Shape3D;
    const { v, seen } = await watched(() => exactCheckBySolid(both, 400));
    expect(v.valid).toBe(true);
    expect(seen.at(-1)).toEqual([174, 174]);
    expect(seen.some(([d]) => d === 87)).toBe(true);
  }, 120_000);
  it("mncad run --progress ukáže prověřené plochy a čas od posledního posunu, ne „síť modelu“; štítek v aplikaci totéž", async () => {
    const t = new ProgressTicker();
    t.event({ t: "op-start", line: 7, op: "check:exact", at: 0 }, 0);
    t.event({ t: "progress", op: "build", index: 0, total: 1, phase: "mesh" }, 1000);
    t.event({ t: "progress", op: "validity", index: 119, total: 447, name: "", phase: "feature" }, 11_000);
    expect(t.line(12_000)).toBe("L7 check:exact … 12 s (přesná kontrola: plocha 120/447), od posledního posunu 1 s");
    const { progressLabel } = await import("@/components/cad/compute-chip");
    expect(progressLabel({ op: "validity", phase: "feature", index: 119, total: 447, name: "", startedAt: 0, featureAt: 0 } as CadProgress)).toBe("Přesná kontrola: plocha 120/447");
  });
});
