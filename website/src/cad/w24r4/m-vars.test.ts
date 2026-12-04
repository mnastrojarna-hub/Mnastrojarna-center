/**
 * Vlna 24, kolo 4, stopa m – proměnné (protokol TEXT/GUI 4. 12.: NAV-03, NAV-04, NAV-07), přesné scénáře s neutrálními názvy:
 * kvádr 60 × 40 × 10 navázaný X = delka, Y = delka/2, delka = 100 → 100 × 50 × 10.
 *  - NAV-03: přejmenování delka → L přepíše obě vazby, těleso zůstane 100 × 50 (dřív 2× „Neznámá proměnná“ a 60 × 40),
 *  - NAV-04: smazání použité delka dosadí poslední hodnotu – žádná nevyřešená vazba, těleso 100 × 50 (dřív 60 × 40),
 *  - NAV-07: zrušení vazby Y = delka/2 ponechá aktuálních 50 (dřív staré 40) a objem se nezmění.
 * Cesta textem (nové `proměnná přejmenovat`, `proměnná odvázat`, dosavadní `proměnná smazat`) i funkce panelu Proměnné (params.ts).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { deleteVariable, renameVariable, resolveDoc, unbindParam } from "../params";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";
import { emptyDoc, type CadDoc, type Feature } from "../types";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const run = async (text: string) => finalizeReport(await runReport(new MemoryWorkspace(), text, host()), { full: true });
const box = { id: "b1", name: "Kvádr 1", type: "box", size: [60, 40, 10], position: [0, 0, 0], centered: false, mode: "new" };
const base = (): CadDoc => ({ ...emptyDoc(), name: "Deska s proměnnými", features: [box as unknown as Feature], variables: [{ name: "delka", expr: "100" }], bindings: { "b1:size.0": "delka", "b1:size.1": "delka/2" } });
const size = (d: CadDoc) => (resolveDoc(d).doc.features[0] as unknown as { size: number[] }).size;

describe("NAV-03 / NAV-04 / NAV-07 – funkce panelu Proměnné na scénáři 4. 12.", () => {
  it("přejmenovat delka → L: vazby přepsané, 100 × 50", () => {
    const d = renameVariable(base(), "delka", "L");
    expect(d.bindings).toEqual({ "b1:size.0": "L", "b1:size.1": "L/2" });
    expect(resolveDoc(d).errors).toEqual([]);
    expect(size(d).slice(0, 2)).toEqual([100, 50]);
  });
  it("smazat použitou delka: dosazena 100, žádná chyba, 100 × 50", () => {
    const d = deleteVariable(base(), "delka");
    expect(resolveDoc(d).errors).toEqual([]);
    expect(size(d).slice(0, 2)).toEqual([100, 50]);
  });
  it("zrušit vazbu size.1 = delka/2: zůstane 50 (ne uložených 40)", () => {
    const d = unbindParam(base(), "b1:size.1");
    expect(d.bindings).toEqual({ "b1:size.0": "delka" });
    expect((d.features[0] as unknown as { size: number[] }).size[1]).toBe(50);
  });
});

describe("NAV-03 / NAV-04 / NAV-07 – cesta textem, objem z jádra", () => {
  const doc = JSON.stringify(base());
  it("proměnná přejmenovat delka L → 100 × 50 × 10 = 50 cm³, bez chyb vazeb", { timeout: 300_000 }, async () => {
    const r = await run([doc, "proměnná přejmenovat delka L", "proměnné", "kontrola"].join("\n"));
    const full = r.full ?? "";
    expect(full).toMatch(/L2 op.accepted "Deska s proměnnými": proměnná delka přejmenována na L – přepsáno i v: Kvádr 1 · size\.0, Kvádr 1 · size\.1/);
    expect(full).not.toMatch(/Neznámá proměnná|✗ L/);
    expect(full).toMatch(/= L4 check "Deska s proměnnými" part V=50cm3 .*bbox=0,0,0\.\.100,50,10/);
  });
  it("proměnná smazat delka → dosazena 100, 100 × 50 × 10", { timeout: 300_000 }, async () => {
    const r = await run([doc, "proměnná smazat delka", "kontrola"].join("\n"));
    const full = r.full ?? "";
    expect(full).toMatch(/dosazena poslední hodnota 100/);
    expect(full).not.toMatch(/Neznámá proměnná|✗ L/);
    expect(full).toMatch(/= L3 check "Deska s proměnnými" part V=50cm3 .*bbox=0,0,0\.\.100,50,10/);
  });
  it("proměnná odvázat \"Kvádr 1\" size.1 → ponechá 50, objem beze změny", { timeout: 300_000 }, async () => {
    const r = await run([doc, 'proměnná odvázat "Kvádr 1" size.1', "proměnná delka = 80", "kontrola"].join("\n"));
    const full = r.full ?? "";
    expect(full).toMatch(/L2 op.accepted "Deska s proměnnými": vazba size\.1 = delka\/2 u „Kvádr 1“ zrušena – ponechána aktuální hodnota 50/);
    // X dál vázané (80), Y odpojené na 50
    expect(full).toMatch(/= L4 check "Deska s proměnnými" part V=40cm3 .*bbox=0,0,0\.\.80,50,10/);
  });
  it("chybné zadání: nevázaný parametr a neznámá proměnná se odmítnou s výčtem", { timeout: 300_000 }, async () => {
    const r = await run([doc, 'proměnná odvázat "Kvádr 1" size.2', "proměnná přejmenovat sirka S"].join("\n"));
    const full = r.full ?? "";
    expect(full).toMatch(/parametr size\.2 prvku „Kvádr 1“ není vázaný na proměnné – vázané: size\.0, size\.1/);
    expect(full).toMatch(/proměnná „sirka“ není – proměnné: delka/);
  });
});
