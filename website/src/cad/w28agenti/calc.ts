/**
 * Výpočty jako samostatné nástroje vzdáleného pluginu (vlna 28, AG28-10). Dřív byly schované ve větě u nástroje `start`
 * a asistent, který vybírá podle názvu, o nich nevěděl. Každý nástroj vezme řádky příkazů MCADu (`commands`), u výpočtů
 * nad dílem i díl (`script` nebo `code`), a vrátí odkaz; počítá MCAD v prohlížeči, výsledek dá `stav`.
 * Vzory v popisu pole `commands` jsou skutečné zápisy – hlídá je calc.test.ts.
 */
import { parseAgentText } from "../agent";
import { tr } from "../i18n";
import { LINK_HOW, type RemotePlan } from "./remote";

type Json = Record<string, unknown>;
type T3 = { cs: string; en: string; de: string };
type Calc = {
  title: T3;
  text: T3;
  /** druhy příkazů, z nichž aspoň jeden musí v `commands` být */
  ops: readonly string[];
  /** výpočet potřebuje díl */
  body: boolean | ((ops: string[]) => boolean);
  examples: readonly string[];
  /** jednotky a význam čísel ve vzorech (výběr naslepo 1. 1. 2027: asistent je musel hádat) */
  note: string;
};

export const REMOTE_CALC = ["analyze_strength_and_heat", "simulate_flow", "simulate_hydraulics_pneumatics", "calculate_belt_drive", "simulate_circuit", "simulate_control_system", "analyze_rotating_machine", "simulate_aircraft", "check_3d_print", "insert_standard_part"] as const;
export type RemoteCalc = (typeof REMOTE_CALC)[number];
export const isRemoteCalc = (n: string): n is RemoteCalc => (REMOTE_CALC as readonly string[]).includes(n);

