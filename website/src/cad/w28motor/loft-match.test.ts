import { describe, expect, it } from "vitest";
import { buildDoc } from "../build";
import { exactCheck } from "../check";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { volumeOf } from "./spline-mass";

/** řezy zkroucené lopatky v různé výšce: [výška, body profilu od náběžné hrany] */
const A = "-153.7 -133.203 -124.819 -94.247 -77.048 -40.823 -16.384 17.57 48.032 71.939 105.315 115.163 144.941 142.596 159.118 151.948 162.678 148.131 149.563 137.64 112.681 107.264 58.815 60.376 -2.712 2.908 -62.397 -56.533 -112.272 -107.702 -146.397 -141.035 -160.898 -150.04";
const B = "-157.098 -78.972 -127.56 -47.76 -78.754 -9.014 -16.766 29.039 49.097 60.381 107.706 82.148 148.268 94.266 162.783 98.051 166.307 91.949 152.842 86.344 114.996 69.522 59.769 41.897 -3.234 5.602 -64.254 -34.128 -115.142 -69.269 -149.87 -91.492 -164.545 -95";
/** tenká náběžná hrana s řídkými body – křivka tam udělá smyčku */
const THIN = "-117.348 -214.89 -92.986 -162.783 -54.418 -85.921 -7.072 3.76 41.803 92.628 84.298 167.403 113.226 217.082 123.488 234.471 125.332 233.491 115.619 215.809 88.112 165.375 47.387 89.659 0.008 -0.004 -46.831 -89.955 -86.488 -166.238 -113.566 -216.901 -124.41 -233.981";

async function run(lines: string[]) {
  await realKernel();
  const ws = new MemoryWorkspace();
  const rep = await runReal(['nový díl "L"', ...lines].join("\n"), {}, ws);
  return { rep: JSON.stringify(rep), built: await buildDoc(ws.listDocs().find((x) => x.doc.name === "L")!.doc) };
}
const area = async (p: string) => volumeOf((await run([`skica XY: spline ${p} uzavřít`, "vysunout 1"])).built.body!);

describe("MO28-21: šablonování hladkých křivek", () => {
  it("zkroucená lopatka má objem podle ploch řezů, ne zlomek", async () => {
    const [a, b] = [await area(B), await area(A)];
    const { built } = await run([`skica XY odsazení 620: spline ${B} uzavřít`, `skica XY odsazení 900: spline ${A} uzavřít`, 'šablonovat "Skica 1" "Skica 2"']);
    expect(exactCheck(built.body!).valid).toBe(true);
    const v = volumeOf(built.body!);
    expect(v).toBeGreaterThan(280 * Math.min(a, b) * 0.95);
    expect(v).toBeLessThan(280 * Math.max(a, b) * 1.05);
  }, 120_000);

  it("profil, který kříží sám sebe, dostane varování s místem", async () => {
    expect((await run([`skica XY: spline ${THIN} uzavřít`, "vysunout 5"])).rep).toMatch(/Křivka profilu kříží sama sebe u X \d/);
    expect((await run([`skica XY: spline ${A} uzavřít`, "vysunout 5"])).rep).not.toContain("kříží sama sebe");
  }, 120_000);
});
