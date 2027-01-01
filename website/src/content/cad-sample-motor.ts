import type { Locale } from "@/i18n/config";

/** Druhá ukázka na úvodní stránce CADu (MO28-118): dvouproudový motor v řezu. Vlastní návrh, zdroj testdata/proudovy-motor. */
export const MOTOR_GROUPS = [
  { id: "nacelle", nodes: ["Gondola"], color: 0xd5dae0 },
  { id: "fan", nodes: ["Ventilátor"], color: 0x4a5158 },
  { id: "middle", nodes: ["Střední část"], color: 0x8fa0b0 },
  { id: "lpc", nodes: ["Nízkotlaký kompresor"], color: 0x3f7fb5 },
  { id: "hpc", nodes: ["Rotor VTK", "Stator VTK"], color: 0x2f9aa0 },
  { id: "burner", nodes: ["Spalovací komora"], color: 0xe03930 },
  { id: "hpt", nodes: ["Vysokotlaká turbína"], color: 0xe07b2a },
  { id: "lpt", nodes: ["Nízkotlaká turbína"], color: 0xc9a13b },
  { id: "exhaust", nodes: ["Výstup"], color: 0x7d6b60 },
  { id: "bearings", nodes: ["Ložiska"], color: 0xf0f2f4 },
  { id: "gearbox", nodes: ["Pohon příslušenství"], color: 0x6f8f4e },
] as const;
export type MotorGroupId = (typeof MOTOR_GROUPS)[number]["id"];

export const MOTOR_FILE = "/cad/ukazky/proudovy-motor.glb";
export const MOTOR_POSTER = "/cad/docs/proudovy-motor.webp";
/** shodné se souborem modelu (hlídá cad-sample-motor.test.ts) */
export const MOTOR_PIECES = 3558;

/** hřídel, na které se díl točí: 1 = nízkotlaká, 2 = vysokotlaká, 0 = stojí */
export function motorShaft(group: string, part: string): 0 | 1 | 2 {
  if (group === "gearbox" || !/^(Lopatka|Disk|Buben|Hřídel|Kužel náboje|Přední čep)/.test(part)) return 0;
  return group === "hpc" || group === "hpt" ? 2 : 1;
}

export const MOTOR_COPY: Record<Locale, { title: string; text: string; posterAlt: string; whole: string; groupsLabel: string; canvas: string; cut: string; spin: string; groups: Record<MotorGroupId, string> }> = {
  cs: {
    title: "Proudový motor v řezu",
    text: "3 558 kusů, 111 různých dílů, 13,1 tuny. Vlastní návrh vymodelovaný v Mnástrojárna CAD od lopatek po ložiska. Posuňte řez, roztočte rotory a podívejte se dovnitř. Otáčky jsou zpomalené.",
    posterAlt: "Řez dvouproudovým motorem s barevně odlišenými podsestavami, vytvořený v Mnástrojárna CAD",
    whole: "Celý motor",
    groupsLabel: "Části motoru",
    canvas: "3D model proudového motoru v řezu",
    cut: "Řez",
    spin: "Točit rotory",
    groups: { nacelle: "Gondola", fan: "Ventilátor", middle: "Střední část", lpc: "Nízkotlaký kompresor", hpc: "Vysokotlaký kompresor", burner: "Spalovací komora", hpt: "Vysokotlaká turbína", lpt: "Nízkotlaká turbína", exhaust: "Výstup", bearings: "Ložiska", gearbox: "Pohon příslušenství" },
  },
  en: {
    title: "A jet engine in section",
    text: "3,558 components, 111 different parts, 13.1 tonnes. Our own design, modelled in Mnástrojárna CAD from the blades to the bearings. Move the section, spin the rotors and look inside. The speed is slowed down.",
    posterAlt: "Section through a turbofan engine with colour-coded subassemblies, created in Mnástrojárna CAD",
    whole: "Whole engine",
    groupsLabel: "Engine subassemblies",
    canvas: "3D model of a jet engine in section",
    cut: "Section",
    spin: "Spin rotors",
    groups: { nacelle: "Nacelle", fan: "Fan", middle: "Intermediate case", lpc: "Low-pressure compressor", hpc: "High-pressure compressor", burner: "Combustor", hpt: "High-pressure turbine", lpt: "Low-pressure turbine", exhaust: "Exhaust", bearings: "Bearings", gearbox: "Accessory drive" },
  },
  de: {
    title: "Ein Strahltriebwerk im Schnitt",
    text: "3.558 Teile, 111 verschiedene Bauteile, 13,1 Tonnen. Eigener Entwurf, modelliert in Mnástrojárna CAD von den Schaufeln bis zu den Lagern. Verschieben Sie den Schnitt, drehen Sie die Rotoren und sehen Sie hinein. Die Drehzahl ist verlangsamt.",
    posterAlt: "Schnitt durch ein Zweistromtriebwerk mit farbigen Baugruppen, erstellt in Mnástrojárna CAD",
    whole: "Ganzes Triebwerk",
    groupsLabel: "Baugruppen des Triebwerks",
    canvas: "3D-Modell eines Strahltriebwerks im Schnitt",
    cut: "Schnitt",
    spin: "Rotoren drehen",
    groups: { nacelle: "Gondel", fan: "Fan", middle: "Zwischengehäuse", lpc: "Niederdruckverdichter", hpc: "Hochdruckverdichter", burner: "Brennkammer", hpt: "Hochdruckturbine", lpt: "Niederdruckturbine", exhaust: "Abgasaustritt", bearings: "Lager", gearbox: "Hilfsgeräteantrieb" },
  },
};
