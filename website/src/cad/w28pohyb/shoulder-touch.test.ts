/** LT28-19: osazení hřídele Ø78 opřené o ložisko Ø70 – plátek 0,000003 mm je dotyk, ne „šroub v hladké díře“ */
import { expect, it } from "vitest";
import type { ClashDetail } from "../clash-class";
import { applyClashPolicy, staticRuleCtx } from "../clash-rules";
import { emptyDoc, type CadDoc } from "../types";

const at = (depth: number, clashTol?: number) => {
  const d = { ...emptyDoc("S"), kind: "assembly", ...(clashTol !== undefined ? { clashTol } : {}) } as CadDoc;
  const x = { a: "a", b: "b", volume: 0.0075, cls: "undetermined", why: "no-thread-feature", bandCls: "thread", depth } as unknown as ClashDetail;
  return applyClashPolicy([x], d, staticRuleCtx(d))[0].cls;
};

it("plátek pod 0,01 mm je dotyk, pásmo závitu zůstane nerozhodnuté i s větší tolerancí dotyku", () => {
  expect(at(0.000003)).toBe("touch");
  expect(at(0.4)).toBe("undetermined");
  expect(at(0.4, 1)).toBe("undetermined");
  expect(at(0.000003, 0)).toBe("undetermined");
});
