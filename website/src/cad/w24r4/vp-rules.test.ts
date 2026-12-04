/**
 * Vlna 24 kolo 4, stopa vp – pravidla R12 (předloha, soupis, kontrolní výkres, protokol 1 : 1), R13, R15b (vazba ruční
 * kóty, osiřelé kóty), R21 (otevřené body výstupu) a R1/R4 (logo není kanál poznámek) se skutečným jádrem, cestou textu
 * (CLI / HTTP / konzole) i JSON řádkem dokumentu. Vstupy jsou neutrální a vznikají v testu: prázdný bílý PNG („fotografie“
 * předlohy), PNG s osmi řádky „písma“ (pruhy čárek), DXF z vlastního exportu MN CAD (deska se dvěma dírami).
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
import type { CadDoc } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

/* ───────────── PNG bez knihoven ───────────── */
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
function png(w: number, h: number, ink: (x: number, y: number) => boolean): Uint8Array {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.fill(ink(x, y) ? 0 : 255, y * (w * 3 + 1) + 1 + x * 3, y * (w * 3 + 1) + 4 + x * 3);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array())]));
}
/** prázdná „fotografie“ předlohy */
const FOTO = png(200, 150, () => false);
/** obrázek s osmi řádky „písma“ (pruhy po 12 čárkách) – tvar odstavce poznámek, ne loga */
const NOTES = png(340, 260, (x, y) => {
  const band = Math.floor((y - 20) / 28);
  const inBand = y >= 20 && band < 8 && (y - 20) % 28 < 10;
  const col = Math.floor((x - 20) / 25);
  return inBand && x >= 20 && col < 12 && (x - 20) % 25 < 15;
});

type Entry = { line?: number; lines?: number[]; code: string; level: string; text?: string };

