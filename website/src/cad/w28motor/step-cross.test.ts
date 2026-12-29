import { describe, expect, it } from "vitest";
import { buildDoc } from "../build";
import { exactCheck } from "../check";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { refinePcurves } from "../formats/step-pcurves";
import { realKernel, runReal } from "../w26drobnosti/real-run";

const TEXT = `
nový díl "L"
skica počátek 0 0 0 normála 0 -0.997675147 0.068149115 osax 1 0 0: čára -100 1604 100 1604 100 1618 42 1618 42 1640 66 1640 66 1667 -66 1667 -66 1640 -42 1640 -42 1618 -100 1618 uzavřít
rotovat 7.815370788 osa X
skica počátek 0 0 0 normála 0 -0.997682010 0.068048565 osax 1 0 0: čára -100 762 100 762 100 772 -100 772 uzavřít
rotovat 7.803821757 osa X
skica XY odsazení 770: spline -81.382 26.845 -59.86 30.28 -29.094 29.631 5.689 22.819 39.085 10.44 66.38 -4.132 84.102 -15.935 90.226 -20.478 89.279 -24.277 82.872 -20.867 64.42 -11.991 36.216 -1.065 2.052 8.231 -32.992 13.999 -63.198 16.892 -83.325 19.051 -89.752 22.378 uzavřít
skica XY odsazení 1190: spline -82.386 23.44 -61.184 26.744 -30.577 26.403 4.37 20.557 38.26 9.742 66.219 -3.055 84.511 -13.442 90.859 -17.445 90.099 -21.019 83.525 -18.082 64.648 -10.449 35.959 -1.084 1.452 6.831 -33.703 11.694 -63.861 14.148 -83.944 16.107 -90.479 19.232 uzavřít
skica XY odsazení 1606: spline -82.782 21.998 -61.641 25.672 -31.033 25.865 4.01 20.63 38.084 10.408 66.263 -1.899 84.733 -11.966 91.149 -15.856 90.452 -19.443 83.827 -16.622 64.82 -9.319 35.972 -0.456 1.333 6.855 -33.902 11.104 -64.099 13.031 -84.213 14.64 -90.801 17.65 uzavřít
šablonovat "Skica 3" "Skica 4" "Skica 5"
`;

describe("MO28-27: průsečnice hladké lopatky s válcovou plošinou pro STEP", () => {
  it("zpřesní se všechny hrany (dřív jedna zůstala s mezerou 0,003 mm a STEP se nezapsal)", async () => {
    await realKernel();
    const ws = new MemoryWorkspace();
    await runReal(TEXT.trim(), {}, ws);
    const body = (await buildDoc(ws.listDocs().at(-1)!.doc)).body!;
    const res = refinePcurves(body)!;
    expect(res.failed).toBe(0);
    expect(res.curves3d).toBe(2);
    expect(res.devAfter).toBeLessThan(1e-7);
    expect(exactCheck(res.shape as never).valid).toBe(true);
  }, 180_000);
});
