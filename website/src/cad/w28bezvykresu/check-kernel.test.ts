/** Kontrola úplnosti bez výkresu (BD28-08) se skutečným jádrem: nálezy s plochami, předání bez výkresu se zastaví, s výkresem ne. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { docToScript } from "../doc-script";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { parseHandoverLine } from "../handover-parse";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import type { CadDoc } from "../types";
import { findings, stops } from "./check";
import { parseMbdLine } from "./parse";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const PART = `nový díl "Přípravek"
kvádr 80 50 20
válec 16 15 v 40 25 20
díra 10 skrz v 15 15 20
díra 10 skrz v 65 35 20`;

describe("příkazy kontroly", () => {
  it("cs, en a de dají totéž", () => {
    const same = (cs: string, ...l: string[]) => l.forEach((x) => expect(parseMbdLine(x), x).toEqual(parseMbdLine(cs)));
    same("bez výkresu kontrola", "bez výkresu", "without drawing check", "ohne zeichnung prüfen");
    same("bez výkresu step", "without drawing step", "ohne zeichnung step");
    same("tolerance obecná ISO 2768-mK Ra 3,2", "tolerance general ISO 2768-mK Ra 3.2", "toleranz allgemein iso2768-MK Ra3,2", "tolerance obecná 2768 mk Ra 3,2");
    expect(parseMbdLine("tolerance obecná ISO 2768-mK Ra 3,2")).toEqual({ kind: "mbd", op: "general", tol: "ISO 2768-mK", ra: "Ra 3,2" });
    expect(() => parseMbdLine("tolerance obecná nějaká")).toThrow(/neznám/);
    expect(parseHandoverLine("předat bez výkresu step")).toEqual({ op: "deliver", out: { bare: true, step: true } });
    expect(parseHandoverLine("deliver without drawing step")).toEqual(parseHandoverLine("übergeben ohne zeichnung step"));
    expect(() => parseHandoverLine("předat bez výkresu pdf")).toThrow(/pdf je výkres/);
  });
});

describe("kontrola úplnosti – skutečné jádro", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const start = () => {
    const ws = new MemoryWorkspace();
    const host: EngineHost & { files: ReturnType<typeof memoryFileSink> } = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    return { host, run: async (s: string) => { const r = await runScript(ws, s, host); return { r, txt: formatConsole(r), doc: ws.present() as CadDoc }; } };
  };
  const list = async (d: CadDoc) => findings(d, (await kernel.topology(d))!.faces);
  const keys = async (d: CadDoc) => stops(await list(d)).map((x) => x.key.replace(/:\d+/, ""));

  it("holý díl: chybí rozhodnutí a obecná tolerance; po doplnění je úplný a vznikne soubor", async () => {
    const { run, host } = start();
    const a = await run(`${PART}\nbez výkresu kontrola`);
    expect(a.r.entries.some((e) => e.code === "mbd.incomplete")).toBe(true);
    const l = await list(a.doc);
    expect(l.filter((x) => x.stop).every((x) => x.kind === "undecided")).toBe(true);
    expect(l.find((x) => x.key === "undecided:general")!.faces.length).toBe((await kernel.topology(a.doc))!.faces.length);
    const no = await run("bez výkresu step");
    expect(no.txt).toMatch(/soubor pro dílnu nevznikl/);
    expect(host.files.files.size).toBe(0);
    const b = await run("barvy potvrdit vše\nbarvy podle tolerancí\ntolerance obecná ISO 2768-mK Ra 3,2\nbez výkresu step");
    expect(await keys(b.doc), b.txt).toEqual([]);
    expect(b.txt).toContain("údaje jsou úplné");
    expect([...host.files.files.keys()].join()).toMatch(/\.step/);
    // skript dokumentu obecnou toleranci zopakuje
    expect(docToScript(b.doc).text).toContain("tolerance obecná ISO 2768-mK Ra 3,2");
  }, 240_000);

  it("chybějící základna, základna na téže ploše, rozpor barvy s údajem, barva mimo tabulku", async () => {
    const { run } = start();
    const base = await run(`${PART}\nbarvy odmítnout vše\ntolerance obecná ISO 2768-mK\ntolerance plocha horní rovnoběžnost 0,05 A`);
    let l = stops(await list(base.doc));
    expect(l.map((x) => x.kind)).toEqual(["datum"]);
    const top = (await kernel.topology(base.doc))!.faces.find((f) => f.planar && f.normal![2] > 0.9 && Math.abs(f.center![2] - 20) < 1e-6)!.index;
    expect(l[0].text).toContain("základnu A, která na modelu není");
    expect(l[0].faces.length).toBe(1);
    // s označenou základnou nález zmizí
    const b = await run("tolerance plocha spodní základna A");
    expect(await keys(b.doc)).toEqual([]);
    // úchylka roviny: s jedinou rovnoběžnou základnou se ví, odkud se měří; bez ní ne
    const c = await run("tolerance plocha horní ±0,02");
    expect(await keys(c.doc)).toEqual([]);
    const d = await run("tolerance plocha pravá ±0,02\ntolerance plocha horní kolmost 0,03");
    expect((await keys(d.doc)).sort(), d.txt).toEqual(["datum:from", "datum:none:perp"]);
    // ruční barvy (barvy podle tolerancí vypnuté)
    const table = (await import("./sig")).tableOf(d.doc);
    const h7 = table.rows.find((r) => r.when === "fit:H7")!.color;
    l = stops(await list({ ...d.doc, functional: b.doc.functional, faceColors: { [String(top)]: h7, "0": "#123456" } }));
    expect(l.map((x) => x.kind).sort()).toEqual(["color", "conflict"]);
    expect(l.find((x) => x.kind === "conflict")!.faces).toEqual([top]);
    expect(l.find((x) => x.kind === "color")!.text).toContain("#123456");
  }, 240_000);

  it("předání: bez výkresu se zastaví na nálezech, s výkresem se nezmění", async () => {
    const { run } = start();
    const a = await run(`${PART}\npředat bez výkresu step`);
    expect(a.txt).toMatch(/PROTOKOL PŘEDÁNÍ[^\n]*BLOKOVÁNO/);
    expect(a.txt).toContain("bez výkresu: není určena obecná tolerance");
    // týž díl bez slov „bez výkresu“ a bez zapnutých barev se jí neptá
    const b = await run("předat");
    expect(b.txt).not.toContain("není určena obecná tolerance");
    const c = await run("výkres auto\nbarvy podle tolerancí\npředat");
    expect(c.txt).not.toContain("není určena obecná tolerance");
    const d = await run("barvy potvrdit vše\ntolerance obecná ISO 2768-mK Ra 3,2\npředat bez výkresu");
    expect(d.txt).not.toMatch(/bez výkresu: /);
  }, 240_000);
});
