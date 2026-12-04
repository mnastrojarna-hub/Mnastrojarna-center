/**
 * Protokol 1 : 1 (vlna 24, R12 / R13, balík K2): neutrální zkušební předloha DXF (~20 položek: kóty, tolerance, drsnost,
 * texty, úprava, odkaz, hmotnost, razítko, kusovník) → soupis → model → kontrolní výkres → protokol se stavy SHODA /
 * NESHODA / CHYBÍ / NEČITELNÉ, třídy C10, CSV / PDF s vodoznakem a brána exportu agenta.
 */
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import "../draft/index";
import { setLang } from "../i18n";
import { setHostAssets } from "../host-assets";
import { makeDrawing, type DrawingOptions } from "../drawing";
import { draftToDxfFile } from "../draft/io/files";
import type { CadDoc, DrawingAnnotation } from "../types";
import { parseReferenceLine } from "./parse";
import { newSheetOptions } from "../drawing-agent";
import { runReferenceCmd, type RefEnv } from "./run";
import { refGate, refState } from "./gate";
import { protocolReference } from "./__fixtures__/protocol-ref";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
  const FONTS = path.resolve(__dirname, "../../../public/fonts");
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
}, 60_000);

/** deska 120 × 80 × 20, díry Ø8 v (±45, ±25), středová díra Ø`dc` */
const plate = (dc = 20) => {
  let s = r.makeBox([-60, -40, 0], [60, 40, 20]) as r.Shape3D;
  s = s.cut(r.makeCylinder(dc / 2, 40, [0, 0, -10], [0, 0, 1]));
  for (const [x, y] of [[-45, -25], [45, -25], [-45, 25], [45, 25]]) s = s.cut(r.makeCylinder(4, 40, [x, y, -10], [0, 0, 1]));
  return s;
};

const run = async (line: string, doc: CadDoc, env: RefEnv) => {
  const cmd = parseReferenceLine(line);
  if (!cmd) throw new Error(`není příkaz předlohy: ${line}`);
  return runReferenceCmd(cmd, doc, env);
};

