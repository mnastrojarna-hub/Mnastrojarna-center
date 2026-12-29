import { expect, it } from "vitest";
import { runSliced, yieldMain } from "./slices";

it("práce po kouscích pouští mezi kousky ostatní úlohy", async () => {
  let clock = 0;
  const seen: string[] = [];
  const other = yieldMain().then(() => seen.push("vstup"));
  await runSliced([1, 2, 3, 4], (x) => ((clock += 7), seen.push(String(x))), 12, () => clock);
  await other;
  expect(seen.filter((x) => x !== "vstup")).toEqual(["1", "2", "3", "4"]);
  expect(seen.indexOf("vstup")).toBeGreaterThan(-1);
  expect(seen.indexOf("vstup")).toBeLessThan(3); // ne až po celé práci
});
