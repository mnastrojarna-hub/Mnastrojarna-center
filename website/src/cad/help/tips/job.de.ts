/** Mikronávody: zakázka, předání, kontroly, předloha a díry na kružnici (vlna 26, AU26-06). */
import type { MicroTip } from "../tips";

export default {
  "job.job": {
    what: "Legt einen Auftrag an, speichert die Vorgabe des Kunden und führt ein Protokoll aller Schritte.",
    when: "Zu Beginn der Arbeit, vor dem Modellieren oder Zeichnen.",
    steps: ["Auf Auftrag klicken, Art der Arbeit wählen und Namen eingeben.", "Auf Auftrag beginnen klicken.", "Vorgabe im Wortlaut einfügen und auf Vorgabe eintragen klicken."],
    cmd: "zakázka začít model \"Deska\"",
    note: "Spätere Kundenänderungen als Ergänzung eintragen, die Vorgabe bleibt erhalten.",
  },
  "job.handover": {
    what: "Prüft Modell, Zeichnung und Vorgabe, gibt die Dateien aus und erstellt die Übergabenachricht.",
    when: "Wenn das Teil fertig ist oder ohne weitere Angaben nicht fertig werden kann.",
    steps: ["Dateien ankreuzen: PDF-Zeichnung, STEP-Modell, geteilter Link.", "Auf Übergeben klicken und die offenen Punkte lesen.", "Die Nachricht mit Nachricht kopieren übernehmen."],
    cmd: "předat pdf step",
    note: "Fehlt etwas, Grund eingeben und auf Als blockiert markieren klicken.",
  },
  "job.checks": {
    what: "Prüft Körper, STEP-Datei, Baugruppe, Zeichnungsausgabe, geteilten Link und Herkunft des Teils.",
    when: "Vor der Übergabe und vor dem Versand von Dateien an den Kunden.",
    steps: ["Wählen, was geprüft werden soll, und auf die Taste im Feld klicken.", "Das Ergebnis erscheint unten: zuerst Fehler, dann Warnungen und was in Ordnung ist."],
    cmd: "kontrola přesně step",
    note: "Die genaue Prüfung eines komplexen Teils dauert bis zu einigen zehn Sekunden.",
  },
  "job.lists": {
    what: "Listet alle Bohrungen, Zylinder, Hilfselemente oder die Körperdaten auf einmal auf.",
    when: "Durchmesser, Tiefen und Lagen prüfen, ohne jede Bohrung anzuklicken.",
    steps: ["Auf Bohrungen, Zylinder, Hilfselemente oder Körper klicken.", "Die Liste mit den Maßen erscheint im Panel."],
    cmd: "měřit díry",
  },
  "job.dims": {
    what: "Zeigt zu jedem Zeichnungsmaß, woher der Wert stammt, und trägt die Quelle ein.",
    when: "Vor der Übergabe einer Zeichnung und wenn der Kunde ein Maß bestätigen muss.",
    steps: ["Auf Maßquellen auflisten klicken.", "Ein Maß ohne Quelle anklicken und die Quelle wählen.", "Eintragen, wer den Wert wann festgelegt hat, und auf Quelle eintragen klicken."],
    cmd: "kóty zdroje",
    note: "Kunde ergänzt: Das Maß erhält auf der Zeichnung ein Fragezeichen.",
  },
  "job.template": {
    what: "Zeichnet die Kundenzeichnung nach oder bereitet ein Modell danach vor und vergleicht Maß für Maß.",
    when: "Der Kunde hat eine Zeichnung als DWG, DXF oder PDF geschickt.",
    steps: ["Auf Zeichnung wählen klicken.", "Auf Nachzeichnen oder Modellieren klicken; MNCAD listet die Maße der Vorlage.", "Teil modellieren und erneut klicken – die Maße werden verglichen."],
    cmd: "překreslit \"predloha.dxf\"",
  },
  "holeCircle": {
    what: "Bohrt einen kompletten Lochkreis mit einer Eingabe.",
    when: "Flansche, Deckel und Naben mit Bohrungen am Umfang.",
    steps: ["Lochkreisdurchmesser, Anzahl und Winkel der ersten Bohrung eingeben.", "Bohrungsdurchmesser oder Gewinde, Tiefe und Senkung eingeben.", "Auf Bohrungen erstellen klicken."],
    cmd: "díra 9 skrz polárně Ø216 0 polárně Ø216 180",
    note: "Der Kreismittelpunkt ist der Teilursprung; ungleiche Teilung als Winkelliste eingeben.",
  },
} satisfies Record<string, MicroTip>;
