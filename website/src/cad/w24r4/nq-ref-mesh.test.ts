/**
 * Vlna 24, kolo 4, stopa nq – A5: import STL se ~390 tis. trojúhelníky se celý převáděl na B-rep (sešití, sloučení plošek,
 * oprava tělesa – minuty). Nově se velká síť (nad 60 tis. trojúhelníků) otevře jako referenční síť: zobrazení a měření nad
 * trojúhelníky bez převodu (rozměry, plocha, objem uzavřené sítě, vzdálenost bodů s přichycením k vrcholu); převod na těleso
 * je volba prvku Import. Neutrální síť: krychle 100 mm s plochami rozdělenými na mřížku (388 800 trojúhelníků).
 * Cíl reportu: 400 tis. trojúhelníků pod 10 s – celá cesta (čtení STL, příprava, stavba dílu se sítí výsledku).
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import "../ext/index";
import { putBlob } from "../blobs";
import { prepareImportWith } from "../formats/import-core";
import { writeBinarySTL } from "../formats/mesh-io";
import { setLang } from "../i18n";
import { REF_FACE, refMeasure, refMeshFrom, snapToTriangle } from "../ref-mesh";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { realHost } from "../w22/real-host";
import { emptyDoc, uid, type CadDoc, type Feature, type Vec3 } from "../types";

beforeAll(async () => {
  setLang("cs");
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

/** krychle a × a × a (roh v počátku), každá stěna mřížka k × k čtverců po dvou trojúhelnících, normály ven; `open` = bez horní stěny */
function cubeMesh(a: number, k: number, open = false): { positions: Float32Array; indices: Uint32Array } {
  const tris: number[] = [];
  const P = (u: number, v: number, face: number): Vec3 => {
    const s = (a * u) / k;
    const t = (a * v) / k;
    return ([[s, t, 0], [t, s, a], [0, s, t], [a, t, s], [t, 0, s], [s, a, t]] as Vec3[])[face];
  };
  for (let f = 0; f < (open ? 5 : 6); f++) {
    const face = open && f >= 1 ? f + 1 : f; // bez horní (1)
    for (let u = 0; u < k; u++)
      for (let v = 0; v < k; v++) {
        const p00 = P(u, v, face), p10 = P(u + 1, v, face), p11 = P(u + 1, v + 1, face), p01 = P(u, v + 1, face);
        // stěny 0, 2, 4 v pořadí (u, v) míří dovnitř → obrátit
        const flip = face === 0 || face === 2 || face === 4;
        const quad = flip ? [p00, p01, p11, p10] : [p00, p10, p11, p01];
        tris.push(...quad[0], ...quad[1], ...quad[2], ...quad[0], ...quad[2], ...quad[3]);
      }
  }
  const positions = Float32Array.from(tris);
  return { positions, indices: new Uint32Array(positions.length / 3).map((_, i) => i) };
}

const stlFile = (m: { positions: Float32Array; indices: Uint32Array }, name: string) => new File([writeBinarySTL(m) as BlobPart], name);
const noSplit = async () => null;

