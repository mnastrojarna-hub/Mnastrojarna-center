/**
 * Vlna 24 kolo 6, stopa vk2 – výkres: stav HOTOVO (R21), revize, přepočet (R15b), souhra vložení kóty × protokol (R12 / R13)
 * a list sestavy (R8). Scénáře z řádků seznamu (R4O1-7, -15, -17, -18, -19, VER4-vp-R21, VER4-vp-R15b / VER-R15b /
 * REG-2-1, REG4-2-1, REG4-2-4) se skutečným jádrem cestou textu (CLI / HTTP / konzole). Geometrie a názvy jsou neutrální.
 */
import fs from "node:fs";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { dimFromPicks, resolveDim, type DimAnn, type PlacedView } from "../drawing";
import { bindAnchors, featureAnchors, frefOf, withAnchors } from "../drawing-anchors";
import { undeterminedPoints, userDimAttach } from "../drawing-dim-attach";
import { asmOverallCheck } from "../drawing-sheetcheck";
import { failedFeatures, docOpenPoints } from "../drawing-openpoints";
import { emptyDoc, type CadDoc, type Feature, type FeatureStatus } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

/* ───────────── prázdná „fotografie“ předlohy (PNG bez knihoven) ───────────── */
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "latin1"), Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function whitePng(w: number, h: number): Uint8Array {
  const raw = Buffer.alloc((w * 3 + 1) * h, 255);
  for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array())]));
}
const FOTO = whitePng(200, 150);

type Entry = { line?: number; lines?: number[]; code: string; level: string; text?: string };

