/**
 * Vlna 25 kolo 17b (mask) – ROZHODNUTÍ MAJITELE 19. 12. 2026: syntetické věty pro test textu hlášení.
 *
 *  * TECH_SENTENCES (≥ 300, cs / en / de): technické údaje zakázek – musí projít ÚPLNĚ beze změny,
 *  * KEEP_CASES (≥ 30): jména osob, firmy, adresy, čísla výkresů a dílů – záměrně beze změny (nemaskují se),
 *  * SECRET_CASES (≥ 30): tokeny, hesla, e-maily, telefony, tajné odkazy, domovské složky – maskované 100 %,
 *  * MIXED_CASES (≥ 20): tajemství / kontakt + technický údaj – zmizí jen tajemství / kontakt, zbytek přesně zůstane.
 *
 * Všechny osoby, firmy, adresy, tokeny a čísla jsou smyšlené.
 */
export type Lang = "cs" | "en" | "de";

// ── (a) technické věty ──────────────────────────────────────────────────────────────────────────────────────────────

/** ručně psané věty – materiály, úpravy, normy, tolerance, GD&T, značení, kontrola */
const TECH_HAND: [Lang, string][] = [
  // materiály a tepelné zpracování (cs)
  ["cs", "Materiál 1.2379 (X153CrMoV12), kaleno a popouštěno na 58–60 HRC."],
  ["cs", "Materiál ČSN 12 050, zušlechtěno, povrch Ra 1,6, ostatní Ra 3,2."],
  ["cs", "S235JR, žárově zinkováno dle ČSN EN ISO 1461, tloušťka 80 µm."],
  ["cs", "C45E, indukčně kaleno HRC 52±2, hloubka 1,5 mm."],
  ["cs", "16MnCr5 cementováno 0,8–1,2 mm, kaleno 60+2 HRC, broušeno."],
  ["cs", "X5CrNi18-10 (1.4301), pasivováno, elektrolyticky leštěno."],
  ["cs", "Pertinax / POM-C černý, PA6 GF30, PTFE."],
  ["cs", "Povrch černěno, olejováno; alternativně Zn 8 µm / Fe/Zn8/A."],
  ["cs", "Nepředepsané tolerance ISO 2768-mK, hrany ISO 13715 -0,3, svar ISO 5817-B."],
  ["cs", "Šroub ISO 4762 M8×25-12.9, kolík ISO 8734 6m6×20, DIN 912."],
  ["cs", "Díra Ø20 H7, hřídel Ø20 g6, závit M10×1,25-6H, Tr 20×4."],
  ["cs", "Tvrdost 280–320 HB, pevnost Rm 900 MPa, Re 650 MPa."],
  ["cs", "Plech 1.0338 (DC04) t=1,5 mm, ohyb R2, K-faktor 0,44."],
  ["cs", "Tepelné zpracování: žíháno na měkko 650 °C / 2 h, ochlazování v peci."],
  ["cs", "Toolox 44, Hardox 450, Vanadis 23, Böhler K340."],
  ["cs", "CuZn39Pb3 (CW614N), poniklováno 5 µm, chromátováno."],
  ["cs", "Cementace + kalení dle výkresu 4711-02 rev. B, kontrolní list KL-123."],
  ["cs", "Teplota 180 °C, tlak 6 bar, otáčky 1500 min⁻¹, posuv 0,15 mm/ot."],
  ["cs", "Kalit na 54 HRC, popustit 2× při 200 °C."],
  ["cs", "Kalit na 54±2 HRC, funkční plochy brousit na Ra 0,4."],
  ["cs", "Nitridovat, hloubka nitridace Nht 0,3 mm, povrchová tvrdost min. 700 HV1."],
  ["cs", "Plazmově nitridovat 0,1–0,2 mm, bílá vrstva max. 10 µm."],
  ["cs", "Nitrocementovat 0,3–0,5 mm, kalit 58–62 HRC."],
  ["cs", "Popsat: číslo dílu a datum, výška písma 3 mm, laserem."],
  ["cs", "Popis laserem dle výkresu, písmo ISO 3098-B, výška 2,5 mm."],
  ["cs", "Značení vyrazit, hloubka 0,2 mm, na ploše A."],
  ["cs", "Gravírovat logo a šipku směru otáčení, hloubka 0,1 mm."],
  ["cs", "Marking: laser, kontrastní černá, obsah dle tabulky značení."],
  ["cs", "Ostatní hrany srazit 0,5×45°, vnitřní hrany R0,2 max."],
  ["cs", "Hrany ISO 13715: vnější -0,1/-0,3, vnitřní +0,2."],
  ["cs", "Úhlová tolerance 30° ±0°30′, náběh 15° ±10′."],
  ["cs", "Úhel 90° ±0°15′, kužel 1:10, úkos 7° ±30′."],
  ["cs", "Rovinnost ⏥ 0,02, kolmost ⟂ 0,05 k A, rovnoběžnost ∥ 0,03 k B."],
  ["cs", "Rámeček |⌖|Ø0,05 Ⓜ|A|B| pro díry 4× Ø8,5."],
  ["cs", "Souosost ◎ Ø0,02 k A–B, házení ↗ 0,03 k A."],
  ["cs", "Celkové házení ⌰ 0,05, válcovitost ⌭ 0,01, kruhovitost ○ 0,005."],
  ["cs", "Tvar profilu ⌒ 0,1, tvar plochy ⌓ 0,2, sklon ∠ 0,05 k A."],
  ["cs", "Obecné tolerance ISO 2768-fH, geometrické ISO 22081."],
  ["cs", "Drsnost Ra 0,8 na funkčních plochách, ostatní Rz 25."],
  ["cs", "Svar a5 ⊿ po obvodu, ISO 2553, kvalita ISO 5817-C."],
  ["cs", "Inspekční certifikát EN 10204 3.1 k materiálu, protokol měření 100 %."],
  ["cs", "Uložení Ø40 H7/k6, Ø25 H7/g6, Ø12 F8/h7."],
  ["cs", "Závit G 1/2″ dle ISO 228-1, NPT 1/4″-18, M16×1,5-6g."],
  ["cs", "Závitová vložka Helicoil M6×1,5D, šroub ISO 4017 M12×40-8.8."],
  ["cs", "Odlitek EN-GJS-400-15, přídavek na obrábění 3 mm, ISO 8062-CT10."],
  ["cs", "Hliník EN AW-6082 T6, eloxovat přírodně 15 µm, E6/EV1."],
  ["cs", "Ocel 42CrMo4+QT, Rm 900–1100 MPa, KV 27 J při −20 °C."],
  ["cs", "Materiál 1.4404 (X2CrNiMo17-12-2), mořeno a pasivováno."],
  ["cs", "Bronz CuSn12-C-GS, kluzné pouzdro Ø30 F7."],
  ["cs", "Ocel 11 523 (S355J2), tryskáno Sa 2½, základní nátěr 60 µm RAL 7035."],
  ["cs", "Ocel ČSN 19 312 kalit 58–62 HRC, rozměr 50 h6."],
  ["cs", "Ocel ČSN 14 220 cementovat 0,6 mm, kalit 58 HRC."],
  ["cs", "Ocel 1.2312 (40CrMnMoS8-6) předzušlechtěná 280–325 HB."],
  ["cs", "Ocel 1.2344 (X40CrMoV5-1), ESR, kalit 46–48 HRC."],
  ["cs", "Ocel 1.2842 (90MnCrV8) kalit na 60 HRC, brousit."],
  ["cs", "Povlak TiN 2–3 µm, PVD, alternativně AlCrN."],
  ["cs", "Chromovat tvrdě 20 µm, brousit na Ra 0,2."],
  ["cs", "Galvanicky zinkovat Fe/Zn12//C, trojmocná pasivace."],
  ["cs", "Zinklamel 8 µm dle ISO 10683, 720 h NSS."],
  ["cs", "Kontrola 3D CMM, protokol EN 10204 2.2, FAI dle AS9102."],
  // en
  ["en", "Material 42CrMo4+QT, nitrided 0.3 mm, 600 HV, surface Ra 0.8."],
  ["en", "Harden to 54 HRC, temper twice at 200 °C."],
  ["en", "Case harden 0.8–1.2 mm, 58–62 HRC, grind bearing seats."],
  ["en", "Nitride all over except threads, compound layer max 10 µm."],
  ["en", "Mark part number and date, laser, character height 3 mm."],
  ["en", "Engrave arrow and revision letter, depth 0.1 mm."],
  ["en", "Marking per ISO 3098-B, height 2.5 mm, on face A."],
  ["en", "Break all sharp edges 0.2–0.5, internal corners R0.3 max."],
  ["en", "Edges ISO 13715 -0.3, unspecified tolerances ISO 2768-mK."],
  ["en", "Angular tolerance ±0°30′, chamfer 30° ±10′."],
  ["en", "Flatness ⏥ 0.01, perpendicularity ⟂ 0.02 to A, parallelism ∥ 0.03 to B."],
  ["en", "Feature control frame |⌖|Ø0.05 Ⓜ|A|B|C| for 6× Ø6.6 thru."],
  ["en", "Concentricity ◎ Ø0.02 to A, circular runout ↗ 0.01 to A-B."],
  ["en", "Total runout ⌰ 0.02, cylindricity ⌭ 0.005."],
  ["en", "Surface finish Ra 0.4 on sealing face, Rz 6.3 elsewhere."],
  ["en", "Fit Ø30 H7/h6, Ø50 H7/p6 press fit."],
  ["en", "Thread M12×1.25-6H, UNC 1/4-20, G 3/8 per ISO 228-1."],
  ["en", "Fillet weld a4 all around, ISO 5817-B, ISO 2553."],
  ["en", "Inspection certificate EN 10204 3.1 required, CMM report 100 %."],
  ["en", "Anodize type II black, 10–15 µm, seal."],
  ["en", "Zinc plated Fe/Zn8/A, trivalent passivation, 240 h NSS."],
  ["en", "Hot-dip galvanized per ISO 1461, 85 µm min."],
  ["en", "Stainless 1.4301 (AISI 304), passivate per ASTM A967."],
  ["en", "Tool steel D2 (1.2379), vacuum harden 60–62 HRC."],
  ["en", "AISI 4140 prehardened 28–32 HRC, stress relieve 550 °C."],
  ["en", "AlMg3 (EN AW-5754 H22), bend radius 2× t."],
  ["en", "Hardox 500, Toolox 33, Strenx 700, Weldox 960."],
  ["en", "PEEK GF30, POM-C natural, PA66 black."],
  ["en", "Black oxide and oil, alternatively electroless nickel 15 µm."],
  ["en", "General tolerances ISO 2768-fH, GPS ISO 8015, ISO 22081."],
  ["en", "Bore Ø20 H7, depth 30, chamfer 0.5×45°."],
  ["en", "Dowel hole Ø8 H7 thru, ream, Ra 0.8."],
  ["en", "Taper 1:10, angle 5°43′ ±5′."],
  ["en", "Hardness 280–320 HB, tensile 900 MPa, yield 650 MPa."],
  ["en", "PVD coat TiAlN 3 µm on cutting edges."],
  ["en", "Shot peen 0.2–0.3 mmA, coverage 200 %."],
  ["en", "Profile of a surface ⌓ 0.1 to A|B|C, profile of a line ⌒ 0.05."],
  ["en", "Angularity ∠ 0.05 to A, symmetry ⌯ 0.1 to B."],
  ["en", "Position ⌖ Ø0.1 Ⓛ to A, projected tolerance zone Ⓟ 15."],
  ["en", "Free state Ⓕ, envelope requirement Ⓔ on Ø25 h6."],
  // de
  ["de", "Werkstoff EN AW-6082 T6, eloxiert E6/EV1 schwarz, 10 µm."],
  ["de", "Härten auf 54 HRC, zweimal anlassen bei 200 °C."],
  ["de", "Einsatzhärten 0,8–1,2 mm, 58–62 HRC, Lagersitze schleifen."],
  ["de", "Nitrieren, Nitrierhärtetiefe 0,3 mm, Oberflächenhärte min. 700 HV1."],
  ["de", "Gasnitrocarburieren, Verbindungsschicht 10–15 µm."],
  ["de", "Beschriften: Teilenummer und Datum, Laser, Schrifthöhe 3 mm."],
  ["de", "Kennzeichnung schlagen, Tiefe 0,2 mm, auf Fläche A."],
  ["de", "Gravieren Pfeil und Index, Tiefe 0,1 mm."],
  ["de", "Kanten ISO 13715 -0,3, Allgemeintoleranzen ISO 2768-mK."],
  ["de", "Winkeltoleranz ±0°30′, Fase 30° ±10′."],
  ["de", "Ebenheit ⏥ 0,02, Rechtwinkligkeit ⟂ 0,05 zu A, Parallelität ∥ 0,03 zu B."],
  ["de", "Toleranzrahmen |⌖|Ø0,05 Ⓜ|A|B| für 4× Ø8,5."],
  ["de", "Koaxialität ◎ Ø0,02 zu A–B, Rundlauf ↗ 0,03 zu A."],
  ["de", "Gesamtlauf ⌰ 0,05, Zylinderform ⌭ 0,01, Rundheit ○ 0,005."],
  ["de", "Rauheit Ra 0,8 an Funktionsflächen, sonst Rz 25."],
  ["de", "Passung Ø40 H7/k6, Ø25 H7/g6, Ø12 F8/h7."],
  ["de", "Gewinde M10×1,25-6H, Tr 20×4, G 1/2 nach ISO 228-1."],
  ["de", "Kehlnaht a5 umlaufend, ISO 5817-B, ISO 2553."],
  ["de", "Abnahmeprüfzeugnis EN 10204 3.1, Messprotokoll 100 %."],
  ["de", "Verzinkt Fe/Zn8/A, Dickschichtpassivierung, 480 h NSS."],
  ["de", "Feuerverzinkt nach DIN EN ISO 1461, 80 µm."],
  ["de", "Werkstoff 1.2379 (X153CrMoV12), gehärtet und angelassen 58–60 HRC."],
  ["de", "Werkstoff 1.7225 (42CrMo4) vergütet, 1.0503 (C45) normalgeglüht."],
  ["de", "Werkstoff 1.4571 (X6CrNiMoTi17-12-2), gebeizt und passiviert."],
  ["de", "Werkstoff S355J2+N, gestrahlt Sa 2½, grundiert RAL 7035."],
  ["de", "Werkstoff 16MnCr5, einsatzgehärtet Eht 0,6 mm, 60 HRC."],
  ["de", "Werkstoff EN-GJL-250, Bearbeitungszugabe 3 mm, ISO 8062-CT10."],
  ["de", "Werkstoff CuZn39Pb3 (CW614N), vernickelt 5 µm."],
  ["de", "Brünieren und ölen, alternativ chemisch Nickel 15 µm."],
  ["de", "Hartverchromt 20 µm, geschliffen Ra 0,2."],
  ["de", "Allgemeintoleranzen ISO 2768-fH, GPS ISO 8015, ISO 22081."],
  ["de", "Bohrung Ø20 H7 durch, Senkung 90°, Fase 0,5×45°."],
  ["de", "Kegel 1:10, Winkel 5°43′ ±5′."],
  ["de", "Härte 280–320 HB, Zugfestigkeit Rm 900 MPa, Re 650 MPa."],
  ["de", "PVD-Beschichtung TiN 2–3 µm, Schneiden verrundet."],
  ["de", "Kugelstrahlen 0,2–0,3 mmA, Bedeckungsgrad 200 %."],
  ["de", "Neigung ∠ 0,05 zu A, Symmetrie ⌯ 0,1 zu B."],
  ["de", "Position ⌖ Ø0,1 Ⓛ zu A, projizierte Toleranzzone Ⓟ 15."],
  ["de", "Hüllbedingung Ⓔ auf Ø25 h6, freier Zustand Ⓕ."],
  ["de", "Spannungsarmglühen 600 °C / 2 h, Ofenabkühlung."],
];

