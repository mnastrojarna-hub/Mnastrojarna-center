import { writeFileSync } from "node:fs";
import { it } from "vitest";
import { parseTurboLine } from "./parse";
import { runTurbo } from "./run";
const L = [
  "stroj vrtule průměr 1800 náboj 260 lopatek 2 tětiva 0.2:130 0.6:150 1:70 úhel 0.2:48 0.5:27 0.75:19 1:14 profil 4412 otáčky 2400 rychlost 50 m/s výška 1000 m; mez tah nejméně 900 N",
  "stroj ventilátor průměr 500 náboj 200 lopatek 8 tětiva 90 úhel 200:38 500:20 otáčky 1450 síť 120 Pa při 1.5 m3/s",
  "stroj kompresor osový průřez 300/450 na 320/450 otáčky 10500 průtok 15 kg/s; stupeň rotor 31 tětiva 40 úhly 52/40 stator 37 tětiva 40 úhly 30/5",
  "stroj kompresor osový průřez 300/450 na 345/450 otáčky 12000 průtok 15 kg/s spára 0.5; stupeň 4x rotor 31 tětiva 40 úhly 55/40 stator 37 tětiva 40 úhly 38/15",
  "stroj kompresor odstředivý kolo 160 šířka 7 sání 50/95 lopatek 15 úhel 52 sklon 30 spára 0.3 otáčky 38000 průtok 0.5 kg/s difuzor 180 lopatkový",
  "stroj turbína průřez 180/250 na 176/254 otáčky 14000 průtok 3.5 kg/s vstup 1100 K 4 bar; stupeň stator 44 tětiva 30 úhly 0/65 rotor 50 tětiva 25 úhly 30/62",
  "stroj čerpadlo kolo 250 šířka 20 sání 130 lopatek 7 úhly 18/25 otáčky 1450 průtok 30 l/s; hladina -2 m ztráta 0.1 bar",
  "stroj motor průtok 120 kg/s obtok 5 dmychadlo 1.6 stlačení 25 teplota 1500 K; let výška 11000 m Mach 0.8 páka 90 %",
];
it("výpis", () => {
  let all = "";
  L.forEach((l, i) => {
    try {
      const r = runTurbo(parseTurboLine(l)!);
      all += `\n### ${l}\n${r.kv}\n${r.lines.join("\n")}\n`;
      writeFileSync(`/tmp/claude-0/s/721456386457/scratchpad/stroje/o${i}.svg`, (r.picture?.() ?? "<svg/>"));
      writeFileSync(`/tmp/claude-0/s/721456386457/scratchpad/stroje/g${i}.svg`, (r.chart?.() ?? "<svg/>"));
    } catch (e) { all += `\n### ${l}\nCHYBA ${(e as Error).stack}\n`; }
  });
  writeFileSync("/tmp/claude-0/s/721456386457/scratchpad/stroje/vypis.txt", all);
});
