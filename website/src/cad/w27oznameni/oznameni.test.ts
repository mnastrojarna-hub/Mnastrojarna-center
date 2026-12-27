/** OK27-07, OK27-08: řádky operací, fronta exportů, čekání na výpočet a místo zásobníku. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OutputGate } from "@/components/cad/run-host";
import type { Box } from "../w27okna/place";
import { beginOp, etaMs, fileActions, ops, queueOp } from "./ops";
import { stackSpot } from "./spot";

const clear = () => ops.list().forEach((o) => ops.dismiss(o.id));

describe("průběhy", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    clear();
    vi.useRealTimers();
  });
  it("průběh hlásí nejvýš 4× za sekundu a poslední hodnota se neztratí; stav hned", () => {
    const h = beginOp({ title: "STEP" });
    vi.advanceTimersByTime(300);
    let n = 0;
    const off = ops.subscribe(() => n++);
    for (let i = 1; i <= 100; i++) {
      h.step(i);
      vi.advanceTimersByTime(10);
    }
    expect(n).toBeGreaterThan(1);
    expect(n).toBeLessThanOrEqual(5);
    vi.advanceTimersByTime(300);
    expect(ops.list()[0].pct).toBe(100);
    const before = n;
    h.done({ text: "hotovo" });
    expect(n).toBe(before + 1);
    expect(ops.list()[0]).toMatchObject({ state: "done", text: "hotovo" });
    off();
  });
  it("po konci se stav už nemění a zrušená operace nemá Zrušit", () => {
    const h = beginOp({ title: "a", cancel: () => undefined });
    h.cancelled();
    h.done();
    expect(ops.list()[0].state).toBe("cancelled");
    expect(ops.list()[0].cancel).toBeUndefined();
  });
  it("zbývající čas až od rozumného podílu", () => {
    expect(etaMs(50, 1000)).toBeNull();
    expect(etaMs(undefined, 9000)).toBeNull();
    expect(etaMs(25, 5000)).toBe(15000);
  });
});

describe("fronta", () => {
  afterEach(clear);
  const wait = () => {
    let go!: () => void;
    const p = new Promise<void>((r) => (go = r));
    return { p, go };
  };
  it("tři exporty: jeden běží, dva čekají, všechny doběhnou v pořadí", async () => {
    const log: string[] = [];
    const g = [wait(), wait(), wait()];
    const all = g.map((x, i) => queueOp("t", { title: `soubor ${i}` }, async () => {
      log.push(`start ${i}`);
      await x.p;
      log.push(`konec ${i}`);
      return i;
    }));
    await vi.waitFor(() => expect(log).toEqual(["start 0"]));
    expect(ops.list().map((o) => o.state)).toEqual(["run", "wait", "wait"]);
    g.forEach((x) => x.go());
    expect(await Promise.all(all)).toEqual([0, 1, 2]);
    expect(log).toEqual(["start 0", "konec 0", "start 1", "konec 1", "start 2", "konec 2"]);
    expect(ops.list().every((o) => o.state === "done")).toBe(true);
  });
  it("zrušení čekající úlohy ostatní nezastaví, chyba jedné také ne", async () => {
    const g = wait();
    const ran: number[] = [];
    const a = queueOp("t", { title: "a" }, () => g.p.then(() => Promise.reject(new Error("disk je plný"))));
    const b = queueOp("t", { title: "b" }, async () => void ran.push(2));
    const c = queueOp("t", { title: "c" }, async () => (ran.push(3), 3));
    ops.list()[1].cancel!();
    g.go();
    await expect(a).rejects.toThrow("disk je plný");
    expect(await b).toBeNull();
    expect(await c).toBe(3);
    expect(ran).toEqual([3]);
    expect(ops.list().map((o) => [o.title, o.state])).toEqual([["a", "error"], ["b", "cancelled"], ["c", "done"]]);
    expect(ops.list()[0].text).toBe("disk je plný");
  });
  it("zrušení běžící úlohy: před zápisem ji zastaví alive()", async () => {
    const g = wait();
    let wrote = false;
    const p = queueOp("t", { title: "a" }, async (_h, alive) => {
      await g.p;
      alive();
      wrote = true;
    });
    await vi.waitFor(() => expect(ops.list()[0].state).toBe("run"));
    ops.list()[0].cancel!();
    g.go();
    expect(await p).toBeNull();
    expect(wrote).toBe(false);
  });
  it("PDF se otevře, STEP se uloží znovu, příliš velký soubor se v paměti nedrží", () => {
    const o = { open: () => undefined, save: () => undefined, label: { open: "Otevřít", save: "Uložit znovu" } };
    expect(fileActions({ name: "a.pdf", mime: "application/pdf", data: "x" }, o)[0].id).toBe("open");
    expect(fileActions({ name: "a.dxf", mime: "image/vnd.dxf", data: "x" }, o)[0].id).toBe("save");
    expect(fileActions({ name: "a.step", mime: "application/step", data: new Uint8Array(61 * 1048576) }, o)).toEqual([]);
  });
});

describe("čekání na výpočet", () => {
  it("druhý čekající export první nezruší; stejná akce znovu nahradí svou dřívější", async () => {
    const g = new OutputGate();
    let ready!: () => void;
    const p = new Promise<void>((r) => (ready = r));
    const go = (what: string, title?: string) => g.wait(what, () => true, () => p, title);
    const all = [go("export STL", "STL · a.stl"), go("export OBJ", "OBJ · a.obj"), go("uložení"), go("uložení")];
    expect(g.list().map((w) => w.label)).toEqual(["STL · a.stl", "OBJ · a.obj", "uložení", "uložení"]);
    await expect(all[2]).resolves.toBe(false);
    expect(g.list()).toHaveLength(3);
    ready();
    expect(await Promise.all(all)).toEqual([true, true, false, true]);
    expect(g.state).toBeNull();
  });
  it("Zrušit platí jen pro svůj řádek", async () => {
    const g = new OutputGate();
    let ready!: () => void;
    const p = new Promise<void>((r) => (ready = r));
    const a = g.wait("a", () => true, () => p);
    const b = g.wait("b", () => true, () => p);
    g.list()[0].cancel();
    expect(await a).toBe(false);
    ready();
    expect(await b).toBe(true);
  });
});

describe("místo zásobníku", () => {
  const over = (a: { w: number; h: number }, s: { w: number; h: number }, p: ReturnType<typeof stackSpot>, t: Box[]) => {
    const h = Math.min(s.h, p.h);
    const x = a.w - p.right - s.w;
    const y = a.h - p.bottom - h;
    return x < 0 || y < 0 || t.some((k) => x < k.x + k.w && x + s.w > k.x && y < k.y + k.h && y + h > k.y);
  };
  const pc = { w: 1130, h: 630 };
  it("prázdná plocha: vpravo dole", () => {
    expect(stackSpot(pc, { w: 340, h: 120 }, [])).toEqual({ right: 8, bottom: 8, h: 614 });
  });
  it("vyhne se kostce, tlačítkům přiblížení i oknu", () => {
    const taken = [{ x: 1020, y: 10, w: 100, h: 110 }, { x: 950, y: 590, w: 170, h: 30 }, { x: 760, y: 130, w: 360, h: 300 }];
    for (const h of [52, 120, 300, 500]) expect(over(pc, { w: 340, h }, stackSpot(pc, { w: 340, h }, taken), taken), `${h}`).toBe(false);
  });
  it("telefon s otevřeným listem: zůstane nad ním; přidaný řádek posune jen vršek", () => {
    const tel = { w: 390, h: 540 };
    const taken = [{ x: 0, y: 330, w: 390, h: 210 }, { x: 270, y: 10, w: 115, h: 110 }];
    const a = stackSpot(tel, { w: 374, h: 60 }, taken);
    expect(over(tel, { w: 374, h: 60 }, a, taken)).toBe(false);
    const b = stackSpot(tel, { w: 374, h: 120 }, taken, a);
    expect([b.right, b.bottom]).toEqual([a.right, a.bottom]);
    expect(over(tel, { w: 374, h: 120 }, b, taken)).toBe(false);
  });
  it("vysoký obsah se zkrátí, nic nezakryje", () => {
    const tel = { w: 390, h: 300 };
    const taken = [{ x: 0, y: 0, w: 390, h: 120 }];
    const p = stackSpot(tel, { w: 374, h: 281 }, taken);
    expect(p.h).toBeLessThan(180);
    expect(over(tel, { w: 374, h: 281 }, p, taken)).toBe(false);
  });
});
