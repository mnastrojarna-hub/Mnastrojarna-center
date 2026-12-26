/** Mikrohilfen der Karte „Zeichnung“ der 2D-Zeichnung (Welle 27, DD27), Deutsch. */
type MicroTip = { what: string; when: string; select?: string; steps: string[]; cmd?: string; note?: string };

export default {
  "draft/zoomFit": {
    what: "Zeigt die ganze Zeichnung über die gesamte Fläche.",
    when: "Nach dem Öffnen einer Datei oder wenn Sie sich in der Zeichnung verirren.",
    steps: ["Klicken Sie auf Ganze Zeichnung."],
    cmd: "zoom rozsah",
    note: "Dasselbe macht die Taste unten rechts auf der Zeichenfläche.",
  },
  "draft/zoomWin": {
    what: "Vergrößert die Stelle, um die Sie ein Rechteck ziehen.",
    when: "Ein kleines Detail oder eine dichte Gruppe von Maßen.",
    steps: ["Klicken Sie auf Zoom Fenster.", "Ziehen Sie ein Rechteck um das Detail; ein einfaches Tippen vergrößert dreifach."],
    cmd: "zoom okno 0,0 50,50",
    note: "Die Lupe schaltet sich danach selbst aus. Sie geht auch während des Zeichnens.",
  },
  "draft/pan": {
    what: "Verschiebt die Zeichnung durch Ziehen mit linker Taste oder Finger.",
    when: "Ohne Mausrad, auf dem Touchpad und auf dem Telefon.",
    steps: ["Klicken Sie auf Verschieben und ziehen Sie die Zeichnung.", "Ein weiterer Klick oder Esc schaltet das Verschieben aus."],
    cmd: "zoom střed 60,40 100",
  },
  "draft/meas": {
    what: "Misst Linienlänge, Lochdurchmesser, Radius, Maß oder den Abstand zweier Punkte.",
    when: "Sie brauchen ein Maß, das in der Zeichnung nicht steht.",
    steps: ["Klicken Sie auf Messen.", "Klicken Sie auf eine Linie oder einen Kreis oder auf zwei Punkte.", "Das Ergebnis steht groß daneben; eine Taste macht daraus ein Maß."],
    cmd: "změřit 0,0 120,80",
    note: "Ein Klick auf eine zweite parallele Linie zeigt den Abstand. Gemessen wird bis Fertig.",
  },
  "draft/measAngle": {
    what: "Misst den Winkel zwischen zwei Linien.",
    when: "Kontrolle einer Schräge, Fase oder Drehung.",
    steps: ["Klicken Sie auf Winkel.", "Klicken Sie auf die erste und die zweite Linie."],
    cmd: "změřit úhel e1 e2",
    note: "Es zählt, auf welcher Seite der Linie Sie klicken: gemessen wird an den gewählten Enden.",
  },
  "draft/measArea": {
    what: "Misst die Fläche innerhalb einer Kontur. Löcher werden abgezogen.",
    when: "Materialverbrauch, Anstrich, Zuschnitt.",
    steps: ["Klicken Sie auf Fläche.", "Klicken Sie in die Form."],
    cmd: "změřit plocha 60,40",
    note: "Die Kontur muss geschlossen sein. Mittellinien und gestrichelte Linien zählen nicht als Grenze.",
  },
  "draft/scaleFix": {
    what: "Rechnet die Zeichnung auf ein bekanntes Maß um. Auch getrennt in X und Y.",
    when: "Das Maß zeigt 4,72 und das Teil hat 120, oder nur die Breite ist gestaucht.",
    steps: ["Klicken Sie auf Maßstab korrigieren, dann auf ein Maß oder eine Linie.", "Geben Sie das wirkliche Maß ein und wählen Sie die Achsen.", "Prüfen Sie die Vorschau und klicken Sie auf Korrigieren."],
    cmd: "opravit-měřítko 0,0 60,0 120",
    note: "Alles ist ein Schritt Rückgängig. Bei ungleichen Achsen werden Kreise zu Ellipsen; das Fenster sagt es.",
  },
  "draft/use3d": {
    what: "Macht aus der Zeichnung eine Skizze und gleich ein 3D-Teil. Rahmen, Maße, Texte und Achsen bleiben weg.",
    when: "Sie haben eine DXF oder DWG und brauchen ein 3D-Modell zum Fräsen oder Schneiden.",
    steps: ["Klicken Sie auf Skizze in 3D und wählen Sie die Ansicht.", "Wählen Sie Extrudieren mit Dicke, Drehen oder Nur Skizze.", "Prüfen Sie die Vorschau: geschlossene Kontur schwarz, offene rot."],
    cmd: "als-skizze extrudieren 12",
    note: "Kleine Lücken werden verbunden. Geht auch in ein offenes Teil, etwa zum Abtragen.",
  },
  "draft/pdf2d": {
    what: "Speichert die Zeichnung als PDF, PNG oder SVG. Zuerst mit Blattvorschau.",
    when: "Druck für die Werkstatt, E-Mail an den Kunden, Archiv.",
    steps: ["Klicken Sie auf PDF.", "Papier und Maßstab werden vorgeschlagen und lassen sich ändern.", "Klicken Sie auf Speichern."],
    cmd: "tisk model pdf A4 mono",
    note: "Linien und Texte sind Vektoren. Ganze Zeichnung, ein Fensterbereich oder ein Blatt aus der DWG.",
  },
  "draft/convert2d": {
    what: "Wandelt DWG in DXF, DXF in DWG oder beides in PDF um, auch mehrere Dateien.",
    when: "Laser oder CAM braucht DXF, der Kunde eine ältere DWG.",
    steps: ["Klicken Sie auf DWG / DXF umwandeln, fügen Sie evtl. Dateien hinzu.", "Wählen Sie Format und Version und klicken Sie auf Umwandeln.", "Lesen Sie die Prüfung und speichern Sie die Datei."],
    cmd: "ověřit-převod dwg R2010",
    note: "Das Ergebnis wird sofort zurückgelesen und verglichen. Verluste sehen Sie vor dem Speichern.",
  },
} as Record<string, MicroTip>;
