/**
 * Vlna 24, kolo 4, stopa m – MIRROR-05 (protokol 4. 12., navazuje na QA3-U14): „Zrcadlit prvky · Všechny dosavadní prvky“
 * nad modelem, kde je jen šablonování (a vestavěné Zrcadlení celého tělesa), odmítlo operaci „bez prvků“, ač ruční výběr
 * téhož šablonování kopii vytvořil; náhled formuláře přitom sliboval „Zahrne: Zrcadlení 1“ (prvek bez nástrojového tělesa).
 * Neutrální díl: šablonování kružnic R20 (Z0) → R10 (Z40), Zrcadlení celého tělesa přes XY +40, zrcadlení prvků YZ +30.
 * Kontrola, že se pravidlo U14 nezměnilo: kvádr s dírou – „Všechny“ zrcadlí jen díru, základ dál vynechá.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import { mirrorAllPreview, mirrorCandidates } from "../ext/advanced";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

const F = (x: unknown) => x as Feature;
const doc = (features: Feature[]): CadDoc => ({ ...emptyDoc("Zrcadlení prvků"), features });
const circle = (id: string, z: number, rad: number) => F({ id, name: `Skica ${id}`, type: "sketch", plane: { kind: "base", name: "XY", offset: z }, entities: [{ id: `c${id}`, type: "circle", cx: 0, cy: 0, r: rad }], constraints: [], dims: [] });
const loftModel = (mirrorData: Record<string, unknown>) => [
  circle("1", 0, 20),
  circle("2", 40, 10),
  F({ id: "lf", name: "Šablonování 1", type: "loft", sketchIds: ["1", "2"], ruled: false, mode: "new" }),
  F({ id: "zr", name: "Zrcadlení 1", type: "mirror", plane: "XY", offset: 40, keepOriginal: true }),
  F({ id: "mf", name: "Zrcadlit prvky 1", type: "ext", ext: "adv.mirrorFeatures", data: { features: [], all: false, plane: "YZ", offset: 30, ...mirrorData } }),
];
const run = async (features: Feature[]) => {
  const res = await buildDoc(doc(features));
  const last = res.status[res.status.length - 1];
  return { ok: last.ok, error: last.error, vol: res.metrics?.volume ?? 0, bbox: res.metrics?.bbox, solids: res.metrics?.solids };
};

describe("MIRROR-05: Všechny dosavadní prvky nad samotným šablonováním", () => {
  it("„Všechny“ dá totéž těleso jako ruční výběr šablonování (dřív odmítnuto „bez prvků“)", async () => {
    const manual = await run(loftModel({ features: ["lf"] }));
    expect(manual.ok, manual.error).toBe(true);
    const all = await run(loftModel({ all: true }));
    expect(all.ok, all.error).toBe(true);
    expect(all.vol).toBeCloseTo(manual.vol, 3);
    expect(all.bbox).toEqual(manual.bbox);
    expect(all.bbox?.[1][0]).toBeCloseTo(80, 3); // kopie přes YZ +30 sahá do X 80
  });
  it("náhled formuláře říká totéž co stavba: zahrne šablonování, Zrcadlení (bez nástrojového tělesa) nenabízí", () => {
    const fs = loftModel({ all: true });
    expect(mirrorCandidates({ features: fs }, "mf").map((f) => f.name)).toEqual(["Šablonování 1"]);
    expect(mirrorAllPreview({ features: fs }, "mf")).toEqual({ included: ["Šablonování 1"], skipped: [], copiesBase: true });
  });
  it("pravidlo U14 platí dál: u kvádru s dírou „Všechny“ zrcadlí jen díru, základ nezaplní původní díru", async () => {
    const box = F({ id: "q", name: "Kvádr 1", type: "box", size: [80, 50, 5], position: [0, 0, 0], centered: false, mode: "new" });
    const hole = F({ id: "h", name: "Díra 1", type: "cylinder", radius: 4, height: 5, position: [15, 25, 0], axis: "Z", mode: "cut" });
    const m = F({ id: "m", name: "Zrcadlit prvky 1", type: "ext", ext: "adv.mirrorFeatures", data: { features: [], all: true, plane: "YZ", offset: 40 } });
    const res = await run([box, hole, m]);
    expect(res.ok, res.error).toBe(true);
    expect(res.vol).toBeCloseTo(80 * 50 * 5 - 2 * Math.PI * 16 * 5, 0);
    expect(mirrorAllPreview({ features: [box, hole, m] }, "m")).toEqual({ included: ["Díra 1"], skipped: ["Kvádr 1"] });
  });
});
