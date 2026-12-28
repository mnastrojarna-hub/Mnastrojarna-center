import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error skript bez typů
import { silentPlaces as places } from "../../../scripts/ticha-mista.mjs";
import { kernelFailMark, kernelFailsSince, kernelIssue } from "./kernel-fails";
import { isBug, noteBug, quiet, watched } from "./quiet";

const silentPlaces = places as () => { file: string; line: number; what: string }[];
/** tichá místa bez záznamu, která jsou v pořádku – samotné hlášení (nesmí volat samo sebe) a text skriptu do stránky */
const ALLOWED = /^src\/(cad|components\/cad)\/w28hlaseni\//;

it("žádné místo v programu nezahodí chybu bez záznamu (nové místo: noteBug nebo quiet z w28hlaseni/quiet.ts)", () => {
  expect(silentPlaces().filter((p) => !ALLOWED.test(p.file)).map((p) => `${p.file}:${p.line} ${p.what.slice(0, 80)}`)).toEqual([]);
});

it("každé pracovní vlákno stránky hlásí svůj pád (new Worker jen přes watched)", () => {
  const bad: string[] = [];
  let n = 0;
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (/\.tsx?$/.test(e.name) && !/\.test\./.test(e.name))
        for (const l of fs.readFileSync(f, "utf8").split("\n")) if (/new (?:Shared)?Worker\(new URL\("/.test(l)) (n++, !/watched\(new Worker\(/.test(l) && bad.push(`${f}: ${l.trim()}`));
    }
  };
  walk(path.resolve(__dirname, "../.."));
  expect(bad).toEqual([]);
  expect(n).toBeGreaterThanOrEqual(6);
});

it("pád vlákna, nenačtené vlákno a nečitelná zpráva se zapíší", () => {
  const mark = kernelFailMark();
  const w = watched(new EventTarget(), "x");
  w.dispatchEvent(Object.assign(new Event("error"), { message: "Uncaught TypeError: a is null" }));
  w.dispatchEvent(new Event("error"));
  w.dispatchEvent(new Event("messageerror"));
  expect(kernelFailsSince(mark)).toEqual([
    { op: "js.worker.x", text: "Uncaught TypeError: a is null" },
    { op: "js.worker.x", text: "the worker did not load" },
    { op: "js.worker.x", text: "a message could not be read" },
  ]);
});

describe("co je chyba programu", () => {
  const thrown = (f: () => unknown) => {
    try {
      f();
    } catch (e) {
      return e;
    }
  };
  it("volání na nedefinovaném, nekonečná rekurze a pád jádra ano", () => {
    expect(isBug(thrown(() => (null as unknown as { x(): void }).x()))).toBe(true);
    const loop = (): number => loop() + 1;
    expect(isBug(thrown(loop))).toBe(true);
    expect(isBug(new WebAssembly.RuntimeError("memory access out of bounds"))).toBe(true);
  });
  it("neplatný JSON, adresa, výpadek sítě, poškozená data a vlastní hláška ne", async () => {
    expect(isBug(thrown(() => JSON.parse("{")))).toBe(false);
    expect(isBug(thrown(() => new URL("::")))).toBe(false);
    expect(isBug(new TypeError("Failed to fetch"))).toBe(false);
    expect(isBug(new Error("kružnice nejde sestrojit"))).toBe(false);
    expect(isBug("text")).toBe(false);
    const bad = new Response(new Blob([new Uint8Array([1, 2, 3, 4])]).stream().pipeThrough(new DecompressionStream("deflate-raw")));
    expect(isBug(await bad.arrayBuffer().catch((e: unknown) => e))).toBe(false);
  });
});

it("zahozená chyba se zapíše s místem, náhrada zůstane a hlášení má vlastní kód", () => {
  const mark = kernelFailMark();
  expect(quiet(new TypeError("Cannot read properties of null (reading 'x')"), "soubor.místo", 5)).toBe(5);
  expect(quiet(new Error("očekávaný nezdar"), "soubor.jinde", null)).toBeNull();
  noteBug(undefined, "nic");
  const got = kernelFailsSince(mark);
  expect(got).toEqual([{ op: "js.soubor.místo", text: "TypeError: Cannot read properties of null (reading 'x')" }]);
  const { report } = kernelIssue(got[0], { source: "cli", version: "t", path: "cli" });
  expect(report.code).toBe("code.swallowed");
  expect(report.operation).toContain("js.soubor");
});
