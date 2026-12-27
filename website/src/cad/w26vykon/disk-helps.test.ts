import { expect, it } from "vitest";
import type { BuildResult } from "../types";
import { diskHelps, HELP_PARTS, HELP_TRIS } from "./disk-helps";

const part = (tris: number) => () => ({ mesh: { triangles: { length: tris * 3 } } }) as unknown as BuildResult;

it("uložení se nabízí, jen když je co ušetřit: hodně různých dílů nebo složité díly; tisíce kusů dvou šroubů ne", () => {
  expect(diskHelps(["sroub", "matice"], part(232))).toBe(false);
  expect(diskHelps(["odlitek"], part(HELP_TRIS))).toBe(true);
  expect(diskHelps(Array.from({ length: HELP_PARTS }, (_, i) => `d${i}`), part(12))).toBe(true);
  expect(diskHelps(["a"], () => null)).toBe(false);
});
