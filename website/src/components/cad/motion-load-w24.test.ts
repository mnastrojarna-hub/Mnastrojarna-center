/** U139 / AS-442 (vlna 24): „Přidat“ druhou sílu na tutéž vazbu ji přičte (výslednice), nenahradí původní. */
import { describe, expect, it } from "vitest";
import { addLoad } from "./motion-dynamic-panel";

describe("síly na vazbách – přičtení (U139)", () => {
  it("+10 N a −20 N na tutéž vazbu = −10 N; jiný druh / vazba zvlášť; součet 0 zatížení odebere", () => {
    let l = addLoad([], { mate: "m1", kind: "force", value: 10 });
    l = addLoad(l, { mate: "m1", kind: "force", value: -20 });
    expect(l).toEqual([{ mate: "m1", kind: "force", value: -10 }]);
    l = addLoad(l, { mate: "m1", kind: "torque", value: 2 });
    l = addLoad(l, { mate: "m2", kind: "force", value: 5 });
    expect(l).toHaveLength(3);
    expect(addLoad(l, { mate: "m1", kind: "force", value: 10 })).toHaveLength(2);
  });
});
