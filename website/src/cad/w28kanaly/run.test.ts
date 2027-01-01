/** SI28-05: příkaz proudění od textu po závěr – otvory dílu, rozdělení průtoku, odmítnuté zadání. */
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";

beforeAll(async () => void (await realKernel()), 60_000);
const lines = (r: { entries: { level: string; code?: string; text: string; detail?: string }[] }) => r.entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.code ?? ""} ${e.text}\n${e.detail ?? ""}`).join("\n");
const data = (t: string, k: string) => new RegExp(`(?:^|\\s)${k.replace(".", "\\.")}="?([^\\s"]+)`).exec(t)?.[1] ?? "";
/** rozvod T: průchozí ⌀10 podél X, shora ⌀8, vedle slepá díra ⌀5 a čep – čep otvor není, slepá díra se nepropojí */
const T = 'nový díl "T"\nkvádr 60 40 30\ndíra 10 skrz směr 1 0 0 v 0 20 15\ndíra 8 hloubka 15 dno ploché v 30 20 30\ndíra 5 hloubka 6 dno ploché v 50 32 30\nválec 6 5 v 10 8 30\n';

describe("příkaz proudění", { timeout: 240_000 }, () => {
  it("otvory: čep se nepočítá, zahloubení je jeden otvor s dírou", async () => {
    const t = lines(await runReal(`${T}proudění otvory`, {}, new MemoryWorkspace()));
    expect(t).not.toMatch(/✗/);
    expect(data(t, "openings")).toBe("4");
    expect([1, 2, 3, 4].map((i) => data(t, `o${i}`).split("/")[2])).toEqual(["d10", "d5", "d8", "d10"]);
    const u = lines(await runReal('nový díl "Z"\nválec 30 40\ndíra 10 skrz v 0 0 40 zahloubení 16 10\nproudění otvory', {}, new MemoryWorkspace()));
    expect([data(u, "openings"), data(u, "o1").split("/")[2], data(u, "o2").split("/")[2]]).toEqual(["2", "d16", "d10"]);
  });
  it("souměrné T dělí průtok napůl, ztráta proti dovolené", async () => {
    const t = lines(await runReal(`${T}proudění olej 46 40 vstup 3 průtok 6 l/min výstup 1 výstup 4 dovoleno 0,5 bar rychle\nproudění olej 46 40 vstup 3 průtok 6 l/min výstup 1 výstup 4 dovoleno 0,01 bar rychle`, {}, new MemoryWorkspace()));
    expect(t).not.toMatch(/✗/);
    const [a, b] = data(t, "out.flow").split(",").map((x) => Number(x.split(":")[1]));
    expect(a + b).toBeCloseTo(6, 2);
    expect(Math.abs(a - b)).toBeLessThan(0.15);
    expect(data(t, "verdict")).toBe("ok");
    expect(data(t, "reliable")).toBe("yes");
    expect(t).toMatch(/flow\.channel-fail .*nad dovolenými/);
    expect(t).toMatch(/zazátkované otvory: 2/);
  });
  it("odmítnuté zadání řekne proč", async () => {
    const no = async (cmd: string) => lines(await runReal(`${T}${cmd}`, {}, new MemoryWorkspace()));
    expect(await no("proudění voda 20 vstup 3 průtok 6 výstup 2 rychle")).toMatch(/✗ .*otvor 2 není s ostatními propojený/);
    expect(await no("proudění voda 20 vstup 3 průtok 6")).toMatch(/✗ .*chybí výstup – vyberte z otvorů 1, 2, 4/);
    expect(await no("proudění voda 20 vstup 9 průtok 6")).toMatch(/✗ .*otvor 9 díl nemá/);
    expect(await no("proudění vzduch 20 vstup 2 průtok 400 výstup 1")).toMatch(/✗ .*rychlosti zvuku/);
    // kanál prořízlý bokem ven: tekutina uteče
    expect(lines(await runReal('nový díl "U"\nkvádr 60 40 30\ndíra 10 skrz směr 1 0 0 v 0 20 15\nválec 200 10 v 30 20 0 odečíst\nproudění voda 20 vstup 1 průtok 6 výstup 2 rychle', {}, new MemoryWorkspace()))).toMatch(/✗/);
  });
});
