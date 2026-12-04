/**
 * Vlna 24, kolo 4, stopa m – souřadný systém jako rovina skici (TG2-CS-ROVINA, TV-039), neutrální geometrie:
 *  - `skica rovina "Souřadný systém 1": …` založí skicu na rovině XY souřadného systému (dřív „pomocné roviny: žádné“),
 *    výpis roviny nese počátek a výsledné osy X a Y skici (= osy X a Y systému), vysunutí odebere přesný objem,
 *  - dokument jako z aplikace (skica s `planeDef { kind: "datum", featureId: <csys> }`) dá totéž,
 *  - `měřit pomocné` vypíše výsledné osy X, Y, Z šikmého systému O = (12; 17; 9), Z ∥ (2; 1; 2), X ∥ (1; 2; −2).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const run = async (text: string) => finalizeReport(await runReport(new MemoryWorkspace(), text, host()), { full: true });

const box = { id: "b1", name: "Kvádr 1", type: "box", size: [60, 40, 20], position: [0, 0, 0], centered: false, mode: "new" };
const csys = { id: "cs1", name: "Souřadný systém 1", type: "csys", origin: { kind: "xyz", p: [12, 17, 9] }, xDir: { kind: "vector", v: [1, 2, -2] }, zDir: { kind: "vector", v: [2, 1, 2] }, size: 50 };
const docOf = (features: unknown[]) => JSON.stringify({ app: "mnastrojarna-cad", version: 2, material: "ocel", kind: "part", name: "Šikmý rámec", features });

describe("TG2-CS-ROVINA / TV-039: souřadný systém jako rovina skici", () => {
  it("konzole: skica rovina \"Souřadný systém 1\" – rovina XY systému s osami X a Y, odebrání 9 × 6 × 2 = 108 mm³", { timeout: 300_000 }, async () => {
    const r = await run([docOf([box, csys]), 'skica rovina "Souřadný systém 1": obdélník 9 6', "vysunout 2 odebrat", "kontrola přesně", "měřit pomocné"].join("\n"));
    const full = r.full ?? "";
    expect(full).not.toMatch(/pomocné roviny: žádné|✗ L/);
    expect(full).toMatch(/✓ L2 Skica 1 na rovině XY souřadného systému „Souřadný systém 1“ – rovina: počátek \[12; 17; 9\], normála \[0,667; 0,333; 0,667\], osa X skici \[0,333; 0,667; -0,667\], osa Y skici \[-0,667; 0,667; 0,333\]/);
    // 48 000 − 9·6·2 (obdélník leží celý uvnitř kvádru) = 47 892 mm³, přesná kontrola projde
    expect(full).toMatch(/= L4 check "Šikmý rámec" part V=47\.892cm3 .*solids=1 valid=1 vcheck=exact/);
    expect(full).toMatch(/= L5 measure "Šikmý rámec" datum=csys origin=12,17,9 x=0\.333,0\.667,-0\.667 y=-0\.667,0\.667,0\.333 z=0\.667,0\.333,0\.667/);
  });

  it("dokument jako z aplikace (skica s planeDef na souřadný systém) dá stejný objem a rovinu", { timeout: 300_000 }, async () => {
    const sk = { id: "sk1", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, planeDef: { kind: "datum", featureId: "cs1" }, entities: [{ id: "r1", type: "rect", cx: 0, cy: 0, w: 9, h: 6, r: 0, angle: 0 }], constraints: [], dims: [] };
    const ex = { id: "ex1", name: "Vysunutí 1", type: "extrude", sketchId: "sk1", distance: 2, mode: "cut", symmetric: false, reverse: false };
    const r = await run([docOf([box, csys, sk, ex]), "kontrola přesně"].join("\n"));
    const full = r.full ?? "";
    expect(full).not.toMatch(/✗ L/);
    expect(full).toMatch(/= L2 check "Šikmý rámec" part V=47\.892cm3 .*solids=1 valid=1 vcheck=exact/);
  });

  it("neznámý název vypíše i souřadné systémy jako možné roviny", { timeout: 300_000 }, async () => {
    const r = await run([docOf([box, csys]), 'skica rovina "Rámec 9": obdélník 9 6'].join("\n"));
    expect(r.full ?? "").toMatch(/pomocná rovina „Rámec 9“ v dílu není – pomocné roviny: Souřadný systém 1/);
  });
});
