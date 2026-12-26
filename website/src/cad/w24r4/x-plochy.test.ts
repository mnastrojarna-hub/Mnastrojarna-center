/**
 * Vlna 24, kolo 4, stopa x – plochy: PL-017 (pravidlo „horní“ u dílu se šikmými horními čely vybralo spodní základnu −Z)
 * a PL-021 (přechodová plocha s obrácenou druhou hranou u rovnoběžných hran – pás stažený do čáry, body plochy splynou).
 * Neutrální geometrie: hranol se střechou, dvě rovnoběžné svislé plochy.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { selectFaces, type FaceLite } from "../agent";
import { type EngineHost } from "../engine/host";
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

describe("PL-017: pravidlo strany vybírá jen plochy s normálou ve směru strany", () => {
  // hranol se střechou: základna −Z, dvě šikmá čela, boky ±X, čela ±Y – žádná rovinná plocha s normálou +Z
  const roof: FaceLite[] = [
    { index: 0, planar: true, normal: [0, 0, -1], center: [30, -20, 0] },
    { index: 1, planar: true, normal: [1, 0, 0], center: [60, -20, 6] },
    { index: 2, planar: true, normal: [0.258, 0, 0.966], center: [45, -20, 16] },
    { index: 3, planar: true, normal: [-0.258, 0, 0.966], center: [15, -20, 16] },
    { index: 4, planar: true, normal: [-1, 0, 0], center: [0, -20, 6] },
  ];
  const bbox: [[number, number, number], [number, number, number]] = [[0, -40, 0], [60, 0, 20]];

  it("střecha: „horní“ nic (dřív spodní základna F1 s normálou −Z), bez ⚠ select.fallback; „spodní“ = základna", () => {
    const warned: string[] = [];
    expect(selectFaces(["horní"], roof, bbox, (w) => warned.push(w))).toEqual([]);
    expect(warned).toEqual([]);
    expect(selectFaces(["spodní"], roof, bbox)).toEqual([0]);
  });

  it("náhradní výběr dál funguje: kvádr s kopulí nahoře → „horní“ = nejvyšší plocha s normálou +Z (⚠ select.fallback)", () => {
    const faces: FaceLite[] = [
      { index: 0, planar: true, normal: [0, 0, -1], center: [10, 10, 0] },
      { index: 1, planar: true, normal: [0, 0, 1], center: [10, 10, 10] },
      { index: 2, planar: false, surface: "SPHERE", center: [10, 10, 15] },
    ];
    const warned: string[] = [];
    expect(selectFaces(["horní"], faces, [[0, 0, 0], [20, 20, 20]], (w) => warned.push(w))).toEqual([1]);
    expect(warned).toEqual(["horní"]);
  });

  it("skutečný díl: měřit plocha horní i prvek surf.project faces=horní → ✗ žádná plocha (ne spodní základna)", { timeout: 300_000 }, async () => {
    const r = await run(
      [
        'nový díl "Střecha"',
        "skica XZ: čára 0 0 60 0 60 12 30 20 0 12 uzavřít",
        "vysunout 40",
        "měřit plocha horní",
        "měřit plocha spodní",
        "skica XY z 30: kružnice 8 v 30 -20",
        "prvek surf.project sketchId=$last faces=horní",
      ].join("\n"),
    );
    const full = r.full ?? "";
    expect(full).toMatch(/✗ L4 .*žádná plocha neodpovídá pravidlu „horní“ \(ploch celkem 7\)/);
    expect(full).toMatch(/= L5 measure "Střecha" what=faces rule="spodní" n=1\n {2}F1 kind=face type=plane .*normal=0,0,-1/);
    expect(full).toMatch(/✗ L7 .*žádná plocha neodpovídá pravidlu „horni“/);
    expect(full).not.toMatch(/select\.fallback/);
  });
});

describe("PL-021: přechodová plocha s obrácenou druhou hranou nestáhne pás do čáry", () => {
  const doc = (name: string, flip: boolean, contA = "G1", contB = "G2", tA = 0.5, tB = 2) =>
    JSON.stringify({
      app: "mnastrojarna-cad",
      version: 2,
      material: "ocel",
      kind: "part",
      name,
      features: [
        { id: "s1", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "l1", type: "line", a: [0, 0], b: [40, 0] }], constraints: [], dims: [] },
        { id: "e1", name: "Plošné vysunutí 1", type: "ext", ext: "surf.extrude", data: { sketchId: "s1", distance: 10, symmetric: false, reverse: false } },
        { id: "o1", name: "Odsazená plocha 1", type: "ext", ext: "surf.offset", data: { faces: [], distance: -30, keepOriginal: true } },
        { id: "b1", name: "Přechodová plocha 1", type: "ext", ext: "surf.blend", data: { edges: [3, 7], contA, contB, tensionA: tA, tensionB: tB, flip, sew: false } },
      ],
    });

  it("rovnoběžné hrany: bez obrácení ✓ (3 plochy), s obrácením G1/G2 i G2/G2 ✗ s vysvětlením a model zůstane bez přechodu", { timeout: 300_000 }, async () => {
    const r = await run([doc("Bez obrácení", false), doc("Obrácený", true), doc("Obrácený G2", true, "G2", "G2", 1, 1)].join("\n"));
    const full = r.full ?? "";
    expect(full).toMatch(/✓ L1 dokument „Bez obrácení“ postaven: prvků 4, bez ⚠ a ✗/);
    expect(full).toMatch(/D "Bez obrácení" part feat=4\/0\/0 .*free=3/);
    const why = /Přechodová plocha: s obrácením druhé hrany se pás v 50 % šíře stáhne do čáry \(různé body plochy splynou – plocha je zkroucená a sama sebe protíná, rozteč bodů tam \d+(,\d)? % rozteče na hranách\) – přechod odmítnut, model zůstává v posledním platném stavu\. Vypněte „Obrátit směr druhé hrany“/;
    expect(full).toMatch(new RegExp(`✗ L2 feature\\.failed "Obrácený": prvek „Přechodová plocha 1“ se nepostavil: ${why.source}`));
    expect(full).toMatch(new RegExp(`feature\\.failed "Obrácený G2": .*${why.source}`));
    expect(full).toMatch(/D "Obrácený" part feat=3\/0\/1 .*free=2/);
  });
});
