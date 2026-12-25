/** Vlna 26 N20-06: dávka s chybou na řádku 15 → oprava → pokračování bez provedení řádků 1–14; výsledek jako celý běh. */
import { beforeAll, describe, expect, it } from "vitest";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { hostOf, realKernel } from "../w26drobnosti/real-run";
import { browserPoint, browserPoints, continuedText, firstErrorLine, prefixOf, takeBrowserPoint } from "./continue-run";

let kernel: KernelApi;
beforeAll(async () => {
  kernel = (await realKernel()) as unknown as KernelApi;
}, 120_000);

/** totéž co cad-app.tsx: běh s kontrolními body; vrací řádky, které se skutečně provedly */
async function run(ws: MemoryWorkspace, text: string, resume = false) {
  const cont = resume ? takeBrowserPoint(text) : null;
  const points = browserPoints(text, cont?.point);
  const lines: number[] = [];
  const r = await runReport(ws, cont?.text ?? text, hostOf(kernel), { hooks: { opStart: (l) => void (l && lines.push(l)), opEnd: (l, _o, _m, cur) => points.opEnd(l, cur) }, ...(cont ? { resumeAt: cont.point.state } : {}) });
  const at = firstErrorLine(r.entries, r.stopped);
  const p = await points.finish(at);
  browserPoint.set(p ? { ...p, runId: "x", prefix: prefixOf(text, p.next), errorLine: at! } : null);
  return { r, lines };
}
const vol = (r: Awaited<ReturnType<typeof run>>["r"]) => r.docs[0].volume_mm3!;
const HEAD = ['nový díl "Lišta"', "kvádr 200 40 20", ...Array.from({ length: 12 }, (_, i) => `díra 6 skrz v ${12 + 15 * i} 20`)];
const TAIL = ["díra 8 skrz v 192 32", "stav"];

describe("N20-06 pokračování od chyby", () => {
  it("chyba na řádku 15: po opravě se provedou jen řádky 15 a dál; model stejný jako z celého běhu, dokument jeden", async () => {
    expect(HEAD).toHaveLength(14);
    const ws = new MemoryWorkspace();
    const bad = await run(ws, [...HEAD, "díraa 8 skrz v 192 32", ...TAIL].join("\n"));
    expect(firstErrorLine(bad.r.entries)).toBe(15);
    expect(browserPoint.get()).toMatchObject({ next: 15, errorLine: 15 });
    const fixed = [...HEAD, "díra 8 skrz v 192 8", ...TAIL].join("\n");
    const good = await run(ws, fixed, true);
    expect(good.r.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    expect(Math.min(...good.lines)).toBe(15);
    const whole = await run(new MemoryWorkspace(), fixed);
    expect(whole.lines).toHaveLength(17);
    expect(good.r.docs).toHaveLength(1);
    const doc = ws.present();
    expect(doc.features.map((f) => f.type)).toEqual(Array.from({ length: 15 }, (_, i) => (i ? "hole" : "box")));
    expect(vol(good.r)).toBeCloseTo(vol(whole.r)!, 3);
    expect(ws.tabs().filter((t) => t.title === "Lišta")).toHaveLength(1);
    expect(browserPoint.get()).toBeNull();
  }, 120_000);
  it("vada poznaná až při stavbě (zaoblení na řádku 4) vrátí stav před ní, i když další řádky proběhly", async () => {
    const ws = new MemoryWorkspace();
    await run(ws, ['nový díl "Kostka"', "kvádr 30 30 10", "", "zaoblit 50 hrany svislé", "díra 5 skrz v 0 0"].join("\n"));
    expect(browserPoint.get()).toMatchObject({ next: 4, errorLine: 4 });
    const good = await run(ws, ['nový díl "Kostka"', "kvádr 30 30 10", "", "zaoblit 5 hrany svislé", "díra 5 skrz v 0 0"].join("\n"), true);
    expect(good.lines).toEqual([4, 5]);
    expect(ws.present().features.map((f) => f.type)).toEqual(["box", "fillet", "hole"]);
  }, 60_000);
  it("zápis, který se projeví až po vykreslení (aplikace): zbytek skriptu navazuje na kontrolní bod, ne na stav po chybě", async () => {
    class Lazy extends MemoryWorkspace {
      private next: Parameters<MemoryWorkspace["commit"]>[0] | null = null;
      override commit(d: Parameters<MemoryWorkspace["commit"]>[0]) {
        this.next = d;
      }
      async settle() {
        if (this.next) super.commit(this.next);
        this.next = null;
      }
    }
    const ws = new Lazy();
    await run(ws, ["kvádr 100 60 12", "díra 10 skrs v 20 20", "zaoblit 3 hrany svislé"].join("\n"));
    await ws.settle();
    await run(ws, ["kvádr 100 60 12", "díra 10 skrz v 20 20", "zaoblit 3 hrany svislé"].join("\n"), true);
    await ws.settle();
    expect(ws.present().features.map((f) => f.type)).toEqual(["box", "hole", "fillet"]);
  }, 60_000);
  it("změněný řádek před chybou pokračování odmítne a řádek pojmenuje; hotový běh nemá odkud pokračovat", async () => {
    const ws = new MemoryWorkspace();
    await run(ws, ['nový díl "A"', "kvádr 30 30 10", "díraa 5"].join("\n"));
    expect(() => takeBrowserPoint(['nový díl "A"', "kvádr 31 30 10", "díra 5 skrz v 0 0"].join("\n"))).toThrow(/řádek 2 se od minulého běhu změnil/);
    browserPoint.set(null);
    expect(() => takeBrowserPoint("kvádr 1 1 1")).toThrow(/není odkud pokračovat/);
  }, 60_000);
  it("chyba uvnitř bloku skici: bod je před blokem, ne v jeho půlce; řádky „přísně“ platí dál", async () => {
    const ws = new MemoryWorkspace();
    const text = ['nový díl "B"', "kvádr 60 60 10", "skica nahoře", "kružnice 0 0 10", "kružnicee 5 5 1", "vysunout 5"].join("\n");
    await run(ws, text);
    expect(browserPoint.get()?.next).toBeLessThanOrEqual(5);
    const n = browserPoint.get()!.next;
    expect(continuedText(text, n).split("\n").slice(0, n - 1).every((l) => l === "#")).toBe(true);
    expect(continuedText("přísně\nkvádr 1 1 1\nkvádr 2 2 2", 3)).toBe("přísně\n#\nkvádr 2 2 2");
  }, 60_000);
});
