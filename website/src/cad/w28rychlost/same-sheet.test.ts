import { expect, it } from "vitest";
import type { DrawingResult } from "../drawing";
import type { CadDoc } from "../types";
import { sheetShare } from "./same-sheet";

it("velký list se pro totéž zadání počítá jednou; změna součástí, popisu nebo voleb ho spočítá znovu", async () => {
  const share = sheetShare();
  let n = 0;
  const made = (count = 20_000) => async () => (n++, { polys: new Array(count) } as unknown as DrawingResult);
  const doc = { name: "S", kind: "assembly", components: new Array(300).fill(0).map((_, i) => ({ id: `c${i}` })), drawings: [] } as unknown as CadDoc;
  const a = await share(doc, { name: "S" }, { sheet: "A3" }, made());
  expect(await share({ ...doc, drawings: [1] } as never, { name: "S" }, { sheet: "A3" }, made())).toBe(a);
  expect(n).toBe(1);
  await share(doc, { name: "T" }, { sheet: "A3" }, made());
  await share(doc, { name: "T" }, { sheet: "A2" }, made());
  await share({ ...doc, components: [...doc.components!] }, { name: "T" }, { sheet: "A2" }, made());
  await share({ ...doc, material: "hliník" } as never, { name: "T" }, { sheet: "A2" }, made());
  expect(n).toBe(5);
  // malý list ani malá sestava se nesdílí
  await share(doc, { name: "M" }, {}, made(10));
  await share(doc, { name: "M" }, {}, made(10));
  expect(n).toBe(7);
});
