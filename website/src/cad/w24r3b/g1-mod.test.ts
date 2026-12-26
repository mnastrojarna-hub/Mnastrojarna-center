/**
 * Vlna 24, kolo 3b, stopa g1 – protokol TEXT/GUI, přesné scénáře (neutrální geometrie a názvy):
 *  - TXT-10: uzavření ploch (`prvek surf.close mode=add`) na modelu bez tělesa vytvoří platné těleso – účinek prvku je
 *    „přidáno …“ (op new, changed), ne effect=none / dV=0 / „nástroj leží mimo“ (opraveno už v kole 1, QA2-03).
 *  - MOD-csys: souřadný systém po přidání změří počátek a směry os (řádek `= measure … datum=csys`), `měřit pomocné` totéž
 *    u načteného dokumentu – cesta textem i myší (JSON) dávají stejná čísla.
 *  - MOD-adv.check: kontrola geometrie na modelu jen z otevřených ploch (objem 0) se neodmítá (opraveno už v kole 2,
 *    QA3-U20) a řádek ✓ prvku nese výsledek kontroly – žádné holé ✓.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { measureTokens, parseMeasure } from "../agent-measure";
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

describe("TXT-10: uzavření ploch do tělesa – účinek prvku", () => {
  it("šikmé plošné vysunutí + záplata + rovinná plocha + sešití → surf.close mode=add dá těleso s účinkem „přidáno“", { timeout: 300_000 }, async () => {
    const sig = (c: number[], s: number) => ({ t: "LINE", c, s, n: 12 });
    const h = 17.320508075688775;
    const doc = {
      app: "mnastrojarna-cad",
      version: 2,
      material: "ocel",
      kind: "part",
      name: "Plochy k uzavření",
      features: [
        { id: "sk1", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "r1", type: "rect", cx: 20, cy: 15, w: 40, h: 30, r: 0, angle: 0 }], constraints: [], dims: [] },
        { id: "se1", name: "Plošné vysunutí 1", type: "ext", ext: "surf.extrude", data: { sketchId: "sk1", distance: 20, symmetric: false, reverse: false, dir: { kind: "angle", deg: 30, keepSide: true } } },
        { id: "sp1", name: "Záplata z hran 1", type: "ext", ext: "surf.patch", data: { edges: [11, 9, 6, 3], edgesSigs: { "3": sig([30, 0, h], 40), "6": sig([50, 15, h], 30), "9": sig([30, 30, h], 40), "11": sig([10, 15, h], 30) } } },
        { id: "pl1", name: "Rovinná plocha 1", type: "ext", ext: "surf.planar", data: { sketchId: "sk1" } },
        { id: "sw1", name: "Sešít plochy 1", type: "ext", ext: "surf.sew", data: { tolerance: 0.01 } },
      ],
    };
    const r = await run([JSON.stringify(doc), "kontrola přesně", 'prvek surf.close mode="add" tolerance=0.01', "kontrola přesně"].join("\n"));
    const full = r.full ?? "";
    // před uzavřením žádné těleso, po něm jedno platné
    expect(full).toMatch(/= L2 check "Plochy k uzavření" part V=0cm3 .*solids=0/);
    expect(full).toMatch(/✓ L3 Uzavřít do tělesa \(ext\) · přidáno 20784,6 mm³ · těleso platné/);
    expect(full).toMatch(/= L4 check "Plochy k uzavření" part V=20\.785cm3 .*solids=1 valid=1 vcheck=exact/);
    expect(full).not.toMatch(/feature\.warning|nástroj leží mimo|nezměnil/);
    const e = r.entries.find((x) => x.line === 3 && x.level === "ok");
    const lv = (e?.data as { levels?: { effect?: { op: string; level: string; dV_mm3: number }; body?: { solids: number; valid: unknown } } } | undefined)?.levels;
    expect(lv?.effect?.op).toBe("new");
    expect(lv?.effect?.level).toBe("changed");
    expect(lv?.effect?.dV_mm3).toBeCloseTo(20784.61, 1);
    expect(lv?.body).toMatchObject({ solids: 1, valid: true });
  });
});

describe("MOD-csys: poloha počátku a směry os souřadného systému", () => {
  const base = [
    { id: "c1", name: "Válec 1", type: "cylinder", radius: 20, height: 40, position: [0, 0, 0], axis: "Z", mode: "new" },
    { id: "b1", name: "Kvádr 1", type: "box", size: [10, 10, 40], position: [15, 0, 0], centered: false, mode: "add" },
  ];
  const origin = { kind: "edge", index: 3, at: "center", sig: { t: "CIRCLE", c: [-19.318516525781394, -5.176380902050313, 40], s: 115.19173063162597, r: 20 } };
  const line = /measure "[^"]+" datum=csys origin=0,0,40 x=1,0,0 y=0,0,-1 z=0,1,0/;

  it("cesta textem: prvek csys … změří počátek [0; 0; 40] a osy X [1; 0; 0], Y [0; 0; −1], Z [0; 1; 0]", { timeout: 300_000 }, async () => {
    const doc = { app: "mnastrojarna-cad", version: 2, material: "ocel", kind: "part", name: "Systém textem", features: base };
    const r = await run([JSON.stringify(doc), `prvek csys origin=${JSON.stringify(origin)} xDir={"kind":"axis","axis":"X"} zDir={"kind":"axis","axis":"Y"} size=50`, "měřit pomocné"].join("\n"));
    const full = r.full ?? "";
    expect(full).toMatch(new RegExp(`= L2 ${line.source}`));
    expect(full).toMatch(/Souřadný systém 1: počátek \[0; 0; 40\] · osa X \[1; 0; 0\] · osa Y \[0; 0; -1\] · osa Z \[0; 1; 0\]/);
    expect(full).toMatch(new RegExp(`= L3 ${line.source}`));
    expect(full).not.toMatch(/✗/);
  });

  it("cesta dokumentem (JSON jako z aplikace): měřit pomocné dá stejná čísla", { timeout: 300_000 }, async () => {
    const csys = { id: "cs1", name: "Souřadný systém 1", type: "csys", origin, xDir: { kind: "axis", axis: "X" }, zDir: { kind: "axis", axis: "Y" }, size: 50 };
    const doc = { app: "mnastrojarna-cad", version: 2, material: "ocel", kind: "part", name: "Systém myší", features: [...base, csys] };
    const r = await run([JSON.stringify(doc), "měřit pomocné"].join("\n"));
    expect(r.full ?? "").toMatch(new RegExp(`= L2 ${line.source}`));
    // díl bez pomocné geometrie
    const r2 = await run('nový díl "Bez os"\nkvádr 10 10 10\nměřit pomocné');
    expect(r2.full ?? "").toMatch(/= L3 measure "Bez os" datums=0/);
  });

  it("parser: měřit pomocné / csys", () => {
    expect(parseMeasure(measureTokens("pomocné"))).toEqual({ kind: "datums" });
    expect(parseMeasure(measureTokens("csys"))).toEqual({ kind: "datums" });
  });
});

describe("MOD-adv.check: kontrola geometrie na otevřené ploše s objemem 0", () => {
  const feats = [
    { id: "sk1", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "l1", type: "line", a: [0, 0], b: [40, 0] }], constraints: [{ id: "k1", type: "horizontal", refs: [{ e: "l1", k: "self" }] }], dims: [] },
    { id: "se1", name: "Plošné vysunutí 1", type: "ext", ext: "surf.extrude", data: { sketchId: "sk1", distance: 10, symmetric: false, reverse: false } },
    { id: "so1", name: "Odsazená plocha 1", type: "ext", ext: "surf.offset", data: { faces: [], distance: -30, keepOriginal: true } },
    {
      id: "sb1",
      name: "Přechodová plocha (G1/G2) 1",
      type: "ext",
      ext: "surf.blend",
      // PL-021 (kolo 4, stopa x): obrácená druhá hrana u rovnoběžných hran = pás stažený do čáry → přechod se odmítne; kontrola geometrie plochy se zkouší na řádném přechodu
      data: { edges: [3, 7], contA: "G1", contB: "G2", tensionA: 0.5, tensionB: 2, flip: false, sew: false, edgesSigs: { "3": { t: "LINE", c: [20, 0, 10], s: 40, n: 8 }, "7": { t: "LINE", c: [20, 30, 10], s: 40, n: 8 } } },
    },
  ];
  const doc = (name: string, extra: object[] = []) => JSON.stringify({ app: "mnastrojarna-cad", version: 2, material: "ocel", kind: "part", name, features: [...feats, ...extra] });
  const info = "Kontrola geometrie: model nemá objemové těleso – zkontrolováno 3 ploch a 12 hran (topologie i geometrie), bez vady. Objem se u ploch nekontroluje.";

  it("obě cesty: bez ✗ „nulový objem“, výsledek kontroly je na řádku ✓ i ve stavu", { timeout: 300_000 }, async () => {
    const r = await run([doc("Plochy myší", [{ id: "ac1", name: "Kontrola geometrie 1", type: "ext", ext: "adv.check", data: { strict: true } }]), "stav", doc("Plochy textem"), "prvek adv.check strict=ano", "stav"].join("\n"));
    const full = r.full ?? "";
    expect(full).not.toMatch(/nulový objem|feature\.failed/);
    expect(full).toMatch(/✓ L1 dokument „Plochy myší“ postaven: prvků 5, bez ⚠ a ✗ · žádné objemové těleso/);
    expect(full).toContain(`✓ L4 Kontrola geometrie (ext) · ${info}`);
    // stav obou dokumentů nese týž výsledek kontroly
    expect(full.split(`→ ${info}`).length - 1).toBe(2);
  });

  it("těleso: řádek ✓ uvede počet těles, ploch a hran (ne holé ✓)", { timeout: 300_000 }, async () => {
    const r = await run('nový díl "Kontrolovaný kvádr"\nkvádr 30 20 10\nprvek adv.check strict=ano\nprvek adv.check strict=ne');
    const full = r.full ?? "";
    expect(full).toMatch(/✓ L3 Kontrola geometrie \(ext\) · Kontrola geometrie: těles 1, zkontrolováno 6 ploch a 12 hran \(topologie i geometrie\), bez vady\./);
    expect(full).toMatch(/✓ L4 Kontrola geometrie \(ext\) · Kontrola geometrie: těles 1, zkontrolováno 6 ploch a 12 hran \(topologie\), bez vady\./);
  });
});
