/**
 * Vlna 24, kolo 3b, stopa h2 – vazby sestavy (text × myš) a kolize v mezipolohách. Přesné scénáře protokolu TEXT/GUI (deska
 * 100 × 80 × 10, čep Ø20 × 40) s neutrálními názvy, skutečné jádro a textový skript jako CLI:
 *  * VAZ-coincident – Shodně osa čepu → horní rovina desky: dřív konflikt 101,98 mm (cos osy ‖ normála má nulovou derivaci);
 *  * VAZ-perpendicular (osa–rovina i rovina–rovina) – opraveno už v kole 1 (B93), zde přesný scénář protokolu;
 *  * VAZ-symmetric – Symetricky čelo čepu ↔ horní rovina desky podle spodní roviny: dřív konflikt 215 mm (z protisměru řešič
 *    komponentu nepřeklopil);
 *  * VAZ-slot – Drážka se stejným koncem dvakrát: text odmítne (kolo 1, B95/U117), uložená vadná vazba = konflikt, ne „chybí plocha“;
 *  * VAZ-limitAngle / VAZ-limitDistance – „rozpor polohy“: uložený model z myši měl polohu mimo mez (31°, 16 mm) s hlášením „ok“;
 *    teď výpis hlásí ⚠ s polohou po přepočtu, `sestava vazby přepočítat` (= tlačítko Přepočítat vazby) ji zapíše a vazba vytvořená
 *    cestou panelu (`mateFromPending`) dá tutéž polohu jako text;
 *  * VAZ-universal – Kardan z tupého úhlu os (osa válce z jádra míří −Z): zachycená fáze nedávala nulový zbytek a řešič čep
 *    převrátil (text [108,95; −37,33; 116,13], myš beze změny); teď „nula = poloha při vytvoření“ platí oběma cestami;
 *  * POH-kolize-mezipolohy – střih s vypnutou spojitou kontrolou (`refine: false` v zadání) hlásí výslovně diskrétní kontrolu
 *    s nápovědou; `pohyb kolize spojitě` (výchozí stav) zkontroluje i mezipolohy.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseAgentText } from "./agent";
import { apply3, rotMatrix } from "./assembly";
import { setHostAssets } from "./host-assets";
import { makeKernelClient } from "./kernel-client";
import { mateFromPending, solveMates, type FaceGeo, type GeoProvider } from "./mates";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./engine/host";
import { MemoryWorkspace } from "./engine/memory-workspace";
import { formatFull } from "./engine/protocol";
import { runScript } from "./engine/run";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate, type Placement, type Vec3 } from "./types";

const WASM = path.resolve(__dirname, "../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../public/fonts");

/* ───────────── zadání protokolu (neutrální názvy) ───────────── */

const PL = (position: Vec3, rotation: Vec3 = [0, 0, 0]): Placement => ({ position, rotation });
/** deska 100 × 80 × 10, volitelně s průchozí drážkou 80 × 20 (plochy F7 / F9 = válcové konce drážky) */
const plate = (slot: boolean) => ({
  app: "mnastrojarna-cad",
  version: 2,
  name: "Základna",
  material: "ocel",
  kind: "part",
  features: [
    { id: "b1", name: "Kvádr 1", type: "box", size: [100, 80, 10], position: [0, 0, 0], centered: false, mode: "new" },
    ...(slot
      ? [
          { id: "s1", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "e1", type: "slot", cx: 50, cy: 40, length: 80, width: 20, angle: 0 }], constraints: [], dims: [] },
          { id: "x1", name: "Vysunutí 1", type: "extrude", sketchId: "s1", distance: 20, symmetric: false, reverse: false, mode: "cut", extent: { kind: "throughAll" } },
        ]
      : []),
  ],
});
const PIN = { app: "mnastrojarna-cad", version: 2, name: "Čep", material: "ocel", kind: "part", features: [{ id: "c1", name: "Válec 1", type: "cylinder", radius: 10, height: 40, position: [0, 0, 0], axis: "Z", mode: "new" }] };
const FIX: Mate = { id: "fx", type: "fixed", a: { compId: "zak", face: -1 }, b: { compId: "zak", face: -1 } };
const asmDoc = (name: string, slot: boolean, pin: Placement, mates: Mate[] = []) => ({
  app: "mnastrojarna-cad",
  version: 2,
  name,
  material: "ocel",
  features: [],
  kind: "assembly",
  components: [
    { id: "zak", name: "Základna", source: { kind: "part", doc: plate(slot) }, placement: PL([0, 0, 0]), group: "Díly", fixed: true },
    { id: "cep", name: "Čep", source: { kind: "part", doc: PIN }, placement: pin, group: "Díly" },
  ],
  mates: [FIX, ...mates],
});
const ref = (compId: string, face: number) => ({ compId, face });