describe("vp – R12 / R13 / R15b / R21 / logo se skutečným jádrem", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (inputs: Record<string, Uint8Array> = {}): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() });
  const run = async (lines: string[], inputs: Record<string, Uint8Array> = {}, o: { strict?: boolean; ws?: MemoryWorkspace } = {}) => {
    const ws = o.ws ?? new MemoryWorkspace();
    const host = hostOf(inputs);
    const r = await runScript(ws, lines.join("\n"), host, o.strict ? { strict: true } : {});
    const entries = r.entries as unknown as Entry[];
    const at = (line: number) => entries.filter((e) => e.line === line || e.lines?.includes(line));
    return { r, ws, host, entries, at, codes: (line: number) => at(line).map((e) => e.code), text: (line: number) => JSON.stringify(at(line)), errs: entries.filter((e) => e.level === "error") };
  };
  /** číslo řádku příkazu (1. výskyt od `from`) */
  const ln = (lines: string[], cmd: string, from = 0) => {
    const i = lines.indexOf(cmd, from);
    if (i < 0) throw new Error(`řádek „${cmd}“ ve skriptu není`);
    return i + 1;
  };

  const FOTO_BASE = [
    'nový díl "Deska Q"',
    "kvádr 100 60 10",
    "díra 10 skrz v 50 30",
    'předloha "foto.png"',
    'předloha položka kóta "100"',
    'předloha položka kóta "60"',
    'předloha položka kóta "10"',
    'předloha položka kóta "Ø12"',
    "výkres A3 na šířku pohledy přední,horní",
    "výkres dokótovat",
    "předloha kontrolní výkres",
    "výkres kóta vodorovně pohled horní 0 0 100 0",
    "výkres kóta svisle pohled horní 0 0 0 60",
    "výkres kóta svisle pohled přední 0 0 0 10",
    "výkres kóta průměr pohled horní střed 50 30",
    "výkres stav",
    "předloha položka P1 kóta a1",
    "předloha položka P2 kóta a2",
    "předloha položka P3 kóta a3",
    "předloha položka P4 kóta a4",
    "předloha protokol",
  ];

  it("OPP2-1/3/4/5: agent soupis nepřizpůsobí modelu (nečitelné, hodnota, smazat, odebrat = ✗); OPP2-18/19/23: kontrolní výkres bez ✗ R8 a bez sheet-duplicate, hláška řádku popisuje stav v té chvíli", async () => {
    const lines = [...FOTO_BASE, "předloha položka P4 nečitelné", 'předloha položka P4 hodnota "Ø10"', "předloha položka P4 smazat", "předloha odebrat", "předloha protokol", "výkres výkresy 1", "výkres export pdf"];
    const t = await run(lines, { "foto.png": FOTO });
    const proto = ln(lines, "předloha protokol");
    expect(t.text(proto)).toMatch(/NESHODA 1/);
    for (const cmd of ["předloha položka P4 nečitelné", 'předloha položka P4 hodnota "Ø10"', "předloha položka P4 smazat", "předloha odebrat"]) expect(t.codes(ln(lines, cmd)), `${cmd}: ${t.text(ln(lines, cmd))}`).toContain("op.failed");
    expect(t.text(ln(lines, "předloha odebrat"))).toMatch(/agent předlohu neodebere/);
    const exp = ln(lines, "výkres export pdf");
    expect(t.at(exp).filter((e) => e.level === "error").map((e) => e.code), t.text(exp)).toContain("drawing.ref-unverified");
    expect(t.codes(exp)).not.toContain("drawing.output-ready");
    // OPP2-18 / OPP2-19: kontrolní výkres je kopie kót předlohy
    expect(t.errs.filter((e) => e.code === "drawing.dims-incomplete"), JSON.stringify(t.errs)).toEqual([]);
    expect(t.entries.filter((e) => e.code === "drawing.sheet-duplicate")).toEqual([]);
    // OPP2-23: `výkres dokótovat` (před protokolem) hlásí soupis bez protokolu, ne pozdější protokol
    const dok = t.text(ln(lines, "výkres dokótovat"));
    expect(dok).not.toMatch(/CHYBÍ 4/);
    if (/ref-unverified/.test(dok)) expect(dok).toMatch(/bez protokolu/);
  }, 240_000);

  it("OPP2-6 (R13): kóta mezi volnými body (102 na díle 100) není „přichycena“ a v protokolu je NESHODA; OPP2-7: jedna kóta pro dvě položky = ✗", async () => {
    const base = ['nový díl "Deska Q"', "kvádr 100 60 10", "díra 10 skrz v 50 30", 'předloha "foto.png"', 'předloha položka kóta "102"', 'předloha položka kóta "60"', "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "předloha kontrolní výkres"];
    const lines = [...base, "výkres kóta svisle pohled horní 0 0 0 60", "výkres kóta vodorovně pohled horní 0 0 102 0", "výkres stav", "předloha položka P1 kóta a2", "předloha položka P2 kóta a1", "předloha protokol", "výkres výkresy 1", "výkres export pdf"];
    const t = await run(lines, { "foto.png": FOTO });
    const free = ln(lines, "výkres kóta vodorovně pohled horní 0 0 102 0");
    expect(t.text(free)).not.toMatch(/přichyceno ke geometrii/);
    expect(t.text(free)).toMatch(/R13/);
    expect(t.text(ln(lines, "předloha protokol"))).toMatch(/NESHODA 1/);
    expect(t.codes(ln(lines, "výkres export pdf"))).toContain("drawing.ref-unverified");
    // OPP2-7: druhá položka na tutéž kótu
    const l7 = [...base, 'předloha položka kóta "60" pohled horní místo 0,7 0,2', "výkres kóta svisle pohled horní 0 0 0 60", "výkres stav", "předloha položka P2 kóta a1", "předloha položka P3 kóta a1"];
    const t7 = await run(l7, { "foto.png": FOTO });
    const twice = ln(l7, "předloha položka P3 kóta a1");
    expect(t7.codes(twice), t7.text(twice)).toContain("op.failed");
    expect(t7.text(twice)).toMatch(/už patří položce P2/);
  }, 240_000);

  it("OPP2-16 / OPP2-17 / OPP2-8 / OPP2-9: ověřený dokument po JSON zůstane ověřený (i v přísném režimu); podvržený protokol ✗; dokument bez „by“ PRACOVNÍ", async () => {
    const ok = [...FOTO_BASE.slice(0, 7), 'předloha položka kóta "Ø10"', ...FOTO_BASE.slice(8)];
    const tail = ["výkres výkresy 1", "výkres export pdf"];
    // OPP2-17: správný postup v přísném režimu nezastaví rozpracovaný list (ℹ), export HOTOVO
    const s1 = await run([...ok, ...tail], { "foto.png": FOTO }, { strict: true });
    expect(s1.errs, JSON.stringify(s1.errs)).toEqual([]);
    expect(s1.codes(ok.length + 2)).toContain("drawing.output-ready");
    const good = s1.ws.present();
    // OPP2-16: nezměněný ověřený dokument jako JSON řádek → stále ověřený
    const c3 = await run([JSON.stringify(good), ...tail]);
    expect(c3.errs, JSON.stringify(c3.errs)).toEqual([]);
    expect(c3.codes(3)).toContain("drawing.output-ready");
    // OPP2-8: dokument s NESHODA a ručně „opravenými“ počty / stavem řádku v uloženém protokolu
    const bad = await run(FOTO_BASE, { "foto.png": FOTO });
    const doc = structuredClone(bad.ws.present()) as CadDoc;
    const p = doc.refList!.protocol!;
    expect(p.counts.mismatch).toBe(1);
    p.counts = { ...p.counts, match: p.counts.match + 1, mismatch: 0 };
    p.rows = p.rows.map((r) => (r.status === "mismatch" ? { ...r, status: "match" } : r));
    const c5 = await run([JSON.stringify(doc), ...tail]);
    expect(c5.at(3).filter((e) => e.level === "error").map((e) => e.code), c5.text(3)).toContain("drawing.ref-unverified");
    expect(c5.text(3)).toMatch(/uložený protokol neodpovídá dokumentu/);
    // OPP2-9: tentýž dokument s NESHODA bez polí „by“ (listy, kóty, razítko) → výstup není HOTOVO
    const noby = JSON.parse(JSON.stringify(bad.ws.present(), (k, v) => (k === "by" ? undefined : v))) as CadDoc;
    const g1 = await run([JSON.stringify(noby), ...tail]);
    expect(g1.codes(3), g1.text(3)).not.toContain("drawing.output-ready");
  }, 300_000);

  it("K2-2a / K2-3 / K2-4 / REG-1-4 / OPP2-2 / OPP2-22: vlastní export DXF jako předloha – kóty z vynášecích čar, popis díry „2× Ø10“ jako kóta, razítko; kontrolní výkres na místech; Ø předlohy proti modelu", async () => {
    const src = await run(['nový díl "Deska R"', "kvádr 100 50 10", "díra 10 skrz v 25 25", "díra 10 skrz v 75 25", "výkres A3 měřítko 1:1 pohledy přední,horní", "výkres dokótovat", "výkres export dxf"]);
    const dxf = [...src.host.files.files.values()].find((f) => f.file.format === "dxf");
    expect(dxf, [...src.host.files.files.keys()].join(", ")).toBeTruthy();
    const files = { "ref.dxf": dxf!.data };
    // OPP2-22: `předloha soupis výpis` bez soupisu soupis založí a vypíše
    const inv = await run(['nový díl "Deska S"', "kvádr 100 50 10", "díra 12 skrz v 25 25", "díra 12 skrz v 75 25", 'předloha "ref.dxf"', "předloha soupis výpis"], files);
    expect(inv.codes(6)).not.toContain("op.failed");
    const listing = inv.at(6).map((e) => e.text ?? "").join("\n");
    const dia = /(P\d+) kóta: 2× Ø10/.exec(listing);
    expect(dia, listing).toBeTruthy();
    expect(listing).toMatch(/razítko/);
    const lines = ['nový díl "Deska S"', "kvádr 100 50 10", "díra 12 skrz v 25 25", "díra 12 skrz v 75 25", 'předloha "ref.dxf"', "předloha soupis", "výkres A3 měřítko 1:1 pohledy přední,horní", "výkres dokótovat", "předloha kontrolní výkres", "předloha protokol", `předloha položka ${dia![1]} nečitelné`, `předloha položka ${dia![1]} hodnota "2× Ø12"`];
    const t = await run(lines, files);
    // K2-3: všechny kóty soupisu na místech předlohy (konce vynášecích čar, ne bod kótovací čáry)
    const ctl = /(\d+) z (\d+) kót soupisu na místech předlohy/.exec(t.text(9));
    expect(ctl, t.text(9)).toBeTruthy();
    expect(ctl![1]).toBe(ctl![2]);
    // K2-4: Ø předlohy 10 proti modelu 12 = NESHODA hodnotou z modelu (ne „text chybí“)
    expect(t.text(10)).toMatch(new RegExp(`${dia![1]} kóta 2× Ø10 – NESHODA: .*předloha 10, model 12`));
    // OPP2-2: položku vytaženou z DXF jako jistou agent neprohlásí za nečitelnou ani nepřepíše
    expect(t.codes(11), t.text(11)).toContain("op.failed");
    expect(t.codes(12), t.text(12)).toContain("op.failed");
    // shodný model: Ø je SHODA (hodnota z modelu)
    const same = await run(['nový díl "Deska R"', "kvádr 100 50 10", "díra 10 skrz v 25 25", "díra 10 skrz v 75 25", 'předloha "ref.dxf"', "předloha soupis", "výkres A3 měřítko 1:1 pohledy přední,horní", "výkres dokótovat", "předloha kontrolní výkres", "předloha protokol"], files);
    expect(same.text(10)).not.toMatch(new RegExp(`≠ ${dia![1]} `));
    expect(same.text(10)).not.toMatch(/NESHODA [1-9]/);
  }, 300_000);

  it("K2-2b: fotografie / sken – ruční soupis s místem a čitelností, přiřazení kóty, protokol", async () => {
    const lines = ['nový díl "Deska F"', "kvádr 80 40 8", 'předloha "foto.png"', 'předloha položka kóta "80" pohled horní místo 0,5 0,9', 'předloha položka kóta "40" nečitelné', 'předloha položka razítko název "Deska F"', "předloha soupis výpis", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "předloha kontrolní výkres", "výkres kóta vodorovně pohled horní 0 0 80 0", "výkres stav", "předloha položka P1 kóta a1", "předloha protokol"];
    const t = await run(lines, { "foto.png": FOTO });
    for (let l = 4; l <= 6; l++) expect(t.codes(l), t.text(l)).not.toContain("op.failed");
    const listing = t.at(7).map((e) => e.text ?? "").join("\n");
    expect(listing).toMatch(/P1 kóta: 80/);
    expect(listing).toMatch(/místo 0,5 0,9/);
    expect(listing).toMatch(/P2 kóta: 40.*nečiteln/);
    expect(t.codes(13)).not.toContain("op.failed");
    expect(t.text(14)).toMatch(/SHODA 2, NESHODA 0, CHYBÍ 0, NEČITELNÉ 1/);
  }, 240_000);

  it("R15b / REG-2-1 / OPP2-10: polohová kóta ke středu díry – po smazání i posunu díry osiřelá, export ✗", async () => {
    const lines = ['nový díl "Blok X"', "kvádr 80 50 15", "díra 10 skrz v 20 25 15", "díra 6 skrz v 60 25 15", "výkres nepředepsané ISO 2768-mK", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "výkres kóta vodorovně pohled horní 0 25 60 25", 'smazat "Díra 2"', "výkres přepočítat", "výkres stav", "výkres export pdf"];
    const t = await run(lines);
    expect(t.text(8)).toMatch(/přichyceno ke geometrii/);
    expect(t.codes(11)).toContain("drawing.dim-detached");
    expect(t.at(12).filter((e) => e.level === "error").map((e) => e.code), t.text(12)).toContain("drawing.dim-detached");
    // OPP2-10: posun díry – kóta se nepřichytí jinam tiše: osiřelá / ✗, ne „HOTOVO“
    const l2 = ['nový díl "Deska E"', "kvádr 100 60 10", "díra 10 skrz v 50 30", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "výkres kóta vodorovně pohled horní 0 30 50 30", 'upravit "Díra 1" position=[70,30,10]', "výkres stav", "výkres export pdf"];
    const t2 = await run(l2);
    expect(t2.codes(9), t2.text(9)).not.toContain("drawing.output-ready");
    expect(t2.at(9).some((e) => e.level === "error")).toBe(true);
  }, 240_000);

  it("R21 / REG-2-3 / REG-1-2: otevřené body – materiál jiné třídy; vynechané Chytré kóty z `výkres stav` → PRACOVNÍ", async () => {
    const m = await run(['nový díl "Deska M"', "kvádr 60 40 10", "materiál ČSN 11 423", "materiál nerez", "výkres A4", "výkres nepředepsané ISO 2768-mK", "výkres export pdf"]);
    expect(m.codes(7), m.text(7)).toContain("drawing.output-working");
    expect(m.codes(7)).not.toContain("drawing.output-ready");
    const lines = ['nový díl "Čep T"', "válec 60 40", "závit M60×2 délka 20 v 0 0 40", "výkres A3 měřítko 1:2 pohledy přední,horní", "výkres dokótovat", "výkres stav", "výkres export pdf"];
    const t = await run(lines);
    // co `výkres stav` hlásí jako vynechané, je otevřený bod výstupu (soulad stavu a výstupu, ať je vynecháno cokoli)
    // (souhra vp × vr, kolo 4: délka závitu je položka R8 – závit mimo materiál (z 40…60) zůstane vynechaný i neokótovaný, takže
    // export agenta odmítne už brána R8 ✗ drawing.dims-incomplete; jinak PRACOVNÍ s otevřeným bodem – nikdy HOTOVO)
    if (/vynecháno/.test(t.text(6))) {
      expect(t.codes(7), t.text(7)).not.toContain("drawing.output-ready");
      if (!t.codes(7).includes("drawing.dims-incomplete")) {
        expect(t.codes(7), t.text(7)).toContain("drawing.output-working");
        expect(t.text(7)).toMatch(/vynecháno/);
      }
    } else expect(t.text(7)).not.toMatch(/vynecháno/);
  }, 240_000);

  it("OPP2-12 (R1 / R4): logo s osmi řádky písma agentovi neprojde (✗ note-style), výkres zůstane bez něj", async () => {
    const lines = ['nový díl "Deska N"', "kvádr 100 60 10", "díra 10 skrz v 50 30", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", 'výkres razítko logo="pozn.png"', "výkres stav"];
    const t = await run(lines, { "pozn.png": NOTES });
    expect(t.at(6).filter((e) => e.level === "error").map((e) => e.code), t.text(6)).toContain("drawing.note-style");
    expect(t.text(6)).toMatch(/logo „pozn\.png“ nese \d+ řádků textu/);
    const sheet = t.ws.present().drawings?.[0];
    expect((sheet?.meta as { logo?: unknown } | undefined)?.logo).toBeUndefined();
  }, 240_000);
});
