/**
 * Vlna 24 – souhra kola 4 × kola 5 (živý odkaz) při integraci: nové příkazy jiných stop jdou do živé relace touž cestou
 * jako ostatní úpravy – změnou dokumentu (`hist.present`), kterou relace porovná se společným stavem repliky. Žádný zápis
 * mimo repliku:
 *  - `sestava svar …` (ux2, U12) skutečným jádrem → značka svaru (`asmWelds`) dorazí kolegovi, Zpět ji vrátí všem;
 *  - výkres sestavy se značkou svaru (výkresová záložka sdílí dokument sestavy) – list i značka dorazí;
 *  - `nastavení …` (n) je osobní předvolba (jako okno Nastavení) – dokument nemění, do relace nepatří.
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setLiveKdfIterations } from "../live/crypto";
import { LiveSession } from "../live/session";
import { MemoryHub } from "../live/transport";
import { applyWorkspace, buildWorkspace, isWorkspace, rebaseHist, type AppTab, type LiveWorkspace } from "../live/workspace";
import type { CadDoc } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

beforeAll(() => setLiveKdfIterations(2000));
afterAll(() => setLiveKdfIterations(null));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 15000, step = 15) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("čekání vypršelo");
    await sleep(step);
  }
}

/** model aplikace (cad-app.tsx): jedna záložka, historie, jedno místo zápisu (`local`) a příjem rozdílu (jako use-live.ts) */
class App {
  hist: { past: CadDoc[]; present: CadDoc; future: CadDoc[] };
  tabs: AppTab[];
  ids = new Set<string>();
  first: boolean;
  constructor(
    readonly s: LiveSession,
    start: CadDoc,
    kind: AppTab["kind"],
  ) {
    this.hist = { past: [], present: start, future: [] };
    this.tabs = [{ id: "t1", kind, title: start.name, hist: this.hist, docId: "d1" }];
    this.first = !s.isOwner;
    if (s.isOwner) this.ids.add("t1");
    s.on("workspace", (w, info) => this.receive(w, info));
    if (!s.isOwner && s.hasState) this.receive(s.workspace(), {});
  }
  private receive(w: unknown, info: { prev?: unknown }) {
    if (!isWorkspace(w)) return;
    const local = { tabs: this.tabs.map((t) => (t.id === "t1" ? { ...t, hist: this.hist } : t)), tabId: "t1", active: "t1", present: this.hist.present };
    const first = this.first;
    const r = applyWorkspace(local, w, this.ids, () => "x", !first && isWorkspace(info.prev) ? (info.prev as LiveWorkspace) : null);
    this.first = false;
    this.ids = r.ids;
    this.tabs = r.tabs;
    if (r.rebase) this.hist = rebaseHist(this.hist, r.rebase.prev, r.rebase.next);
    else if (r.present) this.hist = first ? { past: [], present: r.present, future: [] } : { ...this.hist, present: r.present };
    this.local();
  }
  local() {
    if (!this.s.canWrite || (!this.s.isOwner && this.first)) return;
    this.tabs = this.tabs.map((t) => (t.id === "t1" ? { ...t, hist: this.hist } : t));
    this.s.setLocal(buildWorkspace(this.tabs, "t1", this.hist.present, this.ids));
  }
  commit(next: CadDoc) {
    if (next === this.hist.present) return;
    this.hist = { past: [...this.hist.past, this.hist.present], present: next, future: [] };
    this.local();
  }
  undo() {
    const h = this.hist;
    if (!h.past.length) return;
    this.hist = { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
    this.local();
  }
  get doc() {
    return this.hist.present;
  }
}

const open: LiveSession[] = [];
afterEach(async () => {
  for (const s of open.splice(0)) if (!s.ended) await s.leave().catch(() => undefined);
});

async function pair(start: CadDoc, kind: AppTab["kind"]) {
  const hub = new MemoryHub({});
  const opt = (name: string, id: string) => ({ transport: hub.client(id), name, ver: "t", flushMs: 5, joinTimeoutMs: 5000 });
  const sA = await LiveSession.host(opt("Jana", "A"));
  open.push(sA);
  const A = new App(sA, start, kind);
  A.local();
  await sA.flush();
  const ie = await sA.createInvite("edit");
  const sB = await LiveSession.join(ie.code, opt("Petr", "B"));
  open.push(sB);
  const B = new App(sB, { ...start, name: "Nová sestava" }, kind);
  await until(() => B.doc.name === start.name);
  return { A, B };
}

describe("souhra kola 4 × živý odkaz (kolo 5): nové příkazy jdou do relace změnou dokumentu", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };

  it("sestava svar (U12) a výkres sestavy se značkou dorazí kolegovi; Zpět vrátí svar všem; nastavení dokument nemění", async () => {
    const ws = new MemoryWorkspace();
    const base = [
      'nový díl "Deska"',
      "kvádr 100 60 12",
      'nový díl "Čep"',
      "válec 20 30",
      'nová sestava "Nástroj"',
      'vložit "Deska" v 0 0 0 ukotvit jako "D1"',
      'vložit "Čep" v 25 30 12 jako "K48"',
    ];
    const r0 = await runScript(ws, base.join("\n"), host);
    expect(r0.entries.filter((e) => e.level === "error"), formatConsole(r0)).toEqual([]);
    const asmId = ws.tabs().find((t) => t.active)!.id;
    const before = ws.docOf(asmId)!;
    expect(before.kind).toBe("assembly");
    expect(before.asmWelds ?? []).toEqual([]);

    // osobní předvolba: dokument se nezmění (nic do relace)
    const rs = await runScript(ws, "nastavení jednotky palce\nnastavení jednotky mm", host);
    expect(rs.entries.filter((e) => e.level === "error"), formatConsole(rs)).toEqual([]);
    expect(ws.docOf(asmId)).toEqual(before);

    const r1 = await runScript(ws, 'sestava svar "K48" "D1" a3', host);
    expect(r1.entries.filter((e) => e.level === "error"), formatConsole(r1)).toEqual([]);
    const welded = ws.docOf(asmId)!;
    expect(welded.asmWelds?.length).toBe(1);

    const r2 = await runScript(ws, "výkres A3 pohledy přední,horní,iso", host); // kolo 6 (R4O1-15, vědomě): list sestavy jen přední + iso = ✗ celkové rozměry 2/3
    expect(r2.entries.filter((e) => e.level === "error"), formatConsole(r2)).toEqual([]);
    const drawn = ws.docOf(asmId)!;

    const { A, B } = await pair(before, "assembly");
    A.commit(welded);
    await until(() => (B.doc.asmWelds?.length ?? 0) === 1);
    expect(B.doc.asmWelds).toEqual(welded.asmWelds);

    A.commit(drawn);
    await until(() => JSON.stringify(B.doc) === JSON.stringify(drawn));

    // Zpět u Jany (výkres, pak svar) – vrátí se i u Petra
    A.undo();
    A.undo();
    await until(() => (B.doc.asmWelds?.length ?? 0) === 0);
    await sleep(60);
    expect(JSON.stringify(B.doc)).toBe(JSON.stringify(A.doc));
  }, 120_000);
});
