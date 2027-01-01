import { expect, it } from "vitest";
import { AGENT_COMMANDS, parseAgentText } from "../agent";
import { parseMaterialLine } from "./parse";

it("příkazy knihovny v cs, en i de; `materiál <označení>` zůstává zápisem do razítka", () => {
  const same = (a: string, ...b: string[]) => b.forEach((x) => expect(parseMaterialLine(x), x).toEqual(parseMaterialLine(a)));
  same("převod tvrdost 45 HRC", "convert hardness 45 HRC", "umrechnung härte 45 HRC");
  same("převod drsnost Ra 1,6", "convert roughness Ra 1.6", "umrechnung rauheit Ra 1.6");
  same("převod drsnost broušení", "convert roughness grinding", "umrechnung rauheit schleifen");
  same("materiál převod 11 523 na JIS", "material convert 11 523 to JIS", "werkstoff umrechnen 11 523 nach JIS", "převod 11 523 na JIS");
  same("materiál hledat skupina x Rm 600 hustota max 1,5", "material find group x Rm 600 density max 1.5", "werkstoff suchen gruppe x Rm 600 dichte max 1.5");
  same("materiál porovnat POM-C; POM-H", "material compare POM-C; POM-H", "werkstoff vergleichen POM-C; POM-H");
  same("materiál použít SUS304 na EN", "material use SUS304 to EN", "werkstoff verwenden SUS304 nach EN");
  same("převod pórovitost 20 % hustota 8,8", "convert porosity 20 % density 8.8", "umrechnung porosität 20 % dichte 8.8");
  expect(parseMaterialLine("převod tvrdost 900 MPa na HB materiál 42CrMo4")).toEqual({ k: "hardness", scale: "Rm", v: 900, to: "HB", mat: "42CrMo4" });
  expect(parseMaterialLine("převod tvrdost 80 Shore D")).toMatchObject({ scale: "ShoreD" });
  expect(parseMaterialLine("převod drsnost 63 µin")).toEqual({ k: "roughness", in: { k: "Ra", v: 63 * 0.0254 } });
  expect(parseMaterialLine("převod drsnost ∇∇")).toEqual({ k: "roughness", in: { k: "tri", n: 2 } });
  expect(parseMaterialLine("materiál údaje 42CrMo4 tloušťka 50")).toEqual({ k: "data", text: "42CrMo4", t: 50 });
  for (const l of ["materiál nerez", "materiál ČSN 11 523", "materiál 1.2379", "material C45", "převodovka 2"]) expect(parseMaterialLine(l), l).toBeNull();
  for (const l of ["převod tvrdost", "převod drsnost hladké", "materiál převod 11 523 na XYZ", "materiál porovnat POM-C", "materiál hledat"]) expect(() => parseMaterialLine(l), l).toThrow();
  expect(parseAgentText("materiál ČSN 11 523").ops[0]).toMatchObject({ k: "meta" });
  expect(parseAgentText("materiál porovnat POM-C; POM-H; PA6 G").ops).toMatchObject([{ k: "material", cmd: { items: ["POM-C", "POM-H", "PA6 G"] } }]);
  expect(AGENT_COMMANDS.filter((c) => /^(převod|materiál) /.test(c.cmd)).length).toBeGreaterThanOrEqual(7);
});
