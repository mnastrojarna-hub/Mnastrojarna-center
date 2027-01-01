/** AU28-24: zamítnutý příkaz výkresu patří dokumentu, ve kterém vznikl – v zakázce i mimo ni */
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { runReport } from "../engine/run-protocol";
import { refusedSheetPoints } from "../w26menu/refused-sheet";
import { testKit } from "../w26vykres/testkit";

const PART = (n: string) => `nový díl "${n}"\nkvádr 60 40 10\ndíra 8 skrz v 20 20\nvýkres auto`;
const BAD = ["výkres tolerance a999 H7", "výkres kóta nesmysl"]; // zamítnutá změna, nečitelný řádek
let kit: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => void (kit = await testKit()), 180_000);
const host = () => ({ kernel: kit.kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() }) as unknown as EngineHost;
const points = (ws: MemoryWorkspace) => Object.fromEntries(ws.listDocs().filter((x) => x.doc.features.length).map((x) => [x.doc.name, refusedSheetPoints(ws, x.doc).length]));

describe.each([["zakázka", 'zakázka začít model "Z"\n'], ["bez zakázky", ""]])("chyba dílu A, díl B v pořádku – %s", (_, head) => {
  it("bod má jen A, oprava A ho zavře, B zůstává beze změny", async () => {
    const ws = new MemoryWorkspace();
    await runReport(ws, `${head}${PART("A")}\n${BAD.join("\n")}\n${PART("B")}\nvýkres export pdf "b.pdf"`, host());
    expect(points(ws)).toEqual({ A: 2, B: 0 });
  }, 180_000);
  it("pozdější oprava A, chyba zůstane v historii běhu", async () => {
    const ws = new MemoryWorkspace();
    const r = await runReport(ws, `${head}${PART("A")}\nmateriál 1.2311\nvýkres razítko materiál="1.2311 58+2 HRC"\n${PART("B")}\nzáložka "A"\nvýkres razítko materiál=1.2311 tvrdost="58+2 HRC"`, host());
    expect(points(ws)).toEqual({ A: 0, B: 0 });
    expect(r.entries.some((e) => e.level === "error" && e.doc === "A")).toBe(true);
  }, 180_000);
});

it("✗ zápisu na pozdějším řádku jiného dílu neznehodnotí dřívější výstup prvního", async () => {
  const r = await runReport(new MemoryWorkspace(), `zakázka začít model "Z"\n${PART("A")}\nvýkres export pdf "a.pdf"\n${PART("B")}\nvýkres kóta nesmysl\nvýkres export pdf "b.pdf"`, host());
  const open = (doc: string) => r.entries.filter((e) => e.code === "drawing.output-working" && e.doc === doc && /není na listu/.test(e.text)).length;
  expect([open("A"), open("B")]).toEqual([0, 1]);
}, 180_000);

it("nový běh zakázky: bod zůstane u A a přejmenování ho neztratí", async () => {
  const ws = new MemoryWorkspace();
  await runReport(ws, `zakázka začít model "Z"\n${PART("A")}\n${BAD[0]}\n${PART("B")}`, host());
  expect(points(ws)).toEqual({ A: 1, B: 0 });
  await runReport(ws, 'záložka "A"\nnázev "A2"\nzáložka "B"', host());
  expect(points(ws)).toEqual({ A2: 1, B: 0 });
}, 180_000);

it("sestava: výkres dokótovat sem nepatří – náhradní výkres kontrola kót bod zavře, ✗ v běhu zůstane", async () => {
  const ws = new MemoryWorkspace();
  const S = `${PART("A")}\nnová sestava "S"\nvložit "A" ukotvit\nvýkres auto\nvýkres dokótovat`;
  await runReport(ws, S, host());
  expect(refusedSheetPoints(ws, ws.present())).toHaveLength(1);
  const ok = new MemoryWorkspace();
  const o = await runReport(ok, `${S}\nvýkres kontrola kót`, host());
  expect(refusedSheetPoints(ok, ok.present())).toEqual([]);
  expect(o.entries.some((e) => e.level === "error" && e.doc === "S")).toBe(true);
}, 180_000);
