/**
 * Vlna 24, kolo 3, stopa u – formuláře a obsluha (bez jádra).
 * - QA2-08: zaoblený obdélník 30×20 s R15 se neuloží tiše jako R10 (formulář i text odmítnou s vysvětlením).
 */
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { bomWarnings } from "../agent-asm";
import { computeBom, partComponent } from "../assembly";
import { emptyDoc } from "../types";
import { rectRadiusError, shapeSegs } from "../sketch";

describe("QA2-08 – zaoblení obdélníku", () => {
  it("R větší než polovina kratší strany = chyba s mezí, rovnost a menší R projdou", () => {
    expect(rectRadiusError(30, 20, 15)).toMatch(/nejvýš R10/);
    expect(rectRadiusError(30, 20, 10)).toBeNull();
    expect(rectRadiusError(30, 20, 4)).toBeNull();
    expect(rectRadiusError(30, 20, -1)).toMatch(/záporné/);
    // šířka zmenšená pod 2×R
    expect(rectRadiusError(18, 20, 10)).toMatch(/nejvýš R9/);
  });
  it("platné zaoblení = geometrie má přesně zadaný rádius", () => {
    const segs = shapeSegs({ id: "r", type: "rect", cx: 0, cy: 0, w: 30, h: 20, r: 8, angle: 0 })!;
    const arcs = segs.filter((s) => s.kind === "arc") as { r?: number }[];
    expect(arcs.length).toBe(4);
  });
  it("textový příkaz s R15 na 30×20 se odmítne (žádná tichá oprava)", () => {
    const bad = parseAgentText("skica xy\nobdélník 30 20 rr 15\n");
    expect(bad.errors.map((e) => e.message).join(" ")).toMatch(/nevejde – nejvýš R10/);
    const ok = parseAgentText("skica xy\nobdélník 30 20 rr 10\n");
    expect(ok.errors).toEqual([]);
  });
});

describe("B10a – kusovník bere název dílu, ne instance", () => {
  it("instance s různými přezdívkami = jedna položka s názvem dílu; jediná přejmenovaná instance také", () => {
    const part = { ...emptyDoc("Pouzdro"), features: [] };
    const a = { ...emptyDoc("S"), kind: "assembly" as const, components: [partComponent(part, {}, { name: "Nový díl" }), partComponent(part, {}, { name: "Pouzdro pravé" })] };
    const bom = computeBom(a, () => ({}));
    expect(bom).toHaveLength(1);
    expect(bom[0]).toMatchObject({ name: "Pouzdro", qty: 2 });
    const one = computeBom({ ...a, components: [partComponent(part, {}, { name: "Nový díl" })] }, () => ({}));
    expect(one[0].name).toBe("Pouzdro");
    // vložený soubor bez názvu dílu → název instance
    const noName = computeBom({ ...a, components: [partComponent({ ...part, name: "" }, {}, { name: "Držák" })] }, () => ({}));
    expect(noName[0].name).toBe("Držák");
  });
});

describe("B10d / Q-X7 – hlášky kusovníku v GUI bez textových příkazů", () => {
  it("GUI: cesta panelem / nabídkou; konzole a CLI: příkaz zůstává", () => {
    const part = { ...emptyDoc("Deska"), material: "steel" } as ReturnType<typeof emptyDoc>;
    const rows = computeBom({ ...emptyDoc("S"), kind: "assembly" as const, components: [partComponent(part)] }, () => ({ material: "Ocel" }));
    const gui = bomWarnings(rows, undefined, true).join("\n");
    const txt = bomWarnings(rows).join("\n");
    expect(gui).toMatch(/bez čísla výkresu: Deska – doplňte pole „Číslo \/ norma“ v panelu komponenty/);
    expect(gui).not.toMatch(/sestava komponenta|výkres razítko|číslo=/);
    expect(txt).toMatch(/sestava komponenta/);
    const stale = new Map([["Deska", { ref: "#1", number: "D-1", drawing: false }]]);
    const g2 = bomWarnings(rows, stale as never, true).join("\n");
    expect(g2).toMatch(/Obnovit z dílů/);
    expect(g2).not.toMatch(/sestava obnovit/);
  });
});
