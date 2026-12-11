/**
 * Vlna 25, kolo 2, stopa fix – A06: průběh a pád stavby velkého dílu v GUI (build-watch.ts) – aktivní prvek, fáze, revize,
 * čas, poslední průběh; pád jádra zanechá záznam (prvek k/n, fáze, revize, doba) v poznámce výpočtu a v hlášení.
 */
import { describe, expect, it, vi } from "vitest";
import { setLang } from "../i18n";
import { RunTracker } from "../engine/run-queue";

vi.mock("@/cad/client", () => ({ cad: { onProgress: () => () => undefined, onRestart: () => () => undefined } }));

describe("A06: hlídač stavby", () => {
  it("průběh → záznam výpočtu (fáze, prvek k/n), stav pro ukazatel; pád → záznam s prvkem, fází, revizí a dobou", async () => {
    setLang("cs");
    const { createBuildWatch, crashText } = await import("@/components/cad/build-watch");
    let t = 1_000;
    const tracker = new RunTracker({ prefix: "v", keep: 10, now: () => t });
    let prog: ((p: never) => void) | null = null;
    let rest: ((r: string, raw: string) => void) | null = null;
    const w = createBuildWatch({ tracker, now: () => t, onProgress: (fn) => ((prog = fn as never), () => undefined), onRestart: (fn) => ((rest = fn), () => undefined) });
    const e = tracker.begin({ kind: "compute", source: "app", label: "stavba modelu", what: "build", doc: "Deska", docKey: "k1", inputRev: "k1@r·abc123" });
    tracker.start(e.id);
    w.begin(e.id);
    expect(w.state()).toMatchObject({ runId: e.id, rev: "r·abc123", ms: 0 });
    t += 300;
    prog!({ op: "build", phase: "feature", index: 0, total: 3, name: "Kvádr 1" } as never);
    t += 200;
    prog!({ op: "export", phase: "feature", index: 5, total: 9, name: "cizí" } as never); // jiná operace se nepočítá
    prog!({ op: "build", phase: "feature", index: 1, total: 3, name: "Pole 1" } as never);
    expect(tracker.get(e.id)).toMatchObject({ phase: "feature", progress: { index: 1, total: 3, name: "Pole 1" } });
    t += 7_000;
    expect(w.state()).toMatchObject({ feature: "Pole 1", index: 2, total: 3, phase: "feature", ms: 7_500, sinceProgressMs: 7_000 });
    rest!("Jádro spadlo (paměť)", "oom");
    const c = w.lastCrash()!;
    expect(c).toMatchObject({ runId: e.id, rev: "r·abc123", doc: "Deska", feature: "Pole 1", index: 2, total: 3, phase: "feature", ms: 7_500, sinceProgressMs: 7_000 });
    expect(crashText(c)).toMatch(/u prvku 2\/3 „Pole 1“ \(feature, revize r·abc123, po 7,5|7\.5 s/);
    expect(tracker.get(e.id)!.result?.note).toBe(crashText(c));
    expect(w.takeCrash()).toBe(c);
    expect(w.takeCrash()).toBeNull(); // hlásí se jednou
    w.end(e.id);
    expect(w.state()).toBeNull();
    rest!("další pád mimo stavbu", "x");
    expect(w.lastCrash()).toBeNull();
  });

  it("síť po prvcích: fáze mesh se zapíše jako další fáze výpočtu; pád ve fázi sítě", async () => {
    const { createBuildWatch, crashText } = await import("@/components/cad/build-watch");
    let t = 0;
    const tracker = new RunTracker({ prefix: "v", keep: 10, now: () => t });
    let prog: ((p: never) => void) | null = null;
    let rest: ((r: string, raw: string) => void) | null = null;
    const w = createBuildWatch({ tracker, now: () => t, onProgress: (fn) => ((prog = fn as never), () => undefined), onRestart: (fn) => ((rest = fn), () => undefined) });
    const e = tracker.begin({ kind: "compute", source: "app", label: "stavba", what: "build", inputRev: "-@r·000001" });
    tracker.start(e.id);
    w.begin(e.id);
    prog!({ op: "build", phase: "feature", index: 0, total: 1, name: "A" } as never);
    t = 50;
    prog!({ op: "build", phase: "mesh", index: 1, total: 1 } as never);
    expect(tracker.get(e.id)!.phases.map((p) => [p.phase, p.state])).toEqual([["feature", "done"], ["mesh", "running"]]);
    t = 90;
    rest!("pád", "x");
    expect(crashText(w.lastCrash()!)).toMatch(/při výpočtu sítě \(mesh, revize r·000001/);
  });
});
