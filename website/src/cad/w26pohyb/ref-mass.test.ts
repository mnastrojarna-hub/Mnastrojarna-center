/** Vlna 26 N20-11: hmotnost předlohy proti vypočtené při předpokládané hustotě – rozdíl nad 1 % = NESHODA s důvodem, nikdy SHODA. */
import { describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { emptyDoc as newDoc, type CadDoc } from "../types";
import { asmMass, assumedDensityParts } from "../w26vykres/asm-mass";
import { buildProtocol, type ProtoCtx } from "../reference/protocol";

const ctx = (o: Partial<ProtoCtx>): ProtoCtx => ({ inv: { items: [{ id: "h1", kind: "mass", value: "38,66 kg", num: 38.66, sheet: "1", read: "sure", src: "auto" }] } as never, control: [] as never, title: {}, texts: [], kind: "part", prints: { model: "a", inv: "b", sheet: "c" }, ...o }) as ProtoCtx;
const rowOf = (o: Partial<ProtoCtx>) => buildProtocol(ctx(o)).rows[0];

describe("N20-11 hmotnost předlohy", () => {
  it("předpokládaná hustota: +2,7 % → NESHODA, do 1 % → CHYBÍ s poznámkou; potvrzená hustota beze změny", () => {
    setLang("cs");
    const a = rowOf({ massAssumedKg: 39.71 });
    expect(a.status).toBe("mismatch");
    expect(a.note).toMatch(/hustota je předpokládaná \(material\.density-assumed\).*vypočteno 39,71 kg, předloha 38,66 kg, rozdíl \+2,7 %/);
    expect(rowOf({ massAssumedKg: 38.7 })).toMatchObject({ status: "missing" });
    expect(rowOf({ massKg: 38.66 }).status).toBe("match");
    expect(rowOf({ massKg: 39.71 }).status).toBe("mismatch");
    expect(rowOf({}).note).toBe("hmotnost modelu není známa");
  });
});

describe("N20-11 hmotnost sestavy proti předloze", () => {
  const part = (name: string, materialName?: string, material?: string) => ({ ...newDoc(name), ...(materialName ? { materialName } : {}), ...(material ? { material } : {}) });
  const asm = (...parts: CadDoc[]): CadDoc => ({ ...newDoc("Sestava"), kind: "assembly", features: [], components: parts.map((d, i) => ({ id: `c${i}`, name: d.name, source: { kind: "part", doc: d }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] }, supply: { kind: "made" } })) as never });
  const rows = (...kg: (number | undefined)[]) => kg.map((massKg, i) => ({ pos: i + 1, name: `D${i + 1}`, qty: 1, massKg })) as never;

  it("díl s neznámým označením materiálu → nepotvrzená hmotnost s názvem dílu, i z podsestavy; samé potvrzené díly beze změny", () => {
    setLang("cs");
    const inner = asm(part("Čep", "XYZ-77", "nerez")); // třída zvolená člověkem, z označení nepotvrzená
    const outer = { ...asm(part("Deska", "1.0570")), components: [...asm(part("Deska", "1.0570")).components!, { id: "s", name: "Pod", source: { kind: "asm", doc: inner }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } }] } as CadDoc;
    expect(assumedDensityParts(outer)).toEqual(["Čep"]);
    expect(asmMass(asm(part("Deska", "1.0570")), rows(38.66))).toEqual({ massKg: 38.66 });
    const m = asmMass(outer, rows(30, 9.71));
    expect(m.massAssumedKg).toBeCloseTo(39.71, 6);
    const a = rowOf(m);
    expect(a.status).toBe("mismatch");
    expect(a.note).toMatch(/hmotnost sestavy je nepotvrzená \(předpokládaná hustota: „Čep“\): vypočteno 39,71 kg, předloha 38,66 kg, rozdíl \+2,7 %/);
    expect(rowOf(asmMass(outer, rows(38.66)))).toMatchObject({ status: "missing" }); // stejné číslo z předpokladu není důkaz
    expect(asmMass(asm(part("Deska", "1.0570")), rows(5, undefined)).massOpen).toBe("bez hmotnosti: „D2“");
    // vlna 27 (MG27-04): nepoznané označení s výchozí ocelí = hmotnost neznámá (žádný předpoklad), součet se do razítka nezapíše
    const unknown = asmMass(asm(part("Deska", "1.0570"), part("Čep", "XYZ-77")), rows(30, undefined));
    expect(assumedDensityParts(asm(part("Čep", "XYZ-77")))).toEqual([]);
    expect(unknown.massKg).toBeUndefined();
    expect(unknown.massOpen).toBe("bez hmotnosti: „D2“");
  });
});