const pinOf = (d: CadDoc) => d.components!.find((c) => c.id === "cep")!.placement;
const axisOf = (pl: Placement) => apply3(rotMatrix(pl.rotation), [0, 0, 1]);
const near = (a: number[], b: number[], tol = 1e-6) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
const samePl = (a: Placement, b: Placement, tol = 1e-6) => near(a.position, b.position, tol) && near(axisOf(a), axisOf(b), tol) && near(apply3(rotMatrix(a.rotation), [1, 0, 0]), apply3(rotMatrix(b.rotation), [1, 0, 0]), tol);

describe("vazby sestavy – vlna 24, kolo 3b (h2): přesné scénáře protokolu TEXT/GUI, skutečné jádro", async () => {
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

  it("VAZ-coincident: Shodně osa čepu F1 → horní rovina F6 – ok, osa v rovině Z10 (text i uložený model z myši)", async () => {
    const t = await run(asmDoc("T", false, PL([140, 20, 30])), ['sestava vazba shodně "Čep" F1 "Základna" F6', "sestava vazby"]);
    expect(t.out).toMatch(/✓ L2 vazba Shodně „Čep“ F1 → „Základna“ F6: ok/);
    expect(t.out).toMatch(/Vazby sestavy „T“: 2 \(2 ok\)/);
    expect(t.out).not.toMatch(/konflikt|neodpovídají/);
    const pl = pinOf(t.doc);
    expect(Math.abs(axisOf(pl)[2])).toBeLessThan(1e-6); // osa ⟂ normála roviny
    expect(pl.position[2]).toBeCloseTo(10, 6); // bod osy v rovině Z10
    // model z myši (uložená vazba, polohy před přepočtem): stav platí až po přepočtu a ten dá tutéž polohu jako text
    const r = await run(asmDoc("R", false, PL([140, 20, 30]), [{ id: "m", type: "coincident", a: ref("cep", 0), b: ref("zak", 5), value: 0 }]), ["sestava vazby", "sestava vazby přepočítat", "sestava vazby"]);
    expect(r.out).toMatch(/Vazby sestavy „R“: 2 \(2 ok\)/);
    expect(r.out).toMatch(/⚠ L2 asm\.unsolved "R": polohy v dokumentu vazbám neodpovídají – .*„Čep“ poloha \[140; 20; 10\] · natočení \[90; 45; -45\] – velikost posunu: „Čep“ o [^–]+ – přepočet: sestava vazby přepočítat/);
    expect(r.out).toMatch(/✓ L3 vazby přepočítány: „Čep“ poloha \[140; 20; 10\]/);
    expect(samePl(pinOf(r.doc), pl)).toBe(true);
    expect(r.out.split("\n").filter((l) => /neodpovídají/.test(l)).length).toBe(1); // po přepočtu už výpis nic nehlásí
  }, 300_000);

  it("VAZ-perpendicular (osa–rovina F1/F6 i rovina–rovina F2/F6): ok – opraveno v kole 1 (B93), přesný scénář protokolu", async () => {
    for (const face of ["F1", "F2"]) {
      const t = await run(asmDoc("T", false, PL([140, 20, 30])), [`sestava vazba kolmo "Čep" ${face} "Základna" F6`, "sestava vazby"]);
      expect(t.out, face).toMatch(new RegExp(`✓ L2 vazba Kolmo „Čep“ ${face} → „Základna“ F6: ok`));
      expect(t.out, face).toMatch(/Vazby sestavy „T“: 2 \(2 ok\)/);
      expect(Math.abs(axisOf(pinOf(t.doc))[2]), face).toBeLessThan(1e-6);
    }
  }, 300_000);

  it("VAZ-symmetric: Symetricky čelo F2 ↔ horní rovina F6 podle spodní F5 – čep se překlopí pod desku (čelo Z−10), ok", async () => {
    const t = await run(asmDoc("T", false, PL([140, 20, 30])), ['sestava vazba symetricky "Čep" F2 "Základna" F6 rovina "Základna" F5', "sestava vazby"]);
    expect(t.out).toMatch(/✓ L2 vazba Symetricky „Čep“ F2 → „Základna“ F6 · rovina „Základna“ F5: ok/);
    expect(t.out).toMatch(/Vazby sestavy „T“: 2 \(2 ok\)/);
    expect(t.out).not.toMatch(/konflikt|neodpovídají/);
    const pl = pinOf(t.doc);
    expect(axisOf(pl)[2]).toBeCloseTo(-1, 6); // čelo F2 (+Z dílu) míří dolů: zrcadlo podle Z0 = +Z jako horní rovina
    const top = apply3(rotMatrix(pl.rotation), [0, 0, 40]);
    expect(top[2] + pl.position[2]).toBeCloseTo(-10, 6); // zrcadlo čela Z−10 podle Z0 leží v rovině Z10
    const r = await run(asmDoc("R", false, PL([140, 20, 30]), [{ id: "m", type: "symmetric", a: ref("cep", 1), b: ref("zak", 5), c: ref("zak", 4), value: 0 }]), ["sestava vazby přepočítat"]);
    expect(r.out).toMatch(/Vazby sestavy „R“: 2 \(2 ok\)/);
    expect(samePl(pinOf(r.doc), pl, 1e-4)).toBe(true);
  }, 300_000);

  it("VAZ-slot: Drážka se stejným koncem F9 F9 – text odmítne s vysvětlením (kolo 1, B95/U117), uložená vazba = konflikt", async () => {
    const t = await run(asmDoc("T", true, PL([50, 40, 0])), ['sestava vazba drážka "Čep" F1 "Základna" F9 F9']);
    expect(t.out).toMatch(/✗ L2 .*vazba Drážka: oba konce drážky jsou tatáž plocha \(osy splývají\) – vyberte dva různé konce/);
    expect(t.doc.mates?.length).toBe(1); // vadná vazba se neuložila
    const r = await run(asmDoc("R", true, PL([50, 40, 0]), [{ id: "m", type: "slot", a: ref("cep", 0), b: ref("zak", 8), c: ref("zak", 8), value: 0 }]), ["sestava vazby"]);
    expect(r.out).toMatch(/Drážka „Čep“ F1 → „Základna“ F9\+F9 .*– konflikt/);
    expect(r.out).not.toMatch(/chybí plocha/);
  }, 300_000);

  /** text × myš: text vytvoří vazbu; „myš“ = uložený model s touž vazbou (panel: mateFromPending) a tlačítko Přepočítat vazby */
  const pair = async (o: { slot: boolean; pin: Placement; cmd: string; gui: Parameters<typeof mateFromPending>[0] }) => {
    const t = await run(asmDoc("T", o.slot, o.pin), [o.cmd, "sestava vazby"]);
    const gm = mateFromPending(o.gui, "m")!;
    const r = await run(asmDoc("R", o.slot, o.pin, [gm]), ["sestava vazby", "sestava vazby přepočítat", "sestava vazby"]);
    return { t, r };
  };

  it("VAZ-limitAngle: mez úhlu ⟨10; 30⟩° z 31° – text i panel 30°; uložený model mimo mez hlásí ⚠, přepočet dá tutéž polohu", async () => {
    const pin = PL([45.088488, 44.911512, 0.60769], [31, 0, 0]);
    const { t, r } = await pair({ slot: true, pin, cmd: 'sestava vazba mez úhlu "Čep" F2 "Základna" F3 min 10 max 30', gui: { mode: "limitAngle", compId: "cep", a: ref("cep", 1), b: ref("zak", 2), min: 10, max: 30 } });
    expect(t.out).toMatch(/✓ L2 vazba Mez úhlu „Čep“ F2 → „Základna“ F3 · ⟨10; 30⟩°: ok · „Čep“ poloha \[45,09; 44,31; 0,25\] · natočení \[30; 0; 0\]/);
    expect(t.out).not.toMatch(/neodpovídají/);
    expect(r.out).toMatch(/⚠ L2 asm\.unsolved "R": polohy v dokumentu vazbám neodpovídají – .*„Čep“ poloha \[45,09; 44,31; 0,25\] · natočení \[30; 0; 0\]/);
    expect(r.out).toMatch(/✓ L3 vazby přepočítány: „Čep“ poloha \[45,09; 44,31; 0,25\] · natočení \[30; 0; 0\]/);
    expect(samePl(pinOf(r.doc), pinOf(t.doc))).toBe(true);
    expect(r.out.split("\n").filter((l) => /neodpovídají/.test(l)).length).toBe(1);
  }, 300_000);

  it("VAZ-limitDistance: mez vzdálenosti ⟨5; 15⟩ mm z 16 mm – text i panel Z25; uložený model mimo mez hlásí ⚠, přepočet Z25", async () => {
    const pin = PL([50, 40, 26]);
    const { t, r } = await pair({ slot: true, pin, cmd: 'sestava vazba mez vzdálenosti "Čep" F3 "Základna" F3 min 5 max 15', gui: { mode: "limitDistance", compId: "cep", a: ref("cep", 2), b: ref("zak", 2), min: 5, max: 15 } });
    expect(t.out).toMatch(/✓ L2 vazba Mez vzdálenosti „Čep“ F3 → „Základna“ F3 · ⟨5; 15⟩ mm: ok · „Čep“ poloha \[50; 40; 25\]/);
    expect(pinOf(t.doc).position).toEqual([50, 40, 25]);
    expect(r.out).toMatch(/⚠ L2 asm\.unsolved "R": polohy v dokumentu vazbám neodpovídají – .*„Čep“ poloha \[50; 40; 25\]/);
    expect(pinOf(r.doc).position).toEqual([50, 40, 25]);
    expect(r.out.split("\n").filter((l) => /neodpovídají/.test(l)).length).toBe(1);
  }, 300_000);

  it("VAZ-universal: Kardan z tupého úhlu os – nula = poloha při vytvoření: text i panel nechají čep, kde je, výpis bez ⚠", async () => {
    const pin = PL([50, 40, 0], [26.030637, -66.626163, 30]);
    const { t, r } = await pair({ slot: true, pin, cmd: 'sestava vazba kardan "Čep" F1 "Základna" F9', gui: { mode: "universal", compId: "cep", a: ref("cep", 0), b: ref("zak", 8) } });
    expect(t.out).toMatch(/✓ L2 vazba Kardan „Čep“ F1 → „Základna“ F9: ok · poloha beze změny/); // dřív natočení [108,95; −37,33; 116,13]
    expect(t.out).not.toMatch(/neodpovídají/);
    expect(pinOf(t.doc)).toEqual(pin);
    expect(r.out).toMatch(/✓ L3 vazby přepočítány: polohy už vazbám odpovídaly – beze změny/);
    expect(r.out).not.toMatch(/neodpovídají/);
    expect(pinOf(r.doc)).toEqual(pin);
    expect(t.doc.mates![1].phase).toEqual(r.doc.mates![1].phase); // stejná fáze (nula) oběma cestami
  }, 300_000);

  it("POH-kolize-mezipolohy: střih s vypnutou spojitou kontrolou hlásí diskrétní kontrolu s nápovědou, spojitě i mezipolohy", async () => {
    const doc = {
      ...asmDoc("Střih", false, PL([50, 40, 50]), [{ id: "d", type: "distance", a: ref("cep", 2), b: ref("zak", 5), value: 40 }]),
      motion: { motors: [{ id: "mo", kind: "linear", mate: "d", from: 40, to: -160 }], duration: 2, steps: 20, mode: "kinematic", collisions: true, clearance: { pairs: [{ a: "zak", b: "cep" }], limit: 1, refine: false } },
    };
    const off = await run(doc, ['pohyb proces střih "Čep" "Základna" odpad padá', "pohyb spustit"]);
    expect(off.out).toMatch(/clash\.mode=discrete clash\.poses=21 clash\.refined=0 clash\.maxstep=10mm/);
    expect(off.out).toMatch(/kontrolováno jen v 21 polohách \(diskrétně, posun mezi polohami až 10 mm\) – mezi polohami nekontrolováno \(spojitá kontrola vypnuta – pohyb kolize spojitě\)/);
    const on = await run(doc, ["pohyb kolize spojitě", 'pohyb proces střih "Čep" "Základna" odpad padá', "pohyb spustit"]);
    expect(on.out).toMatch(/clash\.mode=continuous clash\.poses=21 clash\.refined=[1-9]\d* /);
    expect(on.out).toMatch(/kontrolováno spojitě i mezi polohami \(21 poloh \+ \d+ mezipoloh/);
    expect(on.out).toMatch(/pracovní kontakt „Čep“ × „Základna“ v krocích 5–8/);
    expect(on.out).toMatch(/odebráno 3141,593 mm³/);
    expect(on.out).not.toMatch(/mezi polohami nekontrolováno/);
  }, 300_000);
});

/* ───────────── bez jádra: stejné vady na čisté geometrii (rychlé) ───────────── */

type Geos = Record<string, FaceGeo>;
const provider = (G: Geos): GeoProvider => (r) => G[`${r.compId}:${r.face}`] ?? null;
const comp = (id: string, placement: Placement, fixed = false): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement, ...(fixed ? { fixed: true } : {}) });
const asm = (pin: Placement, mates: Mate[]): CadDoc => ({ ...emptyDoc("T"), kind: "assembly", components: [comp("B", PL([0, 0, 0]), true), comp("A", pin)], mates });

