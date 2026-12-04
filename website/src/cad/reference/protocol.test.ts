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
    // 3) protokol: Ø20 × model Ø18 = NESHODA; tolerance, drsnosti, texty, úprava = CHYBÍ; nečitelná = NEČITELNÉ
    const p1 = await run("předloha protokol", doc, env);
    doc = p1.doc!;
    expect(p1.warn).toMatch(/NESHODA 1, CHYBÍ 8/);
    expect(p1.log[0]).toMatch(/^✗ protokol 1 : 1 předloha „deska\.dxf“ × kontrolní výkres „Kontrolní výkres“: 21 položek – SHODA 11, NESHODA 1, CHYBÍ 8, NEČITELNÉ 1 → pracovní – neověřeno/);
    const row = (v: string) => doc.refList!.protocol!.rows.find((x) => x.id === it(v).id)!;
    expect(row("Ø20")).toMatchObject({ status: "mismatch", actual: "Ø18" });
    expect(row("4× Ø8")).toMatchObject({ status: "match", actual: "4× Ø8" });
    expect(row("H7")).toMatchObject({ status: "missing" });
    expect(row("KALIT 45 HRC")).toMatchObject({ status: "missing" });
    expect(row("RD-001")).toMatchObject({ status: "match" });
    expect(row("1 | 1 | DESKA | S235JR | 20*80*125")).toMatchObject({ status: "match" });
    expect(row("Hmotnost 1,43 kg")).toMatchObject({ status: "match", actual: "1,426 kg" });
    expect(row("?")).toMatchObject({ status: "illegible" });
    expect(p1.log.some((l) => /^✗ P\d+ kóta Ø20 – NESHODA: výkres Ø18 \(a\d+\) – předloha 20, model 18/.test(l))).toBe(true);
    expect(p1.log.at(-1)).toMatch(/nečitelné v předloze: 1 \(P21\)/);
    // brána: list agenta se neexportuje, kontrolní výkres ano, list člověka ano (⚠ jen v hlášení)
    expect(() => refGate(doc, doc.drawings![0], "List 1", true)).toThrow(/export odmítnut.*NESHODA 1, CHYBÍ 8/);
    expect(() => refGate(doc, cs, "Kontrolní výkres", true)).not.toThrow();
    expect(() => refGate(doc, doc.drawings![0], "List 1", false)).not.toThrow();
    // CSV a PDF protokolu (vodoznak „pracovní – neověřeno“)
    await run("předloha protokol csv", doc, env);
    await run("reference protocol pdf", doc, env);
    const csv = new TextDecoder("utf-8", { ignoreBOM: true }).decode(downloads.find((d) => d.name.endsWith(".csv"))!.bytes);
    expect(csv).toMatch(/^\ufeffID;Druh;Předloha;Čitelnost;Výkres;Stav;Kóta;Poznámka;Pohled;Místo\r\n/);
    expect(csv).toMatch(/;Ø20;jisté;Ø18;NESHODA;a\d+;/);
    expect(csv).toMatch(/Stav;pracovní – neověřeno;SHODA 11;NESHODA 1;CHYBÍ 8;NEČITELNÉ 1/);
    const pdf = downloads.find((d) => d.name.endsWith(".pdf"))!.bytes;
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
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
});
