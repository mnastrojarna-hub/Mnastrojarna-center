/**
 * LT28-07 – drak na skutečném jádře: čísla z protokolu se ověřují proti výpočtu mimo program (obrys profilu a Simpsonovo
 * pravidlo), proti vážení sestavy v jádře a po zpětném načtení STEPu.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { testKit } from "../w26vykres/testkit";
import type { CadDoc } from "../types";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => void (run = await testKit()), 120_000);
const kvOf = (r: Awaited<ReturnType<typeof run>>) => r.r.entries.filter((e) => /mass\.solid=/.test(e.text)).map((e) => Object.fromEntries([...e.text.matchAll(/([\w.]+)="?([^\s"]+)/g)].map((m) => [m[1], m[2]])));
const n = (s: string | undefined) => parseFloat(s ?? "");

/** obrys čtyřmístného profilu ze vzorce v Report 460, nezávisle na foil.ts */
function outline(code: string, c: number, twist: number): [number, number][] {
  const [m, p, t] = [Number(code[0]) / 100, Number(code[1]) / 10, Number(code.slice(2)) / 100];
  const side = (up: 1 | -1) => Array.from({ length: 401 }, (_, i): [number, number] => {
    const x = ((i / 400) ** 2);
    const y = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x ** 2 + 0.2843 * x ** 3 - 0.1015 * x ** 4);
    const yc = x < p ? (m / p ** 2) * (2 * p * x - x * x) : (m / (1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x);
    const d = Math.atan(x < p ? ((2 * m) / p ** 2) * (p - x) : ((2 * m) / (1 - p) ** 2) * (p - x));
    return [x - up * y * Math.sin(d), yc + up * y * Math.cos(d)];
  });
  const a = (twist * Math.PI) / 180;
  return [...side(1).reverse(), ...side(-1).slice(1)].map(([x, z]) => [((x - 0.25) * Math.cos(a) + z * Math.sin(a) + 0.25) * c, (-(x - 0.25) * Math.sin(a) + z * Math.cos(a)) * c]);
}
const area = (p: [number, number][]) => Math.abs(p.reduce((v, a, i) => v + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0)) / 2;
const around = (p: [number, number][]) => p.reduce((v, a, i) => v + Math.hypot(a[0] - p[(i + 1) % p.length][0], a[1] - p[(i + 1) % p.length][1]), 0);

