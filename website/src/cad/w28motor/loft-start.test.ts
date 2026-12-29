import { describe, expect, it } from "vitest";
import { buildDoc } from "../build";
import { exactCheck } from "../check";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { volumeOf } from "./spline-mass";

/** Tři řezy lopatky (výška, body profilu): všechny bezvadné, srovnání začátků profilů v jádře na nich přesto spadne. */
const CUTS: [number, string][] = [
  [488, "-27.868 -18.269 -24.017 -10.542 -16.658 -1.021 -6.305 8.07 5.587 15.191 16.798 19.782 24.861 22.118 27.803 22.797 28.845 21.462 26.215 20.385 18.955 17.021 8.746 11.148 -2.3 2.944 -12.366 -6.514 -20.342 -15.246 -25.728 -21.007 -28.324 -22.129"],
  [575, "-25.177 -23.17 -21.544 -15.538 -14.749 -5.426 -5.323 5.14 5.397 14.457 15.432 21.44 22.617 25.643 25.232 27.03 26.133 26.16 23.786 24.514 17.295 19.641 8.124 11.823 -1.865 1.801 -11.043 -9.004 -18.37 -18.602 -23.33 -24.954 -25.682 -26.595"],
  [659, "-22.206 -27.226 -18.618 -19.616 -12.255 -8.974 -3.757 2.831 5.633 13.964 14.24 22.915 20.317 28.649 22.515 30.615 23.223 30.081 21.237 27.956 15.706 21.81 7.78 12.346 -1.035 0.78 -9.338 -11.172 -16.12 -21.498 -20.752 -28.321 -22.869 -30.348"],
];

describe("MO28-19: šablonování profilů, které jádro neumí srovnat", () => {
  it("lopatka ze tří řezů vyjde jako platné těleso se správným objemem", async () => {
    await realKernel();
    const ws = new MemoryWorkspace();
    await runReal(['nový díl "L"', ...CUTS.map(([h, p]) => `skica XY odsazení ${h}: spline ${p} uzavřít`), 'šablonovat "Skica 1" "Skica 2" "Skica 3"'].join("\n"), {}, ws);
    const body = (await buildDoc(ws.listDocs().find((x) => x.doc.name === "L")!.doc)).body!;
    expect(exactCheck(body).valid).toBe(true);
    expect(volumeOf(body)).toBeCloseTo(49300.6, 0);
  }, 120_000);
});
