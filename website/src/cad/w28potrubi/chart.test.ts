import { expect, it } from "vitest";
import { chartSvg } from "./chart";

const draw = (width: number, y: number) => chartSvg({ x: "x", y: "y", width, height: 230, series: ["80 % otáček", "90 % otáček", "100 % otáček"].map((name) => ({ name, color: "#1f4fd8", pts: [[0, 0], [5, 90], [10, 40]] as [number, number][] })), mark: { x: 5.5, y, text: "bod" } });
it("popisek bodu u horního kraje je pod bodem, ne v legendě", () => {
  const at = (s: string) => [Number(/<circle[^>]*cy="([\d.]+)"/.exec(s)![1]), Number(/y="([\d.]+)"[^>]*>bod</.exec(s)![1])];
  const [c, t] = at(draw(560, 90));
  expect(t).toBeGreaterThan(c);
  expect(t - 12).toBeGreaterThan(28);
  const [c2, t2] = at(draw(560, 40));
  expect(t2).toBeLessThan(c2);
});
it("legenda se vejde i na úzký displej", () => {
  const s = draw(340, 40);
  const k = Number(/scale\(([\d.]+)\)/.exec(s)?.[1] ?? 1);
  const x = Number(/<text x="([\d.]+)"[^>]*>100 % otáček</.exec(s)![1]);
  expect(k * (x + 12 * 6.4)).toBeLessThanOrEqual(340);
  expect(k).toBeGreaterThan(0.9);
});
