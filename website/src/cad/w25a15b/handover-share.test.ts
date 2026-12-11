/**
 * Vlna 25 a15b (A21): stav K POTVRZENÍ jde s odkazem (odkaz ověřit, stránka odkazu) a `předat [pdf] [step] [odkaz]`
 * vytvoří výstupy předání a vypíše je v protokolu. Bez sítě: odkaz s dokumentem v adrese; úložiště se nepoužije.
 * Neutrální díl „Deska H“.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { deliverOutputs, parseDeliverOut } from "../handover-outputs";
import { parseHandoverLine } from "../handover-parse";
import { sharedHandover, sharedHandoverText } from "../share-handover";
import { shareChanges, shareSnap } from "../share-stale";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

describe("výstupy předání – zápis a pravidla", () => {
  it("parseDeliverOut: pdf / step / odkaz v cs, en, de; neznámé slovo = null", () => {
    expect(parseDeliverOut(["pdf", "step"])).toEqual({ pdf: true, step: true });
    expect(parseDeliverOut(["export", "pdf,stp", "a", "odkaz"])).toEqual({ pdf: true, step: true, link: true });
    expect(parseDeliverOut(["pdf", "and", "link"])).toEqual({ pdf: true, link: true });
    expect(parseDeliverOut(["PDF", "und", "teilen"])).toEqual({ pdf: true, link: true });
    expect(parseDeliverOut(["vše"])).toBeNull();
  });

  it("BLOKOVÁNO = žádné výstupy; bez úložiště odkaz nevznikne (a řekne proč); dřívější odkaz se vypíše se stavem", async () => {
    const calls: string[] = [];
    const sub = async (t: string) => {
      calls.push(t);
      return { ok: true, texts: [t.includes("pdf") ? "výkres PDF: Deska_H_vykres.pdf · 20 kB · výkres PDF" : "export STEP: Deska_H.step · 1 kB · STEP AP214"], errors: [] };
    };
    const base = { part: true, sheets: true, sub, lastUrl: () => null };
    const b = await deliverOutputs({ pdf: true, step: true, link: true }, { ...base, state: "blokovano", store: true });
    expect(b.lines.join("\n")).toMatch(/nevytvořeny – předání BLOKOVÁNO/);
    expect(calls).toEqual([]);
    const k = await deliverOutputs({ pdf: true, step: true, link: true }, { ...base, state: "k-potvrzeni", store: false });
    expect(calls).toEqual(["výkres export pdf", "export step"]);
    expect(k.lines).toEqual(["Výstupy předání (3):", "  PDF: Deska_H_vykres.pdf", "  STEP: Deska_H.step", expect.stringMatching(/^ {2}Odkaz: nevytvořen – .*--share-store/)]);
    const p = await deliverOutputs({ pdf: true }, { ...base, state: "hotovo", store: false, prev: { url: "http://127.0.0.1:1/s#X", stale: "změnil se" } });
    expect(p.lines[2]).toMatch(/Odkaz: http:\/\/127\.0\.0\.1:1\/s#X ukazuje starší stav – nepředávat/);
  });

  it("předat pdf step odkaz \"zpráva\" se přečte; neznámé slovo je chyba s nápovědou", () => {
    const c = parseHandoverLine('předat pdf step odkaz "pro dílnu"');
    expect(c && "op" in c && c.op === "deliver" ? c.out : null).toEqual({ pdf: true, step: true, link: true });
    expect(c && c.op === "deliver" ? c.msg : null).toBe("pro dílnu");
    expect(() => parseHandoverLine("předat nesmysl")).toThrow(/výstupy: předat pdf step odkaz/);
  });

  it("sharedHandover: kóta „?“ = K POTVRZENÍ, i když starší protokol byl HOTOVO; bez kót a protokolu = null", () => {
    const sheet = { id: "S1" } as never;
    expect(sharedHandover({ drawings: [sheet] })).toBeNull();
    const doc = { drawings: [sheet], dimSources: { v: 1, entries: { "S1|a1": { src: "customer" } }, handover: { state: "hotovo", at: "2026-12-01" } } } as never;
    const h = sharedHandover(doc)!;
    expect(h.state).toBe("k-potvrzeni");
    expect(h.pending).toBe(1);
    expect(sharedHandoverText(h)).toMatch(/K POTVRZENÍ – kót k potvrzení zákazníkem 1/);
  });
});

describe("R20 po sdílení: QR, předání a deník zakázky nejsou změnou obsahu", () => {
  it("meta.qr, dimSources.handover, prázdná evidence kót a job → odkaz aktuální; změna listu → zastaralý", () => {
    const base = { v: 1, kind: "part", name: "Deska R", features: [], drawings: [{ id: "S1", meta: { title: "Deska R" } }] } as never;
    const snap = shareSnap(base);
    const after = { ...(base as object), drawings: [{ id: "S1", meta: { title: "Deska R", qr: { url: "http://127.0.0.1:1/s#X" } } }], dimSources: { v: 1, entries: {}, handover: { state: "hotovo", at: "2026-12-11" } }, job: { id: "Z1", rows: [1, 2] } } as never;
    expect(shareChanges(snap, after)).toEqual([]);
    const changed = { ...(base as object), drawings: [{ id: "S1", meta: { title: "Deska R2" } }] } as never;
    expect(shareChanges(snap, changed)).toContain("výkres");
    const withDim = { ...(base as object), dimSources: { v: 1, entries: { "S1|a1": { src: "customer" } } } } as never;
    expect(shareChanges(snap, withDim).length).toBeGreaterThan(0);
  });
});

describe("K POTVRZENÍ přes odkaz a výstupy předání (jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();

  it("odkaz ověřit ukáže K POTVRZENÍ; předat pdf step odkaz bez úložiště: PDF + STEP, odkaz nevytvořen", async () => {
    const host: EngineHost & { files: ReturnType<typeof memoryFileSink> } = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    const script = ["zakázka začít model", 'nový díl "Deska H"', "kvádr 60 40 10", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "kóta a1 doplní zákazník", "sdílet výkres", "odkaz ověřit", "předat pdf step odkaz"];
    const r = await runScript(new MemoryWorkspace(), script.join("\n"), host);
    const at = (n: number) => r.entries.filter((e) => e.line === n);
    const txt = (n: number) => at(n).map((e) => `${e.text}\n${e.detail ?? ""}`).join("\n");
    expect(at(7).some((e) => e.level === "error"), txt(7)).toBe(false);
    expect(at(8).some((e) => e.code === "msg.note" && /stav předání: K POTVRZENÍ – kót k potvrzení zákazníkem 1/.test(e.text)), txt(8)).toBe(true);
    const t = txt(9);
    expect(t).toMatch(/PROTOKOL PŘEDÁNÍ .*K POTVRZENÍ/);
    expect(t).toMatch(/Původ: NATIVNÍ/);
    expect(t).toMatch(/Výstupy předání \(3\):/);
    expect(t).toMatch(/PDF: Deska_H_vykres\.pdf/);
    expect(t).toMatch(/STEP: Deska_H\.step/);
    expect(t).toMatch(/Odkaz: nevytvořen – .*--share-store/);
    const names = [...host.files.files.values()].map((f) => f.file.name);
    expect(names.some((n) => n.endsWith(".pdf"))).toBe(true);
    expect(names.some((n) => n.endsWith(".step"))).toBe(true);
  });
}, 300_000);
