/**
 * Vlna 25, A07: kruhové pole odmítlo načtený prvek (import) až chybou stavby – uživatel předem nevěděl, co pole opakovat umí.
 * Teď: pole se zdrojem bez nástrojového tělesa (import, skica, úprava tělesa, potlačený prvek) se odmítne PŘED přidáním do
 * historie s důvodem, výčtem opakovatelných prvků a nativní náhradou (pole komponent v sestavě / nativní prvek); formulář
 * Pole ukáže totéž u prvků historie (pattern-sources.ts). Nativní prvek po importu se opakuje dál.
 * Vlastní syntetická geometrie (kvádr zapsaný do STEP), neutrální názvy.
 */
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { setLang } from "../i18n";
import { memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { writeStepFile } from "../formats/export";
import { patternBlockedSources, patternSourcesError, patternSourceWhy } from "../pattern-sources";
import type { CadDoc, Feature } from "../types";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const b64 = (u: Uint8Array) => Buffer.from(u).toString("base64");
/** díl s jediným prvkem: načtený kvádr 10 × 10 × 10 mimo osu Z */
function importedPart(): CadDoc {
  const step = writeStepFile(r.makeBaseBox(10, 10, 10).translate([40, 0, 0]) as r.Shape3D) as Uint8Array;
  return { app: "mnastrojarna-cad", version: 2, name: "Lopatka", material: "ocel", features: [{ id: "imp1", name: "Import 1", type: "import", fileName: "kvadr.step", format: "step", data: b64(step) } as Feature] } as unknown as CadDoc;
}

describe("A07: pole importovaného prvku – co lze opakovat a proč, před spuštěním", () => {
  it("pravidla: import / skica / úprava tělesa / potlačený → důvod; nástrojové prvky a rozšíření → bez námitky", () => {
    const doc = { name: "Díl" } as CadDoc;
    const f = (type: string, extra: object = {}) => ({ id: type, name: `P-${type}`, type, ...extra }) as unknown as Feature;
    expect(patternSourceWhy(f("import"), doc)).toMatch(/načtené těleso \(import\) – nemá nástrojové těleso.*Náhrada: opakujte celé těleso .* nebo vložte díl „Díl“ do sestavy a použijte pole komponent \(sestava pole "Díl" kruhové N\)/);
    expect(patternSourceWhy(f("sketch"), doc)).toMatch(/skica nebo pomocný prvek bez tělesa/);
    expect(patternSourceWhy(f("fillet"), doc)).toMatch(/upravuje celé těleso/);
    expect(patternSourceWhy(f("extrude", { suppressed: true }), doc)).toMatch(/potlačený/);
    for (const t of ["extrude", "revolve", "hole", "loft", "sweep", "box", "cylinder", "text", "thread", "spring", "ext"]) expect(patternSourceWhy(f(t), doc)).toBeNull();
  });

  it("text: „pole kruhové 4“ po importu → ✗ hned na řádku pole s důvodem a náhradou, pole se do historie nepřidá", { timeout: 180_000 }, async () => {
    const ws = new MemoryWorkspace();
    const inputs = memoryFileSource({ "a.mncad": new TextEncoder().encode(JSON.stringify(importedPart())) });
    const rep = await runReport(ws, 'otevřít "a.mncad"\npole kruhové 4 osa Z', { ...host(), inputs });
    const err = rep.entries.filter((e) => e.level === "error");
    expect(err).toHaveLength(1);
    expect(err[0].line).toBe(2);
    expect(err[0].text).toMatch(/Pole nelze přidat: „Import 1“ je načtené těleso \(import\)/);
    expect(err[0].text).toMatch(/pole komponent \(sestava pole "Lopatka" kruhové N\)/);
    expect(err[0].text).toMatch(/Opakovat lze prvky s nástrojovým tělesem: vysunutí, rotace, díra/);
    // pole se nepřidalo – v dílu zůstal jen import
    expect(ws.present().features.map((x) => x.type)).toEqual(["import"]);
  });

  it("nativní prvek po importu se opakuje dál (válec na kvádru × 4 kolem Z)", { timeout: 180_000 }, async () => {
    const ws = new MemoryWorkspace();
    const inputs = memoryFileSource({ "a.mncad": new TextEncoder().encode(JSON.stringify(importedPart())) });
    const rep = await runReport(ws, 'otevřít "a.mncad"\nválec 2 4 v 45 5 10\npole kruhové 4 osa Z', { ...host(), inputs });
    expect(rep.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    expect(ws.present().features.map((x) => x.type)).toEqual(["import", "cylinder", "pattern"]);
    expect(patternSourcesError(ws.present(), ws.present().features[2])).toBeNull();
  });

  it("formulář Pole: import v historii je mezi prvky, které pole opakovat neumí (s důvodem); skica a nástrojový prvek ne", () => {
    const doc = importedPart();
    const sk = { id: "s1", name: "Skica 1", type: "sketch" } as unknown as Feature;
    const cyl = { id: "c1", name: "Válec 1", type: "cylinder" } as unknown as Feature;
    const blocked = patternBlockedSources(doc, [...doc.features, sk, cyl]);
    expect(blocked.map((x) => x.f.id)).toEqual(["imp1"]);
    expect(blocked[0].why).toMatch(/nemá nástrojové těleso/);
  });
});