/** materiály podle norem a obchodní značky (každý projde ve větě cs / en / de) */
const MATERIALS = [
  "X153CrMoV12", "1.2379", "42CrMo4", "1.7225", "S235JR", "S355J2+N", "C45E", "1.1191", "16MnCr5", "1.7131", "X5CrNi18-10",
  "1.4301", "1.4404", "X2CrNiMo17-12-2", "1.4571", "ČSN 11 373", "ČSN 12 050", "ČSN 14 220", "ČSN 19 312", "ČSN 17 240", "11 523",
  "EN AW-6082 T6", "EN AW-7075 T651", "EN AW-5754 H22", "AlMg4,5Mn", "AlSi10Mg", "EN AC-46000", "EN-GJS-400-15", "EN-GJL-250",
  "CuZn39Pb3 (CW614N)", "CuSn12-C-GS", "CW008A", "AISI 304", "AISI 316L", "AISI 4140", "SAE 1045", "D2", "O1", "H13", "A2", "P20",
  "Toolox 44", "Hardox 450", "Vanadis 23", "Böhler K340", "Böhler W302", "Uddeholm Stavax ESR", "Strenx 700", "Weldox 960",
  "Ampco 18", "POM-C", "PA6 GF30", "PEEK GF30", "PTFE", "Pertinax", "Ti6Al4V (3.7165)", "Inconel 718", "Hastelloy C-276",
  "100Cr6 (1.3505)", "90MnCrV8 (1.2842)", "40CrMnMoS8-6 (1.2312)", "X40CrMoV5-1 (1.2344)",
];
/** povrchové a tepelné úpravy slovy i zkratkou */
const TREATMENTS: Record<Lang, string[]> = {
  cs: [
    "kalit na 54 HRC", "kalit 58–62 HRC", "nitridovat 0,3 mm", "cementovat 0,8–1,2 mm", "zušlechtit na 900–1100 MPa", "žíhat na měkko",
    "popustit 2× 200 °C", "indukčně kalit HRC 52±2", "zinkovat Fe/Zn8/A", "žárově zinkovat ISO 1461", "černit a olejovat", "eloxovat E6/EV1",
    "niklovat chemicky 15 µm", "tvrdě chromovat 20 µm", "povlak TiN", "pasivovat", "tryskat Sa 2½", "práškově lakovat RAL 9005",
    "popsat laserem", "značit ražením", "gravírovat", "marking dle tabulky",
  ],
  en: [
    "harden to 54 HRC", "harden 58–62 HRC", "nitride 0.3 mm", "case harden 0.8–1.2 mm", "quench and temper", "soft anneal",
    "temper twice at 200 °C", "induction harden HRC 52±2", "zinc plate Fe/Zn8/A", "hot-dip galvanize ISO 1461", "black oxide and oil",
    "anodize E6/EV1", "electroless nickel 15 µm", "hard chrome 20 µm", "TiN coat", "passivate", "blast Sa 2½", "powder coat RAL 9005",
    "laser mark", "stamp marking", "engrave", "marking per table",
  ],
  de: [
    "härten auf 54 HRC", "härten 58–62 HRC", "nitrieren 0,3 mm", "einsatzhärten 0,8–1,2 mm", "vergüten 900–1100 MPa", "weichglühen",
    "zweimal anlassen 200 °C", "induktionshärten HRC 52±2", "verzinken Fe/Zn8/A", "feuerverzinken ISO 1461", "brünieren und ölen",
    "eloxieren E6/EV1", "chemisch vernickeln 15 µm", "hartverchromen 20 µm", "TiN beschichten", "passivieren", "strahlen Sa 2½",
    "pulverbeschichten RAL 9005", "laserbeschriften", "Kennzeichnung schlagen", "gravieren", "Beschriftung nach Tabelle",
  ],
};
/** tolerance rozměrové, úhlové, geometrické, obecné, závity, uložení, drsnost, hrany, svary, kontrola */
const SPECS = [
  "Ø20 H7", "Ø20 g6", "Ø40 H7/k6", "H7/g6", "50 h6", "45 ±0,1", "120 -0,05/+0,02", "0,8–1,2", "58-60 HRC", "30° ±0°30′", "15° ±10′",
  "90° ±0°15′", "⏥ 0,02", "⟂ 0,05 A", "∥ 0,03 B", "|⌖|Ø0,05 Ⓜ|A|B|", "◎ Ø0,02 A-B", "↗ 0,03 A", "⌰ 0,05", "⌭ 0,01", "○ 0,005",
  "ISO 2768-mK", "ISO 2768-fH", "ISO 22081", "ISO 8015", "ISO 13715 -0,3", "Ra 0,8", "Rz 6,3", "Ra 3,2", "M10×1,25-6H", "M8×25-12.9",
  "Tr 20×4", "G 1/2″", "NPT 1/4″-18", "a5 ⊿ ISO 5817-B", "EN 10204 3.1", "ISO 1302", "DIN 912", "ISO 4762", "ISO 8734 6m6×20",
];

