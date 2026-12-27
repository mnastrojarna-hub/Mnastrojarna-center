/** Vlna 27: 24 pohonů velké sestavy – nezávislé mechanismy se v kroku řeší zvlášť, výsledek je stejný jako nad celou soustavou. */
import { describe, expect, it } from "vitest";
import type { Pose } from "../mates-kin";
import { solveStep, type Term } from "../motion-quasi";

const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as unknown as Pose["R"];
/** n dvojic: vozík i jede na `target`, druhý díl ho drží ve vzdálenosti 10; `stop` = doraz dvojice 0 */
function run(n: number, known: boolean, stop?: number) {
  let calls = 0;
  const poses = new Map<string, Pose>();
  const vars: { id: string; pivot: [number, number, number] }[] = [];
  const hard: Term[] = [];
  const drive: Term[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b] = [`a${i}`, `b${i}`];
    poses.set(a, { R: I, p: [0, i * 50, 0] });
    poses.set(b, { R: I, p: [10, i * 50, 0] });
    vars.push({ id: a, pivot: [0, i * 50, 0] }, { id: b, pivot: [10, i * 50, 0] });
    const on = known ? { on: [a, b] } : {};
    hard.push({ id: `m${i}`, ...on, r: () => (calls++, [poses.get(b)!.p[0] - poses.get(a)!.p[0] - 10]) });
    if (i === 0 && stop !== undefined) hard.push({ id: "mez", ...on, r: () => [Math.max(0, poses.get(a)!.p[0] - stop)] });
    drive.push({ id: `d${i}`, ...on, r: () => [poses.get(a)!.p[0] - 5 - i] });
  }
  const out = solveStep(poses, vars, { hard, drive, soft: [] });
  return { out, calls: calls / n, x: vars.map((v) => poses.get(v.id)!.p[0]) };
}

describe("nezávislé mechanismy", () => {
  it("stejné polohy a práce na mechanismus neroste s jejich počtem", () => {
    const whole = run(12, false);
    const split = run(12, true);
    expect(split.out).toEqual(whole.out);
    split.x.forEach((x, i) => expect(x).toBeCloseTo(whole.x[i]!, 6));
    expect(split.calls).toBeLessThan(run(1, true).calls * 2);
    expect(whole.calls).toBeGreaterThan(split.calls * 5);
  });
  it("mechanismus na dorazu: tentýž verdikt i viník jako nad celou soustavou", () => {
    const whole = run(4, false, 2);
    const split = run(4, true, 2);
    expect(split.out.status).toBe("stopped");
    expect(split.out.blocking).toEqual(whole.out.blocking);
    expect(split.out.short).toEqual(whole.out.short);
    split.x.forEach((x, i) => expect(x).toBeCloseTo(whole.x[i]!, 6));
  });
});