/* ───────────── čisté funkce (bez jádra) ───────────── */
describe("vk2 – kotvy prvků a vazba bodů kóty (R15b, kolo 6)", () => {
  // pohled shora na desku 80 × 50 s dírou Ø10: obrys + kružnice díry ve středu (x, -25) – souřadnice pohledu (y dolů)
  const viewWithHole = (x: number, anchors = true): PlacedView => {
    const v: PlacedView = {
      key: "top",
      px: 20,
      py: 20,
      s: 1,
      x0: 0,
      y0: -50,
      w: 80,
      h: 50,
      cam: { d: [0, 0, 1], x: [1, 0, 0] }, // pohled shora (drawing.ts CAMS.top)
      ents: [
        { t: "line", a: [0, 0], b: [80, 0] },
        { t: "line", a: [80, 0], b: [80, -50] },
        { t: "line", a: [80, -50], b: [0, -50] },
        { t: "line", a: [0, -50], b: [0, 0] },
        { t: "arc", c: [x, -25], r: 5, a0: 0, da: 2 * Math.PI },
      ],
    };
    return anchors ? withAnchors([v], [{ id: "h1", p: [x, 25, 15] }])[0] : v;
  };

  it("kotva díry se promítne do pohledu jako střed kružnice; featureAnchors bere díry a válce, ne potlačené", () => {
    const v = viewWithHole(20);
    expect((v as PlacedView & { anchors?: { id: string; p: [number, number] }[] }).anchors?.[0].p).toEqual([20, -25]);
    const doc: CadDoc = { ...emptyDoc("Deska K"), features: [{ id: "h1", name: "Díra 1", type: "hole", position: [20, 25, 15], axis: "Z", flip: false, diameter: 10, depth: 0, cbDiameter: 0, cbDepth: 0 } as Feature, { id: "h2", name: "Díra 2", type: "hole", position: [60, 25, 15], axis: "Z", flip: false, diameter: 6, depth: 0, cbDiameter: 0, cbDepth: 0, suppressed: true } as Feature] };
    expect(featureAnchors(doc).map((a) => a.id)).toEqual(["h1"]);
  });

  it("posunutá díra: polohová kóta ke středu i Ø jdou s dírou (moved = nová hodnota), smazaná díra = osiřelá (lost)", () => {
    const before = [viewWithHole(20)];
    const pos = bindAnchors(before, { id: "d1", view: "top", type: "dim", kind: "horizontal", a: [0, -25], b: [20, -25], offset: -10, snap: ["e", "v"] } as DimAnn);
    const dia = bindAnchors(before, { id: "d2", view: "top", type: "dim", kind: "diameter", c: [20, -25], r: 5, ang: 45, offset: 8 } as DimAnn);
    expect(frefOf(pos)).toEqual([null, { f: "h1", d: [0, 0] }]);
    expect(frefOf(dia)).toEqual([{ f: "h1", d: [0, 0] }]);
    const after = [viewWithHole(35)];
    expect(resolveDim(after, pos).a).toMatchObject({ a: [0, -25], b: [35, -25] });
    const att = userDimAttach(after, [pos, dia]);
    expect(att.map((x) => [x.state, x.was, x.now])).toEqual([
      ["moved", 20, 35],
      ["moved", 10, 10],
    ]);
    // bez kotvy (díra smazaná) – nikdy tiché přichycení jinam
    const gone = withAnchors([viewWithHole(35, false)], [])[0];
    expect(userDimAttach([gone], [pos, dia]).map((x) => x.state)).toEqual(["lost", "lost"]);
  });

  it("výběr myší (GUI dimFromPicks) zapíše vazbu na prvek stejně jako textová cesta", () => {
    const views = [viewWithHole(20)];
    const n = dimFromPicks({ views }, [{ view: "top", pick: { kind: "circle", c: [20, -25], r: 5, full: true } }], [60, 20], { linear: "auto", circle: "auto", invert: false } as Parameters<typeof dimFromPicks>[3]);
    expect(n && frefOf(n)).toEqual([{ f: "h1", d: [0, 0] }]);
  });

  it("REG4-2-4: bod na hraně a zároveň na ose díry napříč směrem kóty je určený modelem; bod jinde na hraně ne", () => {
    // přední pohled desky 100 × 10 s dírou v x = 50: horní hrana y = -10, osa díry x = 50 (čerchovaná osa pohledu)
    const v: PlacedView = { key: "front", px: 0, py: 0, s: 1, x0: 0, y0: -10, w: 100, h: 10, ents: [{ t: "line", a: [0, 0], b: [100, 0] }, { t: "line", a: [100, 0], b: [100, -10] }, { t: "line", a: [100, -10], b: [0, -10] }, { t: "line", a: [0, -10], b: [0, 0] }], axes: [[[50, -12], [50, 2]]] };
    const onAxis = { id: "x", view: "front", type: "dim", kind: "horizontal", a: [0, -10], b: [50, -10], offset: -8 } as DimAnn;
    const slide = { ...onAxis, b: [30, -10] } as DimAnn;
    expect(undeterminedPoints([v], onAxis)).toEqual([]);
    expect(undeterminedPoints([v], slide).map((x) => x.why)).toEqual(["slide"]);
  });

  it("R4O1-15: celkové rozměry listu sestavy po osách – přední + iso ukáže jen X a Z (2/3, chybí Y)", () => {
    const front: PlacedView = { key: "front", px: 0, py: 0, s: 1, x0: 0, y0: -60, w: 100, h: 60, cam: { d: [0, -1, 0], x: [1, 0, 0] }, ents: [] };
    const top: PlacedView = { key: "top", px: 0, py: 0, s: 1, x0: 0, y0: -60, w: 100, h: 60, cam: { d: [0, 0, 1], x: [1, 0, 0] }, ents: [] };
    const iso: PlacedView = { key: "iso", px: 0, py: 0, s: 1, x0: 0, y0: 0, w: 100, h: 100, cam: { d: [-0.577, 0.577, -0.577], x: [0.707, 0.707, 0] }, ents: [] };
    const r1 = asmOverallCheck([front, iso], []);
    expect(r1.length).toBe(3);
    expect(r1.filter((x) => x.value === null).map((x) => x.axis)).toEqual([1]);
    expect(asmOverallCheck([front, top], []).every((x) => x.value !== null)).toBe(true);
  });

  it("R4O1-17: neprostavený prvek historie je otevřený bod dokumentu (docOpenPoints)", async () => {
    const doc: CadDoc = { ...emptyDoc("Rám T"), features: [{ id: "w1", name: "Svar 1", type: "box", size: [1, 1, 1], position: [0, 0, 0], mode: "add" } as Feature] };
    const st: FeatureStatus[] = [{ id: "w1", ok: false, error: "hrana není vnitřní" }];
    const failed = failedFeatures(doc, st);
    expect(failed.map((x) => x.name)).toEqual(["Svar 1"]);
    expect((await docOpenPoints(doc, { extras: { failed } })).join(" ")).toMatch(/prvky historie se nepostavily \(1\): „Svar 1“/);
  });
});