const TEMPLATES: Record<Lang, ((m: string, t: string, s: string) => string)[]> = {
  cs: [
    (m, t, s) => `Materiál ${m}, ${t}, ${s}.`,
    (m, t, s) => `Díl z ${m}: ${t}; kóta ${s} beze změny.`,
  ],
  en: [
    (m, t, s) => `Material ${m}, ${t}, ${s}.`,
    (m, t, s) => `Part made of ${m}: ${t}; keep ${s} as drawn.`,
  ],
  de: [
    (m, t, s) => `Werkstoff ${m}, ${t}, ${s}.`,
    (m, t, s) => `Teil aus ${m}: ${t}; ${s} wie gezeichnet.`,
  ],
};

function generated(): [Lang, string][] {
  const out: [Lang, string][] = [];
  const langs: Lang[] = ["cs", "en", "de"];
  MATERIALS.forEach((m, i) => {
    for (const [li, l] of langs.entries()) {
      const tr = TREATMENTS[l][(i + li * 7) % TREATMENTS[l].length];
      const sp = SPECS[(i * 3 + li * 11) % SPECS.length];
      out.push([l, TEMPLATES[l][(i + li) % 2](m, tr, sp)]);
    }
  });
  return out;
}

export const TECH_SENTENCES: { lang: Lang; text: string }[] = [...new Map([...TECH_HAND, ...generated()].map(([lang, text]) => [text, { lang, text }])).values()];

