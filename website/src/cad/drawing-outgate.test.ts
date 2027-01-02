/**
 * Výstupní brána výkresu (vlna 24, kolo 3): R18a / R18b pravidla kót (závorka jen u pomocné kóty, uzavřený / rozporný
 * řetězec), R21 stav výstupu „pracovní“ s razítkem a seznamem otevřených bodů / „hotovo“, R19 kontrola existujícího souboru
 * (`výkres ověřit výstup "soubor"`) a R20 snímek sdíleného odkazu. Neutrální geometrie (deska z drawing-fixture.ts).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { parseAgentText } from "./agent";
import { parseOutLine } from "./agent-out";
import { activeSheet, applyDrawingCmd } from "./drawing-agent";
import { withAnnotations } from "./drawing";
import { dimRuleIssues, dimRulesGate, isAuxDim } from "./drawing-dimrules";
import { drawingFile, exportDrawing } from "./drawing-export";
import { fixtureCompute, plateDoc } from "./drawing-fixture";
import { patchAnn } from "./drawing-marks";
import { gateEntries, gateOutput, stampWorking, STAMP_UNIT, stateText, verifyFile } from "./drawing-outgate";
import { CodedError } from "./engine/codes";
import { setHostAssets } from "./host-assets";
import { shareChanges, shareSnap, shareStaleText } from "./share-stale";
import type { CadDoc, DrawingAnnotation, Vec2 } from "./types";

const fonts = join(__dirname, "../../public/fonts");
beforeAll(() => {
  setHostAssets({ font: async (n) => new Uint8Array(readFileSync(join(fonts, n))).buffer });
});
beforeEach(() => activeSheet.set(null, false));

const dim = (id: string, a: Vec2, b: Vec2, extra: Partial<DrawingAnnotation> = {}): DrawingAnnotation =>
  ({ id, view: "front", type: "dim", kind: "horizontal", a, b, offset: 8, ...extra }) as DrawingAnnotation;
const human = (d: CadDoc): CadDoc => ({ ...d, drawings: d.drawings?.map((x) => ({ ...x, by: "user" as const })) });
async function run(doc: CadDoc, text: string) {
  let d = doc;
  for (const line of text.split("\n")) {
    const op = parseAgentText(line).ops[0];
    if (op.k !== "drawingCmd") throw new Error(line);
    d = (await applyDrawingCmd(d, op.cmd, fixtureCompute)).doc;
  }
  return d;
}

describe("R18a / R18b – závorka jen u pomocné kóty, uzavřené a rozporné řetězce", () => {
  it("řetězec 40 + 60 a celková 100 bez závorky = ⚠ uzavřený řetězec s návrhem pomocné kóty; se závorkou nic", () => {
    const anns = [dim("x1", [-50, 0], [-10, 0]), dim("x2", [-10, 0], [50, 0]), dim("x3", [-50, 0], [50, 0], { offset: 16 })];
    const r = dimRuleIssues([], anns, { agent: true });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ code: "drawing.dim-chain-closed", level: "warn" });
    // pomocnou kótou bude nejdelší článek bez tolerance (a3 100)
    expect(r[0].text).toMatch(/uzavřený řetězec kót bez pomocné kóty v závorce \(R18b\): .*a3 100/);
    expect(r[0].text).toMatch(/výkres upravit a3 pomocná=ano/);
    const aux = anns.map((a) => (a.id === "x3" ? ({ ...a, prefix: "(", suffix: ")" } as DrawingAnnotation) : a));
    expect(isAuxDim(aux[2] as Extract<DrawingAnnotation, { type: "dim" }>)).toBe(true);
    expect(dimRuleIssues([], aux, { agent: true })).toEqual([]);
    // dvakrát týž rozměr (duplicita – výkres stav) není řetězec
    expect(dimRuleIssues([], [dim("y1", [-50, 0], [50, 0]), dim("y2", [-50, 0], [50, 0], { offset: 16 })], { agent: true })).toEqual([]);
  });

  it("součet dílčích ≠ celková (přepsaný text) = rozporný řetězec: agent ✗, člověk ⚠", () => {
    const anns = [dim("x1", [-50, 0], [-10, 0], { text: "45" }), dim("x2", [-10, 0], [50, 0]), dim("x3", [-50, 0], [50, 0], { offset: 16, prefix: "(", suffix: ")" })];
    const agent = dimRuleIssues([], anns, { agent: true });
    expect(agent).toHaveLength(1);
    expect(agent[0]).toMatchObject({ code: "drawing.dim-chain-conflict", level: "error" });
    expect(agent[0].text).toMatch(/rozporný řetězec kót \(R18b\): .* součet dílčích 105 ≠ a3 100; opravte přepsaný text kóty \(měřená hodnota: výkres upravit a1 text=""\)/);
    expect(dimRuleIssues([], anns, { agent: false })[0].level).toBe("warn");
    expect(() => dimRulesGate("List 1", agent)).toThrow(CodedError);
    try {
      dimRulesGate("List 1", agent);
    } catch (e) {
      expect((e as CodedError).code).toBe("drawing.dim-chain-conflict");
      expect(String((e as CodedError).args)).toMatch(/export odmítnut/);
    }
  });

  it("funkční / tolerovaná kóta v závorce = ✗ (agent) s radou; pomocná kóta bez tolerance projde", () => {
    const tol = dim("x1", [-50, 0], [50, 0], { prefix: "(", suffix: " ±0,1)" });
    const r = dimRuleIssues([], [tol], { agent: true });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ code: "drawing.dim-aux-functional", level: "error" });
    expect(r[0].text).toMatch(/funkční kóta v závorce \(R18a\): a1 .*nese toleranci ±0,1.*výkres upravit a1 pomocná=ne/);
    const fun = dimRuleIssues([], [dim("x1", [-50, 0], [50, 0], { prefix: "(", suffix: ")" })], { agent: false, functional: [100] });
    expect(fun[0]).toMatchObject({ code: "drawing.dim-aux-functional", level: "warn" });
    expect(fun[0].text).toMatch(/je funkční rozměr listu 100/);
    expect(dimRuleIssues([], [dim("x1", [-50, 0], [50, 0], { prefix: "(", suffix: ")" })], { agent: true })).toEqual([]);
  });

  it("výkres upravit aN pomocná=ano|ne: závorka kolem hodnoty a zpět, u funkční nic nepřepíše tiše", () => {
    const op = parseAgentText("výkres upravit a1 pomocná=ano").ops[0];
    expect(op.k).toBe("drawingCmd");
    const a = dim("x1", [-50, 0], [50, 0], { prefix: "R", suffix: " h" });
    const on = patchAnn(a, { aux: true }) as Extract<DrawingAnnotation, { type: "dim" }>;
    expect([on.prefix, on.suffix]).toEqual(["(R", " h)"]);
    const off = patchAnn(on, { aux: false }) as Extract<DrawingAnnotation, { type: "dim" }>;
    expect([off.prefix, off.suffix]).toEqual(["R", " h"]);
    expect(() => parseAgentText("výkres upravit a1 pomocná=možná").ops[0]).not.toThrow();
    expect(parseAgentText("výkres upravit a1 pomocná=možná").errors.map((e) => e.message).join(" ")).toMatch(/pomocná=ano\|ne/);
  });
});

describe("R21 – stav výstupu pracovní / hotovo", () => {
  it("list s ⚠ (bez nepředepsaných tolerancí): soubor nese razítko „PRACOVNÍ“ a stav pracovní se seznamem bodů", async () => {
    // výchozí hlavička (stopa t) už nese ISO 2768-mK – list bez nepředepsaných tolerancí vznikne smazáním údaje z hlavičky
    const noTol = (d: CadDoc): CadDoc => ({ ...d, drawings: d.drawings?.map((x) => ({ ...x, meta: { ...x.meta, tolerance: "" } })) });
    const doc = human(noTol(await run(plateDoc(), "výkres A3")));
    const r = await exportDrawing(doc, "svg", {}, fixtureCompute);
    expect(r.state?.state).toBe("pracovní");
    expect(r.state?.open.join("\n")).toMatch(/nepředepsané tolerance/);
    const svg = Buffer.from(r.base64, "base64").toString("utf8");
    expect(svg).toMatch(/PRACOVNÍ – neuvolněno pro výrobu, otevřené body: \d+/);
    expect(r.check?.state).toBe("ok");
    // počet bodů na razítku = seznam bodů; otevřený bod hostitele (neplatné těleso / starší revize) přibude
    expect(svg).toContain(`otevřené body: ${r.state?.open.length}`);
    const clean = human(await run(plateDoc(), "výkres A3\nvýkres nepředepsané ISO 2768-mK"));
    const less = await exportDrawing(clean, "svg", {}, fixtureCompute);
    expect(less.state?.open.join("\n")).not.toMatch(/nepředepsané tolerance/);
    const more = await exportDrawing(clean, "svg", { open: ["model není platné těleso"] }, fixtureCompute);
    expect(more.state?.open).toEqual([...(less.state?.open ?? []), "model není platné těleso"]);
  });

  it("list bez nálezů a bez otevřených bodů = HOTOVO, bez razítka", async () => {
    const out = withAnnotations(await fixtureCompute(plateDoc(), { name: "Deska", material: "Ocel" }, { dimensions: "none" }), [dim("x1", [-50, 0], [50, 0])]);
    const g = await gateOutput([{ out, name: "List 1" }], "pdf", async (ss) => drawingFile(ss[0].out, "pdf", { base: "t", title: "D" }), { agent: true });
    expect(g.gate.state).toEqual({ state: "hotovo", open: [] });
    expect(g.gate.check.line).toMatch(/PDF ověřeno zpětným čtením: kóty 1\/1 · šipky 2\/2/);
    expect(gateEntries(g.gate).map((x) => x.code)).toEqual(["drawing.output-verified", "drawing.output-ready"]);
    expect(stateText(g.gate.state)).toMatch(/^HOTOVO pro výrobu/);
    expect(stateText({ state: "pracovní", open: ["a", "b"] })).toBe("PRACOVNÍ – otevřené body (2): 1) a 2) b");
  });

  it("brána: rozdíl souboru proti listu = ✗ drawing.output-mismatch u agenta, u člověka otevřený bod; razítko se počítá", async () => {
    const out = withAnnotations(await fixtureCompute(plateDoc(), { name: "Deska", material: "Ocel" }, { dimensions: "none" }), [dim("x1", [-50, 0], [50, 0])]);
    const sheets = [{ out, name: "List 1" }];
    // zapisovač, který „ztratí“ jednu šipku (poškozený export)
    const broken = async (ss: readonly { out: typeof out }[]) => {
      const f = await drawingFile(ss[0].out, "svg", { base: "t", title: "D" });
      return { data: new TextEncoder().encode(new TextDecoder().decode(f.data).replace(/<polygon [^>]*\/>/, "")) };
    };
    await expect(gateOutput(sheets, "svg", broken, { agent: true })).rejects.toMatchObject({ code: "drawing.output-mismatch" });
    const human1 = await gateOutput(sheets, "svg", broken, { agent: false });
    expect(human1.gate.check.state).toBe("mismatch");
    expect(human1.gate.state.state).toBe("pracovní");
    expect(human1.gate.state.open.join("\n")).toMatch(/šipky: v souboru 1, na listu 2/);
    // razítko je text listu: soubor s razítkem projde zpětným čtením
    const good = await gateOutput(sheets, "dxf", async (ss) => drawingFile(ss[0].out, "dxf", { base: "t", title: "D" }), { agent: true, extra: ["bod A"] });
    expect(good.gate.check.state).toBe("ok");
    expect(good.gate.state).toEqual({ state: "pracovní", open: ["bod A"] });
    expect(new TextDecoder().decode(good.file.data)).toMatch(/PRACOVN/);
    expect(stampWorking(out, 2).texts.filter((t) => t.u === STAMP_UNIT)).toHaveLength(1);
  });
});

describe("R19 – výkres ověřit výstup \"soubor\"", () => {
  it("PDF s přesnou kružnicí R45 projde zpětným čtením, chybějící část oblouku export zablokuje", async () => {
    const base = await fixtureCompute(plateDoc(), { name: "Deska", material: "Ocel" }, { dimensions: "none" });
    const circle = (da: number) => ({
      layer: "visible" as const,
      arc: { c: [180, 90] as Vec2, r: 45, a0: 0, da },
      pts: Array.from({ length: 69 }, (_, i): Vec2 => [180 + 45 * Math.cos(da * i / 68), 90 + 45 * Math.sin(da * i / 68)]),
    });
    const out = { ...base, polys: [...base.polys, circle(2 * Math.PI)] };
    const sheets = [{ out, name: "List 1" }];
    const pdf = (d: typeof out) => drawingFile(d, "pdf", { base: "t", title: "D" });
    const good = await verifyFile(sheets, "pdf", (await pdf(out)).data);
    expect(good.check.state).toBe("ok");
    const broken = () => pdf({ ...out, polys: [...base.polys, circle(1.8 * Math.PI)] });
    await expect(gateOutput(sheets, "pdf", broken, { agent: true })).rejects.toMatchObject({ code: "drawing.output-mismatch" });
  });

  it("soubor shodný s listem = ok; soubor bez razítka u listu s otevřenými body = pracovní s radou; poškozený = mismatch", async () => {
    const base = await fixtureCompute(plateDoc(), { name: "Deska", material: "Ocel" }, { dimensions: "none" });
    const out = withAnnotations(base, [dim("x1", [-50, 0], [50, 0])]);
    const sheets = [{ out, name: "List 1" }];
    const plain = (await drawingFile(out, "pdf", { base: "t", title: "D" })).data;
    const r = await verifyFile(sheets, "pdf", plain);
    expect(r.check.state).toBe("ok");
    expect(r.state).toEqual({ state: "hotovo", open: [] });
    const r2 = await verifyFile(sheets, "pdf", plain, { extra: ["bod A"] });
    expect(r2.state.state).toBe("pracovní");
    expect(r2.state.open.join("\n")).toMatch(/soubor nenese stav „PRACOVNÍ“/);
    const stamped = (await drawingFile(stampWorking(out, 1), "pdf", { base: "t", title: "D" })).data;
    const r3 = await verifyFile(sheets, "pdf", stamped, { extra: ["bod A"] });
    expect(r3.stamped).toBe(true);
    expect(r3.check.state).toBe("ok");
    expect(r3.state).toEqual({ state: "pracovní", open: ["bod A"] });
    const r4 = await verifyFile([{ out: withAnnotations(base, [dim("x1", [-50, 0], [50, 0]), dim("x2", [-50, 0], [0, 0], { offset: 16 })]), name: "List 1" }], "pdf", plain);
    expect(r4.check.state).toBe("mismatch");
    expect(r4.check.errors.join("\n")).toMatch(/kóty: v souboru 1, na listu 2/);
  });

  it("zápis příkazu: formát, list, soubor (CS / EN / DE)", () => {
    expect(parseOutLine(["výkres", "ověřit", "výstup"])).toEqual({ kind: "outcheck" });
    expect(parseOutLine(["výkres", "ověřit", "výstup", "dxf", "list", "2"])).toEqual({ kind: "outcheck", format: "dxf", sheet: 2 });
    expect(parseOutLine(["výkres", "ověřit", "výstup", "Deska_vykres.pdf"], [false, false, false, true])).toEqual({ kind: "outcheck", format: "pdf", file: "Deska_vykres.pdf" });
    expect(parseOutLine(["drawing", "verify", "output", "all", "svg"])).toEqual({ kind: "outcheck", format: "svg", sheet: "all" });
    expect(parseOutLine(["zeichnung", "prüfen", "ausgabe", "dokument"])).toEqual({ kind: "outcheck", sheet: "doc" });
    expect(() => parseOutLine(["výkres", "ověřit", "výstup", "x.txt"], [false, false, false, true])).toThrow(/neznámý formát souboru/);
  });
});

describe("R20 – sdílený odkaz odpovídá poslednímu stavu", () => {
  it("snímek se shoduje s nezměněným dokumentem; změna modelu / výkresu / údajů = starší stav s výčtem", async () => {
    const d = await run(plateDoc(), "výkres A3");
    const snap = shareSnap(d);
    expect(shareChanges(snap, d)).toEqual([]);
    expect(shareStaleText(snap, structuredClone(d))).toBeNull();
    // evidence exportů odkaz nemění
    expect(shareChanges(snap, { ...d, outputs: [{ what: "drawing", format: "pdf", file: "x.pdf", at: "2026-01-01" }] } as unknown as CadDoc)).toEqual([]);
    const moved = parseAgentText("díra 10 skrz v 30 0 20").ops[0];
    const d2 = { ...d, features: [...d.features, (moved as { feature: CadDoc["features"][number] }).feature] };
    expect(shareChanges(snap, d2)[0]).toMatch(/^model r·\w+ → r·\w+$/);
    // běh doplní dokument NA MÍSTĚ (týž objekt): revize se nesmí vzít z paměti podle objektu
    const same = structuredClone(d);
    const snapSame = shareSnap(same);
    same.features = [...same.features, (moved as { feature: CadDoc["features"][number] }).feature];
    expect(shareChanges(snapSame, same)[0]).toMatch(/^model r·\w+ → r·\w+$/);
    // výchozí hlavička už nese ISO 2768-mK (stopa t) – změna výkresu = jiná třída přesnosti
    const d3 = await run(d, "výkres nepředepsané ISO 2768-fH");
    expect(shareChanges(snap, d3)).toEqual(["výkres"]);
    expect(shareStaleText(snap, d3)).toMatch(/dokument „Deska“ se od sdílení změnil \(výkres\) – odkaz se sám neaktualizuje; vytvořte nový: sdílet/);
    // volné porovnání (dokument z odkazu): jen revize modelu a výkresy
    const other = { ...d, extra: "x" } as unknown as CadDoc;
    expect(shareChanges(snap, other)).toEqual(["údaje dokumentu"]);
    expect(shareChanges(snap, other, { loose: true })).toEqual([]);
  });
});
