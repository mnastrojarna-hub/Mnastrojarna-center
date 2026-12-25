/** Vlna 26 N20-11: hmotnost předlohy proti vypočtené při předpokládané hustotě – rozdíl nad 1 % = NESHODA s důvodem, nikdy SHODA. */
import { describe, expect, it } from "vitest";
import { setLang } from "../i18n";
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