// ── (b) jména, firmy, adresy, čísla výkresů – záměrně beze změny ────────────────────────────────────────────────────

export const KEEP_CASES: { lang: Lang; text: string }[] = [
  { lang: "cs", text: "Ing. Petra Dvořáková z firmy Strojírna Kovo s.r.o. chce výkres 4711-02 do pátku" },
  { lang: "cs", text: "otvor pro Jana Nováka nesedí, díra Ø20 H7 má být 2× a závit M8" },
  { lang: "cs", text: "Zákazník Karel Svoboda – díl HX-2000/B, drsnost Ra 3,2" },
  { lang: "cs", text: "paní Nováková z Kovovýroby Hradec a.s. potřebuje přírubu Ø120 s 6× M10" },
  { lang: "cs", text: "MUDr. Jiří Černý, Na Příkopě 15, 110 00 Praha 1, objednal 50 ks hřídele" },
  { lang: "cs", text: "výkres VYK-2024-118 rev. B od firmy Alfa Tech spol. s r.o. má kótu 45 ±0,1" },
  { lang: "cs", text: "Doc. Ing. Marie Procházková, CSc. chce sražení 1×45° na všech hranách" },
  { lang: "cs", text: "dodací adresa: Průmyslová 2473/8, 568 02 Svitavy, kontakt Tomáš Marek" },
  { lang: "cs", text: "IČO 274 12 345, DIČ CZ27412345 – faktura pro Josefa Kučeru" },
  { lang: "cs", text: "díl ZK-4471 pro Lenku Horákovou: kapsa 40×20 hloubka 5, R3 v rozích" },
  { lang: "cs", text: "rozměr 120 × 40 × 6 je v pořádku, ale Ing. Veselý chce 2× díru Ø8,5 skrz" },
  { lang: "cs", text: "hlavička výkresu: Kovárna Bílý Potok s.r.o., kreslil J. Malý, číslo výkresu 22-0815-03" },
  { lang: "en", text: "Mr. John Smith from Acme Tooling Ltd. wants drawing DWG-0042 rev C by Friday" },
  { lang: "en", text: "ship to 221B Baker Street, London NW1 6XE, attention Dr. Watson" },
  { lang: "en", text: "the hole Ø20 H7 for Mike Johnson is 0.2 mm off, see part PN-77812" },
  { lang: "en", text: "Globex Corporation asked that Emily Brown approves the bracket with Ra 1.6" },
  { lang: "en", text: "Initech Inc., 4120 Freidrich Lane, Austin, TX 78744 – order 2024-00817" },
  { lang: "en", text: "Robert Paulson said the M8 tapped hole on part AB-1234 is too shallow" },
  { lang: "en", text: "VAT GB123456789, company reg. no. 09876543, contact Peter Parker" },
  { lang: "en", text: "title block: Umbrella Machining LLC, drawn by K. Lee, drawing no. UM-55-0192 sheet 2/3" },
  { lang: "en", text: "Customer Sarah Connor needs 4× M6 threads on bracket BR-118" },
  { lang: "en", text: "Wayne Enterprises, 1007 Mountain Drive, Gotham – drawing WE-7781 rev. D" },
  { lang: "de", text: "Herr Dipl.-Ing. Hans Müller von der Muster Maschinenbau GmbH braucht Zeichnung Z-40817 bis Freitag" },
  { lang: "de", text: "Lieferung an Hauptstraße 5, 80331 München, Frau Schneider" },
  { lang: "de", text: "die Bohrung Ø20 H7 für Klaus Weber ist um 0,3 mm versetzt" },
  { lang: "de", text: "Beispiel Werkzeugbau AG & Co. KG, Industriestr. 12a, 70173 Stuttgart – Teil TN-55821" },
  { lang: "de", text: "Dr. Anna Becker möchte die Fase 1×45° und Ra 3,2 an der Welle" },
  { lang: "de", text: "USt-IdNr. DE123456789, Ansprechpartner Jürgen Wagner" },
  { lang: "de", text: "Zeichnungsnummer 4711-0815 Rev. 3 von Schmidt & Söhne OHG passt nicht" },
  { lang: "de", text: "Petra Schulz sagt, die Tasche 40×20 Tiefe 5 hat Radius R3" },
  { lang: "de", text: "bitte an Max Mustermann, Gartenweg 3, 01067 Dresden schicken" },
  { lang: "de", text: "Schriftfeld: Feinmechanik Huber KG, gezeichnet M. Huber, Zeichnungs-Nr. FH-2207-11" },
];

