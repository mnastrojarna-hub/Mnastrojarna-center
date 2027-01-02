/** LT28-19 (skutečné jádro): čep v pouzdru stejného průměru – otáčení nesmí v žádné poloze dát falešný průnik větší než pouzdro */
import { beforeAll, expect, it } from "vitest";
import { clearInterferenceCache, interference } from "../asm-clash";
import { emptyDoc, type CadDoc } from "../types";
import { realKernel } from "../w26drobnosti/real-run";
import { strayCentroid } from "./phantom";
import { comp, cyl, part } from "../w26pohyb/clash-fixture";

beforeAll(async () => void (await realKernel()), 60_000);

it("noha s čepem Ø180 v pouzdru Ø180/200: 181 poloh bez průniku", async () => {
  const axisY = (f: ReturnType<typeof cyl>) => ({ ...f, axis: "Y" }) as typeof f;
  const leg = part("Noha", [axisY(cyl("čep", [0, -500, 2200], 90, 1000))]);
  const bush = part("Pouzdro", [axisY(cyl("a", [0, 0, 0], 100, 150)), axisY(cyl("b", [0, 150, 0], 112.5, 9)), axisY(cyl("c", [0, -10, 0], 90, 180, "cut"))]);
  const bad: string[] = [];
  for (let k = 0; k <= 180; k++) {
    const deg = -k / 2;
    const a = (deg * Math.PI) / 180;
    const doc = { ...emptyDoc("S"), kind: "assembly", components: [comp("Pouzdro", bush, [0, 340, 2200]), comp("Noha", leg, [-2200 * Math.sin(a), 0, 2200 * (1 - Math.cos(a))], [0, deg, 0])] } as unknown as CadDoc;
    clearInterferenceCache();
    const r = await interference(doc);
    // tenký dotyk ze zaokrouhlení polohy (jednotky mm³) je v pořádku
    if (r.some((x) => x.volume > 10) || r.stats.undetermined) bad.push(`${deg}°: ${r[0]?.volume ?? "nerozhodnuto"}`);
  }
  expect(bad).toEqual([]);
}, 110_000);

it("čep Ø50 v oku Ø50 tlustém 20 mm: falešný průnik menší než obě tělesa se taky nepočítá, skutečný zůstane", async () => {
  const axisY = (f: ReturnType<typeof cyl>) => ({ ...f, axis: "Y" }) as typeof f;
  const eye = part("Oko", [axisY(cyl("a", [0, 25, 400], 45, 20)), axisY(cyl("b", [0, -60, 400], 25, 120, "cut"))]);
  const pin = part("Čep", [axisY(cyl("c", [0, -45, 400], 25, 110))]);
  const turn = (deg: number, x: number, z: number): [number[], number[]] => {
    const a = (deg * Math.PI) / 180;
    return [[x - 400 * Math.sin(a), 0, z - 400 * Math.cos(a)], [0, deg, 0]];
  };
  const bad: string[] = [];
  const at = async (da: number, db: number, off = 0) => {
    clearInterferenceCache();
    return interference({ ...emptyDoc("S"), kind: "assembly", components: [comp("o", eye, ...turn(da, 397.74 + off, 1401.67)), comp("c", pin, ...turn(db, 397.74, 1401.67))] } as unknown as CadDoc);
  };
  for (let k = 0; k < 240; k++) {
    const r = await at(233.13 - k * 0.7, 53.13 + k * 0.43);
    if (r.some((x) => x.volume > 10) || r.stats.undetermined) bad.push(`${k}: ${r[0]?.volume ?? "nerozhodnuto"}`);
  }
  expect(bad).toEqual([]);
  const real = await at(200, 60, 3);
  expect(real[0]?.volume).toBeGreaterThan(1000);
}, 110_000);

it("těžiště průniku mimo některý z dílů = průnik není (ložisko Ø70 na hřídeli za pohybu: 0,01 mm³ 20 cm vedle)", async () => {
  const r = await import("replicad");
  const a = r.makeCylinder(55, 24, [0, 0, 0], [0, 0, 1]);
  const b = r.makeCylinder(35, 250, [0, 0, 0], [0, 0, 1]);
  const turned = [0, 1, 0, -1, 0, 0, 0, 0, 1, 10, 0, -100] as unknown as Parameters<typeof strayCentroid>[2];
  expect(strayCentroid(a, b, turned, [10, 0, 12])).toBe(false);
  expect(strayCentroid(a, b, turned, [50, 0, 12])).toBe(true); // v ložisku, mimo hřídel
  expect(strayCentroid(a, b, turned, [10, 0, 100])).toBe(true); // v hřídeli, mimo ložisko
  expect(strayCentroid(a, b, turned, undefined)).toBe(false);
});
