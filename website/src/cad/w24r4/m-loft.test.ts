/**
 * Vlna 24, kolo 4, stopa m – TV-005 (protokol TEXT/GUI 4. 12., LOFT-11): okrajová podmínka šablonování „Směr“ s geometrickou
 * referencí. Neutrální díl: válec Ø24 × 8 (Z −12 … −4) a šablonování tří soustředných kružnic v Z0 / Z20 / Z40, náběh 5 mm.
 *  - tečna horní kružnice válce (leží v XY) dá jiné těleso než globální +Z (dřív shodné po bajty),
 *  - „Normála plochy“ na válcovém plášti se odmítne se srozumitelnou chybou (dřív tiše osa válce = +Z).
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
const circle = (id: string, z: number, r: number) => ({ id, name: `Skica ${id}`, type: "sketch", plane: { kind: "base", name: "XY", offset: z }, entities: [{ id: `c${id}`, type: "circle", cx: 0, cy: 0, r }], constraints: [], dims: [] });
const docOf = (name: string, startDir: unknown) =>
  JSON.stringify({
    app: "mnastrojarna-cad",
    version: 2,
    material: "ocel",
    kind: "part",
    name,
    features: [
      { id: "cy", name: "Válec 1", type: "cylinder", radius: 12, height: 8, position: [0, 0, -12], axis: "Z", mode: "new" },
      circle("1", 0, 20),
      circle("2", 20, 15),
      circle("3", 40, 10),
      { id: "lf", name: "Šablonování 1", type: "loft", sketchIds: ["1", "2", "3"], ruled: false, mode: "add", startCond: "direction", startDir, startLen: 5 },
    ],
  });
const vol = (full: string, line: number) => Number(new RegExp(`= L${line} check "[^"]+" part V=([\\d.]+)cm3`).exec(full)?.[1]);

describe("TV-005: směr náběhu šablonování geometrickou referencí", () => {
  it("tečna kružnice (v XY) ≠ globální +Z; normála válcového pláště se odmítne s vysvětlením", { timeout: 300_000 }, async () => {
    const tangent = { kind: "tangent", ref: { kind: "edge", index: 0, sig: { t: "CIRCLE", c: [-12, 0, -4], s: 75.39822368615505, r: 12 } } };
    const normalCyl = { kind: "faceNormal", ref: { kind: "face", index: 0, sig: { t: "CYLINDRE", c: [0, 0, -8], s: 603.1857894892403, r: 12 } } };
    const r = await run([docOf("Náběh Z", { kind: "axis", axis: "Z" }), "kontrola přesně", docOf("Náběh tečna", tangent), "kontrola přesně", docOf("Náběh X", { kind: "axis", axis: "X" }), "kontrola přesně", docOf("Náběh normála válce", normalCyl), "stav"].join("\n"));
    const full = r.full ?? "";
    const [vz, vt, vx] = [vol(full, 2), vol(full, 4), vol(full, 6)];
    expect(vz).toBeGreaterThan(0);
    // tečna leží v XY: výsledek se liší od +Z (33,757 cm³) a souhlasí s vodorovným +X (souměrnost kružnic) – objemy v cm³
    expect(Math.abs(vt - vz)).toBeGreaterThan(0.5);
    expect(vt).toBeCloseTo(vx, 3);
    expect(full).toMatch(/= L4 check "Náběh tečna" part .*solids=2 valid=1 vcheck=exact/);
    // normála pláště: prvek ✗ se srozumitelnou chybou, žádné tiché +Z
    expect(full).toMatch(/Šablonování 1 \[loft, id lf\] ✗ .*normála plochy „válcová plocha“ \(R 12 mm\) není jeden směr/);
  });
});