describe("drak na skutečném jádře", { timeout: 600_000 }, () => {
  it("křídlo: plná i skutečná hmotnost odpovídá integraci obrysu, obě strany jsou souměrné", async () => {
    const r = await run(['drak "Zkušební křídlo"; křídlo v 0 0 0 hloubka 300 profil 2412 stěna 1,5; úsek 900 hloubka 180 šíp 12 vzepětí 4 kroucení -3']);
    expect(r.errors).toEqual([]);
    const k = kvOf(r)[0];
    const [a, b] = [outline("2412", 300, 0), outline("2412", 180, -3)];
    const mid = a.map((p, i): [number, number] => [(p[0] + b[i][0]) / 2, (p[1] + b[i][1]) / 2]);
    const rho = 2.7e-6; // hliník [kg/mm³]
    const solid = 2 * (900 / 6) * (area(a) + 4 * area(mid) + area(b)) * rho;
    const d = r.doc!.components![0].source as { doc: CadDoc };
    const dens = (d.doc.density ?? 2.7) / 2.7;
    expect(Math.abs(n(k["mass.solid"]) / (solid * dens) - 1)).toBeLessThan(0.01);
    const shell = 2 * (900 / 6) * (around(a) + 4 * around(mid) + around(b)) * 1.5 * rho;
    // tenká skořepina: obvod × stěna (bez čel a zesílení v ostré hraně), proto jen do 8 %
    expect(Math.abs(n(k["mass.model"]) / (shell * dens) - 1)).toBeLessThan(0.08);
    expect(Math.abs(n(k.cog.split(",")[1]))).toBeLessThan(0.05);
    expect(k).toMatchObject({ parts: "2", invalid: "0", clash: "0", verdict: "ok" });
  });

  it("profil zadaný body s ostrou odtokovou hranou: dutina i vychýlená klapka jsou platná tělesa", async () => {
    const r = await run(['drak "Křídlo"; profil P1 body 1 0 0,6 0,05 0,3 0,075 0,1 0,05 0 0 0,1 -0,025 0,3 -0,03 0,6 -0,015 1 0; křídlo v 0 0 0 hloubka 1500 profil P1 stěna 1,5; úsek 5000 hloubka 900 šíp 5 vzepětí 3 profil P1; klapka "Klapka" od 15 do 55 hloubka 25 meze 0 35 výchylka 25']);
    expect(r.errors).toEqual([]);
    const k = kvOf(r)[0];
    expect(k).toMatchObject({ parts: "4", invalid: "0", clash: "0", verdict: "ok" });
    expect(n(k["mass.model"])).toBeLessThan(0.2 * n(k["mass.solid"]));
  });

  it("trup jako válec: objem, těžiště a setrvačnost z učebnicových vzorců; hmoty se přičtou jako body", async () => {
    const r = await run(['drak "Roura"; trup řezy 0 800 800 0 / 3000 800 800 0 stěna 10; hmota "A" 100 kg v 1000 500 0 souměrně; hmota "B" 50 kg v 2500 0 300']);
    expect(r.errors).toEqual([]);
    const k = kvOf(r)[0];
    const solid = (Math.PI / 4) * 800 ** 2 * 3000;
    const dens = n(k["mass.solid"]) / solid;
    expect(dens * 1e6).toBeGreaterThan(2.65);
    expect(dens * 1e6).toBeLessThan(2.85);
    const m = n(k["mass.model"]);
    expect(n(k.mass)).toBeCloseTo(m + 150, 1);
    const cog = k.cog.split(",").map(Number);
    const x0 = (m * 1500 + 100 * 1000 + 50 * 2500) / (m + 150);
    expect(cog[0]).toBeCloseTo(x0, 0);
    expect(cog[2]).toBeCloseTo((50 * 300) / (m + 150), 0);
    // trubka bez čel kolem své osy: m·(R² + r²)/2 + 100·0,5² + 50·0,3² − celek·z²
    const Ixx = (m * (0.4 ** 2 + 0.39 ** 2)) / 2 + 100 * 0.25 + 50 * 0.09 - (m + 150) * (cog[2] / 1000) ** 2;
    expect(Math.abs(n(k.Ixx) / Ixx - 1)).toBeLessThan(0.03);
  });

  it("celý malý letoun s vychýlenými plochami: bez průniků, vážení sestavy i STEP dají totéž", async () => {
    const lines = [
      'drak "Malý dolnoplošník"; trup délka 7 m průměr 1,1 m příď 1,4 m záď 3,6 m stěna 2; křídlo v 2,2 m 0,3 m -0,3 m hloubka 1,5 m profil 2412 nastavení 2 stěna 1,5; úsek 4 m hloubka 1 m šíp 4 vzepětí 5; vop v 6 m 0,05 m 0,2 m hloubka 0,8 m profil 0010 stěna 1; úsek 1,5 m hloubka 0,55 m šíp 10; sop v 5,8 m 0 0,3 m hloubka 1 m profil 0010 stěna 1; úsek 1,2 m hloubka 0,6 m šíp 28; klapka "K" od 15 do 52 hloubka 25 výchylka 30; křidélko "KR" od 58 do 94 hloubka 25 výchylka -18; výškovka "VK" od 20 do 94 hloubka 38 výchylka 12; směrovka "SK" od 30 do 92 hloubka 38 výchylka 20; gondola "M" v 1,6 m 1,7 m -0,75 m průměr 0,5 m délka 0,9 m stěna 2 motor 90 kg; podvozek "P" v 0,9 m 0 -0,95 m kola 2 kolo 320 90 4 noha 50; podvozek "H" v 3 m 1,1 m -0,95 m kola 2 kolo 400 130 6 noha 70; hmota "Posádka" 160 kg v 2,3 m 0 0',
      "export step",
    ];
    const r = await run(lines);
    expect(r.errors).toEqual([]);
    const k = kvOf(r)[0];
    expect(k).toMatchObject({ invalid: "0", clash: "0" });
    // táž sestava zvážená obecnou cestou programu
    const all = /hmotnost Σ ([\d\s.,]+) kg/.exec(r.txt)![1].replace(/\s/g, "").replace(",", ".");
    expect(Math.abs(Number(all) / n(k.mass) - 1)).toBeLessThan(0.001);
    // STEP zpět: stejný počet těles a stejný objem
    const vol = Number(/objem Σ ([\d\s.,]+) cm³/.exec(r.txt)![1].replace(/\s/g, "").replace(",", "."));
    const data = Buffer.from([...r.files].find(([x]) => /\.step$/i.test(x))![1].data).toString("base64");
    const back = await run.kernel.build({ version: 1, kind: "part", name: "zpět", features: [{ id: "i", name: "Import", type: "import", fileName: "d.step", format: "step", data }] } as unknown as CadDoc);
    expect(back.metrics!.valid).toBe(true);
    expect(Math.abs(back.metrics!.volume / 1000 / vol - 1)).toBeLessThan(1e-4);
  });
});
