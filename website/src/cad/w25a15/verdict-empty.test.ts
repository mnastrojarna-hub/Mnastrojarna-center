/**
 * Vlna 25 a15 (A15/A13): prázdná výchozí záložka „Nový díl“ (bez prvků a tělesa) nesmí shodit verdikt platnosti tělesa
 * ověřeného dílu na „unchecked“. Nalezeno při stavbě syntetického kola v CLI: `kontrola přesně` → valid=1 vcheck=exact,
 * ale řádek J hlásil solid=unchecked.
 */
import { describe, expect, it } from "vitest";
import { verdictsOf } from "../engine/agent-state";
import type { DocSummary, RunReport } from "../engine/protocol-types";

const rep = (docs: DocSummary[]): Pick<RunReport, "stopped" | "ok" | "counts" | "docs" | "files" | "entries"> => ({
  ok: true,
  counts: { lines: 1, ops: 1, ok: 1, notes: 0, warnings: 0, errors: 0 },
  docs,
  files: [],
  entries: [],
});
const empty: DocSummary = { ref: "d1", name: "Nový díl", kind: "part", features: { ok: 0, warn: 0, error: 0 } };
const valid: DocSummary = { ref: "d2", name: "Kolo", kind: "part", features: { ok: 14, warn: 0, error: 0 }, solids: 1, valid: true, volume_mm3: 1 };

describe("verdikt platnosti tělesa a prázdná záložka", () => {
  it("prázdná záložka + ověřený díl → valid", () => {
    expect(verdictsOf(rep([empty, valid]), null).solid).toBe("valid");
  });
  it("nekontrolovaný díl zůstane unchecked, neplatný invalid", () => {
    expect(verdictsOf(rep([empty, { ...valid, valid: null }]), null).solid).toBe("unchecked");
    expect(verdictsOf(rep([empty, { ...valid, valid: false }]), null).solid).toBe("invalid");
  });
  it("jen prázdná záložka → none", () => {
    expect(verdictsOf(rep([empty]), null).solid).toBe("none");
  });
});
