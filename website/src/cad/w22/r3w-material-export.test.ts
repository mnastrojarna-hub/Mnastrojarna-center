/**
 * Vlna 24 r3 (stopa w, přenos vlny 22 kola 7b, bod 22g × 22i): označení materiálu jiné třídy než hustota (⚠
 * material.class-conflict) je u `výkres export` nález exportu jako ostatní nálezy listu – zápis není „✓ výkres PDF“
 * nad ⚠ téhož řádku a přísný běh soubor nezapíše (dřív ✓ zápisu a pod ním ⚠).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { MemoryWorkspace } from "../engine/memory-workspace";
import type { Entry } from "../engine/protocol-types";
import { runScript } from "../engine/run";
import type { EngineHost } from "../engine/host";
import { greenThenRed, realHost } from "./real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const at = (entries: readonly Entry[], line: number) => entries.filter((e) => e.line === line);
const BASE = ['nový díl "Deska N"', "kvádr 60 40 10", "materiál ČSN 11 423", "materiál nerez", "výkres A4", "výkres nepředepsané ISO 2768-mK", "výkres export pdf"];

describe("22g × 22i – konflikt třídy materiálu u exportu výkresu", () => {
  it("bez přísného režimu: ℹ zapsáno, nálezy níže + ⚠ material.class-conflict, žádné ✓ zápisu", { timeout: 120_000 }, async () => {
    const r = await runScript(new MemoryWorkspace(), BASE.join("\n"), host());
    const l7 = at(r.entries, 7);
    expect(l7.some((e) => e.level === "ok")).toBe(false);
    expect(l7.some((e) => e.level === "note" && /zapsáno, nálezy níže/.test(e.text))).toBe(true);
    expect(l7.some((e) => e.code === "material.class-conflict" && /^PDF: materiál „ČSN 11 423“ je třídy Ocel/.test(e.text))).toBe(true);
    expect(greenThenRed(r.entries)).toEqual([]);
  });
  it("přísný režim: běh zastaví na konfliktu, výkres se nezapíše", { timeout: 120_000 }, async () => {
    const h = host();
    const r = await runScript(new MemoryWorkspace(), ["přísně", ...BASE].join("\n"), h);
    expect(r.stopped?.code ?? (r as { stop?: { code?: string } }).stop?.code ?? JSON.stringify(r.stopped)).toMatch(/material\.class-conflict/);
    expect(r.entries.some((e) => e.level === "ok" && /výkres PDF/.test(e.text))).toBe(false);
  });
  it("export STEP dílu s konfliktem třídy: soubor se zapíše bez chyby operace (nález patří výkresu a kusovníku)", { timeout: 120_000 }, async () => {
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Deska N"', "kvádr 60 40 10", "materiál ČSN 11 423", "materiál nerez", "export step"].join("\n"), host());
    expect(r.entries.filter((e) => e.level === "error")).toEqual([]);
    expect(at(r.entries, 5).some((e) => /STEP/.test(e.text))).toBe(true);
  });
});
