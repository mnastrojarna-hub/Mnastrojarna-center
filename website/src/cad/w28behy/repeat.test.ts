/** AU28-17: druhé smazání téhož není chyba; překlep a skutečné odmítnutí chybou zůstávají; pořadové číslo se ohlásí */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { testKit } from "../w26vykres/testkit";
import { refusedSheetPoints } from "../w26menu/refused-sheet";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { runReport } from "../engine/run-protocol";
import { formatConsole } from "../engine/protocol";
import type { RunReport } from "../engine/protocol-types";
import type { CadDoc } from "../types";
import { setLang } from "../i18n";
import { goneKeys } from "./repeat";

const P = ['nový díl "A"', "kvádr 60 40 10", "díra 8 skrz v 20 20", "výkres auto"];
const S = [...P, 'nový díl "B"', "kvádr 20 20 10", 'nová sestava "S"', 'vložit "A" ukotvit', 'vložit "B" v 0 0 10', 'sestava vazba shoda "B" F5 "A" F6'];
const BREAK = "výkres přerušení přední x od 20 do 40";
let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => void (run = await testKit()), 180_000);
type R = { r: RunReport; errors: RunReport["entries"]; txt: string; ws: MemoryWorkspace };
const runIn = async (lines: string[], ws: MemoryWorkspace): Promise<R> => {
  const host = { kernel: run.kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() } as unknown as EngineHost;
  const r = await runReport(ws, lines.join("\n"), host);
  return { r, ws, errors: r.entries.filter((e) => e.level === "error"), txt: formatConsole(r) };
};
const errs = (x: R) => x.errors.filter((e) => e.code === "op.failed" || e.code?.startsWith("parse."));
const notes = (x: R, line: number) => x.r.entries.filter((e) => e.line === line && e.code === "msg.note" && /už proběhlo/.test(e.text));

it("hlášky o chybějící položce v seznamu jsou opravdu ty z programu", () => {
  const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(`${d}/${f}`).isDirectory() ? (f === "i18n" ? [] : files(`${d}/${f}`)) : /\.ts$/.test(f) && !/\.test\.ts$|repeat\.ts$/.test(f) ? [`${d}/${f}`] : []));
  const src = files("src/cad").map((f) => readFileSync(f, "utf8")).join("\n");
  expect(goneKeys().filter((k) => !src.includes(JSON.stringify(k)))).toEqual([]);
});

describe("totéž smazání podruhé", () => {
  it.each([
    [[...P, BREAK], "výkres přerušení smazat 1"],
    [P, "výkres smazat a1"],
    [[...P, 'výkres list nový "Druhý"'], 'výkres list smazat "Druhý"'],
    [[...P, 'výkres nový "Mont"'], 'výkres výkresy smazat "Mont"'],
    [P, 'smazat "Díra 1"'],
    [[...P, "proměnná d = 20"], "proměnná smazat d"],
    [S, 'sestava odebrat "B"'],
    [S, "sestava vazba 1 smazat"],
    [[...S, 'sestava svar "A" "B" koutový a5'], "sestava svar 1 smazat"],
  ])("%# %s → %s", async (base, cmd) => {
    const x = await run([...base, cmd, cmd]);
    expect(errs(x).map((e) => e.text)).toEqual([]);
    const n = notes(x, base.length + 2);
    expect(n).toHaveLength(1);
    expect(n[0].text).toContain(`na řádku ${base.length + 1} tohoto běhu`);
    expect(refusedSheetPoints(x.ws, x.doc)).toEqual([]);
  }, 180_000);

  it("další běh téhož okna i soubor s deníkem zakázky", async () => {
    const x = await run(['zakázka začít model "Z"', ...P, 'smazat "Díra 1"']);
    const y = await runIn(['smazat "Díra 1"'], x.ws);
    expect(errs(y)).toEqual([]);
    expect(y.txt).toContain("v předchozím běhu, řádek 6");
    const other = new MemoryWorkspace();
    other.commit(JSON.parse(JSON.stringify(x.ws.present())) as CadDoc);
    const z = await runIn(['smazat "Díra 1"'], other);
    expect(errs(z)).toEqual([]);
    expect(z.txt).toContain("podle deníku zakázky");
  }, 180_000);

  it("anglicky a německy", async () => {
    for (const lang of ["en", "de"] as const) {
      setLang(lang);
      try {
        expect(errs(await run([...P, 'díra 5 skrz v 50 20 název "X1"', 'smazat "X1"', 'smazat "X1"']))).toEqual([]);
      } finally {
        setLang("cs");
      }
    }
  }, 180_000);
});

it("překlep, smazání v jiném dílu téže zakázky a poslední list zůstávají ✗", async () => {
  expect(errs(await run([...P, 'smazat "Díra 7"']))).toHaveLength(1);
  const two = await run(['zakázka začít model "Z"', ...P, 'smazat "Díra 1"', 'nový díl "C"', "kvádr 10 10 10", 'smazat "Díra 1"']);
  expect(errs(two)).toHaveLength(1);
  expect(errs(await run([...P, "výkres list smazat 1"]))).toHaveLength(1);
}, 180_000);

it("pořadové číslo: opakovaný řádek v dalším běhu smaže další položku a řekne to", async () => {
  const x = await run([...S, 'sestava vazba shoda "B" F1 "A" F1', "sestava vazba 1 smazat"]);
  const y = await runIn(["sestava vazba 1 smazat"], x.ws);
  expect(y.txt).toMatch(/Položky se po smazání přečíslovaly.*zpět/);
  const two = await run([...S, 'sestava vazba shoda "B" F1 "A" F1', "sestava vazba 1 smazat", "sestava vazba 1 smazat"]);
  expect(two.txt).not.toMatch(/přečíslovaly/);
}, 180_000);

it("úběr materiálu „kvádr … odebrat“ není mazání: druhý běh nic neohlašuje", async () => {
  const ws = new MemoryWorkspace();
  const cut = "kvádr 20 40 5 v 0 0 5 odebrat";
  await runIn(['nový díl "A"', "kvádr 60 40 10", cut], ws);
  expect((await runIn([cut], ws)).txt).not.toContain("už jednou proběhlo");
});
