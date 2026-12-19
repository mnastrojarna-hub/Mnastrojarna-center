/**
 * Vlna 25 kolo 15 (A21, stopa a21m): čisté funkce úpravy zadání (brief-m.ts, brief-frac.ts, fit-log.ts, brief-vague.ts,
 * hole-ref.ts, pocket-depth.ts) a výpis uložení (w25g/fit-label.ts). Syntetické texty, žádná data zákazníka.
 */
import { describe, expect, it } from "vitest";
import { briefM, holeToThread, revisionParts, shareVerb } from "./brief-m";
import { fracChanges } from "./brief-frac";
import { withFits } from "./fit-log";
import { vagueSentences } from "./brief-vague";
import { pocketDepthChanges } from "./pocket-depth";
import { fitLabel } from "../w25g/fit-label";
import { briefFacts } from "../w25a21/brief-facts";
import { briefFits } from "../w25a21f/brief-tol";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

describe("a21m: úprava textu zadání", () => {
  it("druhá změna ve větě bez slovesa dostane sloveso (en / de)", () => {
    expect(shareVerb("Reduce the length by 10 mm and the width by 10 mm.")).toBe("Reduce the length by 10 mm. Reduce the width by 10 mm.");
    expect(shareVerb("Die Länge um 10 mm und die Dicke um 2 mm verringern.")).toBe("Verringern Die Länge um 10 mm. Die Dicke um 2 mm verringern.");
    // posun bez slova rozměru se nedělí (čte ho w25a21k/brief-k.ts)
    expect(shareVerb("Bohrung um 15 mm nach oben und um 10 mm nach rechts.")).toBe("Bohrung um 15 mm nach oben und um 10 mm nach rechts.");
    expect(briefFacts(["Plate 80 × 50 × 10, hole Ø10 through at 40; 25. Reduce the length by 10 mm and the width by 10 mm."]).tuples[0].vals.map((v) => v.v)).toEqual([70, 40, 10]);
  });
  it("náhrada díry závitem (cs / de / en)", () => {
    expect(holeToThread("Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Díru Ø10 nahradit závitem M12.")).toBe("Deska 80 × 50 × 10, díra M12 skrz v 40; 25.");
    expect(holeToThread("Platte 80 × 50 × 10, Bohrung Ø10 durchgehend bei 40; 25. Bohrung durch Gewinde M12 ersetzen.")).toBe("Platte 80 × 50 × 10, Bohrung M12 durchgehend bei 40; 25.");
    const h = briefFacts(["Plate 80 × 50 × 10, hole Ø10 through at 40; 25. Replace the Ø10 hole with an M12 thread."]).holes;
    expect(h.map((x) => [x.thread, x.n])).toEqual([["M12", 1]]);
    // změna závitu „z M8 na M10“ není náhrada díry
    expect(holeToThread("Deska 80 × 50 × 10, díra Ø8 v 40; 25. Závit změnit z M8 na M10.")).toContain("Ø8");
  });
  it("třída tolerance mimo průměr patří k cílovému průměru", () => {
    expect(briefFits([briefM("Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25 H7.")])).toEqual([{ d: 10, fit: "H7" }]);
    expect(briefFits([briefM("Prosím zvětšit středovou díru na průměr 42 s tolerancí H7.")])).toEqual([{ d: 42, fit: "H7" }]);
    expect(briefFits([briefM("Please open up the central hole to 42 mm, H7.")])).toEqual([{ d: 42, fit: "H7" }]);
    expect(briefM("Změna: díra uprostřed bude Ø42 H7 (původně Ø40), zbytek platí.")).toBe("Změna: díra uprostřed změnit z Ø40 na Ø42 H7, zbytek platí.");
    // formát listu A3 třídou není
    expect(briefFits([briefM("Výrobní výkres A3, díra Ø10 skrz v 40; 25.")])).toEqual([]);
  });
  it("revize se šipkou: „Dicke 12“ je změna, „Breite bleibt“ se vyjme", () => {
    expect(revisionParts("Länge 80 → 100, Breite bleibt, Dicke 12.")).toBe("Länge 80 → 100. Dicke = 12.");
    expect(revisionParts("Deska 80 × 50 × 10, díra Ø10.")).toBe("Deska 80 × 50 × 10, díra Ø10.");
  });
});

