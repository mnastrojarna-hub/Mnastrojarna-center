/** Mikronávody – balík „tvary“ (vlna 27, TV27), de. Klíče: src/cad/help/tips-manifest.ts. */
import type { MicroTip } from "../tips";

export default {
  "prim.prism": {
    what: "Fügt ein Prisma mit beliebiger Kantenzahl (3 bis 100) und ebenen Seiten ein.",
    when: "Sechskantkopf einer Schraube oder Mutter, Vierkant, Dreieckzapfen, Achtkantstange; mit Entfernen ein Innensechskant.",
    steps: ["Kantenzahl wählen (Tasten für die häufigsten).", "Schlüsselweite, Eckmaß oder Seitenlänge und die Höhe eingeben.", "Operation wählen und mit OK bestätigen."],
    cmd: "prisma 6 18 7,5 bei 0 0 40",
    note: "Den Schraubenkopf nach ISO 4014 füllt die Gewindeliste im Formular aus.",
  },
  "prim.pyramid": {
    what: "Fügt eine Pyramide mit beliebiger Kantenzahl ein, spitz oder als Stumpf.",
    when: "Spitze, kleines Dach, Stempelanschnitt, Übergang zwischen zwei ähnlichen Vielecken.",
    steps: ["Kantenzahl wählen.", "Maß unten, Maß oben (0 = Spitze) und Höhe eingeben.", "Operation wählen und mit OK bestätigen."],
    cmd: "pyramide 4 30 20 oben 10",
    note: "Das obere Maß gilt wie das untere (Schlüsselweite, Eckmaß oder Seite).",
  },
  "prim.wedge": {
    what: "Fügt einen Keil ein: einen Quader mit kürzerer oberer Fläche oder scharfer Kante.",
    when: "Schieberkeil, Anschlagkeil, Winkelunterlage; mit Entfernen eine Schräge.",
    steps: ["Länge X, Breite Y und Höhe eingeben.", "Länge oben 0 = scharfe Kante, sonst bleibt eine ebene Fläche.", "Operation wählen und mit OK bestätigen."],
    cmd: "keil 40 20 15 oben 10",
    note: "Die Schräge fällt nach +X.",
  },
  "prim.torus": {
    what: "Fügt einen Kreisring mit Außendurchmesser und Querschnittdurchmesser ein.",
    when: "O-Ring, Hebeöse; mit Entfernen eine O-Ring-Nut oder ein Radius am Absatz.",
    steps: ["Außendurchmesser und Querschnittdurchmesser eingeben.", "Die Position ist die Ringmitte, die Achse seine Drehachse.", "Operation wählen und mit OK bestätigen."],
    cmd: "torus 40 5",
    note: "Der Außendurchmesser muss größer als der doppelte Querschnitt sein.",
  },
} satisfies Record<string, MicroTip>;
