/** KT28-18: klínový a plochý řemen, vlastní kola a kolize článků s okolím v pohybu – se skutečným jádrem, čísla proti ručnímu výpočtu. */
import { beforeAll, describe, expect, it } from "vitest";
import "../ext/index";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setLang } from "../i18n";
import { realHost } from "../w22/real-host";
import { docToScript } from "../doc-script";
import { chainProblems, chainReport } from "./chain-drive";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);
const run = async (ws: MemoryWorkspace, t: string) => formatConsole(await runScript(ws, t, host()));
/** délka kolem dvou kol o poloměrech r1 ≤ r2 (ruční vzorec) */
const around = (r1: number, r2: number, C: number) => {
  const b = Math.asin((r2 - r1) / C);
  return 2 * C * Math.cos(b) + Math.PI * (r1 + r2) + 2 * b * (r2 - r1);
};
const wheels = (d1: number, d2: number, C: number, w = 60) => `nový díl "Buben A"
trubka ${d1} 20 ${w}
nový díl "Buben B"
trubka ${d2} 20 ${w}
nová sestava "Převod"
vložit "Buben A" v 0 0 0
vložit "Buben B" v ${C} 0 0
`;

describe("KT28-18: hladké řemeny po dráze", () => {
  it("plochý 50×3: průměry z tvaru kol, délka a objem podle vzorce, v pohybu stojí na dráze", async () => {
    const ws = new MemoryWorkspace();
    const out = await run(ws, `${wheels(120, 240, 500)}sestava řemen plochý 50x3 "Buben A" "Buben B"\nkolize`);
    expect(out).not.toMatch(/^✗/m);
    const d = ws.present()!;
    const rep = chainReport(d, d.chains![0])!;
    const L = around(60, 120, 500);
    expect(rep.path).toBeCloseTo(L, 6);
    expect(rep.links).toBe(1);
    expect(out).toContain("průměr 120 mm");
    expect(out).toMatch(/kolize: žádný průnik/);
    // objem = 50·3·délka v půli tloušťky (dráha + 2π·1,5)
    const V = 50 * 3 * (L + 2 * Math.PI * 1.5);
    const vol = await run(ws, `hmotnost "${d.components![2].name}"`);
    void vol;
    const built = await host().kernel.asmParts([{ key: "belt", source: d.components![2].source }]);
    expect(built[0].result!.metrics!.volume).toBeCloseTo(V, 0);
    // střed šířky řemene ve středu věnce
    expect(d.components![2].placement.position[2]).toBeCloseTo(30, 6);
    // skript založí totéž
    expect(docToScript(d).text).toMatch(/^sestava řemen plochý 50x3 #1 #2 řemenů 1 délka [\d.]+$/m);
  }, 200_000);
  it("napínák zvenku na hřbetu, převod proti průměrům a posunuté kolo", async () => {
    const ws = new MemoryWorkspace();
    const kl = wheels(120, 240, 500).replace('nová sestava', 'nový díl "Kladka"\ntrubka 60 20 60\nnová sestava');
    const out = await run(ws, `${kl}vložit "Kladka" v 250 125 0\nsestava vazba ozubení "Buben A" Ø20 "Buben B" Ø20 poměr 2,5 druh řemen\nsestava řemen plochý 50x3 vazba 1 napínák "Kladka" zvenku\nkolize`);
    expect(out).not.toMatch(/^✗/m);
    // převod na neutrálním vlákně (v půli 3 mm): 121,5 / 61,5 = 1,9756
    expect(out).toMatch(/převod vazby 2,5 neodpovídá průměrům kol \(1,9756, bez prokluzu\)/);
    expect(out).toMatch(/kolize: žádný průnik/);
    const d = ws.present()!;
    const rep = chainReport(d, d.chains![0])!;
    // napínák prohne horní větev: obvod roste, součet opásání kol mínus napínák = 360°
    expect(rep.path).toBeGreaterThan(around(60, 120, 500));
    const sum = d.chains![0].wheels.reduce((a, w, i) => a + (w.out ? -1 : 1) * rep.wrap[i], 0);
    expect(sum).toBeCloseTo(360, 6);
    const built = await host().kernel.asmParts([{ key: "belt2", source: d.components!.at(-1)!.source }]);
    expect(built[0].result!.metrics!.volume).toBeCloseTo(150 * (rep.path + 2 * Math.PI * 1.5), 0);
    const moved = { ...d, components: d.components!.map((c) => (c.name === "Kladka" ? { ...c, placement: { ...c.placement, position: [250, 120, 0] as [number, number, number] } } : c)) };
    expect(chainProblems(chainReport(moved, d.chains![0])!).join(" ")).toMatch(/posunula o 5 mm – zadej řemen znovu/);
  }, 200_000);
  it("vlastní ozubená řemenice potřebuje zuby; bez druhu hláška řekne, jak ho zadat", async () => {
    const ws = new MemoryWorkspace();
    const out = await run(ws, `${wheels(31, 63, 100, 15)}sestava řetěz "Buben A" "Buben B"\nsestava řemen 5M "Buben A" "Buben B"\nsestava řemen 5M "Buben A" z 20 mezera 0 "Buben B" z 40 mezera 0`);
    expect(out).toMatch(/vlastní kolo potřebuje druh: sestava řetěz 08B/);
    expect(out).toMatch(/u ozubeného řemene 5M zadej počet zubů za kolem: z 24/);
    const d = ws.present()!;
    const rep = chainReport(d, d.chains![0])!;
    expect(rep.path).toBeCloseTo(around(50 / Math.PI, 100 / Math.PI, 100), 6);
    expect(docToScript(d).text).toMatch(/^sestava řemen 5M #1 z 20 mezera 0 #2 z 40 mezera 0 článků \d+$/m);
  }, 200_000);
  it("klínový SPA na řemenicích z normálií: 2 řemeny v drážkách, bez průniku; zadaná délka řekne posun osy", async () => {
    const ws = new MemoryWorkspace();
    const out = await run(ws, `nová sestava "P"\nnormálie řemenice SPA 125 v 0 0 0\nnormálie řemenice SPA 250 v 320 0 0\nsestava řemen klínový SPA #1 d 125 #2 d 250 řemenů 2\nkolize`);
    expect(out).not.toMatch(/^✗/m);
    const d = ws.present()!;
    expect(d.components).toHaveLength(4);
    const rep = chainReport(d, d.chains![0])!;
    expect(rep.path).toBeCloseTo(around(62.5, 125, 320), 6);
    expect(Math.abs(d.components![3].placement.position[2] - d.components![2].placement.position[2])).toBeCloseTo(15, 6);
    expect(out).not.toMatch(/skutečné [1-9]/);
    const out2 = await run(ws, `sestava řemen klínový SPA #1 d 125 #2 d 250 délka 1250`);
    const rep2 = chainReport(ws.present()!, ws.present()!.chains![0])!;
    expect(ws.present()!.chains).toHaveLength(1);
    expect(rep2.slack).toBeCloseTo(1250 - around(62.5, 125, 320), 6);
    expect(around(62.5, 125, 320 + rep2.tension!.move)).toBeCloseTo(1250, 4);
    expect(out2).toMatch(/posuň „.*“ o [\d,]+ mm/);
  }, 200_000);
  it("vlastní řetězové kolo: zuby z lůžek válečků, 60 článků, v pohybu článek narazí do zarážky v dráze a kryt mimo ne", async () => {
    const ws = new MemoryWorkspace();
    const r = 12.7 / (2 * Math.sin(Math.PI / 17));
    const wheel = (n: string, a0: number) => `nový díl "${n}"\ntrubka ${2 * r + 4} 20 7.2\nválec 8.7 7.2 v ${r * Math.cos(a0)} ${r * Math.sin(a0)} 0 odečíst\npole kruhové 17\n`;
    const out = await run(ws, `${wheel("Kolo A", 0)}${wheel("Kolo B", 0.1)}nový díl "Rám"\nválec 20 40 v 0 0 -20\nválec 20 40 v 273.05 0 -20\nkvádr 300 20 5 v -10 -10 -30\nnový díl "Zarážka"\nkvádr 4 4 30\nnová sestava "Ř"\nvložit "Rám" v 0 0 0 ukotvit\nvložit "Kolo A" v 0 0 0\nvložit "Kolo B" v 273.05 0 0\nvložit "Zarážka" v 136 ${r + 1} -10\nvložit "Zarážka" v 136 0 -10\nsestava vazba závěs "Kolo A" Ø20 "Rám" Ø20\nsestava vazba závěs "Kolo B" Ø20 "Rám" F10\nsestava vazba ozubení "Kolo A" Ø20 "Kolo B" Ø20 poměr 1 druh řetěz\nsestava řetěz 08B vazba 3`);
    expect(out).not.toMatch(/^✗/m);
    expect(out).toMatch(/17 zubů přečteno z tvaru/);
    const d = ws.present()!;
    const rep = chainReport(d, d.chains![0])!;
    expect(rep.links).toBe(60);
    expect(Math.abs(rep.phase[1])).toBeLessThan(0.01);
    const out2 = await run(ws, `pohyb motor rotační "Kolo A" 0..45 kroky 6\npohyb kolize\npohyb stav`);
    expect(out2).toMatch(/v pohybu „Článek vnější 08B“ × „Zarážka \[#\d+, #\d+\]“/);
    expect(out2).toContain("proti okolí");
    // druhá zarážka stojí uvnitř smyčky (y = 0), články se k ní nedostanou; řetěz s vlastními koly se nehlásí
    expect(out2).toMatch(/skutečné: 2 dvojic/);
    expect(out2).not.toMatch(/× „Kolo|„Kolo [AB]“ ×/);
  }, 280_000);
});
