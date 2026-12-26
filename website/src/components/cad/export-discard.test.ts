/**
 * Vlna 25, kolo 2 (fix): zrušení exportu po dialogu „Uložit jako“ nenechá 0 B soubor a nesmaže existující soubor.
 * Vrací zkoušku `discardTarget` odstraněnou v PR #170 – s rozlišením nově založeného (0 B) a existujícího souboru.
 */
import { describe, expect, it, vi } from "vitest";
import { CadCancelled } from "@/cad/kernel-client";
import { RunTracker, isRunCancelled } from "@/cad/engine/run-queue";
import { resetExportChecks } from "@/cad/engine/files";
import { emptyDoc, type CadDoc, type Feature } from "@/cad/types";
import { exportRun, type ExportRunDeps } from "./export-run";
import { discardEmptyTarget } from "./export-discard";

const doc = (): CadDoc => ({ ...emptyDoc("Deska A"), features: [{ id: "f1", name: "Kvádr", type: "box", size: [20, 10, 10], position: [0, 0, 0] } as unknown as Feature] });
const stats = { solids: 1, volume: 2000, bbox: [[0, 0, 0], [20, 10, 10]] as [[number, number, number], [number, number, number]] };

/** souborový handle s velikostí (0 = dialog právě založil prázdný soubor) */
const fsHandle = (size: number | null, removable = true) => ({
  kind: "file",
  ...(size === null ? {} : { getFile: vi.fn(async () => ({ size })) }),
  remove: removable ? vi.fn(async () => undefined) : undefined,
});

function deps(o: { hold?: boolean; invalid?: boolean } = {}) {
  let fail!: (e: unknown) => void;
  const held = new Promise<void>((_res, rej) => (fail = rej));
  const d: ExportRunDeps = {
    kernel: {
      check: vi.fn(async () => ({ status: [], paramErrors: [], solid: true })) as never,
      exportFile: vi.fn(async () => {
        if (o.hold) await held;
        return new TextEncoder().encode("ISO-10303-21;\nHEADER;\nENDSEC;\n").buffer;
      }) as never,
      exportStats: vi.fn(async () => ({ model: stats, file: o.invalid ? { ...stats, validExact: false } : stats })) as never,
    },
    doc,
    docKey: () => "k1",
    write: vi.fn(async () => undefined),
    cancelKernel: vi.fn(() => fail(new CadCancelled())),
  };
  return d;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("discardEmptyTarget", () => {
  it("0 B → odstraní; data → nechá; bez getFile / remove → nic nemaže a řekne to", async () => {
    expect(await discardEmptyTarget(null)).toBe("none");
    expect(await discardEmptyTarget({ name: "a", handle: null })).toBe("none");
    const empty = fsHandle(0);
    expect(await discardEmptyTarget({ name: "a", handle: empty })).toBe("removed");
    expect(empty.remove).toHaveBeenCalledTimes(1);
    const existing = fsHandle(1234);
    expect(await discardEmptyTarget({ name: "a", handle: existing })).toBe("kept-existing");
    expect(existing.remove).not.toHaveBeenCalled();
    const unknown = fsHandle(null);
    expect(await discardEmptyTarget({ name: "a", handle: unknown })).toBe("unknown");
    expect(unknown.remove).not.toHaveBeenCalled();
    expect(await discardEmptyTarget({ name: "a", handle: fsHandle(0, false) })).toBe("left-empty");
    expect(await discardEmptyTarget({ name: "a", handle: { getFile: async () => ({ size: 0 }), remove: async () => Promise.reject(new Error("x")) } })).toBe("left-empty");
  });
});

describe("export-run: zrušení a odmítnutí bez 0 B souboru", () => {
  it("zrušení běžícího exportu: prázdný soubor z dialogu se odstraní, záznam to řekne", async () => {
    const t = new RunTracker();
    const d = deps({ hold: true });
    const target = { name: "Deska A.step", handle: fsHandle(0) };
    const h = exportRun(t, { format: "step", label: "STEP", source: "menu", target }, d);
    await tick();
    t.cancel(h.id);
    await expect(h.done).rejects.toSatisfy((e: unknown) => isRunCancelled(e) || e instanceof CadCancelled);
    expect(target.handle.remove).toHaveBeenCalledTimes(1);
    expect(t.get(h.id)!.result).toMatchObject({ written: false, ok: false, removed: true });
    expect(t.get(h.id)!.result?.note).toMatch(/prázdný soubor z dialogu odstraněn/);
  });

  it("zrušení běžícího exportu nad existujícím souborem: soubor zůstane beze změny", async () => {
    const t = new RunTracker();
    const d = deps({ hold: true });
    const target = { name: "existujici.step", handle: fsHandle(5000) };
    const h = exportRun(t, { format: "step", label: "STEP", source: "menu", target }, d);
    await tick();
    t.cancel(h.id);
    await h.done.catch(() => undefined);
    expect(target.handle.remove).not.toHaveBeenCalled();
    expect(t.get(h.id)!.result?.note).toMatch(/existující soubor zůstal beze změny/);
  });

  it("zrušení čekajícího exportu (fronta): prázdný soubor z dialogu se odstraní", async () => {
    const t = new RunTracker();
    let go!: () => void;
    t.enqueue({ kind: "script", source: "console", label: "dlouhý skript" }, () => new Promise<void>((r) => (go = r)));
    const d = deps();
    const target = { name: "Deska A.step", handle: fsHandle(0) };
    const h = exportRun(t, { format: "step", label: "STEP", source: "menu", target }, d);
    t.cancel(h.id);
    await expect(h.done).rejects.toSatisfy(isRunCancelled);
    await tick();
    await tick();
    expect(target.handle.remove).toHaveBeenCalledTimes(1);
    expect(t.get(h.id)!.result).toMatchObject({ written: false, removed: true });
    go();
    await t.idle();
    expect(d.kernel.exportFile).not.toHaveBeenCalled();
  });

  it("odmítnutý neplatný STEP: prázdný cíl se odstraní, existující zůstane", async () => {
    for (const [size, removed] of [[0, true], [777, false]] as const) {
      resetExportChecks();
      const t = new RunTracker();
      const target = { name: "x.step", handle: fsHandle(size) };
      const h = exportRun(t, { format: "step", label: "STEP", source: "menu", target }, deps({ invalid: true }));
      await h.done;
      expect(target.handle.remove).toHaveBeenCalledTimes(removed ? 1 : 0);
      expect(t.get(h.id)).toMatchObject({ state: "error", result: { written: false, ok: false } });
    }
  });
});
