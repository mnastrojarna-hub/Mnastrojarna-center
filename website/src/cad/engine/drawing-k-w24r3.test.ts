/**
 * Vlna 24, kolo 3, stopa k – výkres jako strojařský (R16, R17, K5) v enginu se skutečným jádrem in-process (stejná cesta
 * jako CLI / `mncad serve` / konzole). Neutrální díly: deska s oříznutým obloukem R250, čep s drážkou R4 z rotace (anuloid),
 * deska s nesouměrným oříznutým obloukem R75.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import { toDxf } from "../drawing";
import "../draft/index";
import { runScript as runDraft } from "../draft/commands";
import { draftFromFile } from "../draft/io/files";
import type { DArc } from "../draft/model";
import { sessionFor } from "../draft/session";
import { drawingToDwg } from "../formats/dwg";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import type { CadDoc } from "../types";
import { drawExtras } from "./asm-status";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./host";
import { MemoryWorkspace } from "./memory-workspace";
import { formatConsole } from "./protocol";
import type { RunReport } from "./protocol-types";
import { runScript } from "./run";
import { clearDrawingMemo } from "./sheet-eval";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

/** deska 80 × 20 s horní hranou – oblouk R250 oříznutý svislými boky (průhyb 3,2207) */
export const ARC250 = ['nový díl "Deska R250"', "skica XY", "čára 0 30 0 0 80 0 80 30", "oblouk 80 30 40 33,220746 0 30", "vysunout 20"];
/** čep Ø40 × 60 s drážkou R4 z rotace (střed profilu na povrchu, X 30) – anuloid */
export const GROOVE = ['nový díl "Cep R4"', "skica XZ: čára 0 0 0 20 60 20 60 0 uzavřít", "rotovat osa X", "skica XZ: kružnice 8 v 30 20", "rotovat osa X odebrat"];
/** deska s nesouměrným oříznutým obloukem R75 (střed 30; −40): vrchol nahoře v X 30 – poloha středu vodorovně nic neurčuje */
export const ARC75 = ['nový díl "Deska R75"', "skica XY", "čára 0 28,738613 0 0 80 0 80 15,901699", "oblouk 80 15,901699 30 35 0 28,738613", "vysunout 10"];
const HEAD = ["výkres nepředepsané ISO 2768-mK", "kótovat", "výkres doplnit kóty"];

const codes = (r: RunReport, code: string) => r.entries.filter((e) => e.code === code);

/** obsah stránek PDF (rozbalené proudy FlateDecode) */
function pdfContent(pdf: Buffer): string {
  const out: string[] = [];
  const s = pdf.toString("latin1");
  const re = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const start = m.index + m[0].length;
    if (s.slice(m.index - 3, m.index) === "end") continue;
    const end = s.indexOf("endstream", start);
    if (end < 0) break;
    const raw = pdf.subarray(start, end);
    try {
      out.push(zlib.inflateSync(raw).toString("latin1"));
    } catch {
      out.push(raw.toString("latin1"));
    }
    re.lastIndex = end + 9;
  }
  return out.join("\n");
}