// ── (c) tajemství a kontakty – maskované 100 % ──────────────────────────────────────────────────────────────────────

export type SecretCase = { lang: Lang; text: string; secret: string[]; placeholder: string };

export const SECRET_CASES: SecretCase[] = [
  { lang: "en", text: "Authorization: Bearer abcdefghijkl123456mnopqr failed", secret: ["abcdefghijkl123456mnopqr"], placeholder: "Bearer <token>" },
  { lang: "cs", text: "klíč sb_secret_Ab12Cd34Ef56Gh78 se nesmí sdílet", secret: ["sb_secret_Ab12Cd34Ef56Gh78", "Ab12Cd34"], placeholder: "<token>" },
  { lang: "en", text: "used key sk-proj-AbCdEf0123456789XyZ in the script", secret: ["sk-proj-AbCdEf0123456789XyZ", "AbCdEf0123"], placeholder: "<token>" },
  { lang: "de", text: "Token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.abcDEF123ghiJKL456 abgelaufen", secret: ["eyJhbGciOiJIUzI1NiJ9", "abcDEF123ghiJKL456"], placeholder: "<token>" },
  { lang: "cs", text: "heslo: Kovo2024!x pro přihlášení", secret: ["Kovo2024!x"], placeholder: "heslo: <secret>" },
  { lang: "cs", text: "heslo Abc123xyz! do portálu", secret: ["Abc123xyz!"], placeholder: "heslo <secret>" },
  { lang: "en", text: "password=Sup3rS3cret#1 in config", secret: ["Sup3rS3cret#1"], placeholder: "password=<secret>" },
  { lang: "de", text: "Passwort: Werk$tatt-99 bitte ändern", secret: ["Werk$tatt-99"], placeholder: "Passwort: <secret>" },
  { lang: "en", text: "api_key: 9f8e7d6c5b4a in env", secret: ["9f8e7d6c5b4a"], placeholder: "api_key: <secret>" },
  { lang: "en", text: "token=ghp_AbCdEfGhIjKlMnOpQrStUv1234567890 leaked", secret: ["ghp_AbCdEfGhIjKlMnOpQrStUv1234567890", "AbCdEfGh"], placeholder: "token=<token>" },
  { lang: "cs", text: "pošli to na petra.dvorakova@kovo.cz prosím", secret: ["petra.dvorakova", "kovo.cz"], placeholder: "<email>" },
  { lang: "en", text: "contact sarah.connor@example.org for the drawing", secret: ["sarah.connor", "example.org"], placeholder: "<email>" },
  { lang: "de", text: "Rückfragen an t.fischer@beispiel.de", secret: ["t.fischer", "beispiel.de"], placeholder: "<email>" },
  { lang: "cs", text: "volejte +420 603 123 456 kvůli dílu", secret: ["603 123 456", "+420"], placeholder: "<phone>" },
  { lang: "en", text: "call +44 20 7946 0958 about the bracket", secret: ["7946 0958", "+44 20"], placeholder: "<phone>" },
  { lang: "de", text: "Rückruf unter +49 89 12345678 bitte", secret: ["12345678", "+49 89"], placeholder: "<phone>" },
  { lang: "cs", text: "pan Dvořák, tel. 777 888 999, chce díru posunout", secret: ["777 888 999"], placeholder: "tel. <phone>" },
  { lang: "en", text: "phone: 555 123 456 for questions", secret: ["555 123 456"], placeholder: "phone: <phone>" },
  { lang: "de", text: "Tel. 089 12345678 im Büro", secret: ["089 12345678"], placeholder: "Tel. <phone>" },
  { lang: "de", text: "Handy 0171 2345678 erreichbar", secret: ["0171 2345678"], placeholder: "Handy <phone>" },
  { lang: "cs", text: "mobil 602 111 222 odpoledne", secret: ["602 111 222"], placeholder: "mobil <phone>" },
  { lang: "cs", text: "sdílený odkaz https://mnastrojarna.cz/s#Ab3kZ9xQ2m nefunguje", secret: ["Ab3kZ9xQ2m"], placeholder: "https://mnastrojarna.cz/s#<secret>" },
  { lang: "en", text: "open https://mnastrojarna.cz/cad#q=XW830bNW7w.UmyMkW-xoYRPXawoj please", secret: ["XW830bNW7w", "UmyMkW"], placeholder: "https://mnastrojarna.cz/cad#<secret>" },
  { lang: "de", text: "Link https://files.example.test/d/x.step?sig=Zx81QwErTy&exp=99 geht nicht", secret: ["Zx81QwErTy", "sig="], placeholder: "https://files.example.test/d/x.step?<secret>" },
  { lang: "en", text: "repo at https://deploy:Hunter2pass@git.example.test/cad.git", secret: ["Hunter2pass", "deploy:"], placeholder: "https://<secret>@git.example.test/cad.git" },
  { lang: "cs", text: "soubor leží v /home/novak/zakazky/plech.step", secret: ["novak"], placeholder: "/home/<user>/zakazky/plech.step" },
  { lang: "en", text: "crash in /Users/jsmith/Projects/mncad/out", secret: ["jsmith"], placeholder: "/Users/<user>/Projects/mncad/out" },
  { lang: "de", text: "Datei C:\\Users\\HMueller\\Desktop\\teil.dxf fehlt", secret: ["HMueller"], placeholder: "C:\\Users\\<user>\\Desktop\\teil.dxf" },
  { lang: "cs", text: "výstup do C:/Users/pdvorakova/Documents/vykres.pdf", secret: ["pdvorakova"], placeholder: "C:/Users/<user>/Documents/vykres.pdf" },
  { lang: "en", text: "AWS key AKIAABCDEFGHIJKLMNOP in log", secret: ["AKIAABCDEFGHIJKLMNOP"], placeholder: "<token>" },
  { lang: "en", text: "session id Zq7XkP2mNs9LwR4tYb6Vc8Hd exposed", secret: ["Zq7XkP2mNs9LwR4tYb6Vc8Hd"], placeholder: "<token>" },
  { lang: "de", text: "Schlüssel 3f9a1c7e5b2d8f4a6c0e9b1d7f3a5c8e im Protokoll", secret: ["3f9a1c7e5b2d8f4a6c0e9b1d7f3a5c8e"], placeholder: "<token>" },
  { lang: "cs", text: "www.kovo.cz/zakazky?id=99&key=Ab12 je soukromé", secret: ["key=Ab12", "id=99"], placeholder: "www.kovo.cz/zakazky?<secret>" },
];

