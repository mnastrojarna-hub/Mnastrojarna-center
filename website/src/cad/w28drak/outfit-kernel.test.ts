/** LT28-12 – celé menší letadlo na skutečném jádře: vedení prochází otvory, nic se nekříží, hmotnosti sedí po celcích. */
import { expect, it } from "vitest";
import { testKit } from "../w26vykres/testkit";
import { outfit } from "./outfit";
import { parseCraft } from "./parse";

const TEXT = '"Střední letoun"; trup délka 24 m průměr 2,6 m stěna 3; křídlo v 9 m 0,8 m -0,8 m hloubka 3,6 m profil 2412 nastavení 2 stěna 4; úsek 10 m hloubka 1,6 m šíp 12 vzepětí 5; nosníky; vop v 20 m 0,3 m 0,7 m hloubka 2,2 m profil 0012 stěna 3; úsek 3,6 m hloubka 1,2 m šíp 15; sop v 18,6 m 0 1 m hloubka 3,4 m profil 0012 stěna 3; úsek 3,8 m hloubka 1,8 m šíp 35; klapka "Klapka" od 18 do 60; křidélko "Křidélko" od 65 do 94; výškovka "Výškovka" od 28 do 94 hloubka 30; směrovka "Směrovka" od 20 do 92 hloubka 32; gondola "M" v 17 m 2,2 m 0,9 m průměr 1,4 m délka 2,6 m motor 900 kg; motory [průtok 120 kg/s obtok 5 dmychadlo 1.6 stlačení 25 teplota 1500 K]; soustavy; kabina';
it("střední letoun s motory, soustavami a kabinou: platné díly bez průniku, celky dají součet", async () => {
  const run = await testKit();
  const r = await run([`drak ${TEXT}`]);
  expect(r.errors).toEqual([]);
  expect(r.r.entries.filter((e) => e.level === "warn").map((e) => e.text)).toEqual([]);
  const k = r.r.entries.find((e) => /mass\.solid=/.test(e.text))!.text;
  expect(k).toMatch(/parts=117 invalid=0 clash=0 .*verdict=ok/);
  const o = outfit(parseCraft(TEXT));
  const want = o.parts.reduce((v, p) => v + p.kg, 0);
  expect(Number(/mass\.given=([\d.]+)kg/.exec(k)![1])).toBeCloseTo(want, 0);
}, 600_000);
