import { expect, it } from "vitest";
import { mechOf } from "../w28pevnost/material";
import { convertTo, filterBy, find, guaranteed, library, propsOf, sinter, STDS } from "./library";
import { raOfRz, rzOfRa, trianglesOfRa } from "./roughness";
import { SOURCES } from "./sources";
import { densityOf, equivalentLines, GROUPS, groupLabel, hardnessAnswer, materialKv, materialLines, roughnessAnswer } from "./text";

const metals = () => library().filter((m) => m.kind === "metal");
const names = (q: string) => find(q).filter((h) => h.exact).map((h) => h.mat.name);

it("každý řádek má známý zdroj, značka je jednou a nejmíň 150 kovů potvrzují dva zdroje", () => {
  for (const m of library()) for (const s of [m.src, ...m.props.map((p) => p.src), ...m.chem.map((c) => c.src), m.heat?.src ?? m.src]) for (const k of s.split(" ")) expect(SOURCES[k], `${m.name}: zdroj ${k}`).toBeDefined();
  expect(metals().filter((m) => m.src.split(" ").length > 1).length).toBeGreaterThanOrEqual(150);
  const id = library().map((m) => m.id);
  expect(id.filter((x, i) => id.indexOf(x) !== i)).toEqual([]);
  for (const m of library()) expect(GROUPS, m.group).toContain(m.group);
  for (const m of library()) expect(densityOf(m), m.name).toBeGreaterThan(0.8);
  expect(GROUPS.every((g) => groupLabel(g))).toBe(true);
  for (const m of library()) for (const p of m.props) expect(Number.isFinite(p.lo) && (p.hi === undefined || p.hi > p.lo), `${m.name} ${p.k}`).toBe(true);
});
it("pevnosti, tepelné zpracování a složení patří existující značce", async () => {
  const d = await import("./metals-data");
  const all = new Set(metals().flatMap((m) => m.names));
  for (const csv of [d.STRENGTH_CSV, d.HEAT_CSV, d.CHEM_CSV]) for (const l of csv.split("\n").filter(Boolean)) for (const k of l.split("|")[0].split(",")) expect(all.has(k), k).toBe(true);
});
it("materiál se najde podle označení v kterékoli normě i podle běžných zápisů", () => {
  for (const q of ["11 523", "11523", "ČSN 41 1523", "11 523.1", "St52-3", "1.0570"]) expect(names(q).length + find(q).length, q).toBeGreaterThan(0);
  for (const q of ["1.4301", "W.Nr. 1.4301", "AISI 304", "SUS304", "17 240", "S30400", "X5CrNi18-10", "08Х18Н10", "08Kh18N10", "304S16"]) expect(names(q), q).toContain("X5CrNi18-10");
  for (const q of ["12 050", "S45C", "1045", "ГОСТ 45", "1.1191"]) expect(names(q), q).toContain("C45E");
  for (const q of ["SCM440", "4140", "15 142", "1.7225", "42CrMo4+QT"]) expect(names(q), q).toEqual(["42CrMo4"]);
  for (const q of ["EN AW-6082-T6", "6082 T6", "AlMgSi1", "42 4400"]) expect(names(q), q).toEqual(["EN AW-6082"]);
  expect(names("Delrin")).toEqual(["POM-H"]);
  expect(names("S green")).toEqual(["PE-UHMW zelený"]);
  expect(names("GGG40")).toEqual(["EN-GJS-400-15"]);
  expect(names("Hardox 400")).toEqual([]);
  // žádná přesná shoda nesmí vrátit cizí materiál: každé jméno najde svůj řádek
  for (const m of library()) for (const n of m.names) expect(names(n), n).toContain(m.name);
});
it("převod na normu: protějšek, rozdíl složení, nerozlišené jakosti; chybějící údaj se přizná", () => {
  const jis = convertTo("12 050", "JIS");
  expect(jis.map((e) => e.to)).toEqual([["S45C"], ["S45C"]]);
  const csn = convertTo("1.2379", "CSN")[0];
  expect(csn.to).toEqual(["19 573"]);
  expect(csn.chem.join()).toContain("Cr 11–12.5 % × 11–12 %");
  const t = equivalentLines("11 523", "JIS", convertTo("11 523", "JIS"));
  expect(t.ok).toBe(true);
  expect(t.lines.join("\n")).toMatch(/SM490A.*nejbližší odpovídající, ne totožné/);
  expect(convertTo("S275JR", "JIS")[0].shared).toContain("S275J2");
  expect(convertTo("11 523", "JIS")[0].from.mat.name).toBe("S355J2"); // nejlépe doložená jakost napřed
  expect(materialKv(find("42CrMo4")[0].mat, 50)).toMatch(/re=650 rm=900 .*40–100 mm/); // stručný protokol ctí tloušťku
  const none = equivalentLines("1.2312", "CSN", convertTo("1.2312", "CSN"));
  expect(none.ok).toBe(false);
  expect(none.lines[0]).toContain("údaj nemám");
});
it("zaručená minima knihovny souhlasí s tabulkou výpočtu pevnosti, kde se kryjí", () => {
  const same: [string, string?][] = [["S235JR"], ["S275JR"], ["S355J2"], ["S690Q"], ["C45"], ["C45+QT"], ["C60"], ["42CrMo4"], ["EN AW-5754"], ["EN AW-5083"], ["EN-GJS-400-15"], ["EN-GJL-250"]];
  for (const [n] of same) {
    const g = mechOf({ material: "ocel", materialName: n })!;
    const rows = find(n)[0].mat.props.filter((p) => p.flag === "m");
    if (g.re !== undefined && rows.some((p) => p.k === "re")) expect(rows.some((p) => p.k === "re" && p.lo === g.re), `${n} Re ${g.re}`).toBe(true);
    expect(rows.some((p) => p.k === "rm" && p.lo === g.rm), `${n} Rm ${g.rm}`).toBe(true);
  }
});
it("výpočet pevnosti bere z knihovny zaručená minima a modul nekovů, nikdy ocel místo plastu", () => {
  expect(guaranteed("C35")).toEqual({ re: 270, rm: 520 });
  expect(mechOf({ material: "ocel", materialName: "C35" })).toMatchObject({ re: 270, rm: 520 });
  expect(mechOf({ material: "hlinik", materialName: "EN AW-5052-H32" })).toMatchObject({ re: 130, rm: 210 });
  expect(mechOf({ material: "nerez", materialName: "1.4016" })?.re).toBeUndefined(); // typická hodnota se nebere
  expect(mechOf({ material: "ocel", materialName: "PEEK", density: 1.31 })).toBeNull();
  expect(mechOf({ material: "pom", materialName: "POM-C GF25" })?.E).toBe(4200);
});
it("pevnost bere i značky, které program podle tvaru nezařadí", () => {
  expect(mechOf({ material: "ocel", materialName: "C45+QT" })).toMatchObject({ cls: "ocel" });
  expect(mechOf({ material: "ocel", materialName: "SUS304" })?.cls).toBe("nerez");
});
it("pevnost podle tloušťky a filtr", () => {
  const m = find("42CrMo4")[0].mat;
  expect(propsOf(m, "re", 50).map((p) => p.lo)).toEqual([650]);
  expect(propsOf(m, "re", 400)).toEqual([]); // tloušťka mimo tabulku: nic, žádný odhad
  expect(materialLines(find("S355J2")[0].mat, { t: 120 }).join("\n")).toMatch(/100–150 mm: Re ≥ 295 MPa, Rm 450–600 MPa/);
  const hot = filterBy(library(), [{ k: "tmax", min: 200 }, { k: "rho", max: 2 }]).map((x) => x.name);
  expect(hot).toContain("PEEK");
  expect(hot).not.toContain("POM-C");
});
it("tvrdost: jiný materiál, Shore a mimo tabulku se odmítne; nástrojová ocel dostane výhradu", () => {
  const ok = hardnessAnswer("HRC", 45);
  expect(ok.lines[0]).toBe("440 HV = 418 HB = 45 HRC = 73 HRA = pevnost přibližně 1420 MPa");
  for (const r of [hardnessAnswer("ShoreD", 80), hardnessAnswer("HRC", 15), hardnessAnswer("HB", 100, find("1.4301")[0].mat), hardnessAnswer("HB", 100, find("POM-C")[0].mat), hardnessAnswer("HB", 100, undefined, "hlinik")]) expect(r.ok).toBe(false);
  expect(hardnessAnswer("HRC", 50, find("1.2343")[0].mat).lines.join()).toContain("nástrojová ocel");
  // list 1.2311 (JKZ) uvádí k HRC pevnost – druhý, nezávislý zdroj tabulky
  for (const [h, rm] of [[50, 1670], [48, 1570], [46, 1480], [42, 1330], [36, 1140], [28, 920]]) expect(Math.abs(hardnessAnswer("HRC", h).values.Rm! / rm - 1), `HRC ${h}`).toBeLessThan(0.025);
});
it("drsnost: Rz jen jako rozsah, příklady zdroje, meze diagramu a staré značky", () => {
  expect(rzOfRa(0.4)![0]).toBeCloseTo(1.6, 1);
  expect(raOfRz(25)![1]).toBeGreaterThan(5);
  expect(raOfRz(25)![0]).toBeCloseTo(2.05, 1);
  expect(rzOfRa(40)).toBeNull();
  expect(rzOfRa(0.01)).toBeNull();
  for (const ra of [0.05, 0.3, 1.6, 7, 20]) { const [a, b] = rzOfRa(ra)!; expect(b / a).toBeGreaterThan(1.8); expect(a).toBeGreaterThan(ra); }
  expect(trianglesOfRa(1.6)).toBe(3);
  const r = roughnessAnswer({ k: "Ra", v: 1.6 });
  expect(r.lines.join("\n")).toMatch(/N7[\s\S]*6,2–20 µm[\s\S]*∇∇∇/);
  expect(roughnessAnswer({ k: "N", n: 13 }).ok).toBe(false);
  expect(roughnessAnswer({ k: "process", id: "grind" }).ra).toEqual([0.1, 1.6]);
});
it("pórovitost: suchá hustota a olej", () => {
  expect(sinter(8.8, 20)!.dry).toBeCloseTo(7.04);
  expect(sinter(8.8, 20)!.oiled).toBeCloseTo(7.04 + 0.2 * 0.9 * 0.9);
  expect(sinter(8.8, 80)).toBeNull();
});
it("plasty: rozdíl POM-C a POM-H je výslovně; všech deset norem má popisek", () => {
  expect(materialLines(find("POM-C")[0].mat).join("\n")).toMatch(/POM-C × POM-H: homopolymer/);
  expect(STDS.length).toBe(10);
});