export const CALC: Record<RemoteCalc, Calc> = {
  analyze_strength_and_heat: {
    title: { cs: "pevnost a teplo dílu", en: "strength and heat of a part", de: "Festigkeit und Wärme eines Teils" },
    text: {
      en: "stress, deflection, safety factor, fatigue, natural frequencies or temperature of one part, e.g. “will this bracket hold 400 N”, “how hot does it get”. Linear calculation of a single part; give the exact material grade.",
      cs: "Napětí, průhyb, bezpečnost, únava, vlastní kmity nebo teplota jednoho dílu, např. „unese ten držák 400 N“, „jak se ohřeje“. Lineární výpočet jednoho dílu; uveď přesné označení materiálu.",
      de: "Spannung, Durchbiegung, Sicherheit, Ermüdung, Eigenfrequenzen oder Temperatur eines Teils, z. B. „hält der Halter 400 N“. Lineare Rechnung eines Einzelteils; genaue Werkstoffbezeichnung angeben.",
    },
    ops: ["strength", "heat"],
    body: true,
    note: "Force N as x y z; a face is +X -X +Y -Y +Z -Z (top, bottom…). teplo: teplota °C, výkon W into a face, proudění = coefficient W/m²K and ambient °C, zdroj W in the whole part.",
    examples: ["pevnost podpora -X síla +X 0 0 -400", "pevnost podpora -X síla +X 0 0 -400 cykly 1e6 střídavě", "pevnost kmity 3 podpora -X", "teplo teplota -X 100 proudění ostatní 10 20 dovoleno 80", "teplo výkon spodní 50 proudění ostatní 25 20"],
  },
  simulate_flow: {
    title: { cs: "proudění vzduchu a kapalin", en: "air and liquid flow", de: "Luft- und Flüssigkeitsströmung" },
    text: {
      en: "air or liquid flowing around a part, through its channels, or through piping: drag, lift, pressure loss, flow rate, e.g. “pressure drop in 12 m of pipe”. Piping needs no part. Flow around a part is reliable only at low speed or small size; the answer states its uncertainty.",
      cs: "Vzduch nebo kapalina kolem dílu, v jeho kanálech nebo v potrubí: odpor, vztlak, tlaková ztráta, průtok, např. „tlaková ztráta 12 m trubky“. Potrubí díl nepotřebuje. Obtékání dílu jen při malé rychlosti nebo rozměru; výsledek uvádí nejistotu.",
      de: "Luft oder Flüssigkeit um ein Teil, durch seine Kanäle oder durch Rohrleitungen: Widerstand, Auftrieb, Druckverlust, Durchfluss. Rohrleitungen brauchen kein Teil. Umströmung ist nur bei kleiner Geschwindigkeit oder Größe verlässlich; die Antwort nennt die Unsicherheit.",
    },
    ops: ["flow", "tunnel", "channel"],
    body: (k) => k.includes("tunnel") || k.includes("channel"),
    note: "After the fluid name comes its temperature in °C; průměr in mm, délka in m.",
    examples: ["potrubí voda 20 průtok 50 l/min průměr 25 délka 12 koleno 3 ventil kulový dovoleno 0.5 bar", "tunel vzduch 20 rychlost 0.05 m/s směr +X nahoru +Z", "proudění otvory", "proudění voda 20 vstup 1 průtok 6 l/min výstup 2"],
  },
  simulate_hydraulics_pneumatics: {
    title: { cs: "hydraulika a pneumatika", en: "hydraulics and pneumatics", de: "Hydraulik und Pneumatik" },
    text: {
      en: "a hydraulic or pneumatic drive: cylinder size, force, speed, time of the stroke, valve, servo, accumulator, air tank, water hammer, sequence of steps, e.g. “cylinder for 500 N in half a second”. No part needed.",
      cs: "Hydraulický nebo pneumatický pohon: velikost válce, síla, rychlost, čas zdvihu, rozvaděč, servo, akumulátor, vzdušník, tlakový ráz, sled kroků, např. „válec na 500 N za půl sekundy“. Díl není potřeba.",
      de: "Hydraulischer oder pneumatischer Antrieb: Zylindergröße, Kraft, Geschwindigkeit, Hubzeit, Ventil, Servo, Speicher, Druckbehälter, Druckstoß, Schrittfolge. Kein Teil nötig.",
    },
    ops: ["flow", "hydro", "pneu"],
    body: false,
    note: "63/36 = piston/rod Ø mm; zdvih in mm; hmotnost in kg, sklon 90 = lifts vertically, sklon 0 = horizontal; síla = extra load besides the weight.",
    examples: [
      "hydraulika válec 63/36 tlak 160 bar průtok 40 l/min zdvih 400 síla 40 kN",
      "hydraulika válec 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min rozvaděč 60 l/min 5 bar hmotnost 500 síla 30 kN dovoleno 2.5 s",
      "pneumatika návrh síla 500 N zdvih 200 čas 0.5 s tlak 6 bar hmotnost 20 sklon 90",
      "pneumatika nádoba 10 l plnění tlak 6 bar do 5 bar tryska 2",
    ],
  },
  calculate_belt_drive: {
    title: { cs: "řemenový pohon", en: "belt drive", de: "Riementrieb" },
    text: {
      en: "a drive with two pulleys and V-belts or an HTD timing belt: number of belts or width, pulleys, belt length, pretension, shaft load, e.g. “belts for a 5.5 kW motor, 1450 to 720 rpm”. Lower of two catalogues. No part needed.",
      cs: "Pohon se dvěma řemenicemi a klínovými řemeny nebo ozubeným řemenem HTD: počet řemenů nebo šířka, řemenice, délka, předpětí, síla na hřídel. Díl není potřeba.",
      de: "Antrieb mit zwei Scheiben und Keilriemen oder HTD-Zahnriemen: Riemenzahl oder Breite, Scheiben, Riemenlänge, Vorspannung, Wellenkraft. Kein Teil nötig.",
    },
    ops: ["belt"],
    body: false,
    note: "otáčky driving na driven rpm; profil SPZ–SPC XPZ–XPC Z A B C D or HTD 5M 8M 14M (ask, or say you assumed it); osa = centre distance or délka = belt length, mm; optional řemenice d1/d2 mm, zuby z1/z2, zátěž lehká|střední|těžká|extrémní; řemenů N or šířka mm = check what the user has.",
    examples: ["řemenový pohon 5.5 kW otáčky 1450 na 720 profil SPA osa 500 zátěž střední", "řemenový pohon 4 kW otáčky 1450 na 725 profil 8M zuby 32/64 osa 400 šířka 30"],
  },
  simulate_circuit: {
    title: { cs: "elektrický obvod", en: "electric circuit", de: "elektrische Schaltung" },
    text: {
      en: "an electric or electronic circuit: voltages and currents over time, AC, three phases, voltage drop, breaker, short circuit, diodes, transistors, op-amps, logic, e.g. “voltage on the capacitor after 50 ms”. Design aid, not an electrical inspection. No part needed.",
      cs: "Elektrický nebo elektronický obvod: napětí a proudy v čase, střídavý proud, tři fáze, úbytek, jistič, zkrat, diody, tranzistory, zesilovače, logika, např. „napětí na kondenzátoru za 50 ms“. Pomůcka k návrhu, ne revize. Díl není potřeba.",
      de: "Elektrische oder elektronische Schaltung: Spannungen und Ströme über der Zeit, Wechselstrom, Drehstrom, Spannungsfall, Sicherung, Kurzschluss, Dioden, Transistoren, Verstärker, Logik. Entwurfshilfe, keine Prüfung. Kein Teil nötig.",
    },
    ops: ["circuit"],
    body: false,
    note: "Element, its nodes, value; node 0 = ground. W1 = cable: cores x length, cross-section; zkrat K = short circuit at node K.",
    examples: ["obvod U1 A 0 24 V; R1 A B 100; C1 B 0 100 uF; čas 50 ms; graf", "obvod U1 L N 230 V 50 Hz Ri 0.2; F1 L A B16; W1 A K 2x25 m 2.5 mm2 Iz 21 A; R1 K N 2 kW 230 V; dovoleno 3 %; zkrat K"],
  },
  simulate_control_system: {
    title: { cs: "regulace a pohyb v čase", en: "control system over time", de: "Regelung über der Zeit" },
    text: {
      en: "a dynamic system over time: mass, spring, damper, motor, PID controller, servo drive, e.g. “does this PID move a 2 kg slide 100 mm in 1.5 s”, “will the motor reach 1500 rpm”. No part needed.",
      cs: "Soustava v čase: hmota, pružina, tlumič, motor, regulátor PID, servopohon, např. „najede s tímhle PID saně 2 kg na 100 mm do 1,5 s“, „dotočí se motor na 1500 otáček“. Díl není potřeba.",
      de: "Dynamisches System über der Zeit: Masse, Feder, Dämpfer, Motor, PID-Regler, Servoantrieb. Kein Teil nötig.",
    },
    ops: ["system"],
    body: false,
    note: "You give the controller constants and the target; the answer says whether the target is met. Limit of the controller output: meze -24 24.",
    examples: [
      "soustava w = skok 100 mm; e = w - M.x; u = pid e P 400 I 1500 D 40; M = hmota 2 kg; K = pružina M 200 N/m; F = síla M u; čas 2 s; cíl M.x 100 mm do 1.5 s",
      "soustava w = skok 1500 ot/min; e = w - M.v; u = pid e P 0.2 I 10 meze -24 24; M = motor R 0.5 L 1 mH k 0.05 J 1e-4 napětí u; čas 0.5 s; graf",
    ],
  },
  analyze_rotating_machine: {
    title: { cs: "ventilátor, čerpadlo, vrtule, turbína", en: "fan, pump, propeller, turbine", de: "Lüfter, Pumpe, Propeller, Turbine" },
    text: {
      en: "a fan, pump, propeller, compressor, turbine or jet engine cycle: thrust, pressure, power, efficiency, e.g. “thrust of a 1.8 m propeller”. Preliminary design from blade dimensions, not a certified value. No part needed.",
      cs: "Ventilátor, čerpadlo, vrtule, kompresor, turbína nebo oběh proudového motoru: tah, tlak, výkon, účinnost, např. „tah vrtule 1,8 m“. Předběžný návrh z rozměrů lopatek, ne certifikovaná hodnota. Díl není potřeba.",
      de: "Lüfter, Pumpe, Propeller, Verdichter, Turbine oder Triebwerkskreislauf: Schub, Druck, Leistung, Wirkungsgrad. Vorauslegung aus Schaufelmaßen, kein zertifizierter Wert. Kein Teil nötig.",
    },
    ops: ["turbo"],
    body: false,
    note: "Blade dimensions are required: ask the user, or say that you assumed them. Pairs are position:value – position = radius ratio up to 1, or Ø in mm; tětiva in mm, úhel in degrees from the plane of rotation. Limit: mez tah nejméně 900 N.",
    examples: [
      "stroj ventilátor průměr 500 náboj 250 lopatek 8 tětiva 80 úhel 250:38 500:20 otáčky 1450 síť 120 Pa při 1.5 m3/s; rozváděč",
      "stroj vrtule průměr 1800 náboj 260 lopatek 2 tětiva 0.2:130 0.6:150 1:70 úhel 0.2:48 0.5:27 0.75:19 1:14 profil 4412 otáčky 2400 rychlost 50 m/s výška 1000 m",
    ],
  },
  simulate_aircraft: {
    title: { cs: "letadlo a let", en: "aircraft and flight", de: "Flugzeug und Flug" },
    text: {
      en: "a subsonic transport aircraft: airframe from parameters, lift and drag, load envelope, trim, flight over time, take-off, landing, cockpit instruments and autopilot, e.g. “fly the sample aircraft at 11 km”. Simplified engineering model with an invented sample aircraft; not for real flying or certification.",
      cs: "Podzvukové dopravní letadlo: drak z parametrů, vztlak a odpor, obálka zatížení, vyvážení, let, vzlet, přistání, přístroje a autopilot. Zjednodušený výpočet s vymyšleným letadlem; ne pro skutečné létání ani schvalování.",
      de: "Unterschall-Verkehrsflugzeug: Zelle aus Parametern, Auftrieb und Widerstand, Lastenvielfache, Trimmung, Flug über der Zeit, Start, Landung, Instrumente und Autopilot. Vereinfachtes Modell mit erfundenem Beispielflugzeug; nicht für echten Flug oder Zulassung.",
    },
    ops: ["flight", "cockpit", "airframe", "aero", "wingload"],
    body: false,
    note: "ukázka = the built-in sample aircraft; drak without ukázka = your own one (hledat “drak”).",
    examples: [
      "let ukázka; výška 11 km; rychlost M 0.8",
      "let ukázka; výška 3 km; rychlost 150 m/s; náklon 25°; čas 60 s; graf",
      "kabina ukázka; výška 3 km; rychlost 150 m/s; knipl 10 % v 1 s po 2 s; autopilot výška 3200 m kurz 90° v 10 s; odečet 5 30 60 s",
      "součinitele náběh 3 mach 0,5 výška 6000 m; ukázka",
      "drak ukázka",
    ],
  },
  check_3d_print: {
    title: { cs: "příprava na 3D tisk", en: "3D print check", de: "3D-Druck-Prüfung" },
    text: {
      en: "whether and how a part can be 3D printed: orientation, overhangs, supports, thin walls, bed size, more pieces, file for the slicer, e.g. “how should I print this”. Does not control a printer.",
      cs: "Jestli a jak díl vytisknout na 3D tiskárně: natočení, převisy, podpory, tenké stěny, velikost podložky, víc kusů, soubor pro slicer, např. „jak to mám vytisknout“. Tiskárnu neovládá.",
      de: "Ob und wie ein Teil 3D-gedruckt werden kann: Ausrichtung, Überhänge, Stützen, dünne Wände, Bettgröße, mehrere Stücke, Datei für den Slicer. Steuert keinen Drucker.",
    },
    ops: ["print"],
    body: true,
    note: "podložka = bed in mm; ask the user for the bed and material, or say what you assumed.",
    examples: ["tisk struna podložka 220x220x250 materiál petg", "tisk pryskyřice podložka 140x80x160 orientace natočit 45 0 0", "tisk struna kusů 6 mezera 5 přídavek 0.2 export 3mf"],
  },
  insert_standard_part: {
    title: { cs: "normálie z knihovny", en: "standard part from the library", de: "Normteil aus der Bibliothek" },
    text: {
      en: "a standard or catalogue-size part as a 3D model with STEP: screw, nut, washer, pin, key, bearing, seal, spring, gear, pulley, steel profile, flange, linear guide, pneumatic cylinder, e.g. “STEP of bearing 6204”, “M8x30 screw”. A size the library does not have is refused, never replaced by another.",
      cs: "Normálie nebo katalogový rozměr jako 3D model se STEP: šroub, matice, podložka, kolík, pero, ložisko, těsnění, pružina, ozubené kolo, řemenice, profil, příruba, vedení, např. „STEP ložiska 6204“. Velikost, kterou knihovna nemá, odmítne.",
      de: "Norm- oder Katalogteil als 3D-Modell mit STEP: Schraube, Mutter, Scheibe, Stift, Passfeder, Lager, Dichtung, Feder, Zahnrad, Riemenscheibe, Profil, Flansch, Führung, Pneumatikzylinder. Eine fehlende Größe wird abgelehnt, nie ersetzt.",
    },
    ops: ["library"],
    body: false,
    note: "normálie + designation with the size.",
    examples: ["normálie ložisko 6204", "normálie šroub M8x30", "normálie válec ISO 15552 50x100"],
  },
};

