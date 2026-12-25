/**
 * Vlna 24, kolo 4, stopa s – sestava, vazby, soukolí. Přesné scénáře protokolu TEXT/GUI ze 4. 12. a protipříklady kontrolora
 * kola 3 (neutrální díly: deska 100 × 80 × 10 s drážkou, čep Ø20 × 40; skutečné jádro a textový skript jako CLI):
 *  * REG-3-1 / VAZ-universal – Kardan uložený starším sestavením (vztah bez odečtení f(0), např. model po vytvoření vazby myší
 *    s fází [0, 0] a natočením [26,03; −66,63; 180]) se novým vztahem četl o 180° jinak: výpis ⚠ a přepočet čep otočil. Vztah
 *    tan θ2 = tan θ1 / cos β má periodu 180° – zbytek se teď bere do ±90°, staré i nové dokumenty se čtou stejně;
 *  * VER-VAZ-universal – model, kde se vstup po vyřešení ručně pootočil (Euler Z 180 → 30) při pevném výstupu, vazbě odporuje
 *    (⚠ hlásilo i staré sestavení); přepočet dá polohu, která vazbu splní, a výpis po něm už nic nehlásí;
 *  * REG-3-3 / SOUK-cyklodisk-razitko – holé „N12“ v názvu komponenty kusovníku („Kotouč N12“) je počet čepů, ne drsnost;
 *  * TG2-SOUKOLI-PRUVODCE – „Soukolí s tímto kolem“ zachová šířku a posunutí profilu zadaného kola (m2 z21 b10 x0,3).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { initState, planPair, wizardReducer } from "@/components/cad/gears/wizard-state";
import { parseAgentText } from "./agent";
import { apply3, rotMatrix } from "./assembly";
import { bomCellIssue } from "./drawing-notes-rules";
import { solvePair } from "./gears";
import { setHostAssets } from "./host-assets";
import { makeKernelClient } from "./kernel-client";
import { kinCtx, solveMates, type FaceGeo, type GeoProvider } from "./mates";
import { kinResidual, poseOf, L } from "./mates-kin";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./engine/host";
import { MemoryWorkspace } from "./engine/memory-workspace";
import { formatFull } from "./engine/protocol";
import { runScript } from "./engine/run";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate, type Placement, type Vec3 } from "./types";

const WASM = path.resolve(__dirname, "../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../public/fonts");

const PL = (position: Vec3, rotation: Vec3 = [0, 0, 0]): Placement => ({ position, rotation });
/** deska 100 × 80 × 10 s průchozí drážkou 80 × 20 (F9 = válcový konec drážky) */
const PLATE = {
  app: "mnastrojarna-cad",
  version: 2,
  name: "Základna",
  material: "ocel",
  kind: "part",
  features: [
    { id: "b1", name: "Kvádr 1", type: "box", size: [100, 80, 10], position: [0, 0, 0], centered: false, mode: "new" },
    { id: "s1", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "e1", type: "slot", cx: 50, cy: 40, length: 80, width: 20, angle: 0 }], constraints: [], dims: [] },
    { id: "x1", name: "Vysunutí 1", type: "extrude", sketchId: "s1", distance: 20, symmetric: false, reverse: false, mode: "cut", extent: { kind: "throughAll" } },
  ],
};
const PIN = { app: "mnastrojarna-cad", version: 2, name: "Čep", material: "ocel", kind: "part", features: [{ id: "c1", name: "Válec 1", type: "cylinder", radius: 10, height: 40, position: [0, 0, 0], axis: "Z", mode: "new" }] };
const FIX: Mate = { id: "fx", type: "fixed", a: { compId: "zak", face: -1 }, b: { compId: "zak", face: -1 } };
const UJ = (phase?: [number, number]): Mate => ({ id: "uj", type: "universal", a: { compId: "cep", face: 0 }, b: { compId: "zak", face: 8 }, value: 0, ...(phase ? { phase } : {}) });
const asmDoc = (name: string, pin: Placement, mates: Mate[] = []) => ({
  app: "mnastrojarna-cad",
  version: 2,
  name,
  material: "ocel",
  features: [],
  kind: "assembly",
  components: [
    { id: "zak", name: "Základna", source: { kind: "part", doc: PLATE }, placement: PL([0, 0, 0]), group: "Díly", fixed: true },
    { id: "cep", name: "Čep", source: { kind: "part", doc: PIN }, placement: pin, group: "Díly" },
  ],
  mates: [FIX, ...mates],
});
const pinOf = (d: CadDoc) => d.components!.find((c) => c.id === "cep")!.placement;
const axisOf = (pl: Placement) => apply3(rotMatrix(pl.rotation), [0, 0, 1]);

