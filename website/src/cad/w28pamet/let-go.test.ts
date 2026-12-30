import { expect, it } from "vitest";
import { letGo } from "./let-go";

it("data výkresu a kolizí se pustí jen před úlohou jiného druhu", async () => {
  expect(letGo("export")).toBeNull();
  expect(letGo("drawing")).toBeNull();
  expect(letGo("drawing")).toBeNull();
  expect(letGo("build")).toBeNull();
  await expect(letGo("interference")).resolves.toBeUndefined();
  expect(letGo("interference")).toBeNull();
  await expect(letGo("drawing")).resolves.toBeUndefined();
  await expect(letGo("export")).resolves.toBeUndefined();
  expect(letGo("exportStats")).toBeNull();
});
