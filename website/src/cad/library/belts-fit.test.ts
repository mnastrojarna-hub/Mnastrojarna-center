/** Řemenový převod ze samých normálií: řemen s dopočítanou osovou vzdáleností sedne na dvě řemenice z knihovny a nikde neproniká. */
import { beforeAll, describe, expect, it } from "vitest";
import "../ext/index";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setLang } from "../i18n";
import { realHost } from "../w22/real-host";
import { beltPath } from "./belt-path";
import { beltInfo } from "../gears/tables";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);
const run = async (text: string) => formatConsole(await runScript(new MemoryWorkspace(), `nová sestava "Převod"\n${text}\nkolize`, host()));
const clean = (out: string) => {
  expect(out).not.toMatch(/^✗/m);
  // dosednutí ploch (hlava zubu řemenice na dno mezery řemene) hlásí aplikace jako dotyk, průnik nesmí být žádný
  expect(out).not.toMatch(/⚠.*kolize|skutečné/);
  expect(out).toMatch(/kolize: |Kolize: /);
};

describe("řemen sedne na řemenice z knihovny", () => {
  it.each([
    ["SPA 1250", "SPA", 125, 250, 1250, 10],
    ["SPZ 1000", "SPZ", 100, 160, 1000, 8],
    ["SPB 2000", "SPB", 180, 280, 2000, 12.5],
    ["A 1250 Lw", "A", 100, 200, 1250, 10],
    ["B 1950 Lw", "B", 180, 250, 1950, 12.5],
  ])("klínový %s", async (belt, prof, d1, d2, L, f) => {
    const C = beltPath(L, d1, d2).C;
    clean(await run(`normálie řemenice ${prof} ${d1} v 0 0 ${-f}\nnormálie řemenice ${prof} ${d2} v ${C} 0 ${-f}\nnormálie klínový řemen ${belt} d1=${d1} d2=${d2}`));
  }, 120_000);
  it("násobný 2×SPZ na dvoudrážkové řemenici", async () => {
    const C = beltPath(1000, 100, 160).C;
    clean(await run(`normálie řemenice SPZ 100 v 0 0 -14\nnormálie řemenice SPZ 160 v ${C} 0 -14\nnormálie násobný řemen 2x SPZ 1000 d1=100 d2=160`));
  }, 120_000);
  it("drážkový 6PK 1195", async () => {
    const C = beltPath(1195, 80, 160).C;
    const B = 5 * 3.56 + 5;
    clean(await run(`normálie řemenice 6PK 80 v 0 0 ${-B / 2}\nnormálie řemenice 6PK 160 v ${C} 0 ${-B / 2}\nnormálie drážkový řemen 6PK 1195 d1=80 d2=160`));
  }, 120_000);
  it.each([["5M", 450, 15, 20, 32], ["5M", 600, 15, 20, 40], ["8M", 960, 30, 24, 48], ["3M", 300, 9, 16, 36], ["3M", 300, 9, 30, 30]])("ozubený HTD %s %i: zuby v drážkách řemenic z knihovny", async (k, L, w, z1, z2) => {
    // sudý počet zubů řemene i řemenic → drážka na +X obou řemenic leží proti zubu
    const p = parseInt(k);
    const C = beltPath(L, (z1 * p) / Math.PI, (z2 * p) / Math.PI).C;
    const z = -(15 + (p >= 8 ? 3 : 2)) / 2;
    clean(await run(`normálie řemenice HTD ${k} z ${z1} v 0 0 ${z}\nnormálie řemenice HTD ${k} z ${z2} v ${C} 0 ${z}\nnormálie ozubený řemen HTD ${k} ${L} šířka ${Math.min(w, 15)} z1=${z1} z2=${z2}`));
  }, 120_000);
  it.each([["T5", 500, 15], ["T10", 800, 20], ["AT5", 500, 15], ["AT10", 800, 20], ["XL", 508, 10], ["L", 952.5, 20], ["H", 1270, 20], ["MXL", 203.2, 5], ["S5M", 500, 15], ["S8M", 800, 20], ["R8M", 800, 20], ["2M", 200, 6], ["T2.5", 250, 6], ["XH", 2222.5, 50], ["T20", 2000, 50]])("ozubený %s: řemenice se zubem na +X pootočená o půl rozteče", async (k, L, w) => {
    const p = beltInfo(k)!.p;
    const [z1, z2] = p > 15 ? [20, 30] : [20, 32];
    const C = beltPath(L, (z1 * p) / Math.PI, (z2 * p) / Math.PI).C;
    const ft = p >= 8 ? 1.5 : 1.2;
    const z = -(w + (p >= 8 ? 3 : 2)) / 2 - ft;
    const turn = (n: number) => 180 / n;
    // palcové se v textu značí kódem (100 XL), proto se délka převede
    const len = /^(MXL|XL|L|H|XH)$/.test(k) ? `${Math.round(L / 2.54)} ${k}` : `${k} ${L}`;
    clean(await run(`normálie řemenice ${k} z ${z1} šířka ${w} v 0 0 ${z}\nsestava komponenta #1 otočení 0 0 ${turn(z1)}\nnormálie řemenice ${k} z ${z2} šířka ${w} v ${C} 0 ${z}\nsestava komponenta #2 otočení 0 0 ${turn(z2)}\nnormálie ozubený řemen ${len} šířka ${w} z1=${z1} z2=${z2}`));
  }, 120_000);
});