describe("protokol 1 : 1 podle předlohy (R12)", () => {
  it("soupis → kontrolní výkres → protokol: NESHODA, CHYBÍ, NEČITELNÉ; po opravě SHODA a brána exportu", async () => {
    setLang("cs");
    let dc = 18; // záměrná chyba modelu: středová díra Ø18 místo Ø20 H7
    const files = new Map([["deska.dxf", draftToDxfFile(protocolReference()).data]]);
    const downloads: { name: string; bytes: Uint8Array }[] = [];
    const env: RefEnv = {
      drawing: async (_doc, meta, opts) => makeDrawing(plate(dc), meta as never, opts as Partial<DrawingOptions>) as never,
      file: (n) => (files.has(n) ? { name: n, bytes: files.get(n)! } : null),
      attached: () => [...files.keys()].join(", "),
      download: async (name, bytes) => void downloads.push({ name, bytes }),
      load: { worker: false },
      extras: async () => ({ massKg: 1.426 }),
      by: "agent",
    };
    let doc: CadDoc = { app: "mnastrojarna-cad", version: 2, name: "Deska 120x80", material: "ocel", materialName: "S235JR", props: { number: "RD-001" }, features: [{ id: "b", name: "Kvádr", type: "box", size: [120, 80, 20] } as never] };
    doc = (await run('předloha "deska.dxf"', doc, env)).doc!;
    // výrobní list agenta (export „hotovo“ se bez protokolu nesmí podařit)
    doc = { ...doc, drawings: [{ id: "s1", name: "List 1", options: { views: { front: true, top: true, left: false, right: false, back: false, bottom: false, iso: false }, dimensions: "none" }, meta: { name: "Deska 120x80" }, annotations: [], by: "agent" }] };
    expect(refState(doc)).toMatchObject({ need: true, ok: false });
    expect(() => refGate(doc, doc.drawings![0], "List 1", true)).toThrow(/nemá soupis/);
    // 1) soupis z DXF: 20 položek všech druhů
    const inv = await run("předloha soupis", doc, env);
    doc = inv.doc!;
    expect(inv.log[0]).toMatch(/^✓ soupis předlohy „deska\.dxf“: 20 položek \(kóta 7, tolerance 2, drsnost 2, text 2, odkaz 1, úprava 1, razítko 3, kusovník 1, hmotnost 1\)/);
    const it = (v: string) => doc.refList!.items.find((x) => x.value === v)!;
    expect(it("Ø20")).toMatchObject({ kind: "dim", shape: "dia", num: 20, view: "1.1", read: "sure", src: "auto" });
    expect(it("H7")).toMatchObject({ kind: "tol", tol: { kind: "fit", code: "H7" }, of: it("Ø20").id });
    expect(it("4× Ø8")).toMatchObject({ qty: 4 });
    expect(it("KALIT 45 HRC").kind).toBe("treat");
    expect(it("Viz detail B").kind).toBe("ref");
    expect(it("Hmotnost 1,43 kg")).toMatchObject({ kind: "mass", num: 1.43 });
    expect(it("RD-001")).toMatchObject({ kind: "title", key: "number" });
    expect(it("1 | 1 | DESKA | S235JR | 20*80*125")).toMatchObject({ kind: "bom", bom: { pos: "1", qty: 1, name: "DESKA", material: "S235JR" } });
    // ruční položka (nečitelná kóta z fotografie téže předlohy)
    const man = await run('předloha položka kóta "?" pohled 1.2 nečitelné', doc, env);
    doc = man.doc!;
    expect(doc.refList!.items).toHaveLength(21);
    // 2) kontrolní výkres: tytéž kóty na týchž místech modelu, hodnota z geometrie, počet kusů z modelu
    const ctl = await run("předloha kontrolní výkres", doc, env);
    doc = ctl.doc!;
    expect(ctl.log[0]).toMatch(/^✓ kontrolní výkres „Kontrolní výkres“: 7 z 8 kót soupisu na místech předlohy.*pohledy přední, horní/);
    const cs = doc.drawings!.find((s) => s.id === doc.refList!.sheet)!;
    expect(cs).toMatchObject({ name: "Kontrolní výkres", drawing: "Kontrolní výkres", by: "agent" });
    expect(cs.annotations).toHaveLength(7);
    const annOf = (v: string) => cs.annotations.find((a) => a.id === it(v).bind)!;
    expect(annOf("4× Ø8")).toMatchObject({ type: "dim", kind: "diameter", prefix: "4× " });
    // kóta přichycená k hraně / vrcholům pohledu (asociativní – po změně modelu se dohledá v geometrii)
    expect(annOf("120")).toMatchObject({ type: "dim", view: "top", kind: "horizontal" });
    const a120 = annOf("120") as { edge?: boolean; geo?: boolean };
    expect(!!(a120.edge || a120.geo)).toBe(true);
    // 3) protokol: Ø20 × model Ø18 = NESHODA; tolerance, drsnost Ra 1,6, texty, úprava = CHYBÍ; nečitelná = NEČITELNÉ
    // (obecná drsnost Ra 3,2 je už ve výchozí hlavičce kontrolního výkresu – stopa t, R9 → SHODA)
    const p1 = await run("předloha protokol", doc, env);
    doc = p1.doc!;
    expect(p1.warn).toMatch(/NESHODA 1, CHYBÍ 7/);
    expect(p1.log[0]).toMatch(/^⚠ protokol 1 : 1 předloha „deska\.dxf“ × kontrolní výkres „Kontrolní výkres“: 21 položek – SHODA 12, NESHODA 1, CHYBÍ 7, NEČITELNÉ 1 → pracovní – neověřeno/);
    const row = (v: string) => doc.refList!.protocol!.rows.find((x) => x.id === it(v).id)!;
    expect(row("Ø20")).toMatchObject({ status: "mismatch", actual: "Ø18" });
    expect(row("4× Ø8")).toMatchObject({ status: "match", actual: "4× Ø8" });
    expect(row("H7")).toMatchObject({ status: "missing" });
    expect(row("KALIT 45 HRC")).toMatchObject({ status: "missing" });
    expect(row("RD-001")).toMatchObject({ status: "match" });
    expect(row("1 | 1 | DESKA | S235JR | 20*80*125")).toMatchObject({ status: "match" });
    expect(row("Hmotnost 1,43 kg")).toMatchObject({ status: "match", actual: "1,426 kg" });
    expect(row("?")).toMatchObject({ status: "illegible" });
    expect(p1.log.some((l) => /^  ≠ P\d+ kóta Ø20 – NESHODA: výkres Ø18 \(a\d+\) – předloha 20, model 18/.test(l))).toBe(true);
    expect(p1.log.at(-1)).toMatch(/nečitelné v předloze: 1 \(P21\)/);
    // brána: list agenta se neexportuje, kontrolní výkres ano, list člověka ano (⚠ jen v hlášení)
    expect(() => refGate(doc, doc.drawings![0], "List 1", true)).toThrow(/export odmítnut.*NESHODA 1, CHYBÍ 7/);
    expect(() => refGate(doc, cs, "Kontrolní výkres", true)).not.toThrow();
    expect(() => refGate(doc, doc.drawings![0], "List 1", false)).not.toThrow();
    // CSV a PDF protokolu (vodoznak „pracovní – neověřeno“)
    await run("předloha protokol csv", doc, env);
    await run("reference protocol pdf", doc, env);
    const csv = new TextDecoder("utf-8", { ignoreBOM: true }).decode(downloads.find((d) => d.name.endsWith(".csv"))!.bytes);
    expect(csv).toMatch(/^\ufeffID;Druh;Předloha;Čitelnost;Výkres;Stav;Kóta;Poznámka;Pohled;Místo\r\n/);
    expect(csv).toMatch(/;Ø20;jisté;Ø18;NESHODA;a\d+;/);
    expect(csv).toMatch(/Stav;pracovní – neověřeno;SHODA 12;NESHODA 1;CHYBÍ 7;NEČITELNÉ 1/);
    const pdf = downloads.find((d) => d.name.endsWith(".pdf"))!.bytes;
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
    // tabulka + kontrolní výkres jako příloha (2 stránky)
    expect(new TextDecoder("latin1").decode(pdf).match(/\/Type \/Page\b/g)?.length).toBe(2);
    // kontrolní výkres je příloha protokolu, ne výrobní list dokumentu (výstup výkresu CLI / HTTP ho nepřibalí)
    const { documentSheetJobs } = await import("../engine/files");
    expect(documentSheetJobs(doc).map((j) => doc.drawings![j.index].id)).toEqual(doc.drawings!.filter((x) => x.id !== cs.id).map((x) => x.id));
    // 4) oprava: model Ø20, tolerance jako strukturovaný údaj kóty, drsnosti, poznámky a úprava na listu
    dc = 20;
    doc = { ...doc, features: [...doc.features] };
    const fix = (a: DrawingAnnotation): DrawingAnnotation =>
      a.id === it("80").bind ? ({ ...a, tolerance: { kind: "sym", v: 0.1 } } as DrawingAnnotation) : a.id === it("Ø20").bind ? ({ ...a, tolerance: { kind: "fit", code: "H7" } } as DrawingAnnotation) : a;
    const notes: DrawingAnnotation[] = [
      { id: "n1", view: "top", type: "roughness", at: [0, 30], ra: "Ra 1,6" },
      { id: "n2", view: "top", type: "note", at: [0, -50], text: "Odjehlit · Viz detail B" },
    ];
    doc = { ...doc, drawings: doc.drawings!.map((s) => (s.id === cs.id ? { ...s, annotations: [...s.annotations.map(fix), ...notes], meta: { ...s.meta, roughness: "Ra 3,2", heatTreatment: "KALIT 45 HRC", note: "Nekótované hrany sražení 0,5x45°" } } : s)) };
    // protokol je po změně kontrolního výkresu zastaralý
    expect(refState(doc).why).toMatch(/zastaralý \(kontrolní výkres se od protokolu změnil\)/);
    const p2 = await run("předloha protokol", doc, env);
    doc = p2.doc!;
    expect(p2.warn).toBeUndefined();
    expect(p2.log[0]).toMatch(/^✓ protokol .*21 položek – SHODA 20, NESHODA 0, CHYBÍ 0, NEČITELNÉ 1 → ověřeno/);
    expect(refState(doc)).toMatchObject({ need: true, ok: true });
    expect(() => refGate(doc, doc.drawings![0], "List 1", true)).not.toThrow();
    // změna modelu → protokol zastaralý → export agenta znovu odmítnut
    doc = { ...doc, features: [...doc.features, { id: "c", name: "Díra", type: "hole" } as never] };
    expect(() => refGate(doc, doc.drawings![0], "List 1", true)).toThrow(/zastaralý \(model se od protokolu změnil\)/);
  }, 120_000);

  it("C10: parametr sedí – kóta chybí, nemodelováno, přepsaný text kóty (R13), ruční položka bez kóty", async () => {
    setLang("cs");
    // model bez díry (45, 25): kóta 4× Ø8 na ní nemá v modelu kružnici
    const noHole = () => {
      let s = r.makeBox([-60, -40, 0], [60, 40, 20]) as r.Shape3D;
      s = s.cut(r.makeCylinder(10, 40, [0, 0, -10], [0, 0, 1]));
      for (const [x, y] of [[-45, -25], [45, -25], [-45, 25]]) s = s.cut(r.makeCylinder(4, 40, [x, y, -10], [0, 0, 1]));
      return s;
    };
    const files = new Map([["deska.dxf", draftToDxfFile(protocolReference()).data]]);
    const env: RefEnv = { drawing: async (_d, meta, opts) => makeDrawing(noHole(), meta as never, opts as Partial<DrawingOptions>) as never, file: (n) => (files.has(n) ? { name: n, bytes: files.get(n)! } : null), load: { worker: false } };
    let doc: CadDoc = { app: "mnastrojarna-cad", version: 2, name: "Deska 120x80", material: "ocel", features: [{ id: "b", name: "Kvádr", type: "box", size: [120, 80, 20] } as never] };
    doc = (await run('reference "deska.dxf"', doc, env)).doc!;
    doc = (await run("reference control drawing", doc, env)).doc!; // soupis se založí sám
    const items = doc.refList!.items;
    const it = (v: string) => items.find((x) => x.value === v)!;
    expect(it("4× Ø8")).toMatchObject({ nomodel: true });
    const cs = doc.drawings!.find((x) => x.id === doc.refList!.sheet)!;
    // smazaná kóta 90 (parametr modelu sedí) a ručně přepsaný text kóty 50
    const anns = cs.annotations.filter((a) => a.id !== it("90").bind).map((a) => (a.id === it("50").bind ? ({ ...a, text: "50" } as DrawingAnnotation) : a));
    doc = { ...doc, drawings: doc.drawings!.map((x) => (x.id === cs.id ? { ...x, annotations: anns } : x)) };
    // ruční položka bez přiřazené kóty
    doc = (await run('vorlage eintrag maß "30" ansicht 1.1', doc, env)).doc!;
    const p = await run("vorlage protokoll alle", doc, env);
    const rows = (p.data as { rows: { id: string; status: string; cls?: string; note?: string }[] }).rows;
    const row = (v: string) => rows.find((x) => x.id === (items.find((y) => y.value === v) ?? p.doc!.refList!.items.find((y) => y.value === v))!.id)!;
    expect(row("90")).toMatchObject({ status: "missing", cls: "param" });
    expect(row("4× Ø8")).toMatchObject({ status: "missing", cls: "unmodeled" });
    expect(row("50")).toMatchObject({ status: "mismatch" });
    expect(row("50").note).toMatch(/přepsaný text kóty – hodnota nepochází z modelu \(R13\)/);
    expect(row("30")).toMatchObject({ status: "missing", cls: "unbound" });
    expect(p.log.at(-1)).toMatch(/parametr sedí, kóta chybí: 1 \(P3\).*nemodelováno: 1 \(P6\).*bez přiřazené kóty: 1 \(P21\)/);
    // „vše“ vypíše i položky SHODA
    expect(p.log.some((l) => /^  = P1 kóta 120 – SHODA: výkres 120/.test(l))).toBe(true);
  }, 120_000);

  it("fotografie: ruční soupis (místo = podíl obrázku), kontrolní výkres bez předlohy, přiřazení kóty, stav a odebrání", async () => {
    setLang("cs");
    const env: RefEnv = { drawing: async (_d, meta, opts) => makeDrawing(plate(20), meta as never, opts as Partial<DrawingOptions>) as never, extras: async () => ({ massKg: 1.426 }) };
    let doc: CadDoc = { app: "mnastrojarna-cad", version: 2, name: "Deska", material: "ocel", features: [{ id: "b", name: "Kvádr", type: "box", size: [120, 80, 20] } as never] };
    doc = (await run('předloha položka kóta "120" pohled horní místo 0,4 0,2', doc, env)).doc!;
    doc = (await run('předloha položka kóta "Ø20" tolerance H7 pohled horní', doc, env)).doc!;
    doc = (await run('předloha položka razítko název "Deska"', doc, env)).doc!;
    doc = (await run('předloha položka hmotnost "1,4"', doc, env)).doc!;
    doc = (await run('předloha položka kusovník 1 "Deska" 1', doc, env)).doc!;
    expect(doc.refList).toMatchObject({ source: "fotografie", seq: 6 });
    expect(doc.refList!.items.map((x) => `${x.id} ${x.kind} ${x.value}`)).toEqual(["P1 dim 120", "P2 dim Ø20", "P3 tol H7", "P4 title Deska", "P5 mass 1,4 kg", "P6 bom 1 | 1 | Deska"]);
    expect(doc.refList!.items[0]).toMatchObject({ at: [0.4, 0.2], atRel: true, view: "horní", src: "manual" });
    expect(() => parseReferenceLine('předloha položka kóta "abc"')).not.toThrow();
    await expect(run('předloha položka kóta "abc"', doc, env)).rejects.toThrow(/hodnota jako 40, Ø20/);
    // bez předlohy: kontrolní výkres s pohledy přední + horní, kóty přidá agent / člověk a přiřadí je
    const c = await run("předloha kontrolní výkres", doc, env);
    doc = c.doc!;
    expect(c.log[0]).toMatch(/0 z 2 kót soupisu/);
    const cs = doc.drawings!.find((x) => x.id === doc.refList!.sheet)!;
    const { makeManualDim } = await import("../drawing-marks");
    const res = makeDrawing(plate(20), { name: "D", material: "S" }, cs.options as Partial<DrawingOptions>);
    const a1 = makeManualDim(res, cs.options as Partial<DrawingOptions>, { kind: "horizontal", view: "top", p1: [-60, 40], p2: [60, 40] }).ann;
    const a2 = { ...makeManualDim(res, cs.options as Partial<DrawingOptions>, { kind: "diameter", view: "top", c: [0, 0], r: 10 }).ann, tolerance: { kind: "fit", code: "H7" } } as DrawingAnnotation;
    doc = { ...doc, drawings: doc.drawings!.map((x) => (x.id === cs.id ? { ...x, annotations: [a1, a2] } : x)) };
    await expect(run("předloha položka P4 kóta a1", doc, env)).rejects.toThrow(/jen položce druhu kóta/);
    await expect(run("předloha položka P1 kóta a7", doc, env)).rejects.toThrow(/kóta a7 na kontrolním výkresu/);
    doc = (await run("předloha položka P1 kóta a1", doc, env)).doc!;
    doc = (await run("předloha položka P2 kóta a2", doc, env)).doc!;
    const p = await run("předloha protokol", doc, env);
    expect(p.log[0]).toMatch(/^✓ protokol 1 : 1 předloha „fotografie“ .*6 položek – SHODA 6/);
    doc = p.doc!;
    expect(refState(doc)).toMatchObject({ need: true, ok: true });
    expect((await run("předloha stav", doc, env)).log.join("\n")).toMatch(/✓ protokol 1 : 1 .*ověřeno/);
    // změna položky (hodnota) → protokol zastaralý; smazání; čitelnost
    doc = (await run("předloha položka P5 hodnota 1,43", doc, env)).doc!;
    expect(refState(doc).why).toMatch(/soupis se od protokolu změnil/);
    doc = (await run("předloha položka P2 smazat", doc, env)).doc!;
    expect(doc.refList!.items.map((x) => x.id)).toEqual(["P1", "P4", "P5", "P6"]);
    doc = (await run("předloha položka P6 nečitelné", doc, env)).doc!;
    expect(doc.refList!.items.find((x) => x.id === "P6")).toMatchObject({ read: "illegible" });
    const rm = await run("předloha odebrat", doc, env);
    expect(rm.log[0]).toMatch(/soupis předlohy „fotografie“ a protokol odebrány/);
    expect(refState(rm.doc!)).toMatchObject({ need: false });
  }, 120_000);

  it("fotografie předlohy: předloha \"foto.png\" uloží obrázek u soupisu (rozměr z hlavičky), položky pak s místem v obrázku", async () => {
    setLang("cs");
    const { imageMime, imageSize } = await import("./inventory");
    // PNG: podpis + IHDR 640 × 480
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 2, 0x80, 0, 0, 1, 0xe0, 8, 2, 0, 0, 0]);
    // JPEG: SOI, APP0 (délka 4), SOF0 300 × 200
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 200, 1, 44, 3, 1, 1, 1]);
    expect(imageMime(png)).toBe("image/png");
    expect(imageSize(png, "image/png")).toEqual({ w: 640, h: 480 });
    expect(imageSize(jpg, imageMime(jpg)!)).toEqual({ w: 300, h: 200 });
    expect(imageMime(new TextEncoder().encode("0\nSECTION"))).toBeNull();
    const env: RefEnv = { drawing: async () => ({ views: [] }), file: (n) => (n === "foto.png" ? { name: n, bytes: png } : null) };
    let doc: CadDoc = { app: "mnastrojarna-cad", version: 2, name: "Deska", material: "ocel", features: [] };
    const r = await run('předloha "foto.png"', doc, env);
    doc = r.doc!;
    expect(r.log[0]).toMatch(/^✓ fotografie předlohy „foto\.png“ \(640 × 480 px\) u soupisu \(0 položek\)/);
    expect(doc.refList).toMatchObject({ source: "foto.png", items: [], image: { name: "foto.png", w: 640, h: 480 } });
    expect(doc.refList!.image!.src.startsWith("data:image/png;base64,")).toBe(true);
    expect(doc.reference).toBeUndefined();
    expect(refState(doc)).toMatchObject({ need: true, ok: false });
    expect(refState(doc).why).toMatch(/soupis předlohy „foto\.png“ nemá soupis/);
    doc = (await run('předloha položka kóta "40" místo 0,5 0,25', doc, env)).doc!;
    expect(doc.refList!.items[0]).toMatchObject({ id: "P1", at: [0.5, 0.25], atRel: true });
    expect(doc.refList!.source).toBe("foto.png");
    // data URL přímo v příkazu (panel v aplikaci posílá obrázek takto)
    const b64 = btoa(String.fromCharCode(...jpg));
    const r2 = await run(`předloha "sken.jpg" data:image/jpeg;base64,${b64}`, doc, env);
    expect(r2.doc!.refList).toMatchObject({ source: "foto.png", image: { name: "sken.jpg", w: 300, h: 200 } });
    expect(r2.doc!.refList!.items).toHaveLength(1);
  });

  it("podklad skici je předloha: bez soupisu ℹ u agenta (✗ až export), ⚠ u člověka; export listu agenta přes renderSheet odmítnut", async () => {
    setLang("cs");
    const doc: CadDoc = {
      app: "mnastrojarna-cad",
      version: 2,
      name: "Deska",
      material: "ocel",
      features: [],
      underlays: { s1: { id: "s1", src: "data:image/png;base64,AA", w: 10, h: 10 } as never },
      drawings: [{ id: "L1", name: "List 1", options: { ...newSheetOptions(), views: { front: true, top: true, left: false, right: false, back: false, bottom: false, iso: false }, dimensions: "none" } as never, meta: {}, annotations: [], by: "agent" }],
    };
    const { refIssue } = await import("./gate");
    // kolo 4 (OPP2-17): rozpracovaný výkres podle předlohy je u agenta ℹ (--strict nezastaví správný postup R12), ✗ až export níže
    expect(refIssue(doc, doc.drawings![0], true)).toMatchObject({ level: "note", code: "drawing.ref-unverified" });
    expect(refIssue(doc, doc.drawings![0], false)).toMatchObject({ level: "warn" });
    expect(refIssue(doc, doc.drawings![0], false)!.text).toMatch(/podklad skici \(obrázek \/ PDF, 1×\) nemá soupis/);
    const { renderSheet } = await import("../drawing-export");
    const compute = async (_d: CadDoc, meta: unknown, o: unknown) => makeDrawing(plate(20), meta as never, o as Partial<DrawingOptions>) as never;
    await expect(renderSheet(doc, 0, compute, undefined, { agent: true })).rejects.toMatchObject({ code: "drawing.ref-unverified", level: "error" });
    // člověk (GUI) list exportuje – stav výkresu ho jen upozorní
    const human = { ...doc, drawings: [{ ...doc.drawings![0], by: "user" as const }] };
    await expect(renderSheet(human, 0, compute, undefined, { agent: true })).resolves.toBeTruthy();
  }, 120_000);

  it("rozbor příkazů soupisu, položky, kontrolního výkresu a protokolu (CS / EN / DE)", () => {
    expect(parseReferenceLine("předloha soupis")).toEqual({ kind: "inventory" });
    expect(parseReferenceLine("reference inventory sheet 2 show")).toEqual({ kind: "inventory", sheet: 2, list: true });
    expect(parseReferenceLine("vorlage verzeichnis blatt 3")).toEqual({ kind: "inventory", sheet: 3 });
    expect(parseReferenceLine('předloha položka kóta 4× Ø8 tolerance H7 pohled 1.1 pravděpodobné místo 12 30')).toEqual({ kind: "item", spec: { kind: "dim", value: "4× Ø8", tol: "H7", view: "1.1", read: "likely", at: [12, 30] } });
    expect(parseReferenceLine('reference item title number "RD-1"')).toEqual({ kind: "item", spec: { kind: "title", key: "number", value: "RD-1" } });
    expect(parseReferenceLine('předloha položka kusovník 2 "Šroub M8" 4 materiál 8.8')).toEqual({ kind: "item", spec: { kind: "bom", value: "2 Šroub M8 4", bom: { material: "8.8", pos: "2", name: "Šroub M8", qty: 4 } } });
    expect(parseReferenceLine('vorlage eintrag rauheit "Ra 0,8"')).toEqual({ kind: "item", spec: { kind: "rough", value: "Ra 0,8" } });
    expect(parseReferenceLine("předloha položka P3 kóta a5")).toEqual({ kind: "item", id: "P3", ann: "a5" });
    expect(parseReferenceLine("reference item p4 delete")).toEqual({ kind: "item", id: "P4", del: true });
    expect(parseReferenceLine("předloha položka P2 nečitelné místo 0,5 0,25")).toEqual({ kind: "item", id: "P2", read: "illegible", at: [0.5, 0.25] });
    expect(parseReferenceLine("předloha kontrolní výkres")).toEqual({ kind: "control" });
    expect(parseReferenceLine("reference control drawing sheet 2")).toEqual({ kind: "control", sheet: 2 });
    expect(parseReferenceLine("vorlage kontrollzeichnung")).toEqual({ kind: "control" });
    expect(parseReferenceLine("předloha protokol pdf")).toEqual({ kind: "protocol", format: "pdf" });
    expect(parseReferenceLine("reference protocol csv all")).toEqual({ kind: "protocol", format: "csv", all: true });
    expect(() => parseReferenceLine("předloha položka")).toThrow(/předloha položka kóta\|tolerance/);
    expect(() => parseReferenceLine("předloha položka P3")).toThrow(/co s ní/);
    expect(() => parseReferenceLine('předloha položka barva "modrá"')).toThrow(/druh „barva“ neznám/);
    expect(() => parseReferenceLine("předloha protokol xls")).toThrow(/neznámá volba „xls“/);
  });

  it("sestava: kusovník předlohy řádek po řádku proti kusovníku sestavy; díl sestavy s předlohou bez protokolu blokuje výstup sestavy", async () => {
    setLang("cs");
    const { buildProtocol } = await import("./protocol");
    const { manualItems } = await import("./inventory");
    let inv = manualItems(undefined, { kind: "bom", value: "1 Deska 1", bom: { pos: "1", name: "Deska", qty: 1, material: "S235JR" } }, "sestava.dxf").inv;
    inv = manualItems(inv, { kind: "bom", value: "2 Kolík 4", bom: { pos: "2", name: "Kolík", qty: 4 } }).inv;
    inv = manualItems(inv, { kind: "bom", value: "3 Šroub 2", bom: { pos: "3", name: "Šroub", qty: 2 } }).inv;
    const p = buildProtocol({ inv, title: {}, texts: [], kind: "assembly", bom: [{ pos: "1", name: "Deska", qty: 1, material: "S235JR" }, { pos: "2", name: "Kolík 6x20", qty: 2 }] });
    expect(p.rows.map((x) => `${x.id} ${x.status}`)).toEqual(["P1 match", "P2 mismatch", "P3 missing"]);
    expect(p.rows[1].note).toMatch(/počet 4 × 2/);
    expect(p.rows[2].note).toMatch(/pozice 3 v kusovníku chybí/);
    // díl v sestavě: jeho výkres (výkres dílu ze sestavy) jde přes renderSheet(…, { agent: true }) → brána R12 dílu
    const { documentSheetJobs } = await import("../engine/files");
    const part: CadDoc = { app: "mnastrojarna-cad", version: 2, name: "Deska", material: "ocel", features: [], refList: { source: "foto", items: [{ id: "P1", kind: "dim", value: "40", num: 40, read: "sure", src: "manual" }], seq: 1 }, drawings: [{ id: "s1", name: "List 1", options: newSheetOptions() as never, meta: {}, annotations: [], by: "agent" }] };
    const asm = { app: "mnastrojarna-cad", version: 2, name: "Sestava", kind: "assembly", material: "ocel", features: [], components: [{ id: "c1", name: "Deska", source: { kind: "part", doc: part }, transform: { position: [0, 0, 0], rotation: [0, 0, 0] } }] } as unknown as CadDoc;
    const jobs = documentSheetJobs(asm);
    expect(jobs.map((j) => j.doc.name)).toEqual(["Deska"]);
    const { renderSheet } = await import("../drawing-export");
    const compute = async (d: CadDoc, meta: never, o: Partial<DrawingOptions>) => makeDrawing(plate(20), meta, o);
    await expect(renderSheet(jobs[0].doc, jobs[0].index, compute as never, undefined, { agent: true })).rejects.toMatchObject({ code: "drawing.ref-unverified" });
  });

  it("PDF protokolu: tabulka po stránkách, vodoznak „pracovní – neověřeno“ jen u neúplného protokolu", async () => {
    setLang("cs");
    const { protocolPages } = await import("./protocol-pdf");
    const inv = { source: "x.dxf", seq: 60, items: Array.from({ length: 60 }, (_, i) => ({ id: `P${i + 1}`, kind: "text" as const, value: `T${i}`, read: "sure" as const, src: "auto" as const })) };
    const rows = inv.items.map((x, i) => ({ id: x.id, kind: x.kind, value: x.value, read: x.read, status: i === 3 ? ("missing" as const) : ("match" as const) }));
    const bad = { at: "t", rows, counts: { match: 59, mismatch: 0, missing: 1, illegible: 0 }, model: "", inv: "", sheet: "" };
    const pages = protocolPages(bad, inv, { title: "Deska", source: "x.dxf" });
    expect(pages.length).toBe(2);
    expect(pages.every((p) => p.texts.some((t) => t.s === "PRACOVNÍ – NEOVĚŘENO" && t.size > 10))).toBe(true);
    const good = protocolPages({ ...bad, rows: rows.map((r) => ({ ...r, status: "match" as const })), counts: { match: 60, mismatch: 0, missing: 0, illegible: 0 } }, inv, { title: "Deska", source: "x.dxf" });
    expect(good.some((p) => p.texts.some((t) => t.s === "PRACOVNÍ – NEOVĚŘENO"))).toBe(false);
    expect(good[0].texts.some((t) => t.s === "OVĚŘENO")).toBe(true);
    // příloha (kontrolní výkres): vodoznak jen u neověřeného protokolu
    const { attachPage } = await import("./protocol-pdf");
    const sheet = { sheet: { name: "A3", w: 420, h: 297 }, polys: [], texts: [] } as never;
    expect(attachPage(sheet, false).texts.some((t) => t.s === "PRACOVNÍ – NEOVĚŘENO")).toBe(true);
    expect(attachPage(sheet, true).texts).toHaveLength(0);
  });
});