describe("vazby – vlna 24, kolo 3b (h2): čistá geometrie", () => {
  it("sestava vazby přepočítat (= tlačítko Přepočítat vazby) česky, anglicky, německy; samotné „sestava vazby“ beze změny", () => {
    for (const line of ["sestava vazby přepočítat", "assembly mates resolve", "baugruppe verknüpfungen neuberechnen"]) {
      const p = parseAgentText(line);
      expect(p.errors, line).toEqual([]);
      expect((p.ops[0] as unknown as { cmd: unknown }).cmd, line).toEqual({ k: "mates", resolve: true });
    }
    expect((parseAgentText("sestava vazby").ops[0] as unknown as { cmd: unknown }).cmd).toEqual({ k: "mates" });
  });
  it("VAZ-universal: výsledek nezávisí na orientaci směrů os (±Z z jádra) – vždy beze změny polohy, bez šumu", () => {
    const pin = PL([50, 40, 0], [26.030637, -66.626163, 30]);
    for (const [na, nb] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const G: Geos = { "A:0": { kind: "cylinder", origin: [0, 0, 0], normal: [0, 0, na], radius: 10 }, "B:8": { kind: "cylinder", origin: [20, 40, 0], normal: [0, 0, nb], radius: 10 } };
      const r = solveMates(asm(pin, [{ id: "m", type: "universal", a: ref("A", 0), b: ref("B", 8) }]), provider(G));
      expect(r.status.m, `${na}/${nb}`).toBe("ok");
      expect(r.moved, `${na}/${nb}`).toEqual([]); // dřív (−1/1, 1/−1) převrácení čepu
      // znovu se zachycenou fází: žádný „přepočet“ o šum zaokrouhlení
      const again = solveMates({ ...asm(pin, r.mates!) }, provider(G));
      expect(again.moved, `${na}/${nb} podruhé`).toEqual([]);
    }
  });
  it("Shodně / Tečně / Šířka: osa válce podél normály roviny se natočí (atan2 místo kosinu – dřív konflikt)", () => {
    const G: Geos = { "B:0": { kind: "plane", origin: [0, 0, 10], normal: [0, 0, 1] }, "B:1": { kind: "plane", origin: [0, 0, 0], normal: [-1, 0, 0] }, "B:2": { kind: "plane", origin: [40, 0, 0], normal: [1, 0, 0] }, "A:0": { kind: "cylinder", origin: [0, 0, 0], normal: [0, 0, 1], radius: 10 } };
    const cases: [Mate, number][] = [
      [{ id: "m", type: "coincident", a: ref("A", 0), b: ref("B", 0) }, 2],
      [{ id: "m", type: "tangent", a: ref("A", 0), b: ref("B", 0) }, 2],
    ];
    for (const [m, k] of cases) {
      const r = solveMates(asm(PL([140, 20, 30]), [m]), provider(G));
      expect(r.status.m, m.type).toBe("ok");
      expect(Math.abs(axisOf(r.components[1].placement)[k]), m.type).toBeLessThan(1e-6);
    }
    // Šířka: čep s osou podél normály stěn drážky (X) se natočí rovnoběžně se stěnami, osa ve střední rovině X20
    const GX: Geos = { ...G, "A:0": { kind: "cylinder", origin: [0, 0, 0], normal: [1, 0, 0], radius: 10 } };
    const w = solveMates(asm(PL([140, 20, 30]), [{ id: "m", type: "width", a: ref("A", 0), b: ref("B", 1), d: ref("B", 2) }]), provider(GX));
    expect(w.status.m).toBe("ok");
    expect(Math.abs(apply3(rotMatrix(w.components[1].placement.rotation), [1, 0, 0])[0])).toBeLessThan(1e-6);
    expect(w.components[1].placement.position[0]).toBeCloseTo(20, 6);
  });
  it("VAZ-symmetric: z přesného protisměru se čep překlopí (dřív maximum |a − b| = nulový spád, konflikt)", () => {
    const G: Geos = { "A:1": { kind: "plane", origin: [0, 0, 40], normal: [0, 0, 1] }, "B:5": { kind: "plane", origin: [50, 40, 10], normal: [0, 0, 1] }, "B:4": { kind: "plane", origin: [50, 40, 0], normal: [0, 0, -1] } };
    const r = solveMates(asm(PL([140, 20, 30]), [{ id: "m", type: "symmetric", a: ref("A", 1), b: ref("B", 5), c: ref("B", 4) }]), provider(G));
    expect(r.status.m).toBe("ok");
    expect(axisOf(r.components[1].placement)[2]).toBeCloseTo(-1, 6);
  });
});
