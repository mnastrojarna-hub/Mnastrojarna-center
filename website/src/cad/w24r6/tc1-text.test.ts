/**
 * Vlna 24, kolo 6, stopa tc1 – jeden význam slova a JSON řádek příkazu:
 *  - R4O2-1: `prodloužit e1 5` (malé e = entita skici) v zápisu prodloužení plochy = ✗ s oběma zápisy (CS / EN / DE),
 *    `prodloužit E1 5` dál prodlouží plochu a `prodloužit e1 10 20` / `prodloužit e1` zůstanou nástrojem skici;
 *  - R4O2-3: JSON řádek `{"cmd": "…"}` = tentýž textový řádek (dřív „Prvek 1: neznámý typ „““); objekt bez „type“ dostane radu.
 */
import { afterEach, describe, expect, it } from "vitest";
import { cmdJsonLine, parseAgentText } from "../agent";
import { parseSketchToolLine } from "../agent-sketch-tools";
import { setLang } from "../i18n";
import { runText } from "../w24r4/a-helpers";

afterEach(() => setLang("cs"));
const ops = (t: string) => parseAgentText(t);

describe("R4O2-1 – malé e1 je entita skici, hrana plochy velké E", () => {
  it("zápis prodloužení plochy s malým e = ✗ s oběma zápisy (ne nápověda nástroje skici)", () => {
    for (const line of ["prodloužit e1 5", "extend e1 5", "verlängern e1 5", "prodloužit e1 5 G1", "prodloužit e1 e2 5", "prodloužit e1 délka 5"]) {
      const p = ops(`nový díl "Plocha"\n${line}`);
      expect(p.errors, line).toHaveLength(1);
      expect(p.errors[0].line).toBe(2);
      expect(p.errors[0].message, line).toMatch(/malé e1 je entita skici .* hrana plochy se píše velkým E – prodloužit E1 5 \[G1\|G2\]/);
    }
  });
  it("velké E1 dál prodlouží plochu, bod skici a samotné e1 zůstanou nástrojem skici", () => {
    const surf = ops('nový díl "Plocha"\nprodloužit E1 5');
    expect(surf.errors).toEqual([]);
    expect(surf.ops.some((o) => o.k === "feature" && (o.feature as { type: string; ext?: string }).type === "ext")).toBe(true);
    expect(parseSketchToolLine("prodloužit e1 10 20")?.cmd).toMatchObject({ kind: "extend", id: "e1", at: { xy: [10, 20] } });
    expect(parseSketchToolLine("prodloužit e1")?.cmd).toMatchObject({ kind: "extend", id: "e1" });
    expect(parseSketchToolLine("prodloužit e1 u 10 20")?.cmd).toMatchObject({ kind: "extend", id: "e1" });
    // oříznout se netýká
    expect(() => parseSketchToolLine("oříznout e1 5")).toThrow(/oříznout e3/);
  });
  it("samotné prodloužit e1 (bez konce a bodu) = rada nástroje skici i zápis hrany plochy velkým E", async () => {
    const r = await runText("skica XY: úsečka 0 0 10 0; úsečka 30 -10 30 10\nprodloužit e1");
    expect(r.errors.join()).toMatch(/prodloužit e1: chybí konec úsečky – prodloužit e1\.b nebo prodloužit e1 u x y .*hrana plochy se píše velkým E – prodloužit E1 5 \[G1\|G2\]/);
  });
  it("anglicky a německy přeložená hláška", () => {
    setLang("en");
    expect(ops("extend e1 5").errors[0].message).toMatch(/lowercase e1 is a sketch entity .* a surface edge is written with a capital E – extend E1 5/);
    setLang("de");
    expect(ops("verlängern e1 5").errors[0].message).toMatch(/kleines e1 ist ein Skizzenelement .* mit großem E geschrieben – verlängern E1 5/);
  });
});

describe("R4O2-3 – JSON řádek {\"cmd\": \"…\"} = textový řádek", () => {
  it("cmdJsonLine: jen objekt s jediným klíčem cmd (text)", () => {
    expect(cmdJsonLine('{"cmd": "kvádr 10 10 10"}')).toBe("kvádr 10 10 10");
    expect(cmdJsonLine('{"cmd": "a", "x": 1}')).toBeNull();
    expect(cmdJsonLine('{"cmd": 5}')).toBeNull();
    expect(cmdJsonLine('{"type": "box"}')).toBeNull();
    expect(cmdJsonLine('{"cmd": "a"')).toBeNull();
  });
  it("řádky {\"cmd\"} dají tytéž operace jako text, se svým číslem řádku", () => {
    const json = ops('nový díl "J"\nkvádr 10 10 10\n{"cmd": "katalog hledat m8x30"}\n{"cmd": "filtr plocha"}\n{"cmd": "nastavení materiál hliník"}\n{"cmd": "kvádr 20 20 20"}');
    const text = ops('nový díl "J"\nkvádr 10 10 10\nkatalog hledat m8x30\nfiltr plocha\nnastavení materiál hliník\nkvádr 20 20 20');
    expect(json.errors).toEqual([]);
    const strip = (p: ReturnType<typeof ops>) => JSON.stringify(p.ops, (k, v) => (k === "id" ? undefined : v));
    expect(strip(json)).toBe(strip(text));
    expect(json.ops.map((o) => o.line)).toEqual(text.ops.map((o) => o.line));
    // celý vstup jediný {"cmd"} (ne dokument)
    const one = ops('{"cmd": "kvádr 5 5 5"}');
    expect(one.errors).toEqual([]);
    expect(one.ops).toHaveLength(1);
    expect(one.ops[0]).toMatchObject({ k: "feature", line: 1 });
  });
  it("chyba v příkazu = chyba řádku; víc řádků v cmd = ✗; objekt bez type dostane radu", () => {
    const bad = ops('nový díl "A"\n{"cmd": "kvádr 10 10"}');
    expect(bad.errors).toHaveLength(1);
    expect(bad.errors[0].line).toBe(2);
    expect(ops('nový díl "A"\n{"cmd": "kvádr 1 1 1\\nkvádr 2 2 2"}').errors[0].message).toMatch(/nese jeden neprázdný řádek příkazu/);
    const noType = ops('nový díl "A"\n{"příkaz": "kvádr 5 5 5"}');
    expect(noType.errors[0].message).toMatch(/neznámý typ „“.* – JSON řádek je dokument nebo prvek .* \{"cmd": "kvádr 10 10 10"\}/);
    setLang("en");
    expect(ops('nový díl "A"\n{"x": 1}').errors[0].message).toMatch(/a JSON line is a document or a feature/);
  });
});
