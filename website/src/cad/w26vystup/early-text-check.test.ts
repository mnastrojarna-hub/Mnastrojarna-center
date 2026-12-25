/**
 * Q26-13 (vlna 26, noční oprava 24. 12.): u velké sestavy se ✗ pravidel textu (názvy, razítko, buňky kusovníku) hlásí
 * PŘED výpočtem geometrie listu – výpočet (kusovník, pohledy) se nespustí, dokud text není v pořádku. Malá sestava a
 * sestava s texty v pořádku se počítají jako dřív.
 */
import { describe, expect, it, vi } from "vitest";
import { newSheet, type DrawingCompute, type DrawingExtras } from "../drawing-agent";
import { EARLY_TEXT_CHECK_COMPONENTS, evaluateSheet } from "../engine/sheet-eval";
import { setLang } from "../i18n";
import type { CadDoc } from "../types";

const part = (name: string) => ({ app: "mnastrojarna-cad", version: 2, name, kind: "part", material: "ocel", features: [] });
/** sestava s `n` komponentami; `bad` = název jedné komponenty od agenta s údajem razítka (tvrdost) */
function asm(n: number, bad: boolean): CadDoc {
  const components = Array.from({ length: n }, (_, i) => ({
    id: `k${i}`,
    name: bad && i === 3 ? "Vložka 58 HRC" : `Dil ${i + 1}`,
    ...(bad && i === 3 ? { textBy: "agent" } : {}),
    source: { kind: "part", doc: part(`Dil ${i + 1}`) },
    placement: { position: [i * 10, 0, 0], rotation: [0, 0, 0] },
  }));
  const doc = { app: "mnastrojarna-cad", version: 2, name: "Celek", kind: "assembly", features: [], components } as unknown as CadDoc;
  return { ...doc, drawings: [{ ...newSheet(doc), by: "agent" }] } as CadDoc;
}
class Computed extends Error {}

describe("Q26-13 – texty listu velké sestavy před výpočtem geometrie", () => {
  it("velká sestava s ✗ textu: nález hned, výpočet listu ani stavba kusovníku se nespustí", async () => {
    setLang("cs");
    const compute = vi.fn(async () => { throw new Computed(); }) as unknown as DrawingCompute;
    const extras = vi.fn(async () => ({}) as DrawingExtras);
    const out = await evaluateSheet(asm(EARLY_TEXT_CHECK_COMPONENTS, true), 0, compute, extras);
    expect(compute).not.toHaveBeenCalled();
    expect(extras).not.toHaveBeenCalled();
    expect(out.length).toBeGreaterThan(0);
    expect(out[0].code).toBe("drawing.note-title-data");
    expect(out[0].level).toBe("error");
    expect(out[0].text).toMatch(/Vložka 58 HRC/);
    expect(out[0].text).toMatch(/geometrie listu sestavy \(30 komponent\) se kvůli tomu nepočítala; po opravě textu se list vyhodnotí celý/);
  });
  it("velká sestava s texty v pořádku a malá sestava s ✗ textu: list se počítá jako dřív", async () => {
    const compute = vi.fn(async () => { throw new Computed(); }) as unknown as DrawingCompute;
    const extras = async () => ({}) as DrawingExtras;
    await expect(evaluateSheet(asm(EARLY_TEXT_CHECK_COMPONENTS, false), 0, compute, extras)).rejects.toBeInstanceOf(Computed);
    await expect(evaluateSheet(asm(EARLY_TEXT_CHECK_COMPONENTS - 1, true), 0, compute, extras)).rejects.toBeInstanceOf(Computed);
    expect(compute).toHaveBeenCalledTimes(2);
  });
});