describe("vlna 24, kolo 4 (s): Kardan, kusovník, skutečné jádro", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("./kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  const run = async (doc: object, lines: string[]) => {
    const ws = new MemoryWorkspace();
    const out = formatFull(await runScript(ws, [JSON.stringify(doc), ...lines].join("\n"), host()));
    return { out, doc: ws.present() };
  };

  it("REG-3-1: Kardan z dřívějšího modelu myši (fáze [0, 0], natočení [26,03; −66,63; 180]) – výpis bez ⚠, přepočet nic nepohne", async () => {
    const pin = PL([50, 40, 0], [26.030637, -66.626163, 180]);
    const r = await run(asmDoc("R", pin, [UJ([0, 0])]), ["sestava vazby", "sestava vazby přepočítat", "sestava"]);
    expect(r.out).toMatch(/Vazby sestavy „R“: 2 \(2 ok\)/);
    expect(r.out).not.toMatch(/neodpovídají/); // dřív ⚠ „… přepočet by posunul: natočení [27,55; 2,03; 0]“
    expect(r.out).toMatch(/✓ L3 vazby přepočítány: polohy už vazbám odpovídaly – beze změny/);
    expect(pinOf(r.doc)).toEqual(pin);
  }, 300_000);

  it("REG-3-1: Kardan z textu staršího sestavení (fáze o 180° jinak než dnes) se čte stejně – beze změny polohy", async () => {
    const pin = PL([50, 40, 0], [26.030637, -66.626163, 30]);
    const t = await run(asmDoc("T", pin), ['sestava vazba kardan "Čep" F1 "Základna" F9']);
    expect(t.out).toMatch(/✓ L2 vazba Kardan „Čep“ F1 → „Základna“ F9: ok · poloha beze změny/);
    const ph = t.doc.mates![1].phase as [number, number];
    for (const old of [[ph[0], ph[1] - 180], [ph[0], ph[1] + 180]] as [number, number][]) {
      const r = await run(asmDoc("S", pin, [UJ(old)]), ["sestava vazby", "sestava vazby přepočítat"]);
      expect(r.out, String(old)).not.toMatch(/neodpovídají/);
      expect(r.out, String(old)).toMatch(/✓ L3 vazby přepočítány: polohy už vazbám odpovídaly – beze změny/);
    }
  }, 300_000);

  it("VER-VAZ-universal: vstup ručně pootočený po vyřešení (Z 180 → 30) vazbě odporuje – ⚠ a přepočet dá splněnou polohu", async () => {
    const pin = PL([50, 40, 0], [26.030637, -66.626163, 30]);
    const r = await run(asmDoc("R", pin, [UJ([0, 0])]), ["sestava vazby", "sestava vazby přepočítat", "sestava vazby", "sestava vazby přepočítat"]);
    expect(r.out).toMatch(/⚠ L2 asm\.unsolved "R": polohy v dokumentu vazbám neodpovídají – .*„Čep“ poloha \[50; 40; 0\] · natočení \[[^\]]+\] – velikost posunu: „Čep“ o [^–]+ – přepočet: sestava vazby přepočítat/);
    expect(r.out).toMatch(/✓ L3 vazby přepočítány: „Čep“ poloha \[50; 40; 0\] · natočení/);
    expect(r.out).toMatch(/✓ L5 vazby přepočítány: polohy už vazbám odpovídaly – beze změny/); // po přepočtu splněno, nic neosciluje
    expect(r.out.split("\n").filter((l) => /neodpovídají/.test(l)).length).toBe(1);
    // osa čepu se drží blízko (jen dorovnání vztahu), čep se nepřeklopil
    const a0 = axisOf(pin);
    const a1 = axisOf(pinOf(r.doc));
    expect(a0[0] * a1[0] + a0[1] * a1[1] + a0[2] * a1[2]).toBeGreaterThan(0.9);
  }, 300_000);

  it("REG-3-3 / SOUK-cyklodisk-razitko: přesný vstup 95 (komponenty „Kotouč N12“, „Věnec N12“) – bez ✗ za drsnost, běh OK", async () => {
    const part = (name: string, kind: "disc" | "ring") => ({
      app: "mnastrojarna-cad",
      version: 2,
      name,
      material: "ocel",
      kind: "part",
      nameBy: "agent",
      features: [{ id: `g${kind}`, name: `${kind === "disc" ? "Kotouč" : "Věnec"} cykloreduktoru N12`, type: "ext", ext: "gear.cyclodisc", data: { N: 12, pinCircle: 80, pinD: 8, e: 2, b: 12, part: kind, centerD: kind === "disc" ? 23 : 0, outN: 0, outD: 0, outPcd: 0, ringD: 0, pins: "solid", out: "wheel", mode: "new", position: [0, 0, 0], axis: { kind: "axis", axis: "Z" }, turn: 0 } }],
    });
    const doc = {
      app: "mnastrojarna-cad",
      version: 2,
      name: "Reduktor N12",
      material: "ocel",
      features: [],
      kind: "assembly",
      components: [
        { id: "k", name: "Kotouč N12", source: { kind: "part", doc: part("Kotouč N12", "disc") }, placement: PL([2, 0, 0]), textBy: "agent" },
        { id: "v", name: "Věnec N12", source: { kind: "part", doc: part("Věnec N12", "ring") }, placement: PL([0, 0, 0]), textBy: "agent" },
      ],
    };
    const r = await run(doc, ["sestava komponenty", "sestava vazby", "soukolí cyklodisk n 12 dp 80 čep 8 e 2 b 12", "sestava komponenty", "kontrola sestava přesně"]);
    expect(r.out).not.toMatch(/drawing\.note-title-data/); // dřív ✗ L1 … kusovník – komponenta „Kotouč N12“ (name) … drsnost
    expect(r.out).not.toMatch(/^✗/m);
    expect(r.out).toMatch(/^MNCAD\/1 OK/);
  }, 300_000);
});

