/**
 * Vlna 28, MO28-08 – mechanické vlastnosti materiálů pro výpočet pevnosti (20 °C).
 *
 * Modul pružnosti, Poissonovo číslo a roztažnost podle třídy materiálu (EN 1993-1-1, EN 1999-1-1, EN 1561, datové listy).
 * Mez kluzu a pevnost jen podle přesného označení – nejnižší hodnoty normy pro běžnou tloušťku, další značky z materiálové knihovny (w28material). Neznámé označení = mez se
 * nevymýšlí: spočítá se napětí a bezpečnost až po zadání Re= a Rm=.
 */
import { materialClass } from "../agent-strict";
import { densityInfo, gradeDensity, type MassSource } from "../mass-model";
import { guaranteed, metalClass, nonMetal } from "../w28material/library";

export type Mech = {
  /** MPa, –, kg/m³, 1/K */
  E: number;
  nu: number;
  rho: number;
  alpha: number;
  /** MPa; chybí = neznámá */
  re?: number;
  rm?: number;
  /** křehký materiál: posuzuje se největší hlavní napětí proti pevnosti */
  brittle?: boolean;
  /** únava: podíl meze únavy (střídavý ohyb hladké tyče) z Rm, nejvyšší hodnota MPa a počet cyklů, pro který platí */
  fatigue?: { k: number; cap: number; n: number; endless: boolean };
  cls: string;
  name: string;
};

/** třída → E, ν, α */
const ELASTIC: Record<string, [number, number, number]> = {
  ocel: [210_000, 0.3, 12e-6],
  nerez: [200_000, 0.3, 16e-6],
  hss: [220_000, 0.3, 11e-6],
  hlinik: [70_000, 0.33, 23e-6],
  mosaz: [100_000, 0.34, 19e-6],
  med: [120_000, 0.34, 17e-6],
  bronz: [110_000, 0.34, 18e-6],
  titan: [114_000, 0.34, 8.6e-6],
  litina: [110_000, 0.26, 10e-6],
  zinek: [85_000, 0.27, 27e-6],
  in718: [200_000, 0.29, 13e-6],
  in625: [207_000, 0.28, 12.8e-6],
  sklo: [70_000, 0.23, 9e-6],
  pom: [2_800, 0.38, 110e-6],
  pa6: [2_000, 0.39, 90e-6],
  "pe-hd": [1_000, 0.42, 180e-6],
  pp: [1_400, 0.42, 150e-6],
  pvc: [3_000, 0.38, 80e-6],
  pmma: [3_200, 0.37, 70e-6],
  pc: [2_300, 0.37, 65e-6],
  abs: [2_200, 0.37, 90e-6],
  pet: [3_000, 0.38, 70e-6],
};
for (const id of ["1.2311", "1.2343", "1.2738", "1.1730", "1.7131", "1.2516"]) ELASTIC[id] = ELASTIC.ocel;

/** označení (bez mezer a pomlček, malá písmena) → Re, Rm; nejnižší hodnoty norem */
const GRADES: [RegExp, number, number][] = [
  // EN 10025-2 (do 16 mm)
  [/^s235/, 235, 360],
  [/^s275/, 275, 410],
  [/^s355/, 355, 470],
  [/^s460/, 460, 540],
  [/^s690/, 690, 770],
  [/^s960/, 960, 980],
  [/^(csn)?11373|^e235|^1\.0038/, 235, 360],
  [/^(csn)?11523|^1\.057[07]/, 355, 470],
  // EN 10025-2, strojní oceli
  [/^e295|^1\.0050/, 295, 470],
  [/^e335|^1\.0060/, 335, 570],
  [/^e360|^1\.0070/, 360, 670],
  // EN 10083-2 normalizačně žíháno, průměr 16–100 mm
  [/^c45e?\+?n?$|^1\.0503|^1\.1191|^(csn)?12050/, 305, 580],
  [/^c45e?\+qt/, 430, 650],
  [/^c60e?\+?n?$|^1\.0601|^1\.1221/, 340, 670],
  // EN 10083-3 zušlechtěno, průměr 40–100 mm
  [/^42crmo4|^1\.7225/, 650, 900],
  [/^34crnimo6|^1\.6582/, 800, 1000],
  [/^30crnimo8|^1\.6580/, 900, 1100],
  [/^51crv4|^1\.8159/, 700, 900],
  // AMS 6257 (kaleno a popuštěno, podélně nejméně 280 / 230 ksi)
  [/^(aisi|sae)?300m$|^ams6257$|^k44220$/, 1585, 1930],
  // EN 10084, jádro po cementování a kalení (průměr 30 mm)
  [/^16mncr5|^1\.7131/, 590, 780],
  [/^18crnimo76|^1\.6587/, 785, 1080],
  // nástrojové oceli podle dodacího stavu
  [/^1\.2311|^40crmnmo7|^1\.2738/, 800, 950],
  [/^1\.1730|^c45u/, 340, 640],
  // EN 10088-3
  [/^1\.4301|^x5crni1810|^1\.4307/, 190, 500],
  [/^1\.440[14]|^x5crnimo17122|^x2crnimo17122|^1\.4571/, 200, 500],
  [/^1\.4462/, 450, 650],
  [/^1\.4542\+?p1070|^174ph/, 1000, 1070],
  // EN 755-2, EN 485-2
  [/^(enaw)?6082t6|^enaw6082$|^almgsi1$/, 250, 295],
  [/^(enaw)?6060t66/, 160, 215],
  [/^(enaw)?6061t6/, 240, 260],
  [/^(enaw)?7075t6/, 460, 530],
  [/^(enaw)?2024t[34]/, 290, 420],
  [/^(enaw)?5083/, 125, 275],
  [/^(enaw)?5754/, 80, 190],
  // ASTM B348 grade 5 / grade 2
  [/^ti6al4v|^3\.7165|^3\.7164|^tigr(ade)?5/, 828, 895],
  [/^tigr(ade)?2|^3\.7035/, 275, 345],
  // ASTM B637 (718 vytvrzeno), B443 (625 žíháno)
  [/718$|^2\.4668|^nicr19fe19nb5mo3/, 1034, 1275],
  [/625$|^2\.4856|^nicr22mo9nb/, 414, 827],
  // EN 1563
  [/^(en)?gjs40015|^ggg40|^0\.7040/, 250, 400],
  [/^(en)?gjs5007|^ggg50|^0\.7050/, 320, 500],
  [/^(en)?gjs7002|^ggg70|^0\.7070/, 420, 700],
  // šrouby ISO 898-1
  [/^8\.8$/, 640, 800],
  [/^10\.9$/, 940, 1040],
  [/^12\.9$/, 1100, 1220],
];
/** šedá litina EN 1561: jen pevnost v tahu */
const GREY: [RegExp, number, number][] = [[/^(en)?gjl150|^gg15/, 150, 90_000], [/^(en)?gjl200|^gg20/, 200, 100_000], [/^(en)?gjl250|^gg25|^0\.6025|^(csn)?422425/, 250, 110_000], [/^(en)?gjl300|^gg30/, 300, 120_000]];

