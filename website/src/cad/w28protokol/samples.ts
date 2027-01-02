/** Vlna 28, LT28-01 – ukázkové příkazy všech výpočtů pro test protokolu (každý výpočet aspoň jednou). Jen pro testy. */
import type { OpKind } from "../engine/ops/registry";
import type { CalcId } from "./specs";
import type { CalcKind } from "./proof";

/**
 * Každý druh příkazu: `calc` = výpočet, který musí vydat protokol ověřeného výsledku, jinak důvod, proč ho nevydává.
 * Nový příkaz sem musí přibýt (hlídá překlad i test); nový výpočet pak potřebuje popis ve `specs.ts` a ukázku níž.
 */
type Why = "calc" | "doc" | "model" | "drawing" | "info" | "geometry" | "output";
export const OPS: { [K in OpKind]: K extends CalcKind ? "calc" : Why } = {
  flow: "calc", belt: "calc", hydro: "calc", pneu: "calc", circuit: "calc", system: "calc", flight: "calc", cockpit: "calc", turbo: "calc", strength: "calc", heat: "calc", tunnel: "calc", channel: "calc", couple: "calc", airframe: "calc", aero: "calc", wingload: "calc", print: "calc",
  doc: "doc", open: "doc", new: "doc", meta: "doc", job: "doc", cloud: "doc", issue: "doc", view: "doc", strict: "doc", select: "doc", pop: "doc",
  features: "model", feature: "model", entities: "model", constraints: "model", dims: "model", sketchOn: "model", body: "model", library: "model", insert: "model", pneuPart: "model", edit: "model", asm: "model", surf: "model", functional: "model",
  drawing: "drawing", drawingCmd: "drawing", draft: "drawing", api: "info", status: "info", showError: "info", info: "info", reference: "info",
  // knihovna materiálů a převody: hodnoty z norem, zdroj a rozptyl nese každý řádek výpisu sám (NM28)
  material: "info",
  // seznam uložených úloh; výpočet sám ohlásí jeho vlastní operace (AU28-15)
  calcs: "info",
  // přesná geometrie modelu a její porovnání, ne fyzikální výpočet; přesnost mají ve vlastním výpisu
  measure: "geometry", clash: "geometry", check: "geometry", compare: "geometry", dfm: "geometry", develop: "geometry", out: "output", handover: "output",
};
const TUBE = ['nový díl "Trubka"', "materiál S355", "válec 30 60", "díra 20 skrz v 0 0"];
const BAR = ['nový díl "Konzola"', "materiál S355", "kvádr 100 20 10"];
const WING = 'drak "Zkušební křídlo"; křídlo v 0 0 0 hloubka 300 profil 2412 stěna 1; úsek 900 hloubka 180 šíp 10';

const BONES = 'drak "Zkušební letoun"; trup délka 7 m průměr 1,1 m příď 1,4 m záď 3,6 m stěna 2; křídlo v 2,2 m 0,3 m -0,3 m hloubka 1,5 m profil 2415 nastavení 2 stěna 1; úsek 4,5 m hloubka 1,1 m šíp 3 vzepětí 5 kroucení -2 profil 2412; nosníky 22 62 stojina 2 pásnice 50 8 konec 25 3 žebra 400 1 podélníky 130 60; vop v 6 m 0,05 m 0,2 m hloubka 0,8 m profil 0010 stěna 1; úsek 1,5 m hloubka 0,55 m šíp 10; hmota "Posádka a motor" 620 kg v 2,1 m 0 0; bez kolizí';

