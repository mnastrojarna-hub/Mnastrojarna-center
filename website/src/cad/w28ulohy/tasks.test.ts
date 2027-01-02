/** AU28-15: úloha výpočtu se uloží s modelem a otevřený soubor ji spočítá znovu */
import { beforeAll, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { realKernel, runReal, texts } from "../w26drobnosti/real-run";
import { parseCalcsLine } from "./parse";
import { calcCurrent } from "./tasks";

beforeAll(() => realKernel(), 180_000);
const PART = 'nový díl "Konzola"\nmateriál S355\nkvádr 100 20 10';
const LOAD = "pevnost podpora -X síla +X 0 0 -500";
const doc = (ws: MemoryWorkspace) => ws.present();

it("rozbor: cs, en, de a chybný zápis", () => {
  expect(["výpočty", "calculations rerun u2", "berechnungen löschen alle", "výpočty přepočítat 3"].map(parseCalcsLine)).toEqual([{ do: "list" }, { do: "rerun", id: "u2" }, { do: "delete" }, { do: "rerun", id: "u3" }]);
  expect(parseCalcsLine("pevnost kmity")).toBeNull();
  for (const t of ["výpočty smazat", "výpočty foo", "výpočty přepočítat x1"]) expect(() => parseCalcsLine(t)).toThrow(/výpočty přepočítat/);
});

it("zadání přežije uložení, po změně modelu se ohlásí a přepočet dá jiné číslo", async () => {
  const ws = new MemoryWorkspace();
  await runReal(`${PART}\n${LOAD}\n${LOAD}`, {}, ws);
  expect(doc(ws).calcs).toHaveLength(1); // stejné zadání podruhé = táž úloha
  const t1 = doc(ws).calcs![0];
  expect(t1).toMatchObject({ id: "u1", src: LOAD, op: { k: "strength" } });
  expect(calcCurrent(doc(ws), t1)).toBe(true);

  const ws2 = new MemoryWorkspace();
  ws2.openInTab(JSON.parse(JSON.stringify(doc(ws))));
  const list = await runReal("výpočty", {}, ws2);
  expect([texts(list)].flat(9).join("\n")).toMatch(/u1 · .*platí pro současný model · pevnost/);

  const changed = await runReal('upravit "Kvádr 1" size.2=20\nvýpočty', {}, ws2);
  expect(changed.entries.some((e) => e.code === "calc.stale")).toBe(true);
  const again = await runReal("výpočty přepočítat u1\nvýpočty", {}, ws2);
  expect(again.entries.some((e) => e.code === "calc.stale")).toBe(false);
  const mpa = (kv: string) => Number(/vm\.max=([\d.]+)/.exec(kv)![1]);
  expect(mpa(doc(ws2).calcs![0].kv)).toBeLessThan(mpa(t1.kv) / 2); // dvojnásobná výška = čtvrtinové napětí v ohybu
  await runReal("výpočty smazat vše", {}, ws2);
  expect(doc(ws2).calcs).toBeUndefined();
}, 240_000);

it("zadání číslem plochy: po přečíslování se výpočet zastaví a řekne proč", async () => {
  const ws = new MemoryWorkspace();
  await runReal(`${PART}\npevnost podpora F1 síla F2 0 0 -500`, {}, ws);
  expect(doc(ws).calcs![0].faces?.count).toBe(6);
  await runReal("díra 8 skrz v 50 0", {}, ws);
  const r = await runReal("výpočty přepočítat vše", {}, ws);
  expect(r.entries.find((e) => e.level === "error")?.text).toMatch(/F1, F2.*přečíslovaly/);
}, 240_000);
