/** DWG a DXF se textem, z CLI (`--open`, `--files`) i pro `start` otevřou jako 2D výkres; do skici jen na výslovné přání (DD27-14). */
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseAgentText } from "../../agent";
import { openAsSketch, parseOpenLine } from "../../agent-open";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../../engine/host";
import { MemoryWorkspace } from "../../engine/memory-workspace";
import { readDocument } from "../../engine/open-file";
import { runScript } from "../../engine/run";
import { lineImports } from "../../provenance";
import type { CadDoc } from "../../types";
import { materializeShare } from "../../w26gui/open-share-file";
import { applyDraftText } from "../agent";
import { emptyDraftDoc } from "../doc";
import { draftExport } from "../io";

const files: Record<string, Uint8Array> = {};
beforeAll(async () => {
  const r = await applyDraftText(emptyDraftDoc("t"), "hladina nová OBRYS barva 1; hladina aktuální OBRYS; čára 0,0 60,0; čára 60,0 60,40; čára 60,40 0,40; čára 0,40 0,0; kóta-lineární 0,0 60,0 30,-12; tolerance-kóty last -0,1 -0,3", {});
  for (const f of ["dxf", "dwg"] as const) files[`deska.${f}`] = (await draftExport(r.doc.draft!, f, { name: "deska" })).data;
});
const host = () => ({ kernel: {} as EngineHost["kernel"], files: memoryFileSink(), inputs: memoryFileSource(files), now: () => 0 }) as EngineHost;
const memoryStep = () => ({ ...host(), inputs: memoryFileSource({ "deska.step": new Uint8Array([1]) }) });
const run = async (text: string) => {
  const ws = new MemoryWorkspace();
  const r = await runScript(ws, text, host());
  return { ws, r, doc: ws.present(), err: r.entries.filter((e) => e.level === "error").map((e) => e.text) };
};
const tolerance = (d: CadDoc) => d.draft!.entities.filter((e) => e.type === "dimension").length;

describe("DWG a DXF jako 2D výkres", () => {
  it.each(["dxf", "dwg"])("otevřít \"deska.%s\" = 2D výkres s hladinami, dá se na něm hned pracovat", async (f) => {
    for (const cmd of ["otevřít", "open", "öffnen"]) {
      const x = await run(`${cmd} "deska.${f}"\n2d tolerance-kóty vše vypsat\n2d kružnice 30,20 5`);
      expect(x.err).toEqual([]);
      expect(x.doc.kind).toBe("draft");
      expect(x.doc.name).toBe("deska");
      expect(x.doc.draft!.layers.some((l) => l.name === "OBRYS")).toBe(true);
      expect(tolerance(x.doc)).toBe(1);
      expect(x.doc.draft!.entities.some((e) => e.type === "circle")).toBe(true);
      expect(x.r.entries.map((e) => e.text).join("\n")).toMatch(/−0,1\/−0,3/);
    }
  });
  it.each(["dxf", "dwg"])("--open a HTTP open čtou %s stejně (readDocument)", async (f) => {
    const o = await readDocument(host(), `deska.${f}`);
    expect(o.doc.draft!.entities.filter((e) => e.type === "line")).toHaveLength(4);
    if (f === "dxf") expect(o.note).toContain("jako skicu");
  });
  it.each(["dxf", "dwg"])("jako skicu: obrys %s v novém dílu", async (f) => {
    for (const w of ["jako skicu", "as sketch", "als Skizze"]) expect(parseAgentText(`otevřít "deska.${f}" ${w}`).ops).toMatchObject([{ k: "open", name: `deska.${f}`, as: "sketch" }]);
    const o = await readDocument(host(), `deska.${f}`, "sketch");
    expect(o.doc.draft).toBeUndefined();
    expect(o.doc.features[0]).toMatchObject({ type: "sketch" });
    await expect(readDocument(memoryStep(), "deska.step", "sketch")).rejects.toThrow("jen DXF nebo DWG");
  });
  it.each(["dxf", "dwg"])("2d import \"deska.%s\" bez base64 vezme soubor z příloh, sloučit taky", async (f) => {
    const x = await run(`2d nový A\n2d import "deska.${f}" sloučit`);
    expect(x.err).toEqual([]);
    expect(x.doc.name).toBe("A");
    expect(x.doc.draft!.entities.filter((e) => e.type === "line")).toHaveLength(4);
    expect((await run(`2d nový A\n2d import "deska.${f}"`)).doc.name).toBe("deska");
    expect((await run('2d nový A\n2d import "neni.dwg"')).err.join()).toMatch(/neni\.dwg/);
  });
  it("zápis řádku a původ: cizí výkres zůstává import", () => {
    expect(parseOpenLine('otevřít "a b.dxf" jako skicu')).toBe("a b.dxf");
    expect(openAsSketch('otevřít "jako skicu.dxf"')).toBe(false);
    for (const l of ['otevřít "deska.dwg"', 'otevřít "deska.dxf" jako skicu', '2d import "deska.dwg"']) expect(lineImports(l), l).toHaveLength(1);
  });
  it("start --open a MCP start: DWG i DXF se uloží jako .mncad s 2D výkresem", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "mncad-open-"));
    afterAll(() => rmSync(dir, { recursive: true, force: true }));
    for (const f of ["dxf", "dwg"]) {
      writeFileSync(path.join(dir, `deska.${f}`), files[`deska.${f}`]);
      const p = await materializeShare(`deska.${f}`, { cwd: dir, env: {} }, `out-${f}`);
      expect((JSON.parse(readFileSync(path.join(dir, p), "utf8")) as CadDoc).draft!.entities).toHaveLength(5);
    }
  });
});
