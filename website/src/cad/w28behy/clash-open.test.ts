/** AU28-16: neúplná kontrola kolizí vypíše nevyřešené páry, nikde nevypadá hotová a pokračuje přesně od nich */
import { beforeAll, expect, it } from "vitest";
import { clearInterferenceCache } from "../asm-clash";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole, formatFull, formatShort } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { clearPairGapCache } from "../pair-gap";
import { asmDrawingOpenPointsOf } from "../w25asm17/drawing-open";
import { tool } from "../w26pohyb/clash-fixture";
import { testKit } from "../w26vykres/testkit";

let kit: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => void (kit = await testKit()), 180_000);
const go = async (ws: MemoryWorkspace, ...lines: string[]) => {
  const r = await runReport(ws, lines.join("\n"), { kernel: kit.kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() } as unknown as EngineHost);
  return { r, txt: formatConsole(r), short: formatShort(r) };
};

it("částečná kontrola → výpis párů → pokračování jen ve zbytku", async () => {
  clearInterferenceCache();
  clearPairGapCache();
  const ws = new MemoryWorkspace();
  ws.commit(tool(6));
  const a = await go(ws, "kolize limit 0,001", "kolize seznam bez výsledku", "stav");
  const e = a.r.entries.find((x) => x.code === "clash.incomplete")!;
  const d = e.data as { pairs: number; resolved: number; open: number; items: { a: string; b: string }[] };
  expect(d.open).toBeGreaterThan(0);
  expect(d.resolved + d.open).toBe(d.pairs);
  expect(d.items.length).toBe(Math.min(200, d.open));
  // hláška: kolik, které, proč a čím pokračovat
  expect(e.text).toContain(`${d.open} nemá, protože došel čas`);
  expect(e.text).toContain(`${d.items[0].a} × ${d.items[0].b}`);
  expect(e.text).toContain("kolize pokračovat");
  expect(a.txt).toContain(`Dvojice bez výsledku: ${d.open} z ${d.pairs}`);
  // strojové řádky i stav nesmějí vypadat jako hotová kontrola
  expect(a.short).toMatch(new RegExp(`^D .*clash=\\d+\\(.*open=${d.open}\\)`, "m"));
  expect(a.txt).toContain(`NEÚPLNÉ: ${d.open} dvojic`);
  expect(asmDrawingOpenPointsOf(ws, ws.present()).join()).toContain(`${d.open} dvojic bez výsledku`);

  const b = await go(ws, "kolize pokračovat", "kolize seznam bez výsledku");
  expect(b.r.entries.some((x) => x.code === "clash.incomplete")).toBe(false);
  expect(b.short).not.toMatch(/open=[1-9]/);
  expect(b.txt).toContain("výsledek má všech");
  const whole = new MemoryWorkspace();
  whole.commit(tool(6));
  const c = await go(whole, "kolize");
  const D = (s: string) => /^D .*$/m.exec(s)![0];
  expect(D(formatFull(b.r))).toBe(D(formatFull(c.r))); // stručný protokol smí řádek D kvůli délce vynechat
}, 400_000);
