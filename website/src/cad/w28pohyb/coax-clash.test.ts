/** LT28-19 (skutečné jádro): čep v pouzdru stejného průměru – otáčení nesmí v žádné poloze dát falešný průnik větší než pouzdro */
import { beforeAll, expect, it } from "vitest";
import { clearInterferenceCache, interference } from "../asm-clash";
import { emptyDoc, type CadDoc } from "../types";
import { realKernel } from "../w26drobnosti/real-run";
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
