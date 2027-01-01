/** LT28-13 – od draku po pevnost na skutečném jádře: nosníky a žebra jako tělesa, zatížení z modelu, kus nosníku v MKP proti nosníkové teorii. */
import { beforeAll, expect, it } from "vitest";
import { testKit } from "../w26vykres/testkit";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => void (run = await testKit()), 120_000);
const val = (t: string, k: string) => parseFloat(new RegExp(`(?:^|\\s)${k.replace(".", "\\.")}="?([^\\s"]+)`).exec(t)?.[1] ?? "");

/** malý dolnoplošník s nosníky */
const PLANE = 'drak "Malý"; trup délka 7 m průměr 1,1 m příď 1,4 m záď 3,6 m stěna 2; křídlo v 2,2 m 0,3 m -0,3 m hloubka 1,5 m profil 2415 nastavení 2 stěna 1; úsek 4,5 m hloubka 1,1 m šíp 3 vzepětí 5 kroucení -2 profil 2412; nosníky 22 62 stojina 2 pásnice 50 8 konec 25 3 žebra 400 1 podélníky 130 60; vop v 6 m 0,05 m 0,2 m hloubka 0,8 m profil 0010 stěna 1; úsek 1,5 m hloubka 0,55 m šíp 10; výškovka "VK" od 20 do 94 hloubka 38; podvozek "P" v 0,9 m 0 -0,95 m kola 2 kolo 320 90 4 noha 50; podvozek "H" v 2,9 m 1,1 m -0,95 m kola 2 kolo 400 130 6 noha 60; hmota "Posádka a motor" 620 kg v 2,1 m 0 0; hmota "Palivo" 120 kg v 2,75 m 1,6 m -0,45 m souměrně';
const LOAD = 'zatížení VC 70 m/s VD 90 m/s materiál "EN AW-2024-T3" lety 5000 díl';

it("drak s nosníky → zatížení → díl → pevnost", { timeout: 900_000 }, async () => {
  const a = await run([PLANE, LOAD]);
  expect(a.errors).toEqual([]);
  // díly kostry jsou platné a nikam nezasahují
  expect(a.txt).toMatch(/VYHOVUJE: platných a změřených dílů (\d+) z \1; díly do sebe nezasahují/);
  const kv = a.r.entries.map((e) => `${e.text} ${(e as { kv?: string }).kv ?? ""}`).find((t) => /root\.M=/.test(t))!;
  expect(kv).toMatch(/rule=23/);
  expect(val(kv, "sum.err")).toBeLessThan(1e-3);
  expect(val(kv, "reserve")).toBeGreaterThan(1);
  // tenký potah se zvlní dřív: výsledek se musí přiznat jako orientační
  expect(val(kv, "buckle")).toBeLessThan(1);
  expect(kv).toMatch(/reliable=no/);
  expect(a.doc).toMatchObject({ materialName: "EN AW-2024-T3" });
  // pásnice a celý nosník: posun konce a krajní napětí proti teorii nosníku
  for (const part of ["", " celý"]) {
    const plan = part ? await run([`${PLANE}; bez kolizí`, LOAD + part]) : a;
    const own = plan.r.entries.map((e) => `${e.text} ${(e as { kv?: string }).kv ?? ""}`).find((t) => /root\.M=/.test(t))!;
    const line = /pevnost podpora -X síla.*$/m.exec(plan.txt)![0].trim();
    const b = await run([`${PLANE}; bez kolizí`, LOAD + part, line]);
    expect(b.errors).toEqual([]);
    const fea = b.r.entries.map((e) => e.text).find((t) => /vm\.clear=/.test(t))!;
    expect(Math.abs(val(fea, "u.max") / val(own, "spar.move") - 1)).toBeLessThan(0.12);
    const edge = Math.max(Math.abs(val(own, "spar.top")), Math.abs(val(own, "spar.bottom")));
    expect(val(fea, "vm.clear") / edge).toBeGreaterThan(0.93);
    expect(val(fea, "vm.clear") / edge).toBeLessThan(1.25);
  }
});
