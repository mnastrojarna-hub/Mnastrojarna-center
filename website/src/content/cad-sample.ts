import type { Locale } from "@/i18n/config";

/** Ukázková sestava na úvodní stránce CADu: skupiny podsestav (kódy = uzly 1. úrovně v public/cad/ukazky/motorka.glb). */
export const SAMPLE_GROUPS = [
  { id: "wheels", nodes: ["A01", "A02", "F05", "F06"] },
  { id: "engine", nodes: ["A07"] },
  { id: "exhaust", nodes: ["A20"] },
  { id: "cooling", nodes: ["A21"] },
  { id: "frame", nodes: ["A08"] },
  { id: "fork", nodes: ["A09"] },
  { id: "swingarm", nodes: ["A10", "A12"] },
  { id: "chain", nodes: ["A11"] },
  { id: "body", nodes: ["A13", "X06"] },
  { id: "seat", nodes: ["A14"] },
  { id: "front", nodes: ["A15"] },
  { id: "luggage", nodes: ["A19"] },
] as const;

export type SampleGroupId = (typeof SAMPLE_GROUPS)[number]["id"];

/** průhledné díly (sklo): větrný štít a kryty světel */
export const SAMPLE_GLASS: Record<string, number> = { H07: 0.35, H03: 0.75, H05: 0.75 };

export const SAMPLE_FILE = "/cad/ukazky/motorka.glb";
export const SAMPLE_POSTER = "/cad/docs/motorka.webp";
/** počet kusů a vyráběných dílů – shodné se souborem modelu (hlídá cad-sample.test.ts) */
export const SAMPLE_PIECES = 656;

type SampleCopy = {
  title: string;
  text: string;
  posterAlt: string;
  start: string;
  loading: string;
  failed: string;
  whole: string;
  groupsLabel: string;
  explode: string;
  zoomIn: string;
  zoomOut: string;
  reset: string;
  close: string;
  canvas: string;
  hintMouse: string;
  hintTouch: string;
  pieces: (n: number) => string;
  groups: Record<SampleGroupId, string>;
};

export const CAD_SAMPLE: Record<Locale, SampleCopy> = {
  cs: {
    title: "Celá motorka v jedné sestavě",
    text: `${SAMPLE_PIECES} kusů v podsestavách, vymodelovaných v Mnástrojárna CAD a bez jediné kolize. Otočte si ji, rozložte nebo si prohlédněte jednotlivé celky.`,
    posterAlt: "3D model cestovní motorky s kufry, vytvořený v Mnástrojárna CAD",
    start: "Prohlédnout ve 3D",
    loading: "Načítám model…",
    failed: "3D model se nepodařilo zobrazit. Zkuste to znovu, nebo použijte prohlížeč s podporou WebGL.",
    whole: "Celá motorka",
    groupsLabel: "Části motorky",
    explode: "Rozložit",
    zoomIn: "Přiblížit",
    zoomOut: "Oddálit",
    reset: "Výchozí pohled",
    close: "Zavřít 3D",
    canvas: "3D model motorky",
    hintMouse: "Otáčejte tažením, po kliknutí přibližujte kolečkem.",
    hintTouch: "Otáčejte jedním prstem, přibližujte dvěma.",
    pieces: (n) => `${n} ${n === 1 ? "kus" : n < 5 ? "kusy" : "kusů"}`,
    groups: { wheels: "Kola a brzdy", engine: "Motor", exhaust: "Výfuk", cooling: "Chlazení", frame: "Rám", fork: "Přední vidlice", swingarm: "Kyvka a tlumič", chain: "Řetěz", body: "Nádrž a kapotáž", seat: "Sedlo", front: "Řídítka a přední maska", luggage: "Kufry" },
  },
  en: {
    title: "A complete motorcycle in one assembly",
    text: `${SAMPLE_PIECES} components in subassemblies, modelled in Mnástrojárna CAD without a single collision. Rotate it, explode it or look at one subassembly at a time.`,
    posterAlt: "3D model of a touring motorcycle with panniers, created in Mnástrojárna CAD",
    start: "View in 3D",
    loading: "Loading model…",
    failed: "The 3D model could not be displayed. Try again or use a browser that supports WebGL.",
    whole: "Whole motorcycle",
    groupsLabel: "Motorcycle subassemblies",
    explode: "Explode",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    reset: "Reset view",
    close: "Close 3D",
    canvas: "3D motorcycle model",
    hintMouse: "Drag to rotate. Click the model, then scroll to zoom.",
    hintTouch: "Drag with one finger to rotate, pinch to zoom.",
    pieces: (n) => `${n} ${n === 1 ? "piece" : "pieces"}`,
    groups: { wheels: "Wheels and brakes", engine: "Engine", exhaust: "Exhaust", cooling: "Cooling", frame: "Frame", fork: "Front fork", swingarm: "Swingarm and shock", chain: "Chain", body: "Tank and fairing", seat: "Seat", front: "Handlebar and headlight", luggage: "Panniers" },
  },
  de: {
    title: "Ein komplettes Motorrad in einer Baugruppe",
    text: `${SAMPLE_PIECES} Teile in Unterbaugruppen, modelliert in Mnástrojárna CAD und ohne eine einzige Kollision. Drehen Sie es, zerlegen Sie es oder sehen Sie sich einzelne Baugruppen an.`,
    posterAlt: "3D-Modell eines Reisemotorrads mit Koffern, erstellt in Mnástrojárna CAD",
    start: "In 3D ansehen",
    loading: "Modell wird geladen…",
    failed: "Das 3D-Modell konnte nicht angezeigt werden. Versuchen Sie es erneut oder nutzen Sie einen Browser mit WebGL.",
    whole: "Ganzes Motorrad",
    groupsLabel: "Baugruppen des Motorrads",
    explode: "Zerlegen",
    zoomIn: "Vergrößern",
    zoomOut: "Verkleinern",
    reset: "Standardansicht",
    close: "3D schließen",
    canvas: "3D-Modell des Motorrads",
    hintMouse: "Zum Drehen ziehen. Modell anklicken, dann mit dem Mausrad zoomen.",
    hintTouch: "Mit einem Finger drehen, mit zwei Fingern zoomen.",
    pieces: (n) => `${n} ${n === 1 ? "Teil" : "Teile"}`,
    groups: { wheels: "Räder und Bremsen", engine: "Motor", exhaust: "Auspuff", cooling: "Kühlung", frame: "Rahmen", fork: "Vorderradgabel", swingarm: "Schwinge und Federbein", chain: "Kette", body: "Tank und Verkleidung", seat: "Sitzbank", front: "Lenker und Frontmaske", luggage: "Koffer" },
  },
};
