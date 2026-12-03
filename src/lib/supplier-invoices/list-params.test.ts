import { describe, expect, it } from "vitest";
import { monthOptions, parseListParams, periodRange } from "./list-params";

describe("list-params (filtr + export Faktur dodavatelů)", () => {
  it("konkrétní měsíc RRRR-MM = celý měsíc", () => {
    expect(periodRange("2026-02", "2026-12-03")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(periodRange("2026-11", "2026-12-03")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });
  it("minulý měsíc přes přelom roku", () => {
    expect(periodRange("minuly", "2027-01-10")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });
  it("monthOptions začíná aktuálním měsícem", () => {
    const o = monthOptions("2026-12-03", 3);
    expect(o.map((x) => x.value)).toEqual(["2026-12", "2026-11", "2026-10"]);
  });
  it("parseListParams: stav zaplacené + měsíc → rozsah ve filtru", () => {
    const r = parseListParams(new URLSearchParams("stav=zaplacene&obdobi=2026-11&q=abc"), "2026-12-03");
    expect(r.filter.view).toBe("zaplacene");
    expect(r.filter.from).toBe("2026-11-01");
    expect(r.filter.to).toBe("2026-11-30");
    expect(r.filter.q).toBe("abc");
  });
  it("neznámý stav → vše", () => {
    expect(parseListParams({ stav: "xyz" }, "2026-12-03").filter.view).toBe("vse");
  });
});