describe("vlna 24, kolo 4 (s): čistá logika", () => {
  it("REG-3-1: zbytek Kardanu má periodu 180° (výstup ±180° = táž poloha vidlice), jinde dál chytá odchylku", () => {
    const G: Record<string, FaceGeo> = { "A:0": { kind: "cylinder", origin: [0, 0, 0], normal: [0, 0, -1], radius: 10 }, "B:8": { kind: "cylinder", origin: [20, 40, 0], normal: [0, 0, 1], radius: 10 } };
    const geo: GeoProvider = (r) => G[`${r.compId}:${r.face}`] ?? null;
    const poses = new Map([["A", poseOf(PL([50, 40, 0], [26.030637, -66.626163, 180]))], ["B", poseOf(PL([0, 0, 0]))]]);
    const ctx = kinCtx(poses, geo);
    const m: Mate = { id: "m", type: "universal", a: { compId: "A", face: 0 }, b: { compId: "B", face: 8 } };
    const r0 = kinResidual({ ...m, phase: [0, 0] }, ctx)![0];
    const r180 = kinResidual({ ...m, phase: [0, 180] }, ctx)![0];
    const r30 = kinResidual({ ...m, phase: [0, 30] }, ctx)![0];
    expect(Math.abs(r0 - r180)).toBeLessThan(1e-9);
    expect(Math.abs(r0)).toBeLessThanOrEqual((Math.PI / 2) * L + 1e-9);
    expect(Math.abs(r30 - r0)).toBeGreaterThan(0.1 * L); // 30° výstupu je skutečná odchylka
    // a řešič komponentu nepřeklopí: vazba vytvořená z této polohy ji nechá být
    const comp = (id: string, placement: Placement, fixed = false): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement, ...(fixed ? { fixed: true } : {}) });
    const doc: CadDoc = { ...emptyDoc("T"), kind: "assembly", components: [comp("B", PL([0, 0, 0]), true), comp("A", PL([50, 40, 0], [26.030637, -66.626163, 180]))], mates: [m] };
    expect(solveMates(doc, geo).moved).toEqual([]);
  });

  it("REG-3-3: buňka kusovníku – holé „N12“ je počet; drsnost s Ra, √ nebo slovem dál ✗ (pravidlo chytá skutečné chyby)", () => {
    for (const v of ["Kotouč N12", "Věnec N12", "Cykloidní reduktor N10", "Kotouč N=12"]) expect(bomCellIssue("name", v), v).toBeNull();
    expect(bomCellIssue("name", "Kotouč Ra 0,8")?.code).toBe("drawing.note-title-data");
    expect(bomCellIssue("name", "Kotouč drsnost N7")?.code).toBe("drawing.note-title-data");
    expect(bomCellIssue("alias", "Věnec √N6")?.code).toBe("drawing.note-title-data");
    expect(bomCellIssue("name", "Kotouč 58 HRC")?.code).toBe("drawing.note-title-data");
  });

  it("TG2-SOUKOLI-PRUVODCE: „Soukolí s tímto kolem“ z m2 z21 b10 x0,3 – pastorek v sestavě má šířku 10 mm a posunutí 0,3", () => {
    let s = initState({ kind: "spur", data: { m: 2, z: 21, b: 10, x: 0.3 } });
    s = wizardReducer(s, { t: "pair" });
    s = wizardReducer(s, { t: "pairSet", patch: { z2: 60 } });
    const pv = s.pairValues.spur!;
    expect(pv).toMatchObject({ m: 2, z1: 21, b: 10, b1: 10, x1: 0.3, xAuto: false });
    const { res, script } = planPair("spur", pv);
    expect(res.ok).toBe(true);
    expect(res.wheels[0].data).toMatchObject({ z: 21, b: 10, x: 0.3 }); // dřív b 11 (b + 0,5·m) a x 0 (výchozí hodnoty průvodce)
    expect(res.wheels[1].data).toMatchObject({ z: 60, b: 10 });
    expect(script.join("\n")).toMatch(/prvek gear\.spur [^\n]*x=0[.,]3/);
    // šikmé kolo: totéž (β, smysl a posunutí z kola); bez zadané šířky pastorku dál b + 0,5·m
    let h = initState({ kind: "helical", data: { m: 3, z: 19, b: 24, x: 0.2, beta: 15 } });
    h = wizardReducer(h, { t: "pair" });
    expect(planPair("helical", h.pairValues.helical!).res.wheels[0].data).toMatchObject({ z: 19, b: 24, x: 0.2, beta: 15 });
    expect(solvePair({ kind: "spur", values: { z1: 21, z2: 60, m: 2, b: 10 } }).wheels[0].data.b).toBe(11);
  });

  it("TG2-SOUKOLI-PRUVODCE: šířka pastorku i textem – soukolí čelní … b 10 b1 10 x1 0,3 auto ne (= GUI)", () => {
    const p = parseAgentText("soukolí čelní m 2 z1 21 z2 60 b 10 b1 10 x1 0,3 auto ne");
    expect(p.errors).toEqual([]);
    const gears = p.ops.flatMap((o) => ((o as { k: string }).k === "feature" ? [(o as unknown as { feature: { data: Record<string, unknown> } }).feature.data] : []));
    expect(gears[0]).toMatchObject({ z: 21, b: 10, x: 0.3 });
    expect(gears[1]).toMatchObject({ z: 60, b: 10 });
  });
});