const needsBody = (c: Calc, ops: string[]) => (typeof c.body === "function" ? c.body(ops) : c.body);
const str = (description: string, maxLength: number) => ({ type: "string", description, maxLength });

export function calcSchema(n: RemoteCalc, lang: Json): Json {
  const c = CALC[n];
  const commands = str(`příkazy MCADu po řádcích / MCAD commands, one per line (Czech works in every language; more: hledat). ${c.note} ${c.examples.join("  |  ")}`, 20_000);
  const model = {
    script: str("díl, pro který se počítá: příkazy MCADu, které ho postaví / the part: MCAD commands that build it, e.g. nový díl \"Konzola\"\\nmateriál S355J2\\nkvádr 120 40 10 (other bodies: koule Ø, válec Ø výška)", 40_000),
    code: str("místo script: odkaz nebo kód dřívějšího modelu (create_3d_cad_model) / instead of script: link or code of an earlier model", 8_000),
  };
  return { type: "object", properties: { commands, ...(c.body ? model : {}), lang }, required: ["commands"], additionalProperties: false };
}
export function calcText(n: RemoteCalc): { title: string; description: string } {
  const c = CALC[n];
  return { title: `${c.title.cs} / ${c.title.en}`, description: `Use this when the user asks for: ${c.text.en} ${LINK_HOW} | ${c.text.cs} | ${c.text.de}` };
}

