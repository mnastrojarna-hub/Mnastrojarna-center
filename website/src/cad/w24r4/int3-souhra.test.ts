/**
 * Vlna 24 kolo 4 – integrace, třetí část: souhra x3a (Coonsova záplata setbacku) × R19 (zpětné čtení výstupu).
 *
 * Po x3a dává projekce půdorysu kvádru se setbackem ve všech hranách řetěz Bézierových křivek téže kružnice R6 tam a zpět
 * (dvě hrany přes sebe: 90° → 180° a hned 180° → 162,5°). `pathToPolys` ho sloučil v jeden „oblouk“ se součtem úhlů
 * 72,5° a PDF / SVG / DXF zapsaly jen ten – zbytek čáry (162,5° → 180°) v souboru chyběl a `výkres export pdf` dal
 * ✗ drawing.output-mismatch („chybí čáry listu: 1“). Oprava na dvou místech: proložení oblouku bere jen řetěz, který po
 * kružnici postupuje jedním směrem (drawing.ts fitArc), a zápis oblouku (drawing-arcs.ts polyArcOk) odmítne oblouk, jehož
 * čára jde tam a zpět – zapíše ji lomenou čarou.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { polyArcOk, type PolyArc } from "../drawing-arcs";
import { pathToPolys } from "../drawing";
import { memoryFileSink, memoryFileSource } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import type { Vec2 } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

const R = 6;
const C: Vec2 = [50, 40];
const at = (deg: number): Vec2 => [C[0] + R * Math.cos((deg * Math.PI) / 180), C[1] + R * Math.sin((deg * Math.PI) / 180)];
const f = (n: number) => n.toFixed(6);
/** SVG příkaz C kruhového oblouku a0 → a1 [°] (|a1 − a0| ≤ 45° – jako Bézierova náhrada z projekce) */
function cubic(a0: number, a1: number): string {
  const t0 = (a0 * Math.PI) / 180;
  const t1 = (a1 * Math.PI) / 180;
  const k = (4 / 3) * Math.tan((t1 - t0) / 4) * R;
  const p1: Vec2 = [at(a0)[0] - k * Math.sin(t0), at(a0)[1] + k * Math.cos(t0)];
  const p2: Vec2 = [at(a1)[0] + k * Math.sin(t1), at(a1)[1] - k * Math.cos(t1)];
  const e = at(a1);
  return `C ${f(p1[0])} ${f(p1[1])} ${f(p2[0])} ${f(p2[1])} ${f(e[0])} ${f(e[1])}`;
}
/** úhlová dráha bodů čáry kolem středu oblouku [rad] (součet absolutních kroků) */
function travelOf(pts: Vec2[], c: Vec2): number {
  let s = 0;
  for (let k = 1; k < pts.length; k++) {
    let d = (Math.atan2(pts[k][1] - c[1], pts[k][0] - c[0]) - Math.atan2(pts[k - 1][1] - c[1], pts[k - 1][0] - c[0])) % (2 * Math.PI);
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d <= -Math.PI) d += 2 * Math.PI;
    s += Math.abs(d);
  }
  return s;
}

describe("vlna 24 kolo 4 – souhra x3a × R19: řetěz oblouků tam a zpět", () => {
  const back = `M ${f(at(90)[0])} ${f(at(90)[1])} ${cubic(90, 135)} ${cubic(135, 180)} ${cubic(180, 162.5)}`;

  it("pathToPolys: řetěz tam a zpět není jeden oblouk – každý oblouk čáry pokrývá právě její body", () => {
    const polys = pathToPolys(back);
    const arcs = polys.filter((p) => p.arc);
    expect(arcs.length).toBeGreaterThan(0);
    for (const p of arcs) {
      const a = p.arc!;
      // rozsah oblouku = úhlová dráha bodů (nic se nevynechá)
      expect(Math.abs(Math.abs(a.da) - travelOf(p.pts, a.c))).toBeLessThan(1e-3);
      expect(polyArcOk(p)).not.toBeNull();
    }
    // čára dál dosahuje 180° (nejvzdálenější bod od startu na kružnici)
    const far = at(180);
    expect(polys.some((p) => p.pts.some((q) => Math.hypot(q[0] - far[0], q[1] - far[1]) < 1e-3))).toBe(true);
    // jednosměrný řetěz 90° → 180° zůstává jedním obloukem 90°
    const one = pathToPolys(`M ${f(at(90)[0])} ${f(at(90)[1])} ${cubic(90, 135)} ${cubic(135, 180)}`);
    expect(one).toHaveLength(1);
    expect(Math.abs(one[0].arc!.da)).toBeCloseTo(Math.PI / 2, 3);
  });

  it("polyArcOk: oblouk čáry tam a zpět se nezapíše (lomená čára), jednosměrný ano", () => {
    const pts: Vec2[] = [];
    for (let d = 90; d <= 180; d += 2.5) pts.push(at(d));
    for (let d = 177.5; d >= 162.5; d -= 2.5) pts.push(at(d));
    const rad = (deg: number) => (deg * Math.PI) / 180;
    const bad: PolyArc = { c: C, r: R, a0: rad(90), da: rad(72.5) };
    expect(polyArcOk({ pts, arc: bad })).toBeNull();
    const fwd = pts.slice(0, 37);
    expect(polyArcOk({ pts: fwd, arc: { c: C, r: R, a0: rad(90), da: rad(90) } })).not.toBeNull();
    // obrácený směr bodů i oblouku
    expect(polyArcOk({ pts: [...fwd].reverse(), arc: { c: C, r: R, a0: rad(180), da: -rad(90) } })).not.toBeNull();
  });

  it("engine + jádro: kvádr se setbackem ve všech hranách – výkres dokótovat a PDF ověřené zpětným čtením (bez output-mismatch)", async () => {
    setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
    const { inProcessTransport } = await import("../kernel-inprocess");
    const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
    await kernel.init();
    const files = memoryFileSink();
    const ws = new MemoryWorkspace();
    const r = await runScript(
      ws,
      ['nový díl "Blok SB"', "kvádr 60 40 20", "zaoblit 3 setback 6", "výkres A3 na šířku pohledy přední,horní,pravý", "výkres dokótovat", "výkres export pdf"].join("\n"),
      { kernel, files, inputs: memoryFileSource({}), now: () => Date.now() },
    );
    const txt = formatConsole(r);
    expect(r.entries.filter((e) => e.code === "drawing.output-mismatch"), txt).toEqual([]);
    expect(r.entries.some((e) => e.code === "drawing.output-verified"), txt).toBe(true);
    expect([...files.files.keys()].filter((n) => n.endsWith(".pdf")), txt).toHaveLength(1);
  }, 600_000);
});