// ── (d) smíšené: tajemství / kontakt + technický údaj → zmizí jen tajemství / kontakt ───────────────────────────────

export const MIXED_CASES: { lang: Lang; text: string; expect: string }[] = [
  { lang: "cs", text: "Materiál 1.2379 (X153CrMoV12), kalit na 58–60 HRC, dotazy na jan.novak@kovo.cz", expect: "Materiál 1.2379 (X153CrMoV12), kalit na 58–60 HRC, dotazy na <email>" },
  { lang: "cs", text: "42CrMo4+QT nitridovat 0,3 mm, tel. 777 888 999", expect: "42CrMo4+QT nitridovat 0,3 mm, tel. <phone>" },
  { lang: "cs", text: "Zinkovat Fe/Zn8/A, heslo: Zn8tajne! k portálu", expect: "Zinkovat Fe/Zn8/A, heslo: <secret> k portálu" },
  { lang: "cs", text: "ISO 2768-mK, hrany ISO 13715 -0,3; odkaz https://mnastrojarna.cz/s#Qw3rTy9 pro kolegu", expect: "ISO 2768-mK, hrany ISO 13715 -0,3; odkaz https://mnastrojarna.cz/s#<secret> pro kolegu" },
  { lang: "cs", text: "Závit M10×1,25-6H a Ø20 H7/g6, volat +420 603 123 456", expect: "Závit M10×1,25-6H a Ø20 H7/g6, volat <phone>" },
  { lang: "cs", text: "30° ±0°30′ a |⌖|Ø0,05 Ⓜ|A|B|, soubor /home/petr/vykres.pdf", expect: "30° ±0°30′ a |⌖|Ø0,05 Ⓜ|A|B|, soubor /home/<user>/vykres.pdf" },
  { lang: "cs", text: "ČSN 11 373 a 58-60 HRC, Bearer Zx9Yw8Vu7Ts6Rq5Po4", expect: "ČSN 11 373 a 58-60 HRC, Bearer <token>" },
  { lang: "cs", text: "Popsat laserem 'MN-22' výška 3 mm, token=Ab12Cd34Ef56", expect: "Popsat laserem 'MN-22' výška 3 mm, token=<secret>" },
  { lang: "en", text: "Harden to 54 HRC, Ra 0.8, mail j.smith@acme.example", expect: "Harden to 54 HRC, Ra 0.8, mail <email>" },
  { lang: "en", text: "S355J2+N blast Sa 2½, call +44 161 496 0123", expect: "S355J2+N blast Sa 2½, call <phone>" },
  { lang: "en", text: "⏥ 0.01 and ⟂ 0.02 to A, password: Fl4tness!", expect: "⏥ 0.01 and ⟂ 0.02 to A, password: <secret>" },
  { lang: "en", text: "M12×1.25-6H thread, key sb_secret_Q1w2E3r4T5y6 attached", expect: "M12×1.25-6H thread, key <token> attached" },
  { lang: "en", text: "EN 10204 3.1 certificate at https://docs.example.test/c/31.pdf?token=xyz987", expect: "EN 10204 3.1 certificate at https://docs.example.test/c/31.pdf?<secret>" },
  { lang: "en", text: "Hardox 450 plate t=10, output C:\\Users\\kwong\\out\\plate.dxf", expect: "Hardox 450 plate t=10, output C:\\Users\\<user>\\out\\plate.dxf" },
  { lang: "en", text: "Angular ±10′ on 15° lead-in, phone 555 222 333", expect: "Angular ±10′ on 15° lead-in, phone <phone>" },
  { lang: "de", text: "Nitrieren 0,3 mm, 700 HV1, Rückfragen an h.mueller@beispiel.de", expect: "Nitrieren 0,3 mm, 700 HV1, Rückfragen an <email>" },
  { lang: "de", text: "Toleranzrahmen |⌖|Ø0,05 Ⓜ|A|B|, Tel. 089 12345678", expect: "Toleranzrahmen |⌖|Ø0,05 Ⓜ|A|B|, Tel. <phone>" },
  { lang: "de", text: "Werkstoff 1.7225 vergütet, Passwort=Verg8ten!", expect: "Werkstoff 1.7225 vergütet, Passwort=<secret>" },
  { lang: "de", text: "ISO 2768-fH, ISO 22081, Link https://mnastrojarna.cz/cad#s=1d.RY9BTsQwEAS", expect: "ISO 2768-fH, ISO 22081, Link https://mnastrojarna.cz/cad#<secret>" },
  { lang: "de", text: "Gewinde Tr 20×4, Handy +49 171 2345678", expect: "Gewinde Tr 20×4, Handy <phone>" },
  { lang: "de", text: "Verzinkt Fe/Zn12//C, Datei /home/hmueller/teil.step", expect: "Verzinkt Fe/Zn12//C, Datei /home/<user>/teil.step" },
  { lang: "de", text: "Ebenheit ⏥ 0,02, Token eyJhbGciOiJIUzI1NiJ9.eyJ4IjoxfQ.sig123", expect: "Ebenheit ⏥ 0,02, Token <token>" },
];