describe("a21m: zlomky a procenta", () => {
  const m = (s: string) => fracChanges(s, fold(s)).map((x) => [x.c.what, Math.round(x.c.mul * 1000) / 1000]);
  it("procenta nejsou milimetry", () => {
    expect(m("Increase the hole diameter by 25 %.")).toEqual([["dia", 1.25]]);
    expect(m("Die Plattendicke um 20 Prozent reduzieren.")).toEqual([["thick", 0.8]]);
  });
  it("zlomky slovy, rozměr ze slovesa s dílem", () => {
    expect(m("Desku zkrátit o čtvrtinu.")).toEqual([["len", 0.75]]);
    expect(m("Platte um ein Drittel verlängern.")).toEqual([["len", 1.333]]);
    expect(m("Make the plate a quarter wider.")).toEqual([["width", 1.25]]);
    expect(briefFacts(["Deska 80 × 50 × 10. Desku prodloužit o polovinu."]).tuples[0].vals[0].v).toBe(120);
  });
});

describe("a21m: změny zadání, nejasné věty, druhá zmínka díry, kapsa", () => {
  it("„Změny zadání“ nesou třídu tolerance cílového průměru", () => {
    expect(withFits(["díra Ø40 → Ø42"], ["Středový otvor Ø40 skrz."], "Zákazník chce středový otvor Ø42 H7 místo Ø40.")).toEqual(["díra Ø40 → Ø42 H7"]);
    expect(withFits(["díra Ø40 → Ø42"], ["Středový otvor Ø40 skrz."], "Zákazník chce středový otvor Ø42 místo Ø40.")).toEqual(["díra Ø40 → Ø42"]);
  });
  it("věta doplňku bez rozpoznané změny a věta s odkazem mimo zadání", () => {
    const am = "Make the thing like last time but different, see call.";
    expect(vagueSentences(["Plate 80 × 50 × 10.", am], [am]).map((x) => x.text)).toEqual([am]);
    const de = "Das Ding bitte so wie beim letzten Mal, aber anders, siehe Telefonat.";
    expect(vagueSentences(["Platte 80 × 50 × 10.", de], [de]).length).toBe(1);
    // zápor změny a pozdrav otevřeným bodem nejsou
    expect(vagueSentences(["Deska 80 × 50 × 10.", "Dobrý den. Jinak nic neměnit."], ["Dobrý den. Jinak nic neměnit."])).toEqual([]);
    // v zadání (ne doplňku) jen věta s odkazem mimo zadání / neurčitou mírou
    expect(vagueSentences(["Deska 80 × 50 × 10. Hrany srazit."], [])).toEqual([]);
    // zkratka „Rev.“ větu nekončí (holdout kola 14, k17)
    const rev = "Rev. B: otvor rozšířit o 4 mm na průměru, H7.";
    expect(vagueSentences(["Pouzdro Ø60 × 30.", rev], [rev])).toEqual([]);
  });
  it("druhá zmínka téže díry není další díra; „weitere Bohrung“ ano", () => {
    expect(briefFacts(["Platte 90 × 60 × 15, Bohrung Ø10 durch bei 45; 30. Die Bohrung Ø10 wird gerieben."]).holes.map((h) => h.n)).toEqual([1]);
    expect(briefFacts(["Platte 90 × 60 × 15, Bohrung Ø10 durch bei 45; 30. Die Bohrung etwas weiter nach außen verschieben."]).holes.map((h) => h.n)).toEqual([1]);
    expect(briefFacts(["Platte 90 × 60 × 15, Bohrung Ø10 durch bei 45; 30. Eine weitere Bohrung bei 20; 30."]).holes.map((h) => h.n)).toEqual([2]);
  });
  it("změna hloubky kapsy", () => {
    expect(pocketDepthChanges("Kapsu prohloubit o 2 mm.")).toEqual([{ sentence: "Kapsu prohloubit o 2 mm.", rel: 2 }]);
    expect(briefFacts(["Deska 80 × 50 × 10, kapsa 30 × 20 hloubka 4 uprostřed. Kapsu prohloubit o 2 mm."]).pockets?.[0].depth).toBe(6);
  });
  it("výpis uložení: značka za průměrem se nepřipojí znovu", () => {
    expect(fitLabel("Ø42H7 skrz", "H7")).toBe("Ø42H7 skrz");
    expect(fitLabel("Ø42 skrz", "H7")).toBe("Ø42 skrz H7");
    expect(fitLabel("2× Ø6? H7", "H7")).toBe("2× Ø6? H7");
  });
});