/* ───────────── skutečné jádro, textová cesta ───────────── */
describe("vk2 – brána HOTOVO, revize, přepočet, list sestavy (skutečné jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (inputs: Record<string, Uint8Array> = {}): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() });
  const run = async (lines: string[], inputs: Record<string, Uint8Array> = {}) => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, lines.join("\n"), hostOf(inputs), {});
    const entries = r.entries as unknown as Entry[];
    const at = (line: number) => entries.filter((e) => e.line === line || e.lines?.includes(line));
    return { ws, entries, at, codes: (line: number) => at(line).map((e) => e.code), text: (line: number) => JSON.stringify(at(line)), errs: (line: number) => at(line).filter((e) => e.level === "error").map((e) => e.code) };
  };
  const ln = (lines: string[], cmd: string, from = 0) => {
    const i = lines.indexOf(cmd, from);
    if (i < 0) throw new Error(`řádek „${cmd}“ ve skriptu není`);
    return i + 1;
  };

  it("R4O1-7: vydání téhož písmene ze změněného modelu se odmítne (výkres vydat B), list zůstane PRACOVNÍ", async () => {
    const lines = ['nový díl "Deska V7"', "kvádr 100 60 12", "díra 10 skrz v 50 30", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "výkres vydat A", 'upravit "Díra 1" diameter=12', "výkres přepočítat", "výkres vydat A", "výkres stav", "výkres export pdf"];
    const t = await run(lines);
    expect(t.codes(6), t.text(6)).not.toContain("op.failed");
    expect(t.codes(9), t.text(9)).toContain("op.failed");
    expect(t.text(9)).toMatch(/rev\. A už byla vydána z modelu .*výkres vydat B/);
    const exp = ln(lines, "výkres export pdf");
    expect(t.codes(exp), t.text(exp)).toContain("drawing.output-working");
    expect(t.codes(exp)).not.toContain("drawing.output-ready");
    const s = t.ws.present().drawings?.[0];
    expect(s?.issued?.rev).toBe("A");
  }, 240_000);

  it("R4O1-17: model s neprostaveným prvkem (svar) → otevřený bod, PRACOVNÍ (ne HOTOVO)", async () => {
    const lines = ['nový díl "Rám T17"', "kvádr 100 10 50", "kvádr 10 60 50 v 0 10 0", "svar koutový 4 hrany svislé", "výkres A3 na šířku pohledy přední,horní,levý", "výkres dokótovat", "výkres export pdf"];
    const t = await run(lines);
    expect(t.entries.some((e) => e.code === "feature.failed"), JSON.stringify(t.entries.filter((e) => e.level !== "note"))).toBe(true);
    const exp = ln(lines, "výkres export pdf");
    expect(t.codes(exp), t.text(exp)).not.toContain("drawing.output-ready");
    if (!t.errs(exp).length) {
      expect(t.codes(exp)).toContain("drawing.output-working");
      expect(t.text(exp)).toMatch(/prvky historie se nepostavily/);
    }
  }, 240_000);

  const ASM = (views: string) => ['nový díl "Deska T18"', "kvádr 100 60 10", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", 'nový díl "Sloupek T18"', "kvádr 20 20 50", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", 'nová sestava "Stojan T18"', 'vložit "Deska T18" ukotvit jako "Z"', 'vložit "Sloupek T18" v 40 20 10 jako "S"', `výkres A2 na šířku pohledy ${views}`, "výkres kusovník ano", "výkres balónky ano", "výkres stav", "výkres export pdf"];

  it("R4O1-18: vyráběné díly sestavy bez čísla výkresu → otevřený bod, PRACOVNÍ; R4O1-15: přední + horní = celkové rozměry 3/3", async () => {
    const lines = ASM("přední,horní");
    const t = await run(lines);
    const st = ln(lines, "výkres stav");
    expect(t.text(st)).toMatch(/celkové rozměry 3\/3/);
    const exp = ln(lines, "výkres export pdf");
    expect(t.codes(exp), t.text(exp)).toContain("drawing.output-working");
    expect(t.codes(exp)).not.toContain("drawing.output-ready");
    expect(t.text(exp)).toMatch(/vyráběnému dílu chybí výkres, číslo nebo označení materiálu/);
  }, 240_000);

  it("R4O1-15: list sestavy přední + iso – celkové rozměry 2/3 (šířka Y žádný pravoúhlý pohled neukazuje), export ✗", async () => {
    const lines = ASM("přední,iso");
    const t = await run(lines);
    const st = ln(lines, "výkres stav");
    expect(t.text(st)).toMatch(/celkové rozměry 2\/3/);
    expect(t.text(st)).not.toMatch(/celkové rozměry 0\/0/);
    const exp = ln(lines, "výkres export pdf");
    expect(t.errs(exp), t.text(exp)).toContain("drawing.asm-incomplete");
    expect(t.text(exp)).toMatch(/šířka Y/);
  }, 240_000);

  it("VER4-vp-R21: ⚠ detail bez kót a ⚠ průměry na soustředných kružnicích jsou otevřené body výstupu → PRACOVNÍ", async () => {
    const lines = ['nový díl "Hřídel T21"', "válec 40 80", "válec 26 40 v 0 0 80", "srazit 1 hrany horní", "výkres A3 měřítko 1:1 pohledy přední,horní", "kótovat nic", "výkres kóta průměr pohled horní střed 0 0 r 20", "výkres kóta průměr pohled horní střed 0 0 r 13", "výkres detail přední v 13 120 poloměr 5", "výkres dokótovat", "výkres stav", "výkres export pdf"];
    const t = await run(lines);
    const exp = ln(lines, "výkres export pdf");
    expect(t.codes(exp), t.text(exp)).not.toContain("drawing.output-ready");
    if (!t.errs(exp).length) {
      expect(t.codes(exp)).toContain("drawing.output-working");
      expect(t.text(exp)).toMatch(/detail A nemá jedinou kótu/);
      expect(t.text(exp)).toMatch(/soustředných kružnicích/);
    }
  }, 240_000);

  it("VER4-vp-R15b / VER-R15b / REG-2-1: posunutá díra – přepočet dá kótám novou hodnotu (20 → 35, tolerance zůstane), Ø jde s dírou, export HOTOVO", async () => {
    const lines = ['nový díl "Blok T15"', "kvádr 80 50 15", "díra 10 skrz v 20 25 15", "výkres nepředepsané ISO 2768-mK", "výkres A3 na šířku pohledy přední,horní", "kótovat nic", "výkres kóta vodorovně pohled horní 0 0 80 0", "výkres kóta svisle pohled horní 0 0 0 50", "výkres kóta svisle pohled přední 0 0 0 15", "výkres kóta průměr pohled horní střed 20 25 r 5 odsazení 12", "výkres kóta vodorovně pohled horní 0 25 20 25", "výkres kóta svisle pohled horní 20 0 20 25", "výkres tolerance a5 ±0,05", 'upravit "Díra 1" position=35;25;15', "výkres stav", "výkres přepočítat", "výkres stav", "výkres export pdf"];
    const t = await run(lines);
    const rc = ln(lines, "výkres přepočítat");
    expect(t.text(rc)).not.toMatch(/žádná nová hodnota/);
    expect(t.text(rc)).toMatch(/a5 20 ±0,05 → 35 ±0,05/);
    expect(t.text(rc)).not.toMatch(/osiřelé kóty/);
    const st = ln(lines, "výkres stav", rc);
    expect(t.text(st)).toMatch(/a5 35 ±0,05 \(horní\)/);
    expect(t.text(st)).toMatch(/polohy 2\/2/);
    const exp = ln(lines, "výkres export pdf");
    expect(t.errs(exp), t.text(exp)).toEqual([]);
    expect(t.codes(exp)).toContain("drawing.output-ready");
    // smazaná díra pořád osiřelá (nikdy tiché přichycení jinam)
    const l2 = ['nový díl "Blok T15b"', "kvádr 80 50 15", "díra 10 skrz v 20 25 15", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "výkres kóta vodorovně pohled horní 0 25 20 25", 'smazat "Díra 1"', "výkres přepočítat", "výkres export pdf"];
    const t2 = await run(l2);
    expect(t2.errs(9), t2.text(9)).toContain("drawing.dim-detached");
    expect(t2.text(9)).toMatch(/po změně modelu zanikla/);
  }, 300_000);

  it("REG4-2-1: list jen s detailem a jednou kótou v detailu není „rozměry nese list List 1“ (sám sebe) – ✗ kóty neúplné, ne HOTOVO", async () => {
    const lines = ['nový díl "Čep T22"', "skica XY: čára 0 0 0 25 40 25 40 21 46 21 46 25 80 25 80 0", "rotovat osa X", "výkres A3 na šířku pohledy přední,pravý", "kótovat nic", "výkres detail přední v 43 22 poloměr 8 měřítko 3:1", "výkres kóta vodorovně pohled detail A 40 25 46 25", "výkres stav", "výkres export pdf"];
    const t = await run(lines);
    expect(t.text(8)).not.toMatch(/rozměry dílu nese list/);
    expect(t.errs(9), t.text(9)).toContain("drawing.dims-incomplete");
    expect(t.codes(9)).not.toContain("drawing.output-ready");
  }, 240_000);

  it("REG4-2-4: kóta polohy díry k její ose v předním pohledu – vložení „přichyceno“ a protokol SHODA; bod mimo osu – obojí řekne, že ho model neurčuje", async () => {
    const base = ['nový díl "Deska T24"', "kvádr 100 60 10", "díra 10 skrz v 50 30", 'předloha "foto.png"', 'předloha položka kóta "100"', 'předloha položka kóta "50"', "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "předloha kontrolní výkres", "výkres kóta vodorovně pohled horní 0 0 100 0"];
    const ok = [...base, "výkres kóta vodorovně pohled přední 0 10 50 10", "výkres stav", "předloha položka P1 kóta a1", "předloha položka P2 kóta a2", "předloha protokol"];
    const t = await run(ok, { "foto.png": FOTO });
    expect(t.text(11)).toMatch(/přichyceno ke geometrii/);
    expect(t.text(ok.length)).toMatch(/SHODA 2, NESHODA 0/);
    // bod 30 na horní hraně (ne na ose díry): vložení i protokol shodně – model ho neurčuje
    const bad = [...base.map((x) => x.replace('kóta "50"', 'kóta "30"')), "výkres kóta vodorovně pohled přední 0 10 30 10", "výkres stav", "předloha položka P1 kóta a1", "předloha položka P2 kóta a2", "předloha protokol"];
    const t2 = await run(bad, { "foto.png": FOTO });
    expect(t2.text(11)).not.toMatch(/přichyceno ke geometrii/);
    expect(t2.text(11)).toMatch(/model neurčuje/);
    expect(t2.text(bad.length)).toMatch(/NESHODA 1/);
  }, 300_000);

  it("R4O1-19: úhlová kóta s ramenem mimo hranu i osu – hlášení „rameno … neleží na hraně ani ose“, ne „po změně modelu“; platná kóta osa × hrana zůstane u dílu", async () => {
    const lines = ['nový díl "Blok T19"', "kvádr 100 60 40", "díra 8 skrz v 50 30 sklon 30", "výkres A3 na šířku pohledy přední,horní,levý", "výkres dokótovat", "výkres kóta úhel pohled přední 0 0 100 0 0 0 20 34,641", "výkres stav", "výkres export pdf"];
    const t = await run(lines);
    expect(t.text(6)).toMatch(/rameno 2 neleží na hraně ani ose v pohledu/);
    expect(t.text(7)).toMatch(/rameno kóty neleží na hraně ani ose v pohledu/);
    expect(t.text(7)).not.toMatch(/po změně modelu/);
    expect(t.errs(8), t.text(8)).toContain("drawing.dim-detached");
    expect(t.text(8)).toMatch(/kóty bez vazby na model/);
    expect(t.text(8)).not.toMatch(/zanikla/);
    // A6: osa šikmé díry × levá hrana – vrchol daleko nad dílem; oblouk přes úsečky ramen, ne za rám
    const l6 = ['nový díl "Blok T19b"', "kvádr 100 60 40", "díra 8 skrz v 50 30 sklon 30", "výkres A3 na šířku pohledy přední,horní,levý", "výkres dokótovat", "výkres kóta úhel pohled přední 50 40 73,094 0 0 0 0 40", "výkres stav", "výkres export pdf"];
    const t6 = await run(l6);
    expect(t6.text(6)).not.toMatch(/neleží na hraně ani ose/);
    expect(t6.entries.filter((e) => e.code === "drawing.overlap" && /rám/.test(e.text ?? ""))).toEqual([]);
    expect(t6.errs(8), t6.text(8)).not.toContain("drawing.output-mismatch");
    expect(t6.errs(8)).not.toContain("drawing.dim-detached");
  }, 300_000);
});
