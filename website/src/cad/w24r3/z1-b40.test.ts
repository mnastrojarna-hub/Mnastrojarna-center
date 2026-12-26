/**
 * Vlna 24, kolo 3, stopa z1 – QA3-B40: porovnání s referencí, když kontrola rozdílů nesedí (booleovská operace jádra je na
 * páru nepřesná): bilance přes společnou část (V_navíc = V_model − V_společné), a když ani ta nesouhlasí, „výsledek
 * nespolehlivý“ místo čísla – v textu, CSV i v panelu (data-compare-side-state).
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { commonBalance, compareShapes, type CompareResult } from "../compare";
import { compareReportText, sideVolumeText } from "../compare-report";
import { setLang } from "../i18n";
import { writeStepFile } from "../formats/export";
import "../ext/index";
import "../feat/index";

beforeAll(async () => {
  setLang("cs");
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

describe("QA3-B40: bilance přes společnou část", () => {
  it("commonBalance: věrohodný průnik, se kterým souhlasí aspoň jedna přímá strana → čísla z průniku; jinak null (nespolehlivé)", () => {
    // model 1000, reference 900, společné 880 → navíc 120, chybí 20; přímá strana „chybí“ 20 souhlasí, „navíc“ 3500 je ta vadná
    expect(commonBalance(1000_000, 900_000, 880_000, 3_500_000, 20_000)).toEqual({ common: 880_000, extra: 120_000, missing: 20_000 });
    // průnik nespočítaný, záporná strana, nebo žádná přímá strana nesouhlasí → nespolehlivé
    expect(commonBalance(1000_000, 900_000, null, 3_500_000, 20_000)).toBeNull();
    expect(commonBalance(1000_000, 900_000, 1_200_000, 3_500_000, 20_000)).toBeNull();
    expect(commonBalance(1000_000, 900_000, 880_000, 3_500_000, 700_000)).toBeNull();
  });
  it("text a CSV: s bilancí „(přes společnou část)“, bez ní „výsledek nespolehlivý“ místo čísla", () => {
    const side = { volume: 3_500_000, regions: [], noise: { count: 0, volume: 0 }, more: { count: 0, volume: 0 } } as unknown as NonNullable<CompareResult["extra"]>;
    const f = (v: number) => `${v}`;
    expect(sideVolumeText({ extra: side, missing: side, balance: { common: 1, extra: 120_000, missing: 20_000 } }, "extra", f)).toBe("120000 (přes společnou část)");
    expect(sideVolumeText({ extra: side, missing: side, balance: null }, "missing", f)).toBe("výsledek nespolehlivý");
    expect(sideVolumeText({ extra: side, missing: side }, "extra", f)).toBe("3500000");
  });
  it("nosník I 400×300 proti kopii pootočené o 90° (automatické zarovnání): objemy navíc / chybí souhlasí s rozdílem objemů, nikdy chybné číslo bez upozornění", { timeout: 300_000 }, async () => {
    const prof = r.draw([-150, -200]).hLine(300).vLine(24).hLine(-143.25).vLine(352).hLine(143.25).vLine(24).hLine(-300).vLine(-24).hLine(143.25).vLine(-352).hLine(-143.25).close();
    const beam = (prof.sketchOnPlane("YZ").extrude(2000) as r.Shape3D).fillet(27, (e) => e.inDirection("X").inBox([-1e4, -10, -180], [1e4, 10, 180])) as r.Shape3D;
    const turned = beam.clone().rotate(90, [0, 0, 0], [1, 0, 0]).translate(0, 500, 300) as r.Shape3D;
    const fromStep = (await r.importSTEP(new Blob([writeStepFile(turned) as BlobPart]))) as r.Shape3D;
    const res = compareShapes(beam, fromStep, { align: { mode: "auto" }, map: false, ghost: false, regionMeshes: 0 });
    const txt = compareReportText(res, { model: "Nosník", tolerance: 0.1 });
    if (res.residual != null && Math.abs(res.residual) > Math.max(1, 1e-5 * res.model.volume)) {
      // nepřesná booleovská operace: číslo jen z bilance přes průnik, nebo „výsledek nespolehlivý“
      expect(res.balance !== undefined).toBe(true);
      expect(txt).toMatch(/přes společnou část|výsledek nespolehlivý/);
      if (res.balance) expect(Math.abs(res.balance.extra - res.balance.missing - res.volumeDiff)).toBeLessThan(1);
    } else {
      expect(Math.abs(res.extra!.volume - res.missing!.volume - res.volumeDiff)).toBeLessThan(Math.max(1, 1e-5 * res.model.volume));
      expect(res.balance).toBeUndefined();
    }
  });
});