/** druh operace → výpočet (`calc=`) → řádky; poslední řádek ho počítá */
export const SAMPLES: { [K in CalcKind]: Partial<Record<CalcId, string[]>> } = {
  flow: {
    "flow.pipe": ["potrubí voda 20 průtok 50 l/min průměr 25 délka 12 koleno 3 ventil kulový převýšení 4 dovoleno 0.5 bar"],
    "flow.cylinder": ["hydraulika válec 63/36 tlak 160 bar průtok 40 l/min zdvih 400 síla 40 kN"],
  },
  belt: {
    "belt.v": ["řemenový pohon 50 kW otáčky 2400 na 1500 profil XPB řemenice 140/224 délka 1600 c2 1.3"],
    "belt.timing": ["řemenový pohon 30 kW otáčky 1440 na 685 profil 14M zuby 38/80 délka 1778 c2 1.9"],
  },
  hydro: {
    "hydro.cylinder": ["hydraulika válec 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min rozvaděč 60 l/min 5 bar hmotnost 500 síla 30 kN hadice 12 délka 3 dovoleno 2.5 s"],
    "hydro.servo": ["hydraulika servo 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min ventil 40 l/min 70 bar z 100 na 300 zesílení 15 přesnost 0.5 hmotnost 500"],
    "hydro.acc": ["hydraulika akumulátor 10 l plnicí 90 bar z 160 bar na 100 bar clona 5 potřeba 2 l"],
    "hydro.surge": ["hydraulika ráz trubka 12 délka 10 stěna 1.5 průtok 40 l/min tlak 100 bar zavření 5 ms dovoleno 200 bar"],
    "hydro.steps": ["hydraulika kroky A+ B+ B- A- tlak 160 bar čerpadlo 40 l/min válec A 63/36 zdvih 400 síla 30 kN válec B 40/22 zdvih 200 dovoleno 6 s"],
  },
  pneu: {
    "pneu.cylinder": ["pneumatika válec 50/20 zdvih 200 tlak 6 bar rozvodič C 5 b 0.3 hmotnost 20 hadice 6 délka 2 škrcení 1 tlumení 20 dovoleno 1 s"],
    "pneu.design": ["pneumatika návrh síla 500 N zdvih 200 čas 0.5 s tlak 6 bar hmotnost 20 sklon 90 cykly 20/min"],
    "pneu.tank": ["pneumatika nádoba 10 l plnění tlak 6 bar do 5 bar tryska 2 dovoleno 20 s"],
    "pneu.steps": ["pneumatika kroky A+ B+ B- A- tlak 6 bar rozvodič C 5 škrcení 1 válec A 50/20 zdvih 200 válec B 32/12 zdvih 100 dovoleno 3 s"],
  },
  circuit: {
    circuit: ["obvod U1 A 0 24 V; R1 A B 100; C1 B 0 100 uF; čas 50 ms"],
    "circuit.protect": ["obvod U1 L N 230 V 50 Hz Ri 0.2; F1 L A B16; W1 A K 2x25 m 2.5 mm2 Iz 21 A; R1 K N 2 kW 230 V; dovoleno 3 %; zkrat K"],
    "circuit.parts": ["obvod U1 A 0 12 V; R1 A B 500; D1 B 0 2 V 20 mA"],
    "circuit.async": ["obvod G1 L1 L2 L3 N 400 V 50 Hz; F1 L1,L2,L3 A,B,C D16; M1 A B C async 4 kW 400 V 8.2 A 1440 ot/min cos 0.83 rozběh 6.5"],
  },
  system: { system: ["soustava w = skok 100 mm; e = w - M.x; u = pid e P 400 I 1500 D 40; M = hmota 2 kg; K = pružina M 200 N/m; F = síla M u; čas 2 s; cíl M.x 100 mm do 1.5 s"] },
  flight: {
    "flight.trim": ["let ukázka; výška 11 km; rychlost M 0.8"],
    "flight.time": ["let ukázka; výška 3 km; rychlost 150 m/s; náklon 25°; čas 20 s"],
    "flight.ground": ["let ukázka; vzlet; klapky 15°; dráha 2500 m"],
    "flight.takeoff": ["let ukázka; vzlet; klapky 15°; dráha 2500 m"],
    "flight.landing": ["let ukázka; přistání; klapky 30°"],
  },
  cockpit: { cockpit: ["kabina ukázka; výška 3 km; rychlost 150 m/s; knipl 10 % v 1 s po 2 s; odečet 5 s"] },
  turbo: {
    "turbo.propeller": ["stroj vrtule průměr 1800 náboj 260 lopatek 2 tětiva 0.2:130 0.6:150 1:70 úhel 0.2:48 0.5:27 0.75:19 1:14 profil 4412 otáčky 2400 rychlost 50 m/s výška 1000 m; mez tah nejméně 900 N"],
    "turbo.fan": ["stroj ventilátor průměr 500 náboj 250 lopatek 8 tětiva 80 úhel 250:38 500:20 otáčky 1450 síť 120 Pa při 1.5 m3/s; rozváděč"],
    "turbo.axial-compressor": ["stroj kompresor osový průřez 300/450 na 320/450 otáčky 10500 průtok 15 kg/s; stupeň rotor 31 tětiva 40 úhly 52/40 stator 37 tětiva 40 úhly 30/5"],
    "turbo.centrifugal-compressor": ["stroj kompresor odstředivý kolo 160 šířka 7 sání 50/95 lopatek 15 sklon 30 otáčky 38000 průtok 0.5 kg/s difuzor 180 lopatkový"],
    "turbo.axial-turbine": ["stroj turbína průřez 180/250 na 176/254 otáčky 14000 průtok 3.5 kg/s vstup 1100 K 4 bar; stupeň stator 44 tětiva 30 úhly 0/65 rotor 50 tětiva 25 úhly 30/62"],
    "turbo.centrifugal-pump": ["stroj čerpadlo kolo 250 šířka 20 sání 130 lopatek 7 úhly 18/25 otáčky 1450 průtok 30 l/s; hladina -2 m ztráta 0.1 bar"],
    "turbo.turbofan": ["stroj motor průtok 120 kg/s obtok 5 dmychadlo 1.6 stlačení 25 teplota 1500 K; let výška 11000 m Mach 0.8 páka 90 %"],
  },
  strength: {
    "strength.static": [...BAR, "pevnost podpora -X síla +X 0 0 -400 síť 6"],
    "strength.modes": [...BAR, "pevnost kmity 3 podpora -X síť 6"],
    "strength.fatigue": [...BAR, "pevnost podpora -X síla +X 0 0 -400 cykly 1e6 střídavě síť 6"],
  },
  heat: {
    heat: [...BAR, "teplo teplota -X 200 teplota +X 20 síť 6"],
    "heat.stress": [...BAR, "teplo teplota -X 200 teplota +X 20 pevnost podpora -X síť 6"],
  },
  tunnel: { tunnel: ['nový díl "Kvádr"', "kvádr 40 20 20", "tunel vzduch 20 rychlost 10 m/s směr +X nahoru +Z rychle"] },
  channel: { channel: [...TUBE, "proudění voda 20 vstup 1 průtok 1 l/min výstup 2 rychle"] },
  couple: { couple: ['nový díl "Sloupek"', "kvádr 10 10 60", "materiál S235", "souběh tunel tekutina hustota 1260 viskozita 1000 cP rychlost 2 m/s směr +X rychle pevnost podpora -Z průhyb 0,1 mm"] },
  airframe: { airframe: [WING] },
  aero: { aero: ["součinitele náběh 3 mach 0,5 výška 6000 m; ukázka"] },
  wingload: {
    wingload: [BONES, 'zatížení VC 90 m/s VD 115 m/s materiál "EN AW-2024-T3"'],
    "wingload.life": [BONES, 'zatížení VC 90 m/s VD 115 m/s materiál "EN AW-2024-T3" lety 5000'],
  },
  print: { "print.support": ["nový díl \"Vzorek\"", "kvádr 60 40 20", "tisk struna podložka 220x220x250 materiál petg"], "print.mass": ['nový díl "Vzorek"', "kvádr 60 40 20", "tisk struna podložka 220x220x250 materiál petg"] },
};