describe("A5 – velký síťový model jako referenční síť (bez převodu na těleso)", () => {
  it("repro: 388 800 trojúhelníků – otevření jako referenční síť, celá cesta pod 10 s, rozměry / plocha / objem ze sítě", { timeout: 120_000 }, async () => {
    const m = cubeMesh(100, 180);
    expect(m.indices.length / 3).toBe(388_800);
    const file = stlFile(m, "krychle.stl");
    const t0 = performance.now();
    const res = await prepareImportWith(file, noSplit);
    expect(res.kind).toBe("body");
    if (res.kind !== "body") return;
    expect(res.ref).toBe(true);
    expect(res.note).toMatch(/otevřen jako referenční síť/);
    const f = { id: uid(), name: "Import krychle.stl", type: "import", fileName: res.fileName, format: res.format, data: res.data, ref: true } as Feature;
    const doc: CadDoc = { ...emptyDoc("Síť"), features: [f] };
    const b = await buildDoc(doc, {});
    const ms = performance.now() - t0;
    expect(ms, `celá cesta ${Math.round(ms)} ms`).toBeLessThan(10_000);
    expect(b.status[0].ok).toBe(true);
    expect(b.status[0].info).toMatch(/^referenční síť 388 800 trojúhelníků · 100 × 100 × 100 mm · plocha ≈ 600 cm² · objem ≈ 1 000 cm³/);
    expect(b.mesh!.triangles.length / 3).toBe(388_800);
    expect(Array.from(b.mesh!.faceGroups)).toEqual([0, 388_800 * 3, REF_FACE]);
    expect(b.metrics!.refMesh).toBe(388_800);
    expect(b.metrics!.approx).toBe(true);
    expect(b.metrics!.volume).toBeCloseTo(1e6, 0);
    expect(b.metrics!.area).toBeCloseTo(6e4, 0);
    expect(b.metrics!.bbox).toEqual([[0, 0, 0], [100, 100, 100]]);
  });

  it("otevřená síť: objem se neurčí (žádná nula ani odhad), hlášeno, kolik hran je bez páru", { timeout: 60_000 }, async () => {
    const rm = refMeshFrom(...(Object.values(cubeMesh(10, 4, true)) as [Float32Array, Uint32Array]));
    expect(rm.closed).toBe(false);
    expect(rm.volume).toBeNull();
    expect(rm.openEdges).toBe(16); // obvod chybějící stěny: 4 × 4 úsečky
    const f = { id: uid(), name: "Import", type: "import", fileName: "otevřená.stl", format: "stl", data: putBlob(writeBinarySTL(cubeMesh(10, 4, true))), ref: true } as Feature;
    const b = await buildDoc({ ...emptyDoc("Otevřená"), features: [f] }, {});
    expect(b.status[0].info).toMatch(/síť není uzavřená \(16 hran bez páru\) – objem se neurčí/);
    expect(b.metrics!.volumeFailed).toBe(true);
  });

  it("malá síť zůstává převodem na těleso (B-rep); „Převést na těleso“ = prvek bez ref; měření bodů s přichycením k vrcholu", { timeout: 120_000 }, async () => {
    const small = await prepareImportWith(stlFile(cubeMesh(20, 1), "kostka.stl"), noSplit);
    expect(small.kind === "body" && small.ref).toBeFalsy();
    if (small.kind !== "body") return;
    const f = { id: uid(), name: "Import", type: "import", fileName: small.fileName, format: small.format, data: small.data } as Feature;
    const b = await buildDoc({ ...emptyDoc("Kostka"), features: [f] }, {});
    expect(b.metrics!.refMesh).toBeUndefined();
    expect(b.metrics!.volume).toBeCloseTo(8000, 3);
    expect(b.metrics!.faces).toBe(6); // sešito a sloučeno do rovinných ploch – těleso
    // přichycení: klik blízko vrcholu → vrchol; uprostřed plošky → bod na plošce
    const tri: [Vec3, Vec3, Vec3] = [[0, 0, 0], [10, 0, 0], [0, 10, 0]];
    expect(snapToTriangle([0.5, 0.4, 0], tri)).toEqual({ p: [0, 0, 0], vertex: true });
    expect(snapToTriangle([3, 3, 0], tri)).toEqual({ p: [3, 3, 0], vertex: false });
    const m2 = refMeasure([0, 0, 0], [30, 40, 0]);
    expect(m2.distance).toBe(50);
    expect(m2.rows[0]).toEqual(["Vzdálenost (síť)", "50 mm"]);
    expect(m2.label).toBe("50 mm");
  });

  it("text: upravit \"Import …\" ref=ne převede na těleso, ref=ano zpět na referenční síť; návod pro AI", { timeout: 180_000 }, async () => {
    const host = await realHost();
    const ws = new MemoryWorkspace();
    const data = putBlob(writeBinarySTL(cubeMesh(20, 2)));
    await ws.openInTab({ ...emptyDoc("Síť"), features: [{ id: "imp", name: "Import kostka.stl", type: "import", fileName: "kostka.stl", format: "stl", data, ref: true } as Feature] });
    const r1 = await runScript(ws, ['upravit "Import kostka.stl" ref=ne', "stav"].join("\n"), host());
    expect(r1.entries.filter((e) => e.level === "error"), JSON.stringify(r1.entries.filter((e) => e.level === "error"))).toEqual([]);
    const f1 = ws.present().features[0] as Extract<Feature, { type: "import" }>;
    expect(f1.ref).toBeFalsy();
    expect((await buildDoc(ws.present(), {})).metrics!.faces).toBe(6);
    await runScript(ws, 'upravit "Import kostka.stl" ref=ano', host());
    expect((ws.present().features[0] as Extract<Feature, { type: "import" }>).ref).toBe(true);
    const b = await buildDoc(ws.present(), {});
    expect(b.metrics!.refMesh).toBe(48);
    const { AGENT_GUIDE } = await import("../agent-guide");
    for (const t of ["**Referenční síť**", 'upravit "Import x.stl" ref=ne', "Převést na těleso"]) expect(AGENT_GUIDE).toContain(t);
  });
});
