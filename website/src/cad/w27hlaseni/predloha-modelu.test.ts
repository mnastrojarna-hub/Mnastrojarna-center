/**
 * Vlna 27 (hlášení: překreslení z nativního modelu vždy handover.unsourced / BLOKOVÁNO): výkres zdrojového modelu jako
 * předloha – všechny kóty i materiál mají zdroj v předloze, nic se neopisuje do zadání, původ zůstává NATIVNÍ.
 * Jen syntetická geometrie.
 */
import { describe, expect, it } from "vitest";
import { setLang, tr } from "../i18n";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { memoryFileSink } from "../engine/host";
import { hostOf, realKernel, texts } from "../w26drobnosti/real-run";
import { isConfirmOpen } from "../w25k17z/confirm-open";
import { opReplayClass } from "../w25replay/replay-class";
import { lineImports } from "../provenance";
import { parseAgentText } from "../agent";

const GEO = ["kvádr 73,5 41,2 18,7", "díra 8,4 skrz v 12,3 20,6", "materiál S235"];

describe("překreslení podle vlastního modelu", () => {
  it("zdroj → DXF → překreslit → předat HOTOVO: bez handover.unsourced, původ NATIVNÍ", async () => {
    setLang("cs");
    const kernel = await realKernel();
    const sink = memoryFileSink();
    const src = await runScript(new MemoryWorkspace(), ['nový díl "Zdroj"', ...GEO, "výkres A4 pohledy přední,horní", 'výkres razítko číslo="Z-1" kreslil="Test"', "výkres dokótovat", "výkres export dxf"].join("\n"), { ...hostOf(kernel), files: sink });
    const dxf = [...sink.files.entries()].find(([n]) => n.endsWith(".dxf"));
    expect(dxf, texts(src).join("\n")).toBeTruthy();
    const bytes = dxf![1].data as Uint8Array;
    const r = await runScript(new MemoryWorkspace(), ['zakázka začít překreslení "Zdroj"', 'zadání "Překresli díl podle výkresu zdrojového modelu, vše beze změny."', 'nový díl "Zdroj"', ...GEO, 'výkres razítko číslo="Z-1" kreslil="Test"', 'překreslit "zdroj.dxf"', "výkres z modelu", "předat"].join("\n"), hostOf(kernel, { "zdroj.dxf": bytes }));
    const t = texts(r).join("\n");
    expect(r.entries.filter((e) => e.code === "handover.unsourced"), t).toHaveLength(0);
    expect(t).toMatch(/origin=native/);
    expect(t).toMatch(/state=hotovo/);
    expect(t).toMatch(/výkres z modelu: list „List 1“/); // ne „Kontrolní výkres“
  }, 240_000);
  it("překreslit do modelu nic nevnáší, bod listu k potvrzení předání neblokuje", () => {
    setLang("cs");
    for (const l of ['překreslit "x.dxf"', 'vymodelovat podle "x.dxf"']) expect(parseAgentText(l).ops.map(opReplayClass), l).toEqual(["output"]);
    expect(lineImports('otevřít "x.step"')).toEqual(["x.step"]);
    for (const lang of ["cs", "en", "de"] as const) {
      setLang(lang);
      const at = `${tr("List „{0}“", "List: 1")}: `;
      expect(isConfirmOpen(at + tr("{0}K POTVRZENÍ (návrh MNCADu): razítko – chybí {1} (na listu „?“); doplňte výkres razítko číslo=\"…\" kreslil=\"…\" materiál=\"…\"", "", "x")), lang).toBe(true);
      expect(isConfirmOpen(`${at}x`), lang).toBe(false);
    }
    setLang("cs");
  });
});
