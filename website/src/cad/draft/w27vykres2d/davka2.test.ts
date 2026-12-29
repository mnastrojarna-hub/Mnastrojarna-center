/** Druhá dávka DD27: hmotnost plechu, dvojitá čára, pohledy, stavy vrstev, připojené výkresy, PDF jako čáry, CTB, přerušení kót. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { applyDraftText } from "../agent";
import type { DDimension } from "../annot/types";
import { dimGeom } from "../annot/kinds-annot";
import { emptyDraftDoc } from "../doc";
import { draftExport, draftImport } from "../io";
import { plotPages } from "../layout/cmd-plot";
import { entityBox } from "../kinds";
import type { DraftModel } from "../model";
import type { CadDoc } from "../../types";
import { nodePdfJs } from "../../w25fronta18/node-pdfjs";
import { setDraftHost, stashFile } from "./attach-files";
import { readCtb } from "./ctb";
import { offsetPath } from "./double-line";
import { materialOf } from "./plate-mass";
import { missingXrefs } from "./xref";

const run = async (text: string, doc: CadDoc = emptyDraftDoc("deska"), docs?: CadDoc[]) => {
  const r = await applyDraftText(doc, text, docs ? { docs: () => docs } : {});
  const d = (r.newDoc ?? r.doc) as CadDoc;
  return { r, d, m: d.draft!, log: r.log.join("\n"), data: r.results.at(-1)?.data as unknown };
};
const ok = async (text: string, doc?: CadDoc, docs?: CadDoc[]) => {
  const x = await run(text, doc, docs);
  expect(x.log).not.toContain("✗");
  return x;
};
const back = async (m: DraftModel, format: "dxf" | "dwg"): Promise<CadDoc> => {
  const f = await draftExport(m, format, { name: "t" });
  return { ...emptyDraftDoc("t"), draft: (await draftImport(f.name, f.data)).model };
};

describe("hmotnost plechu", () => {
  it("plocha bez děr × tloušťka × hustota, víc kusů se sečte", async () => {
    const x = await ok("obdélník 0,0 100,100; kružnice 50,50 10; obdélník 200,0 300,100; hmotnost 10 ocel 20,20 250,50");
    const plate = (100 * 100 - Math.PI * 100) * 10 * 7.85e-6;
    expect((x.data as { mass: { kg: number } }).mass.kg).toBeCloseTo(plate + 0.785, 6);
    expect(x.log).toContain("760 g");
    expect(x.log).toContain("1,55 kg");
  });
  it("označení materiálu určí druh, palcový výkres se přepočte", async () => {
    expect(materialOf("1.4301")).toMatchObject({ id: "nerez", density: 7.95 });
    expect(materialOf("EN AW-6082")).toMatchObject({ density: 2.7 });
    expect(materialOf("ještěr")).toBeNull();
    const x = await ok("obdélník 0,0 1,1; hmotnost 10 hliník 0.5,0.5", emptyDraftDoc("in", { units: "in" }));
    expect((x.data as { mass: { kg: number } }).mass.kg).toBeCloseTo(25.4 * 25.4 * 10 * 2.7e-6, 9);
  });
  it("mimo obrys vysvětlí, co chybí", async () => {
    expect((await run("obdélník 0,0 100,100; hmotnost 10 ocel 500,500")).log).toMatch(/✗|uzavřeného obrysu/);
  });
});

describe("dvojitá čára", () => {
  it("rohy na pokos, konce uzavřené, s osou, uzavřená smyčka", async () => {
    expect(offsetPath([[0, 0], [100, 0], [100, 60]], 10, false)).toEqual([[0, 10], [90, 10], [90, 60]]);
    const x = await ok("dvojitá-čára 20 s-osou 0,0 100,0 100,60");
    const p = x.m.entities.filter((e) => e.type === "polyline");
    expect(p).toHaveLength(2);
    expect(p[0]).toMatchObject({ closed: true });
    expect((p[0] as { pts: unknown[] }).pts).toHaveLength(6);
    expect(p[1].layer).toBe("OSY");
    const y = await ok("dvojitá-čára 10 0,0 100,0 100,60 0,60 uzavřít");
    const b = y.m.entities.map((e) => entityBox(e, { model: y.m })!);
    expect(b.map((q) => q.x1 - q.x0).sort((s, t) => s - t)).toEqual([90, 110]);
  });
});

describe("uložené pohledy a stavy vrstev", () => {
  it("uložit, ukázat, přepsat, smazat; pohled přežije DXF i DWG", async () => {
    const x = await ok('obdélník 0,0 120,80; pohledy uložit "Detail A" 0,0 40,30; pohledy uložit Celek; pohledy "detail a"');
    expect(x.m.views).toEqual([{ name: "Detail A", box: { x0: 0, y0: 0, x1: 40, y1: 30 }, space: "model" }, { name: "Celek", box: { x0: 0, y0: 0, x1: 120, y1: 80 }, space: "model" }]);
    for (const f of ["dxf", "dwg"] as const) expect((await back(x.m, f)).draft!.views?.find((v) => v.name === "Detail A")?.box, f).toEqual({ x0: 0, y0: 0, x1: 40, y1: 30 });
    const y = await ok('pohledy smazat Celek', x.d);
    expect(y.m.views).toHaveLength(1);
    expect((await run("pohledy nic", x.d)).log).toContain("Detail A");
  });
  it("stav vrstev vrátí viditelnost, barvu i aktuální vrstvu, nové vrstvy nechá", async () => {
    const x = await ok("hladina nová KOTY barva 3; hladina nová OBRYS; hladina aktuální OBRYS; stavy-vrstev uložit Výroba; hladina aktuální 0; hladina KOTY vyp barva 1; hladina nová NOVA; stavy-vrstev výroba");
    expect(x.m.layers.find((l) => l.name === "KOTY")).toMatchObject({ on: true, color: 3 });
    expect(x.m.vars.clayer).toBe("OBRYS");
    expect(x.log).toContain("NOVA");
    expect((await ok("stavy-vrstev smazat Výroba", x.d)).m.layerStates).toBeUndefined();
  });
});

describe("připojené výkresy", () => {
  const host = async () => {
    const x = await ok("obdélník 0,0 200,100; kružnice 5,5 2; blok motor 5,5 e2; vložit motor 50,50");
    const m = x.m;
    return { ...x.d, draft: { ...m, blocks: m.blocks!.map((b) => (b.name === "motor" ? { ...b, base: [0, 0] as [number, number], entities: [], xref: { path: "C:\\projekt\\Motor.dwg" } } : b)) } } as CadDoc;
  };
  it("zpráva po otevření, doplnění podle názvu, hladiny zvlášť, uložení i zpět", async () => {
    const h = await host();
    const src = await ok("hladina nová TELO barva 5; hladina aktuální TELO; obdélník 0,0 30,20");
    // nedoplněný odkaz zůstane odkazem i po uložení
    for (const f of ["dxf", "dwg"] as const) {
      const file = await draftExport(h.draft!, f, { name: "t" });
      const r = await draftImport(file.name, file.data);
      expect(missingXrefs(r.model), f).toEqual(["motor"]);
      expect(r.note).toContain("motor");
    }
    const dxf = await draftExport(src.m, "dxf", { name: "motor" });
    stashFile("motor.dxf", dxf.data);
    const y = await ok('připojené-výkresy "motor.dxf"', h);
    expect(missingXrefs(y.m)).toEqual([]);
    const b = y.m.blocks!.find((q) => q.name === "motor")!;
    expect(b.entities).toHaveLength(1);
    expect(b.entities[0].layer).toBe("motor$0$TELO");
    const ins = y.m.entities.find((e) => e.type === "insert")!;
    const bx = entityBox(ins, { model: y.m })!;
    expect([bx.x1 - bx.x0, bx.y1 - bx.y0]).toEqual([30, 20]);
    expect(new Set(y.m.entities.map((e) => e.id)).size).toBe(y.m.entities.length);
    const z = await back(y.m, "dwg");
    expect(z.draft!.blocks!.find((q) => q.name === "motor")!.entities).toHaveLength(1);
  });
  it("otevřený výkres stejného názvu stačí; cizí soubor odmítne", async () => {
    const h = await host();
    const src = await ok("kružnice 0,0 7");
    const y = await ok("připojené-výkresy motor", h, [{ ...src.d, name: "Motor" }]);
    expect(y.log).toContain("doplněn");
    expect((await run("připojené-výkresy", emptyDraftDoc("x"))).log).toContain("✗");
    expect((await run('připojené-výkresy "motor.dwg"', h, [])).log).toContain("přiložte");
  });
});

describe("PDF jako čáry", () => {
  it("vlastní PDF se vrátí jako čáry v mm s vrstvami podle druhu", async () => {
    const x = await ok('hladina nová OSY typčáry CENTER; obdélník 0,0 100,60; kružnice 30,30 10; úsečka 10,30 50,30; vlastnosti e3 hladina OSY; text 20,50 5 0 "P-001"; tisk model pdf A4 na-šířku měřítko 1:1 mono název deska');
    const f = (x.data as unknown as { file: { base64: string } }).file;
    setDraftHost({ pdfjs: nodePdfJs, file: async (n) => (n === "deska.pdf" ? Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0)) : null) });
    const y = await ok('pdf-jako-čáry "deska.pdf"', x.d);
    setDraftHost({});
    expect(y.r.newDoc?.name).toBe("deska");
    const box = y.m.entities.filter((e) => e.type !== "text").map((e) => entityBox(e, { model: y.m })!);
    const w = Math.max(...box.map((b) => b.x1)) - Math.min(...box.map((b) => b.x0));
    expect(w).toBeCloseTo(100, 1);
    expect(y.m.entities.some((e) => e.type === "circle" && Math.abs(e.r - 10) < 0.05)).toBe(true);
    expect(y.m.entities.find((e) => e.type === "text")).toMatchObject({ layer: "TEXTY", s: "P-001" });
  });
});

describe("tabulka tisku CTB", () => {
  const bytes = new Uint8Array(readFileSync(join(__dirname, "__data__/dilna.ctb")));
  it("přečte pera: tloušťka, barva, zesvětlení, šedá", async () => {
    const t = await readCtb("dilna.ctb", bytes);
    expect(t.pens[1]).toEqual({ c: [0, 0, 0], lw: 0.25 });
    expect(t.pens[7]).toEqual({ c: [0, 0, 0], lw: 0.5 });
    expect(t.pens[3]).toEqual({ lw: 0.7 });
    expect(t.pens[8]).toMatchObject({ screen: 50 });
    expect(t.pens[5]).toEqual({ gray: true });
    expect(t.pens[2]).toBeUndefined();
    await expect(readCtb("x.ctb", new Uint8Array(100))).rejects.toThrow("není tabulka");
  });
  it("tisk podle tabulky: tloušťka a barva podle barvy prvku", async () => {
    stashFile("dilna.ctb", bytes);
    const x = await ok('tabulka-tisku "dilna.ctb"; úsečka 0,0 10,0; vlastnosti e1 barva 3; úsečka 0,5 10,5; vlastnosti e2 barva 8; úsečka 0,9 10,9');
    const st = plotPages(x.m, { target: { kind: "model" }, format: "pdf", style: "ctb" })[0].items.filter((i) => i.k === "stroke") as { lw: number; color: number[] }[];
    expect(st.map((s) => s.lw)).toEqual([0.7, 0.25, 0.5]);
    expect(st[1].color).toEqual([128, 128, 128]);
    expect((await ok("tisk model pdf ctb", x.d)).log).toContain("pdf");
    const y = await ok("tabulka-tisku zrušit", x.d);
    expect((await run("tisk model pdf ctb", y.d)).log).toContain("✗");
  });
});

describe("přerušení kóty", () => {
  const lines = (m: DraftModel, id: string) => dimGeom(m.entities.find((e) => e.id === id) as unknown as DDimension, { model: m }).parts.filter((p) => p.type === "line").length;
  it("mezera v místě křížení, drží po posunutí, zrušení, DXF i DWG", async () => {
    // svislá vynášecí čára e2 protíná kótovací čáru e1
    const x = await ok("kóta-lineární 0,0 100,0 50,-20; kóta-lineární 50,0 80,0 65,-40");
    const n0 = lines(x.m, "e1");
    const y = await ok("přerušit-kótu e1", x.d);
    expect(lines(y.m, "e1")).toBe(n0 + 2);
    const moved = await ok("posun e1 0,0 0,-5", y.d);
    const d = moved.m.entities.find((e) => e.id === "e1") as unknown as DDimension;
    expect(d.brk!.pts.map((p) => +p[1].toFixed(6))).toEqual([-25, -25]);
    const far = await ok("posun e2 0,0 500,0", y.d);
    expect(lines(far.m, "e1")).toBe(n0);
    for (const f of ["dxf", "dwg"] as const) {
      const b = await back(y.m, f);
      expect(b.draft!.entities.filter((e) => e.type === "dimension" && e.brk?.pts.length === 2), f).toHaveLength(1);
    }
    expect(lines((await ok("přerušit-kótu e1 zrušit-přerušení", y.d)).m, "e1")).toBe(n0);
    expect((await run("přerušit-kótu e1", (await ok("kóta-lineární 0,0 100,0 50,-20")).d)).log).toContain("nekříží");
  });
  it("prvek výkresu na přání", async () => {
    const x = await ok("kóta-lineární 0,0 100,0 50,-20; úsečka 30,-50 30,0; přerušit-kótu e1 prvek e2");
    expect((x.m.entities[0] as unknown as DDimension).brk!.pts).toEqual([[30, -20]]);
  });
});
