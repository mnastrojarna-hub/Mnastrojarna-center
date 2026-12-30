/**
 * Rozdělení jádra na dvě části (VE28-11, scripts/rozdel-wasm.mjs). Seznam funkcí první části se sestavuje ze skutečných běhů:
 *   MCAD_PROFIL=1 vitest run src/cad/w28start/profil.test.ts
 * Bez něj zkouška ověří, že seznam patří k nynějšímu jádru, že s první částí jdou jednoduché díly postavit úplně stejně jako
 * s celým jádrem (druhá část se nesmí vyžádat ani jednou) a že první část nikdy nesáhne na data druhé.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
// @ts-expect-error – prostý skript sestavení bez typů
import { readList, split, writeList } from "../../../scripts/rozdel-wasm.mjs";
// @ts-expect-error – prostý skript sestavení bez typů
import { guard, instrument } from "../../../scripts/wasm-zaznam.mjs";
import { splitCore, type CoreNet } from "./core-parts";
import { firstPartOnly } from "./first-ops";
import { FIRST, LATER, LIST, WASM, kernelWith, visit, wasmBytes } from "./jadro-dily";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-jadro-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));
type Parts = { one: Uint8Array; two: Uint8Array; keep: Uint8Array; info: Record<string, number> };

/** instance jádra, které se právě načte */
async function captured<T>(run: () => Promise<T>): Promise<WebAssembly.Instance> {
  const plain = WebAssembly.instantiate;
  let got: WebAssembly.Instance | null = null;
  (WebAssembly as { instantiate: unknown }).instantiate = async (...a: unknown[]) => {
    const r = await (plain as (...x: unknown[]) => Promise<{ instance?: WebAssembly.Instance }>)(...a);
    got ??= r.instance ?? (r as WebAssembly.Instance);
    return r;
  };
  try {
    await run();
  } finally {
    (WebAssembly as { instantiate: unknown }).instantiate = plain;
  }
  return got!;
}

describe.runIf(process.env.MCAD_PROFIL === "1")("sestavení seznamu", () => {
  it("funkce, které volají jednoduché díly", async () => {
    const file = path.join(tmp, "zaznam.wasm");
    fs.writeFileSync(file, instrument(wasmBytes()));
    const inst = await captured(() => kernelWith({ file }));
    for (const doc of Object.values(FIRST)) await visit(doc);
    const mem = new Uint8Array((inst.exports.pouzito as WebAssembly.Memory).buffer);
    writeList(LIST, WASM, [...mem.keys()].filter((i) => mem[i]));
  });
});

describe("jádro po dvou částech", () => {
  const list = readList(LIST, WASM) as number[] | null;
  const parts = () => split(wasmBytes(), list) as Parts;
  const net = (p: Parts, o: Partial<CoreNet> = {}): CoreNet => ({ compile: async (u) => new WebAssembly.Module((u === "1" ? p.one : p.two) as BufferSource), compileSync: () => { throw new Error("druhá část si o sebe řekla uprostřed výpočtu"); }, wait: async () => undefined, ...o });

  it("seznam patří k tomuto jádru; první část je malá", () => {
    expect(list, "jádro se změnilo – MCAD_PROFIL=1 vitest run src/cad/w28start/profil.test.ts").not.toBeNull();
    const p = parts();
    expect(WebAssembly.validate(p.one as BufferSource) && WebAssembly.validate(p.two as BufferSource)).toBe(true);
    expect(p.one.length).toBeLessThan(3_400_000);
  });

  it("jednoduché díly: stejné výsledky jako celé jádro, bez druhé části a bez sahání na její data", async () => {
    await kernelWith({});
    const whole = new Map<string, unknown>();
    for (const [n, doc] of Object.entries(FIRST)) whole.set(n, await visit(doc));
    const p = parts();
    const g = guard(p.one, wasmParts(p), (a: number) => p.keep[a] !== 1, p.keep.length) as { wasm: Uint8Array; map: Uint8Array };
    const never = new Promise<WebAssembly.Module>(() => undefined);
    let asked = 0;
    await captured(async () => {
      const core = splitCore({ one: "1b", two: "2b" }, net(p, {
        compile: async (u) => (u === "1b" ? new WebAssembly.Module(g.wasm as BufferSource) : never),
        compileSync: () => { asked++; throw new Error("druhá část"); },
      }));
      const start = core.start;
      core.start = (i, done, fail) => start(i, (inst) => (new Uint8Array((inst.exports.hlidac as WebAssembly.Memory).buffer).set(g.map), done(inst)), fail);
      await kernelWith({ split: () => core });
    });
    for (const [n, doc] of Object.entries(FIRST)) {
      expect(firstPartOnly({ id: 1, op: "build", doc }), n).toBe(true);
      expect(await visit(doc), n).toEqual(whole.get(n));
    }
    expect(asked).toBe(0);
  });

  it("ostatní díly na druhou část počkají a vyjdou stejně", async () => {
    await kernelWith({});
    const whole = new Map<string, unknown>();
    for (const [n, doc] of Object.entries(LATER)) whole.set(n, await visit(doc));
    const p = parts();
    let fails = 2;
    const waits: number[] = [];
    await kernelWith({ split: () => splitCore({ one: "1", two: "2" }, net(p, {
      compile: async (u) => { if (u === "2" && fails-- > 0) throw new TypeError("Failed to fetch"); return new WebAssembly.Module((u === "1" ? p.one : p.two) as BufferSource); },
      wait: async (ms) => void waits.push(ms),
    })) });
    for (const [n, doc] of Object.entries(LATER)) {
      expect(firstPartOnly({ id: 1, op: "build", doc }), n).toBe(false);
      expect(await visit(doc), n).toEqual(whole.get(n));
    }
    expect(waits).toEqual([300, 1000]);
  });

  it("výpočet, který narazí na chybějící funkci, si druhou část stáhne na místě", async () => {
    const p = parts();
    let asked = 0;
    const core = splitCore({ one: "1c", two: "2c" }, { compile: (u, stop) => (u === "1c" ? Promise.resolve(new WebAssembly.Module(p.one as BufferSource)) : new Promise((_, no) => stop?.addEventListener("abort", () => no(new Error("zrušeno"))))), compileSync: () => (asked++, new WebAssembly.Module(p.two as BufferSource)), wait: async () => undefined });
    await kernelWith({ split: () => ({ ...core, rest: async () => undefined }) });
    const out = await visit(LATER.dira);
    expect(asked).toBe(1);
    await kernelWith({});
    expect(out).toEqual(await visit(LATER.dira));
    await core.rest();
  });

  it("nestažená druhá část: srozumitelná chyba, příště se zkusí znovu; nestažená první: celé jádro", async () => {
    const p = parts();
    let down = true;
    const core = splitCore({ one: "1d", two: "2d" }, net(p, { compile: async (u) => { if (u === "2d" && down) throw new TypeError("Failed to fetch"); return new WebAssembly.Module((u === "1d" ? p.one : p.two) as BufferSource); } }));
    await kernelWith({ split: () => core });
    await expect(visit(LATER.dira)).rejects.toThrow(/připojení/);
    down = false;
    expect((await visit(LATER.dira))[0]).toBeTruthy();
    await kernelWith({ split: () => splitCore({ one: "1e", two: "2e" }, net(p, { compile: async () => { throw new Error("HTTP 404"); } })) });
    expect((await visit(LATER.dira))[0]).toBeTruthy();
  });
});

/** počet těl funkcí původního jádra (za nimi je jen pomocná funkce rozdělení) */
const wasmParts = (p: Parts) => p.info.functions;