const FATIGUE: Record<string, NonNullable<Mech["fatigue"]>> = {
  ocel: { k: 0.5, cap: 700, n: 1e6, endless: true },
  nerez: { k: 0.4, cap: 700, n: 1e7, endless: true },
  hss: { k: 0.4, cap: 700, n: 1e7, endless: true },
  litina: { k: 0.4, cap: 300, n: 1e7, endless: true },
  hlinik: { k: 0.4, cap: 130, n: 5e8, endless: false },
  mosaz: { k: 0.3, cap: 150, n: 1e8, endless: false },
  bronz: { k: 0.3, cap: 150, n: 1e8, endless: false },
  med: { k: 0.3, cap: 110, n: 1e8, endless: false },
  titan: { k: 0.45, cap: 550, n: 1e7, endless: false },
  in718: { k: 0.4, cap: 550, n: 1e8, endless: false },
  in625: { k: 0.4, cap: 400, n: 1e8, endless: false },
};

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\s/_-]/g, "");

export type MechGiven = Partial<Record<"E" | "nu" | "rho" | "re" | "rm" | "alpha", number>>;

/** vlastnosti materiálu dílu; null = třída bez údajů (dřevo, beton, pryž, neznámé označení) a bez zadaného E */
export function mechOf(d: MassSource, given: MechGiven = {}): Mech | null {
  // třída podle označení (i když v dokumentu zůstala výchozí ocel), jinak zvolená třída
  const of = d.materialName?.trim() ? (materialClass(d.materialName) ?? metalClass(d.materialName) ?? null) : null;
  const dens = densityInfo(d);
  const info = of ? { cls: of, by: dens.by === "own" ? "own" : "class", value: dens.by === "own" ? dens.value : gradeDensity(of, d.materialName) } : dens;
  const name = d.materialName?.trim() || info.cls;
  // plast, keramika nebo spékaný díl z knihovny: modul značky; bez druhu v programu se ručně zadá E (nikdy se nebere ocel)
  const other = d.materialName?.trim() ? nonMetal(d.materialName) : undefined;
  const known = other && !of ? undefined : info.by === "class" || info.by === "own" ? ELASTIC[info.cls] : undefined;
  const rho = given.rho ?? (info.value === null ? undefined : info.value * 1000);
  if (rho === undefined || !(given.E ?? known?.[0])) return null;
  const c = plain(name);
  const g = known ? GRADES.find(([re]) => re.test(c)) : undefined;
  const grey = info.cls === "litina" ? GREY.find(([re]) => re.test(c)) : undefined;
  // značka mimo tabulku výše: zaručená minima z materiálové knihovny (NM28-06); „tvrdost“ ani typické hodnoty se neberou
  const lib = known && !g && !grey ? guaranteed(name) : undefined;
  const base = ELASTIC[info.cls]?.[0] === ELASTIC.ocel[0] ? "ocel" : info.cls;
  const ductile = info.cls === "litina" && g;
  return {
    E: given.E ?? (known && other?.E) ?? grey?.[2] ?? (ductile ? 169_000 : known![0]),
    nu: given.nu ?? known?.[1] ?? 0.3,
    alpha: given.alpha ?? known?.[2] ?? 0,
    rho,
    re: given.re ?? g?.[1] ?? lib?.re,
    rm: given.rm ?? g?.[2] ?? grey?.[1] ?? lib?.rm,
    ...((grey || (info.cls === "litina" && lib && lib.re === undefined) || info.cls === "sklo") && given.re === undefined ? { brittle: true } : {}),
    ...(known && FATIGUE[base] ? { fatigue: FATIGUE[base] } : {}),
    cls: info.cls,
    name,
  };
}
