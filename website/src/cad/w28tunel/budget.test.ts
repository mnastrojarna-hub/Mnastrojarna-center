import { expect, it } from "vitest";
import { DESK, deskFor } from "./request";

it("dlouhý výpočet se vejde do pevného limitu běhu, bez limitu má plný rozpočet", () => {
  expect(deskFor(undefined)).toBe(DESK);
  const b = deskFor(180_000, 0);
  expect(b.seconds).toEqual({ quick: 157, normal: 157, fine: 157 });
  expect(deskFor(3_600_000, 0).seconds).toEqual(DESK.seconds);
  expect(deskFor(1000, 0).seconds.normal).toBe(15);
});