/** díl (je-li potřeba) + příkazy výpočtu → skript, nebo co chybí i se vzory zápisu */
export function calcPlan(n: RemoteCalc, raw: Json): RemotePlan {
  const c = CALC[n];
  const samples = [tr("vzory zápisu: {0}", c.examples.join("  |  "))];
  const a = Object.fromEntries(Object.entries(raw).filter(([k, v]) => v !== null && v !== "" && k !== "lang")) as Json;
  const known = Object.keys(calcSchema(n, {}).properties as Json).filter((k) => k !== "lang");
  const odd = Object.keys(a).find((k) => !known.includes(k));
  if (odd) return { missing: [tr("neznámé pole „{0}“ – {1} zná: {2}", odd.slice(0, 40), n, known.join(", "))] };
  for (const [k, v] of Object.entries(a)) {
    if (typeof v !== "string") return { missing: [tr("parametr „{0}“ musí být {1}", k, "string")] };
  }
  const commands = ((a.commands as string | undefined) ?? "").trim();
  if (!commands) return { missing: [tr("chybí pole „{0}“", "commands"), ...samples] };
  const parsed = parseAgentText(commands);
  const ops = parsed.ops.map((o) => o.k as string);
  // příkaz výpočtu s chybou zápisu: pravý důvod, ne „není příkaz“ (RE28-04)
  if (!ops.some((k) => c.ops.includes(k)) && parsed.errors.length) return { missing: [...parsed.errors.slice(0, 5).map((e) => tr("řádek {0}: {1}", e.line, e.message)), ...samples] };
  if (!ops.some((k) => c.ops.includes(k))) return { missing: [tr("v poli commands není příkaz, který {0} počítá", n), ...samples] };
  const body = (a.script as string | undefined)?.trim();
  if (!body && needsBody(c, ops)) return { missing: [tr("výpočet potřebuje díl: pošli script (příkazy, které ho postaví), nebo code (odkaz dřívějšího modelu)")] };
  const own = (body ?? "").split(/\r?\n/).filter((l) => l.trim() && !/^\s*(?:předat|predat|deliver|übergeben)(?=\s|$)/iu.test(l));
  return { script: [...own, commands].join("\n"), title: "", assumed: [], repairs: [] };
}