describe("K5 / R16 / R17 – výkres jako strojařský (engine + jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  afterEach(() => clearDrawingMemo());
  const fileOf = (h: ReturnType<typeof hostOf>, ext: string) => {
    const k = [...h.files.files.keys()].find((n) => n.endsWith(ext));
    return k ? Buffer.from(h.files.files.get(k)!.data) : null;
  };
  const docOf = (ws: MemoryWorkspace, name: string): CadDoc => {
    const t = ws.tabs().find((x) => x.title === name)!;
    return ws.docOf!(t.id)!;
  };
  const sheetOf = async (ws: MemoryWorkspace, name: string) => {
    const d = docOf(ws, name);
    const sh = d.drawings![0];
    return kernel.drawing(d, sheetMeta(d, sh, 0, await drawExtras(ws, kernel, d)), sheetOptions(sh));
  };

  it("akceptace: oříznutý oblouk R250 – osa souměrnosti sama, ARC v DXF, příkaz A v SVG, Bézierova křivka v PDF, export bez ✗", async () => {
    const host = hostOf();
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [...ARC250, "výkres A4 na šířku měřítko 1:1 pohledy přední,horní", ...HEAD, "výkres stav", "výkres export dxf", "výkres export svg", "výkres export pdf"].join("\n"), host);
    const con = formatConsole(r);
    expect(con).toContain("Středy oblouků (R16): 1/1 určeno");
    expect(codes(r, "drawing.arc-center")).toEqual([]);
    expect(r.entries.filter((e) => e.level === "error")).toEqual([]);
    // DXF: oblouk R250 jedinou entitou ARC (dřív lomená čára)
    const dxf = fileOf(host, ".dxf")!.toString("utf8");
    const arcs = [...dxf.matchAll(/\nARC\n8\n(\w+)\n10\n([\d.-]+)\n20\n([\d.-]+)\n30\n0\n40\n([\d.]+)\n/g)];
    expect(arcs.map((a) => [a[1], Number(a[4])])).toEqual([["OBRYS", 250]]);
    // SVG: přesný příkaz A, ne polyline s desítkami bodů
    const svg = fileOf(host, ".svg")!.toString("utf8");
    expect(svg).toMatch(/d="M [\d.]+ [\d.]+ A 250 250 0 0 [01] [\d.]+ [\d.]+"/);
    // osa souměrnosti ve směru poloměru přes celý pohled (střed R250 leží mimo list)
    const axes = [...svg.matchAll(/stroke-dasharray="12 3 1\.5 3" points="([\d.]+),([\d.]+) ([\d.]+),([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
    const sym = axes.find((a) => Math.abs(a[0] - a[2]) < 1e-6 && Math.abs(a[3] - a[1]) > 30);
    expect(sym).toBeTruthy();
    // PDF: oblouk jako Bézierova křivka (průhyb 18° = jeden úsek c), žádná lomená čára
    const pdf = pdfContent(fileOf(host, ".pdf")!);
    const curves = [...pdf.matchAll(/([-\d.]+ [-\d.]+ m\n)((?:[-\d.]+ ){6}c\n)+S/g)];
    expect(curves.length).toBeGreaterThanOrEqual(1);
    expect(curves.some((c) => c[0].split("\n").filter((l) => l.endsWith(" c")).length === 1)).toBe(true);
  }, 240_000);

  it("akceptace: drážka R4 z rotace (anuloid) – značky středu a osy samy, oblouky R4 a kružnice jako ARC / CIRCLE", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [...GROOVE, "výkres A4 na šířku měřítko 1:1 pohledy přední,levý", ...HEAD, "výkres stav"].join("\n"), hostOf());
    expect(formatConsole(r)).toContain("Středy oblouků (R16): 2/2 určeno");
    const res = await sheetOf(ws, "Cep R4");
    const front = res.views.find((v) => v.key === "front")!;
    const S = (q: [number, number]): [number, number] => [front.px + (q[0] - front.x0) * front.s, front.py + (q[1] - front.y0) * front.s];
    const center = res.polys.filter((p) => p.layer === "center" && p.pts.length === 2);
    // střed profilu drážky na povrchu (30; ±20 v souřadnicích pohledu): svislé rameno kříže a vodorovná osa
    for (const c of [S([30, -20]), S([30, 20])]) {
      const vert = center.find((p) => Math.abs(p.pts[0][0] - c[0]) < 1e-6 && Math.abs(p.pts[1][0] - c[0]) < 1e-6 && Math.min(p.pts[0][1], p.pts[1][1]) <= c[1] && Math.max(p.pts[0][1], p.pts[1][1]) >= c[1]);
      const hor = center.find((p) => Math.abs(p.pts[0][1] - c[1]) < 1e-6 && Math.abs(p.pts[1][1] - c[1]) < 1e-6 && Math.min(p.pts[0][0], p.pts[1][0]) <= c[0] - 4 && Math.max(p.pts[0][0], p.pts[1][0]) >= c[0] + 4);
      expect(vert, `svislá osa ve středu ${c}`).toBeTruthy();
      expect(hor, `vodorovné rameno ve středu ${c}`).toBeTruthy();
    }
    // oblouky R4 (proložené obrysem anuloidu) a kružnice bokem jako přesné entity
    const dxf = toDxf(res.sheet.h, res.polys, res.texts);
    const r4 = [...dxf.matchAll(/\nARC\n8\nOBRYS\n(?:[^\n]*\n){6}40\n([\d.]+)\n/g)].map((m) => Number(m[1]));
    expect(r4.filter((x) => Math.abs(x - 4) < 1e-3)).toHaveLength(2);
    expect((dxf.match(/\nCIRCLE\n8\nOBRYS\n/g) ?? []).length).toBeGreaterThanOrEqual(1);
    // E5: DXF i DWG zpět ve 2D editoru – R4 je oblouk (ne lomená čára) a jde mu označit střed (značka-středu)
    const dwg = new Uint8Array(await drawingToDwg(res, { version: "R2018" }));
    for (const [name, bytes] of [["cep.dxf", new TextEncoder().encode(dxf)], ["cep.dwg", dwg]] as const) {
      let m = draftFromFile(name, bytes).model;
      const r4s = m.entities.filter((e): e is DArc => e.type === "arc" && Math.abs(e.r - 4) < 1e-3);
      expect(r4s, name).toHaveLength(2);
      const before = m.entities.length;
      const out = runDraft(m, sessionFor(m), `značka-středu ${r4s[0].id}`);
      for (const x of out.results) expect(x.error, `${name}: ${x.input}`).toBeUndefined();
      m = out.model;
      const added = m.entities.slice(before);
      expect(added.filter((e) => e.type === "line" && e.linetype === "CENTER").length, name).toBeGreaterThanOrEqual(2);
    }
  }, 240_000);

  it("R16: nesouměrný oříznutý oblouk bez polohy středu → ✗ drawing.arc-center a export odmítnut; kóta ke středu → ✓ a soubor", async () => {
    const host = hostOf();
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [...ARC75, "výkres A4 na šířku měřítko 1:1 pohledy přední,horní", ...HEAD, "výkres stav", "výkres export dxf"].join("\n"), host);
    const con = formatConsole(r);
    expect(con).toMatch(/Středy oblouků \(R16\): 0\/1 určeno – R75 \[pohled horní, střed 30; −40\]: chybí poloha středu vodorovně/);
    const bad = codes(r, "drawing.arc-center");
    expect(bad.length).toBeGreaterThanOrEqual(1);
    expect(bad.every((e) => e.level === "error")).toBe(true);
    expect(con).toContain("export odmítnut – výkres agenta musí mít určený střed každého oblouku (R16)");
    expect(fileOf(host, ".dxf")).toBeNull();
    // kóta od levé hrany k vrcholu oblouku (x 30 = x středu) určí polohu – list projde a soubor se zapíše
    const host2 = hostOf();
    const r2 = await runScript(ws, ["výkres kóta vodorovně pohled horní 0 0 30 35", "výkres stav", "výkres export dxf"].join("\n"), host2);
    expect(formatConsole(r2)).toContain("Středy oblouků (R16): 1/1 určeno");
    expect(codes(r2, "drawing.arc-center")).toEqual([]);
    expect(fileOf(host2, ".dxf")).not.toBeNull();
    // kóta přímo do středu mimo pohled (střed oblouku pohledu) se také přijme
    const r3 = await runScript(ws, ["výkres smazat vlastní", "výkres kóta poloměr pohled horní střed 30 -40", "výkres kóta vodorovně pohled horní 0 0 30 -40", "výkres stav"].join("\n"), hostOf());
    expect(formatConsole(r3)).toContain("Středy oblouků (R16): 1/1 určeno");
  }, 240_000);

  it("R16: osy vypnuté → chybí značka středu; ruční značka svázaná s obloukem (výkres značka středu) ji doplní", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [...ARC250, "výkres A4 na šířku měřítko 1:1 pohledy přední,horní", "výkres osy ne", ...HEAD, "výkres stav"].join("\n"), hostOf());
    expect(formatConsole(r)).toMatch(/Středy oblouků \(R16\): 0\/1 určeno – R250 \[pohled horní, střed 40; −216,779\]: chybí značka středu, poloha středu vodorovně/);
    // neexistující oblouk: chyba se seznamem oblouků pohledu, nic se tiše nepřichytí
    const bad = await runScript(ws, "výkres značka středu pohled horní střed 10 10", hostOf());
    expect(formatConsole(bad)).toMatch(/není oblouk se středem \[10; 10\] – oblouky: střed \[40; −216,78\] R250/);
    const r2 = await runScript(ws, ["výkres značka středu pohled horní střed 40 -216,779", "výkres stav"].join("\n"), hostOf());
    const con = formatConsole(r2);
    expect(con).toMatch(/[✓→] značka středu horní, střed \[40; −216,78\] R250/);
    expect(con).toContain("Středy oblouků (R16): 1/1 určeno");
    expect(codes(r2, "drawing.arc-center")).toEqual([]);
    // značka se kreslí podle oblouku: střed mimo list → osa ve směru poloměru (svislá přes vrchol oblouku)
    const res = await sheetOf(ws, "Deska R250");
    const top = res.views.find((v) => v.key === "top")!;
    const { annotationGeometry } = await import("../drawing");
    const mark = docOf(ws, "Deska R250").drawings![0].annotations.find((a) => a.type === "centerline" && a.mark)!;
    const g = annotationGeometry(res, [mark]);
    expect(g.polys).toHaveLength(1);
    const xMid = top.px + (40 - top.x0) * top.s;
    expect(g.polys[0].pts.every((p) => Math.abs(p[0] - xMid) < 1e-6)).toBe(true);
  }, 240_000);
});
