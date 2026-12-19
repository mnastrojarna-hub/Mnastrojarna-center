/**
 * Vlna 25 kolo 7 (stopa qr) – drobnosti z cizího agenta (T01–T05) a ver5, každá s testem:
 *  - razítko: výchozí drsnost / hrany z Nastavení firmy jsou ve `výkres stav` i v `předat` označené „výchozí … k potvrzení“;
 *    výslovná hodnota buňky označení odebere;
 *  - `výkres dokótovat`: doplněné kóty značka „+“ a legenda „+ = doplnil výkres dokótovat“, ne „* = vlastní kóta uživatele“;
 *  - `výkres stav` – řádek uložení ISO 286 bez zdvojené značky („H7 H7“);
 *  - `uložit` bez názvu: název projektu = název dokumentu (jako závěr běhu CLI).
 * Neutrální syntetická deska 80 × 50 × 10 s dírou Ø8.
 */
import { describe, expect, it } from "vitest";
import { engine } from "../w25replay/fresh-session";
import { fitLabel } from "./fit-label";
import { projectFileName } from "./project-name";
import { confirmTitleKeys, defaultsLine, isUnconfirmedDefault } from "./title-defaults";
import { marksLegend } from "./fill-mark";
import type { DrawingAnnotation } from "../types";

const PART = ['nový díl "Deska"', "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu"];
/** list bez automatických kót – `výkres dokótovat` má co doplnit */
const BARE = ['nový díl "Deska"', "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres A3 na šířku pohledy přední,horní", "kótovat nic"];
async function run(lines: string[]) {
  const E = await engine(true);
  const w = E.newWorkspace();
  const h = E.host();
  const r = await E.runReport(w, lines.join("\n"), h);
  return { out: E.formatRun(r, { protocol: "full" }), files: [...h.files.files.values()].map((f) => f.file.name) };
}

describe("drobnosti stopy qr (kolo 7)", () => {
  it("fitLabel: značka uložení jen jednou", () => {
    expect(fitLabel("2× Ø6? H7", "H7")).toBe("2× Ø6? H7");
    expect(fitLabel("Ø40", "H7")).toBe("Ø40 H7");
    expect(fitLabel("Ø40 h6", "H7")).toBe("Ø40 h6 H7");
    expect(fitLabel("Ø40 XH7", "H7")).toBe("Ø40 XH7 H7");
  });

  it("projectFileName: název dokumentu (diakritika zůstane), zadaný název má přednost, neplatné znaky pryč", () => {
    expect(projectFileName(undefined, "Příruba")).toBe("Příruba.mncad");
    expect(projectFileName(undefined, "Deska A")).toBe("Deska A.mncad");
    expect(projectFileName("jiny", "Příruba")).toBe("jiny.mncad");
    expect(projectFileName(undefined, 'a/b:c')).toBe("a_b_c.mncad");
    expect(projectFileName(undefined, "  ")).toBe("model.mncad");
  });

  it("title-defaults: nepotvrzený výchozí údaj, potvrzení klíčem", () => {
    const m: Record<string, unknown> = { roughness: "Ra 3,2", edges: "ISO 13715 -0,3", prefDefaults: ["roughness", "edges"] };
    expect(isUnconfirmedDefault(m, "roughness")).toBe(true);
    expect(defaultsLine(m)).toMatch(/drsnost „Ra 3,2“ · hrany „ISO 13715 -0,3“/);
    confirmTitleKeys(m, ["roughness"]);
    expect(isUnconfirmedDefault(m, "roughness")).toBe(false);
    confirmTitleKeys(m, ["edges"]);
    expect(m.prefDefaults).toBeUndefined();
    expect(defaultsLine(m)).toBeNull();
  });

  it("fill-mark: legenda podle značek na listu", () => {
    const d = (o: Partial<DrawingAnnotation>) => ({ id: "x", view: "front", type: "dim", ...o }) as DrawingAnnotation;
    expect(marksLegend([d({ auto: "k" })], "")).toBeNull();
    expect(marksLegend([d({ filled: true })], "")).toBe("  (+ = doplnil výkres dokótovat (ne uživatel))");
    expect(marksLegend([d({}), d({ filled: true })], "")).toBe("  (* = vlastní kóta uživatele · + = doplnil výkres dokótovat (ne uživatel))");
  });

  it("razítko: výchozí drsnost a hrany označené ve výkres stav i v předat; výslovná hodnota označení odebere", async () => {
    const a = await run([...PART, "výkres stav vše", "předat"]);
    expect(a.out).toMatch(/drsnost „Ra 3,2“ \(výchozí z Nastavení firmy – k potvrzení\)/);
    expect(a.out).toMatch(/hrany „ISO 13715 -0,3“ \(výchozí z Nastavení firmy – k potvrzení\)/);
    expect(a.out).toMatch(/Razítko – výchozí údaje z Nastavení firmy – k potvrzení \(zadání je neuvádí\): .*drsnost „Ra 3,2“/);
    const b = await run([...PART, "výkres drsnost Ra 3,2", "výkres hrany ISO 13715 -0,3", "výkres stav vše", "předat"]);
    // po výslovné hodnotě (výpis stavu listu a protokol předání za ní) už označení není
    const after = b.out.slice(b.out.lastIndexOf("Údaje razítka (technické"));
    expect(after).toMatch(/drsnost „Ra 3,2“/);
    expect(after).not.toMatch(/výchozí z Nastavení firmy/);
    expect(after).not.toMatch(/Razítko – výchozí údaje/);
  }, 600_000);

  it("dokótovat: doplněné kóty „+“, legenda bez „vlastní kóta uživatele“; ruční kóta dál „*“", async () => {
    const a = await run([...BARE, "výkres dokótovat", "výkres stav"]);
    expect(a.out).toMatch(/doplněno kót: [1-9]/);
    expect(a.out).toMatch(/\(\+ = doplnil výkres dokótovat \(ne uživatel\)\)/);
    expect(a.out).not.toMatch(/vlastní kóta uživatele/);
    expect(a.out).toMatch(/ \+( ·|$)/m);
    const b = await run([...BARE, "výkres kóta vodorovně pohled přední 0 0 80 0 odsazení 10", "výkres dokótovat", "výkres stav"]);
    expect(b.out).toMatch(/\* = vlastní kóta uživatele · \+ = doplnil výkres dokótovat/);
  }, 600_000);

  it("výkres stav: uložení ISO 286 bez zdvojené značky (H7 H7)", async () => {
    const a = await run([...PART, "výkres tolerance Ø8 H7", "výkres stav vše"]);
    const line = /Uložení ISO 286[^\n]*/.exec(a.out)?.[0] ?? "";
    expect(line, a.out).toMatch(/H7/);
    expect(line).not.toMatch(/H7 H7/);
  }, 600_000);

  it("uložit bez názvu: „Deska A.mncad“ (název dokumentu), ne „Deska_A.mncad“", async () => {
    const a = await run(['nový díl "Příruba"', "kvádr 60 60 10", "uložit"]);
    expect(a.files).toContain("Příruba.mncad");
    expect(a.files).not.toContain("Priruba.mncad");
  }, 600_000);
});
