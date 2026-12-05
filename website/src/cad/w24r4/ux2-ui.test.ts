/**
 * Vlna 24, kolo 4, stopa ux2 – čistá logika GUI:
 *  U1  formulář rozšíření: souřadnice jen jako doplněk výběru klikem (Střed začátku ×2, Střed úlevy, Bod měřítka, Posun kopie
 *      za poli „od bodu / k bodu“); umístění komponenty dvěma kliky = posun o vektor bod → cíl
 *  U7  hláška listu o tabulkách ozubení radí v okně aplikace tlačítko, ne příkaz (cs / en / de)
 *  U12 dialog Značka svaru skládá tentýž textový příkaz (přečte se zpět na stejná data); chyba běhu se ukáže v dialogu
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import "../ext";
import { getExt } from "../ext/registry";
import { extParamOrder, vecIsComplement, vecRefParam } from "../ext/param-order";
import { placeByPoints } from "@/components/cad/asm-place-pick";
import { asmWeldCommand, runError } from "@/components/cad/asm-weld-dialog";
import { guiAdvice } from "../gui-advice";
import { GEAR_TABLES_MAX } from "../drawing-geartable";
import { parseAgentText } from "../agent";
import { mergeSym, WELD_DEFAULT } from "../asm-weld";
import { symbolData } from "../ext/weld-symbol";
import { emptyDoc, type CadDoc } from "../types";
import { partComponent } from "../assembly";

beforeAll(() => setLang("cs"));
afterAll(() => setLang("cs"));

const keys = (ext: string) => extParamOrder(getExt(ext)!.params!).map((p) => p.key);

describe("U1 – souřadnice rozšíření jen jako doplněk výběru klikem", () => {
  it("Střed začátku (šroubovice ×2) a Střed úlevy (plech): pole odkazem před souřadnicemi, souřadnice jsou doplněk", () => {
    for (const [ext, ref, vec] of [["surf.helix", "positionRef", "position"], ["surf.helixSweep", "positionRef", "position"], ["sheet.relief", "pointRef", "point"], ["adv.scaleAbout", "centerRef", "center"]] as const) {
      const params = getExt(ext)!.params!;
      const k = keys(ext);
      expect(k.indexOf(ref), ext).toBeLessThan(k.indexOf(vec));
      expect(vecIsComplement(params), ext).toBe(true);
      expect(vecRefParam(params, vec)?.key, ext).toBe(ref);
    }
  });
  it("Posun kopie (Znovu použít nástroj) se ukáže až za poli Posun od bodu / k bodu", () => {
    const ext = "adv.combineTool";
    expect(getExt(ext)!.label).toBe("Znovu použít nástroj");
    const k = keys(ext);
    expect(k.indexOf("offset")).toBeGreaterThan(k.indexOf("toRef"));
    expect(k.indexOf("offset")).toBeGreaterThan(k.indexOf("fromRef"));
    expect(vecRefParam(getExt(ext)!.params!, "offset")).toBeNull();
  });
  it("prvek bez výběru bodu klikem: pořadí i plné pole souřadnic beze změny", () => {
    const params = [
      { key: "a", label: "A", kind: "number" as const },
      { key: "v", label: "V", kind: "vec3" as const },
    ];
    expect(extParamOrder(params)).toBe(params);
    expect(vecIsComplement(params)).toBe(false);
  });
  it("umístění komponenty kliknutím: posun o vektor bod komponenty → cílové místo", () => {
    expect(placeByPoints([10, 0, 5], [12, 3, 5], [40, 3, 15])).toEqual([38, 0, 15]);
    expect(placeByPoints([0, 0, 0], [0.1, 0.2, 0.3], [0.3, 0.2, 0.1])).toEqual([0.2, 0, -0.2]);
  });
});

describe("U7 – tabulky ozubení: rada GUI místo příkazu", () => {
  const sentence = (n: number) => `Tabulka ozubení: v dílu je ${n} kol, na list se vejdou tabulky prvních ${GEAR_TABLES_MAX} – další vypište příkazem kolo tabulka vše.`;
  it("česky, anglicky, německy – úryvek příkazu nahrazený tlačítkem panelu výkresu", async () => {
    const { tr } = await import("../i18n");
    for (const lang of ["cs", "en", "de"] as const) {
      setLang(lang);
      const w = tr("Tabulka ozubení: v dílu je {0} kol, na list se vejdou tabulky prvních {1} – další vypište příkazem kolo tabulka vše.", 3, GEAR_TABLES_MAX);
      const g = guiAdvice(w);
      expect(g, lang).not.toMatch(/kolo tabulka vše|gear table all|rad tabelle alle/);
      expect(g, lang).toMatch(lang === "en" ? /“Tables of all gears” button/ : lang === "de" ? /Schaltfläche „Tabellen aller Räder“/ : /tlačítkem „Tabulky všech kol“ v panelu výkresu \(Zobrazení a kóty\)/);
    }
    setLang("cs");
    expect(guiAdvice(sentence(4))).toBe(`Tabulka ozubení: v dílu je 4 kol, na list se vejdou tabulky prvních ${GEAR_TABLES_MAX} – další vypište tlačítkem „Tabulky všech kol“ v panelu výkresu (Zobrazení a kóty).`);
  });
});

describe("U12 – dialog Značka svaru skládá tentýž příkaz", () => {
  const asm: CadDoc = { ...emptyDoc("Rám"), kind: "assembly", components: [partComponent({ ...emptyDoc("Deska") }), partComponent({ ...emptyDoc("Žebro") }, { position: [45, 0, 10] })] };
  const [A, B] = asm.components!;
  it("hrana spoje komponenty A, komponenta B, volby z dialogu → řádek příkazu → stejná data značky", () => {
    const sym = mergeSym(WELD_DEFAULT(), { kind: "fillet", size: 5, length: 50, pitch: 0, allAround: true, field: true, otherSide: false, both: true, process: "135", note: "obě strany „B“" });
    const text = asmWeldCommand(asm, { compId: B.id, label: "E4" }, A.id, sym);
    expect(text).toBe('sestava svar #2 #1 hrana E4 koutový a5 délka 50 kolem montážní oboustranně metoda 135 poznámka "obě strany „B“"');
    const p = parseAgentText(text);
    expect(p.errors).toEqual([]);
    const cmd = (p.ops[0] as unknown as { cmd: { a: string; b: string; ent: unknown; sym: Record<string, unknown> } }).cmd;
    expect([cmd.a, cmd.b, cmd.ent]).toEqual(["#2", "#1", { label: "E4", index: 3, ent: "edge" }]);
    // písmeno velikosti: dialog ho nezadává (výchozí a u koutového), text ho píše výslovně – data značky stejná
    const norm = (x: Record<string, unknown>) => ({ prefix: "a", ...symbolData(x) });
    expect(norm(mergeSym(WELD_DEFAULT(), cmd.sym))).toEqual(norm(sym));
    // poznámka s uvozovkou " → „…“
    const t2 = asmWeldCommand(asm, { compId: A.id }, B.id, mergeSym(WELD_DEFAULT(), { note: 'rozměr 5"' }));
    expect(t2).toBe('sestava svar #1 #2 koutový a4 poznámka „rozměr 5"“');
    expect((parseAgentText(t2).ops[0] as unknown as { cmd: { sym: { note: string } } }).cmd.sym.note).toBe('rozměr 5"');
    expect(asmWeldCommand(asm, { compId: A.id, label: "E2@Díl" }, B.id, WELD_DEFAULT(), "en")).toBe("assembly weld #1 #2 edge E2@Díl fillet a4");
    expect(asmWeldCommand(asm, { compId: A.id }, B.id, mergeSym(WELD_DEFAULT(), { kind: "spot", size: 6 }), "de")).toBe("baugruppe naht #1 #2 punktnaht Ø6");
    expect(parseAgentText("baugruppe naht #1 #2 punktnaht Ø6").errors).toEqual([]);
  });
  it("chyba běhu se ukáže v dialogu jako text pro okno aplikace", () => {
    expect(runError("✓ hotovo\n✗ L1 příkaz selhal: svar: komponenty „A“ a „B“ se nedotýkají")).toBe("příkaz selhal: svar: komponenty „A“ a „B“ se nedotýkají");
    expect(runError("✓ L1 značka svaru 1")).toBeNull();
  });
});
