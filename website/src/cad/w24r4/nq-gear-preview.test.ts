/**
 * Vlna 24, kolo 4, stopa nq – Q-X9: výpočet ozubeného kola v prohlížeči trval sekundy (report 10,5 s). Měření ukázalo, že
 * stavba tvaru je zlomek (0,2–0,9 s) – většinu času bral přesný výsledek pro náhled: jemná síť, přesný objem a plocha
 * a kontrola platnosti B-rep (u šneku ~4 s). Nově 3D náhled v průvodci staví jádro v režimu náhledu (`PREVIEW_BUILD`: hrubá
 * síť, metriky ze sítě); přesný model vznikne až po Vytvořit v dílu. Test: stejný tvar (obálka, objem), řádově méně času.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc, buildShape } from "../build";
import "../ext/index";
import { KINDS, type GearKind } from "../gears";
import { setLang } from "../i18n";
import { PREVIEW_BUILD, previewDoc } from "@/components/cad/gears/wizard-state";

beforeAll(async () => {
  setLang("cs");
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

describe("Q-X9 – 3D náhled kola v průvodci v režimu náhledu", () => {
  it("čelní, šikmé, kuželové kolo a šnek: náhled = stejný tvar (obálka, objem), hrubší síť, mnohem rychleji než přesný výsledek", { timeout: 300_000 }, async () => {
    let exact = 0;
    let prev = 0;
    for (const kind of ["spur", "helical", "bevel", "worm"] as GearKind[]) {
      const doc = previewDoc(kind, KINDS[kind].defaults(), "wheel");
      await buildShape(doc, Infinity, {}); // tvar zahřátý – porovnává se jen to, co náhled mění (síť, metriky, kontrola)
      let t = performance.now();
      const e = await buildDoc({ ...doc, name: "přesně" }, {});
      exact += performance.now() - t;
      t = performance.now();
      const p = await buildDoc({ ...doc, name: "náhled" }, { quality: PREVIEW_BUILD.quality, light: PREVIEW_BUILD.light });
      prev += performance.now() - t;
      expect(p.status.every((s) => s.ok), kind).toBe(true);
      expect(p.mesh!.triangles.length, kind).toBeLessThan(e.mesh!.triangles.length);
      const diag = Math.hypot(...[0, 1, 2].map((i) => e.metrics!.bbox[1][i] - e.metrics!.bbox[0][i]));
      for (const m of [0, 1]) for (const i of [0, 1, 2]) expect(Math.abs(p.metrics!.bbox[m][i] - e.metrics!.bbox[m][i]), `${kind} obálka`).toBeLessThan(0.01 * diag);
      expect(Math.abs(p.metrics!.volume - e.metrics!.volume) / e.metrics!.volume, `${kind} objem`).toBeLessThan(0.03);
      expect(p.metrics!.approx, kind).toBe(true); // náhled se hlásí jako přibližný (metriky ze sítě)
      expect(e.metrics!.approx, kind).toBeUndefined();
    }
    // v Node přesně ~9 s, náhled ~1,3 s – rezerva pro zatížený stroj
    expect(prev * 3, `náhled ${Math.round(prev)} ms × přesně ${Math.round(exact)} ms`).toBeLessThan(exact);
  });
});
