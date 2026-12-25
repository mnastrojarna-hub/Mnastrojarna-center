/** Vlna 26 N22-12: nakupovaný díl proti modelu dodavatele – připojovací plochy a natočení i při shodném objemu, totožnost (kód, revize, odkaz). */
import { describe, expect, it } from "vitest";
import { parseSupplyTokens } from "../bom-model";
import type { MemoryFiles } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { setLang } from "../i18n";
import { hostOf, realKernel, texts } from "../w26drobnosti/real-run";
import type { Vec3 } from "../types";
import { attachDiff, attachLines, attachOk, mergeCyls, supplyMissing, type Cyl } from "./supply-check";

const z = (r: number, x: number, y: number): Cyl => ({ r, p: [x, y, 0], d: [0, 0, 1] });
const box = (a: Vec3, b: Vec3) => [a, b] as const;

describe("N22-12 připojovací plochy", () => {
  it("shoda, posunutá díra, půlválce jednou, pootočený model", () => {
    setLang("cs");
    const B = box([0, 0, 0], [60, 40, 10]);
    const M = [z(3, 10, 10), z(3, 50, 30), z(8, 20, 20)];
    expect(mergeCyls([z(3, 10, 10), { r: 3, p: [10, 10, 5], d: [0, 0, -1] }])).toHaveLength(1);
    expect(attachOk(attachDiff(M, M, B, B))).toBe(true);
    const moved = attachDiff(M, [z(3, 10, 10), z(3, 50, 30), z(8, 22, 20)], B, B);
    expect(attachOk(moved)).toBe(false);
    expect(attachLines(moved).join("\n")).toMatch(/shodných 2 z 3.*\n.*chybí nebo jsou jinde: Ø16 osa Z v \[X 22; Y 20\]/);
    // dodavatel má díl pootočený o 180° kolem Z: (x, y) → (60 − x, 40 − y)
    const turned = attachDiff(M, M.map((c) => z(c.r, 60 - c.p[0], 40 - c.p[1])), B, B);
    expect(turned.rotated).toEqual([0, 0, 180]);
  });
  it("příkaz druh: revize a odkaz; co k objednání chybí", () => {
    expect(parseSupplyTokens(["nakupovaný", "katalog", "K-12", "revize", "C", "odkaz", "https://example.com/k12"])).toEqual({ kind: "buy", catalog: "K-12", rev: "C", link: "https://example.com/k12" });
    expect(supplyMissing({ kind: "buy", catalog: "K-12" })).toEqual(["výrobce", "revize modelu", "odkaz"]);
  });
});

describe("N22-12 se skutečným jádrem", () => {
  it("stejný objem, jiná poloha děr → ⚠ supply.mismatch; shodný model a úplné údaje bez ⚠; kontrola sestavy vyjmenuje chybějící údaje", async () => {
    const kernel = (await realKernel()) as unknown as KernelApi;
    const h = hostOf(kernel);
    const flange = (x: number) => ["kvádr 60 40 10", `otvor 6 skrz v ${x} 10`, "otvor 6 skrz v 50 30"];
    await runScript(new MemoryWorkspace(), ['nový díl "Dodavatel"', ...flange(12), "export step"].join("\n"), h);
    const step = [...(h.files as MemoryFiles).files.values()].find((f) => /\.st(e)?p$/i.test(f.file.name))!;
    expect(step).toBeTruthy();
    const full = 'druh nakupovaný katalog "K-12" výrobce "Dodavatel" revize "C" odkaz "https://example.com/k12"';
    const run = (x: number, supply: string) => runScript(new MemoryWorkspace(), ['nový díl "Příruba"', ...flange(x), supply, 'porovnat "ref.step"'].join("\n"), hostOf(kernel, { "ref.step": step.data }));
    const bad = await run(10, 'druh nakupovaný katalog "K-12"');
    const codes = (r: typeof bad) => r.entries.map((e) => e.code);
    expect(codes(bad), texts(bad).join("\n")).toContain("supply.mismatch");
    expect(texts(bad).join("\n")).toMatch(/Ø6 osa Z v \[X 12; Y 10/);
    expect(texts(bad).join("\n")).toMatch(/chybí: výrobce, revize modelu, odkaz/);
    const ok = await run(12, full);
    expect(codes(ok).filter((c) => c?.startsWith("supply.")), texts(ok).join("\n")).toEqual([]);
    const asm = await runScript(new MemoryWorkspace(), ['nový díl "Motor"', "kvádr 60 40 10", 'nová sestava "Celek"', 'vložit "Motor"', 'sestava komponenta "Motor" druh nakupovaný katalog "K-12" revize "C"', "kontrola sestava"].join("\n"), hostOf(kernel));
    expect(texts(asm).join("\n")).toMatch(/nakupovanému dílu „Motor“ chybí: výrobce, odkaz/);
  }, 120_000);
});
