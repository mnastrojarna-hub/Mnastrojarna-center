/**
 * Vlna 25 kolo 19 (pravda, N19-14, P0): neověřený export STEP – řádek P a `agent.advice` doporučí nejdřív přesnou kontrolu
 * souboru, ne `předat`; rada nese rozsah (těleso × soubor); hraniční testy 399 / 400 / 401 / 427 ploch rozliší rychlou
 * a přesnou kontrolu a `předat step` nepotvrdí neprověřený soubor. Syntetický rotační díl se zubatým obrysem (n + 2 plochy).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { agentState, headerLines } from "../engine/agent-state";
import type { RunReport } from "../engine/protocol-types";
import type { CadDoc, Feature, SketchEntity } from "../types";
import { realHost } from "../w22/real-host";
import { skippedAdvice, uncheckedExportRule, withScope } from "./exact-scope";
import { fileExactRev, noteFileExact, stepHandoverOpen, withFileExact } from "./file-exact";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

/** rotační díl se zubatým obrysem (n úseček kolem osy Z): n + 2 plochy */
function ribbed(n: number): CadDoc {
  const pts: [number, number][] = [[10, 0]];
  for (let i = 0; i < n; i++) pts.push([i % 2 ? 22 : 20, (i + 1) * 0.5]);
  pts.push([10, (n + 1) * 0.5]);
  const ents = pts.map((a, k) => ({ id: `e${k}`, type: "line", a, b: pts[(k + 1) % pts.length] })) as SketchEntity[];
  const features = [
    { id: "sk", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XZ", offset: 0 }, entities: ents },
    { id: "rv", name: "Rotace 1", type: "revolve", sketchId: "sk", angle: 360, axis: "y", axisDef: { kind: "global", axis: "Z" }, mode: "new" },
  ] as Feature[];
  return { app: "mnastrojarna-cad", version: 2, name: "Hridel", material: "ocel", features } as unknown as CadDoc;
}

const base = (o: Partial<RunReport>): RunReport =>
  ({ stopped: false, ok: true, counts: { errors: 0, warnings: 0, notes: 1 }, docs: [{ ref: "d1", name: "Hridel", kind: "part", valid: true, solids: 1, volume_mm3: 1000, features: { ok: 2, warn: 0, error: 0 } }], files: [], entries: [], ...o }) as unknown as RunReport;

describe("N19-14: řádek P a agent.advice při export=unchecked (čisté funkce)", () => {
  const rep = base({ files: [{ name: "Hridel.step", format: "step", bytes: 10, check: { ok: true, text: "PŘESNĚ NEOVĚŘENO", unchecked: true } }] as never });

  it("P nedoporučí předat, ale kontrola přesně step; rozsah soubor", () => {
    const s = agentState(rep, null);
    expect(s.header[0]).toMatch(/export=unchecked/);
    expect(s.header[1]).not.toMatch(/R24: předej/);
    expect(s.header[1]).toMatch(/^P export=unchecked: soubor „Hridel\.step“ není přesně ověřen.*kontrola přesně step/);
    expect(uncheckedExportRule(rep, "ok")).toBeNull();
  });

  it("msg.note o vynechané přesné kontrole vstoupí do agent.advice (soubor i těleso) a text = JSON", () => {
    const s = agentState(rep, null);
    expect(s.advice.map((a) => [a.code, a.scope])).toEqual([
      ["msg.note", "file"],
      ["msg.note", "solid"],
    ]);
    const text = headerLines(s);
    for (const a of s.advice) expect(text).toContain(`? ${a.code} ${a.fix} → ${a.chapter}`);
    expect(skippedAdvice(base({}))).toEqual([]); // bez exportu žádná rada o souboru
  });

  it("rady kódů kontroly nesou rozsah těleso × soubor", () => {
    expect(withScope({ code: "geom.exact-invalid", fix: "x", chapter: "c" })).toMatchObject({ scope: "solid", fix: "těleso: x" });
    expect(withScope({ code: "out.reload-invalid", fix: "x", chapter: "c" })).toMatchObject({ scope: "file", fix: "soubor: x" });
    expect(withScope({ code: "msg.warn", fix: "x", chapter: "c" })).toEqual({ code: "msg.warn", fix: "x", chapter: "c" });
  });

  it("výkres bez zpětného čtení: P vede na výkres ověřit výstup, ne předat", () => {
    const s = agentState(base({ docs: [], files: [{ name: "List.pdf", format: "pdf", bytes: 10 }] as never }), null);
    expect(s.header[1]).toMatch(/^P export=unchecked: výstup „List\.pdf“ není ověřen zpětným čtením – výkres: výkres ověřit výstup/);
  });
});

async function run(n: number, script: string) {
  const ws = new MemoryWorkspace();
  const inputs = memoryFileSource({ "d.mncad": new TextEncoder().encode(JSON.stringify(ribbed(n))) });
  const r = await runReport(ws, `otevřít "d.mncad"\n${script}`, { ...host(), inputs });
  return { r, ws };
}

describe("N19-14: hraniční testy 399 / 400 / 401 / 427 ploch (skutečné jádro)", () => {
  for (const faces of [399, 400]) {
    it(`${faces} ploch: export ověří soubor přesně → export=ok, P předej`, { timeout: 300_000 }, async () => {
      const { r } = await run(faces - 2, "export step D");
      const f = r.files.find((x) => x.format === "step")!;
      expect(f.check).toMatchObject({ ok: true });
      expect(f.check!.unchecked).toBeUndefined();
      expect(r.agent!.header[0]).toMatch(/export=ok/);
      expect(r.agent!.advice.some((a) => a.scope === "file")).toBe(false);
    });
  }
  for (const faces of [401, 427]) {
    it(`${faces} ploch: export jen rychle → export=unchecked, P kontrola přesně step, rada s rozsahem soubor`, { timeout: 300_000 }, async () => {
      const { r } = await run(faces - 2, "export step D");
      expect(r.files.find((x) => x.format === "step")!.check).toMatchObject({ ok: true, unchecked: true });
      expect(r.agent!.header[0]).toMatch(/verified=0 .*export=unchecked/);
      expect(r.agent!.header[1]).toMatch(/kontrola přesně step/);
      expect(r.agent!.header[1]).not.toMatch(/R24: předej/);
      expect(r.agent!.advice.find((a) => a.scope === "file")?.fix).toMatch(/přesná kontrola souboru „D\.step“ vynechána/);
    });
  }

  it("401 ploch: kontrola přesně step ověří soubor nad 400 ploch, následný export téže revize = ✓ export=ok; změna geometrie výsledek zneplatní", { timeout: 600_000 }, async () => {
    const { r } = await run(399, "kontrola přesně step\nexport step D");
    expect(r.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    expect(r.entries.some((e) => e.level === "ok" && /věrná kopie modelu/.test(e.text) && e.line === 2)).toBe(true);
    const f = r.files.find((x) => x.format === "step")!;
    expect(f.check).toMatchObject({ ok: true });
    expect(f.check!.unchecked).toBeUndefined();
    expect(f.check!.text).toMatch(/přesná kontrola souboru: věrná kopie \(kontrola přesně step téže revize r·/);
    expect(r.agent!.header[0]).toMatch(/export=ok/);
  });
});

describe("N19-14: předat step nepotvrdí neprověřený soubor", () => {
  it("díl 401 ploch bez kontroly přesně step = otevřený bod; po ✓ přesné kontrole souboru téže geometrie žádný; jiná geometrie znovu bod", { timeout: 300_000 }, async () => {
    const ws = new MemoryWorkspace();
    const k = host().kernel;
    const d = ribbed(399);
    const open = await stepHandoverOpen(k, ws, "k", d);
    expect(open).toHaveLength(1);
    expect(open[0]).toMatch(/401 ploch > 400.*kontrola přesně step/);
    expect(await stepHandoverOpen(k, ws, "k", ribbed(397))).toEqual([]); // 399 ploch ověří export sám
    noteFileExact(ws, "k", d, { ok: true, level: "ok", validCheck: "exact", line: "✓", volumeDiffPct: 0, bboxDiff: 0, solidsOk: true });
    expect(fileExactRev(ws, "k", d)).toMatch(/^r·/);
    expect(await stepHandoverOpen(k, ws, "k", d)).toEqual([]);
    const d2 = ribbed(401);
    expect(fileExactRev(ws, "k", d2)).toBeNull();
    expect(await stepHandoverOpen(k, ws, "k", d2)).toHaveLength(1);
    // ✗ / ⚠ / ✓ výsledky exportu beze změny – jen ℹ PŘESNĚ NEOVĚŘENO se převezme
    const bad = { ok: false, level: "error" as const, line: "✗ x", volumeDiffPct: 0, bboxDiff: 0, solidsOk: true };
    expect(withFileExact(ws, "k", d, bad, "step")).toBe(bad);
  });
});
