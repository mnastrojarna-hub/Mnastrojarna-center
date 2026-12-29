/** MO28-49: obrys volné plochy, který jádro nenajde – lopatka má v pohledu obě krajní hrany, ne jen jednu. */
import * as r from "replicad";
import { describe, expect, it } from "vitest";
import { buildDoc } from "../build";
import type { Cam } from "../drawing";
import { pathToPolys } from "../drawing";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { kernelMissesOutline, meshHide } from "./mesh-hide";

const A = "-157.191 -78.812 -127.916 -47.144 -79.504 -7.714 -17.981 31.144 47.417 63.291 105.632 85.741 145.931 98.315 155.411 100.941 160.353 102.26 168.737 87.74 164.096 85.897 155.18 82.295 117.07 65.93 61.449 38.987 -2.019 3.497 -63.504 -35.427 -114.786 -69.886 -149.777 -91.653 -164.545 -95";
/** profil A zkroucený a zúžený podle výšky – šest řezů */
const cut = (k: number): string => {
  const p = A.split(" ").map(Number);
  const [a, m] = [(k * 9 * Math.PI) / 180, 1 - 0.04 * k];
  return p.map((_, i) => (i % 2 ? p[i - 1] * Math.sin(a) + p[i] * Math.cos(a) : p[i] * Math.cos(a) - p[i + 1] * Math.sin(a)) * m).map((x) => x.toFixed(3)).join(" ");
};
const HEIGHTS = [420, 620, 900, 1200, 1450, 1620];
const CAMS: Record<string, Cam> = { front: { d: [0, -1, 0], x: [1, 0, 0] }, left: { d: [-1, 0, 0], x: [0, -1, 0] }, iso: { d: [0.57735, -0.57735, 0.57735], x: [0.70711, 0.70711, 0] } };

describe("obrys volných ploch", () => {
  it("lopatka má v každé výšce oba kraje a poloha sedí na síti tělesa", { timeout: 120_000 }, async () => {
    await realKernel();
    const ws = new MemoryWorkspace();
    await runReal(['nový díl "L"', ...HEIGHTS.map((h, k) => `skica XY odsazení ${h}: spline ${cut(k)} uzavřít`), `šablonovat ${HEIGHTS.map((_, k) => `"Skica ${k + 1}"`).join(" ")}`].join("\n"), {}, ws);
    const body = (await buildDoc(ws.listDocs().find((x) => x.doc.name === "L")!.doc)).body!;
    const m = body.mesh({ tolerance: 0.05, angularTolerance: 0.1 });
    let missed = false;
    for (const [name, cam] of Object.entries(CAMS).slice(0, 2)) {
      missed ||= kernelMissesOutline(body, cam);
      const lines = meshHide(body, cam).visible.flatMap(pathToPolys).map((p) => p.pts);
      for (const z of [480, 700, 1000, 1300, 1600]) {
        // kraje tělesa ve výšce z podle sítě
        const xs: number[] = [];
        for (let k = 0; k < m.triangles.length; k += 3)
          for (let e = 0; e < 3; e++) {
            const [a, b] = [m.triangles[k + e], m.triangles[k + ((e + 1) % 3)]].map((i) => m.vertices.slice(3 * i, 3 * i + 3));
            if (a[2] > z === b[2] > z) continue;
            const t = (z - a[2]) / (b[2] - a[2]);
            xs.push([0, 1, 2].reduce((s, j) => s + cam.x[j] * (a[j] + (b[j] - a[j]) * t), 0));
          }
        const hit = lines.flatMap((l) => l.slice(1).flatMap((b, i) => (l[i][1] > -z === b[1] > -z ? [] : [l[i][0] + ((b[0] - l[i][0]) * (-z - l[i][1])) / (b[1] - l[i][1])])));
        expect(Math.abs(Math.min(...hit) - Math.min(...xs)), `${name} ${z} vlevo`).toBeLessThan(0.15);
        expect(Math.abs(Math.max(...hit) - Math.max(...xs)), `${name} ${z} vpravo`).toBeLessThan(0.15);
      }
    }
    expect(missed).toBe(true); // jádro samo by kus obrysu vynechalo
    // opakovaný díl v sestavě: plocha se kopíruje jednou, celá sestava vůbec ne
    const cam = Object.values(CAMS).find((c) => kernelMissesOutline(body, c))!;
    const three = r.makeCompound([0, 1, 2].map((k) => body.clone().translate([600 * k, 0, 0])) as never) as unknown as r.Shape3D;
    let whole = 0;
    three.serialize = () => (whole++, "");
    expect(kernelMissesOutline(three, cam)).toBe(true);
    expect(whole).toBe(0);
  });

  it("díl bez volných ploch a vytažený hladký profil jdou dál přes jádro", { timeout: 60_000 }, async () => {
    await realKernel();
    expect(kernelMissesOutline(r.makeCylinder(10, 30) as never, CAMS.front)).toBe(false);
    const ws = new MemoryWorkspace();
    await runReal(['nový díl "P"', `skica XY: spline ${A} uzavřít`, "vysunout 40"].join("\n"), {}, ws);
    const p = (await buildDoc(ws.listDocs().find((x) => x.doc.name === "P")!.doc)).body!;
    for (const cam of Object.values(CAMS)) expect(kernelMissesOutline(p, cam)).toBe(false);
  });

  it("pata lopatky se kótuje přímo (plošina 320, zámek 300, výšky od osy), ne od oblého kraje listu", { timeout: 240_000 }, async () => {
    await realKernel();
    const ws = new MemoryWorkspace();
    // zúžený list začíná v plošině; pata = plošina 320 × 100 a zámek 300 × 52 pod ní, obě uprostřed
    await runReal(
      ['nový díl "L"', ...HEIGHTS.map((h, k) => `skica XY odsazení ${h}: spline ${cut(k)} uzavřít`), `šablonovat ${HEIGHTS.map((_, k) => `"Skica ${k + 1}"`).join(" ")}`, "kvádr 320 100 14 v 0 0 416", "kvádr 300 52 40 v 0 0 376", "výkres auto", "výkres dokótovat"].join("\n"),
      {},
      ws,
    );
    const doc = ws.listDocs().find((x) => x.doc.name === "L")!.doc as unknown as { drawings: { annotations: { type: string; view: string; kind?: string; auto?: string; a: number[]; b: number[] }[] }[] };
    const dims = doc.drawings[0].annotations.filter((a) => a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical"));
    const vals = dims.map((a) => Math.abs(a.kind === "horizontal" ? a.b[0] - a.a[0] : a.b[1] - a.a[1]));
    const has = (x: number) => vals.some((v) => Math.abs(v - x) < 0.01);
    expect(has(320) || has(160), `${vals}`).toBe(true);
    expect(has(300) || has(150), `${vals}`).toBe(true);
    expect(has(100) || has(50), `${vals}`).toBe(true);
    expect(has(52) || has(26), `${vals}`).toBe(true);
  });
});
