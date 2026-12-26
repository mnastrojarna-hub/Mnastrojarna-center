// R4O2-13 (vlna 24, kolo 6, tc2): text z živé relace (`mncad run --live`) jde přes repliku a nikdy tiše neztratí / nevrátí změnu.
// Závěrečná stavba běhu posílá rozpracovaný dokument (dřív stav záložky PŘED během – hostitel viděl změnu vrácenou a
// „odesláno změn 3“ za jednu změnu); práce mimo sdílenou záložku (nový díl, ukázka, JSON dokument v nové záložce) = ⚠ live.local-only.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { liveAttach } from "../cli/live-run";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { ReportBuilder } from "../engine/protocol";
import { runInto } from "../engine/run";
import { setLiveKdfIterations } from "../live/crypto";
import { LiveSession } from "../live/session";
import { MemoryHub } from "../live/transport";
import { emptyDoc, type BuildResult, type CadDoc, type ComponentSource } from "../types";

beforeAll(() => setLiveKdfIterations(2000));
afterAll(() => setLiveKdfIterations(null));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 8000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("čekání vypršelo");
    await sleep(10);
  }
}
const part = (name: string, features: unknown[]) => ({ app: "mnastrojarna-cad", version: 2, name, material: "ocel", features }) as unknown as CadDoc;
const box = (id: string) => ({ id, name: `Kvádr ${id}`, type: "box", size: [40, 20, 10], position: [0, 0, 0], mode: "new" });
type W = { tabs: { id: string; title: string; doc?: CadDoc }[] };
const featsOf = (s: LiveSession, id: string) => ((s.workspace() as W).tabs.find((t) => t.id === id)?.doc?.features ?? []).map((f) => f.name);

// jádro bez výpočtu – jde o tok dokumentů, ne o geometrii
const result = (d: CadDoc): BuildResult =>
  ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: d.features.length ? { volume: 1000, area: 600, bbox: [[0, 0, 0], [10, 10, 10]], faces: 6, edges: 12, valid: true, solids: 1 } : null, ms: 1 }) as unknown as BuildResult;
const kernel = {
  generation: () => 1,
  build: async (d: CadDoc) => result(d),
  asmParts: async (parts: { key: string; source: ComponentSource }[]) => parts.map((p) => ({ key: p.key, result: result(p.source.kind === "part" ? p.source.doc : emptyDoc()) })),
  stepSplit: async () => null,
} as unknown as KernelApi;
const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });

/** hostitel A s dílem Deska [Kvádr b1], agent „Robot“ připojený jako v cli/job.ts (opEnd → sync(cur), pak finish) */
async function runLive(script: string) {
  const hub = new MemoryHub({ delay: 5 });
  const A = await LiveSession.host({ transport: hub.client("A"), name: "Jana", ver: "t", flushMs: 5 });
  A.setLocal({ tabs: [{ id: "t1", kind: "part", title: "Deska", doc: part("Deska", [box("b1")]) }] });
  A.setEph({ tab: "t1" });
  const ed = await A.createInvite("edit");
  const ws = new MemoryWorkspace();
  const rb = new ReportBuilder({ lang: "cs", lines: script.split("\n").length, strict: false });
  const live = await liveAttach({ link: ed.code, name: "Robot" }, ws, rb, { transport: hub.client("R") });
  const sent: string[][] = [];
  await runInto(ws, script, host(), rb, {
    hooks: {
      opEnd: (_l, _op, _ms, cur) => {
        if (live.sync(cur)) sent.push((cur?.tab === live.key ? cur.doc : ws.docOf(live.key))!.features.map((f) => f.name));
      },
    },
  });
  await live.finish();
  const rep = rb.finish();
  return { A, rep, sent, published: live.agent.published };
}

describe("R4O2-13: --live – závěrečná stavba a práce mimo sdílenou záložku", () => {
  it("jedna změna = jedno odeslání; závěr běhu nikdy nepošle stav záložky před během", async () => {
    const { A, rep, sent, published } = await runLive("kvádr 7 7 7 v 0 100 0");
    expect(published).toBe(1); // dřív 3: změna, pak závěrečná stavba se starým dokumentem, pak finish znovu nový
    expect(sent).toEqual([["Kvádr b1", "Kvádr 1"]]);
    await until(() => featsOf(A, "t1").length === 2);
    await sleep(100);
    expect(featsOf(A, "t1")).toEqual(["Kvádr b1", "Kvádr 1"]);
    expect(rep.entries.find((e) => e.code === "live.left")?.text).toBe("živě: odesláno změn 1, odpojeno (relace běží dál)");
    expect(rep.entries.some((e) => e.code === "live.local-only")).toBe(false);
    await A.end();
  });

  it("nový díl mimo relaci, pak zpět na sdílenou záložku: změna dojde, nový díl = ⚠ live.local-only (ne tiše)", async () => {
    const { A, rep } = await runLive('nový díl "Jiny"\nkvádr 5 5 5\nzáložka "Deska"\nkvádr 7 7 7 v 0 100 0');
    await until(() => featsOf(A, "t1").length === 2);
    await sleep(100);
    expect(featsOf(A, "t1")).toEqual(["Kvádr b1", "Kvádr 2"]);
    const w = rep.entries.find((e) => e.code === "live.local-only");
    expect(w).toMatchObject({ level: "warn" });
    expect(w?.text).toBe("živě: změna jen lokálně, do živé relace nejde: „Jiny“ – relace sdílí jen záložku „Deska“ (úpravy v ní: záložka \"Deska\" a příkazy dál)");
    expect((A.workspace() as W).tabs.map((t) => t.title)).toEqual(["Deska"]);
    await A.end();
  });

  it("řádek JSON dokumentu se jménem sdíleného dílu otevře novou záložku – ⚠ live.local-only, hostitel beze změny", async () => {
    const json = JSON.stringify(part("Deska", [box("b1"), box("x9")]));
    const { A, rep, published } = await runLive(json);
    expect(published).toBe(0);
    expect(rep.entries.find((e) => e.code === "live.local-only")?.text).toMatch(/^živě: změna jen lokálně, do živé relace nejde: „Deska/);
    expect(featsOf(A, "t1")).toEqual(["Kvádr b1"]);
    await A.end();
  });
});
