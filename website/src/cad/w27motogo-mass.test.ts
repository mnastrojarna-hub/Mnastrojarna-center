/** MG27-04: třídy materiálu mimo kov, vlastní hustota, ruční hmotnost kusu, neznámá hmotnost a neúplný součet. Syntetické díly. */
import { describe, expect, it } from "vitest";
import { MATERIALS } from "@/lib/mesh-metrics";
import { massValue } from "./agent-mass";
import { docToScript } from "./doc-script";
import { densityInfo, massSig, pieceMass } from "./mass-model";
import { MemoryWorkspace } from "./engine/memory-workspace";
import { coded, runReal, texts } from "./w26drobnosti/real-run";
import { asmMass } from "./w26vykres/asm-mass";
import type { CadDoc } from "./types";

const all = (r: Awaited<ReturnType<typeof runReal>>) => texts(r).join("\n");
const active = (ws: MemoryWorkspace) => ws.present();

describe("MG27-04 model hmotnosti", () => {
  it("třída z označení i u starého souboru s výchozí ocelí; ocel a poznaná označení beze změny", () => {
    const rho = (materialName: string | undefined, material = "ocel") => densityInfo({ material, materialName });
    expect(rho("Sklo ESG 6").value).toBe(2.5);
    expect(rho("OSB 3").value).toBe(0.6);
    expect(rho("Smrk C24").value).toBe(0.42);
    expect(rho(undefined)).toMatchObject({ value: 7.85, by: "class" });
    expect(rho("S235JR")).toMatchObject({ value: 7.85, by: "class" });
    expect(rho("Hardox 400")).toMatchObject({ value: null, by: "unknown" });
    expect(rho("Hardox 400", "nerez").by).toBe("assumed");
    expect(rho("?").value).toBeNull();
    expect(new Set(MATERIALS.map((m) => m.id)).size).toBe(MATERIALS.length);
  });
  it("pořadí: hmotnost kusu > vlastní hustota > třída; otisk starých dílů je prázdný", () => {
    expect(pieceMass({ material: "ocel" }, 1e6)).toBeCloseTo(7.85, 9);
    expect(pieceMass({ material: "ocel", density: 0.6 }, 1e6)).toBeCloseTo(0.6, 9);
    expect(pieceMass({ material: "ocel", density: 0.6, massEach: 3.25 }, 1e6)).toBe(3.25);
    expect(pieceMass({ material: "ocel", materialName: "XY-123" }, 1e6)).toBeUndefined();
    expect(massSig({ material: "ocel", materialName: "S235" })).toBe("");
  });
  it("zadání: čárka, tečka, výraz, jednotky, auto; mimo meze s příkladem", () => {
    expect(massValue("density", "0,6")).toBe(0.6);
    expect(massValue("density", "600 kg/m3")).toBe(0.6);
    expect(massValue("density", "(0,5+0.7)/2")).toBe(0.6);
    expect(massValue("massEach", "850 g")).toBe(0.85);
    expect(massValue("massEach", "3,25kg")).toBe(3.25);
    expect(massValue("massEach", "auto")).toBeNull();
    for (const bad of ["0", "-1", "600", "abc", ""]) expect(() => massValue("density", bad), bad).toThrow(/hustota/);
    expect(() => massValue("massEach", "0")).toThrow(/hmotnost/);
  });
});

describe("MG27-04 příkazy", () => {
  it("hustota a hmotnost dílu: stav, kontrola, skript tam a zpět", async () => {
    const ws = new MemoryWorkspace();
    const r = await runReal('nový díl "Deska"\nkvádr 100 100 100\nmateriál XY-123\nhustota 0,6\nkontrola', {}, ws);
    expect(all(r)).toMatch(/m=0\.6kg/);
    expect(coded(r).filter((c) => /error/.test(c))).toEqual([]);
    expect(active(ws)).toMatchObject({ density: 0.6, materialName: "XY-123" });
    const s = docToScript(active(ws)).text;
    expect(s).toMatch(/hustota 0\.6/);
    const back = new MemoryWorkspace();
    await runReal(s, {}, back);
    expect(active(back).density).toBe(0.6);
    // třída zadaná později vlastní hustotu ruší, ruční hmotnost má přednost
    const c = await runReal("materiál hliník\nhmotnost 850 g\nkontrola", {}, ws);
    expect(active(ws).density).toBe(2.7); // třída zvolená k neznámému označení = zadaná hustota
    expect(all(c)).toMatch(/m=0\.85kg/);
    await runReal("hmotnost auto", {}, ws);
    expect(active(ws).massEach).toBeUndefined();
  }, 120_000);
  it("neznámá hustota: m=? u dílu, neúplný součet u sestavy, razítko bez hmotnosti; hmotnost komponenty ho doplní", async () => {
    const ws = new MemoryWorkspace();
    const r = await runReal('nový díl "A"\nkvádr 100 100 100\nnový díl "B"\nkvádr 100 100 10\nmateriál XY-123\nkontrola\nnová sestava "S"\nvložit "A"\nvložit "B" v 200 0 0\nkontrola\nkusovník', {}, ws);
    expect(all(r)).toMatch(/m=\?/);
    expect(all(r)).toMatch(/m\.unknown=1/);
    expect(all(r)).toMatch(/NEÚPLNÁ/);
    const row = (massKg?: number) => ({ name: "B", qty: 1, massKg }) as never;
    expect(asmMass(active(ws), [row()]).massKg).toBeUndefined();
    const h = await runReal('sestava komponenta "B" hmotnost 0,25\nkontrola', {}, ws);
    expect(all(h)).toMatch(/m=8\.1kg/);
    expect(all(h)).not.toMatch(/m\.unknown/);
  }, 120_000);
});
