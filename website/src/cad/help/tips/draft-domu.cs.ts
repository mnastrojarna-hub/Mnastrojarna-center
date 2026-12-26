/** Mikronávody karty „Výkres“ 2D výkresu (vlna 27, DD27), čeština (zdroj). */
type MicroTip = { what: string; when: string; select?: string; steps: string[]; cmd?: string; note?: string };

export default {
  "draft/zoomFit": {
    what: "Ukáže celý výkres přes celou plochu.",
    when: "Po otevření souboru, nebo když se ve výkresu ztratíte.",
    steps: ["Klikněte na Celý výkres."],
    cmd: "zoom rozsah",
    note: "Totéž udělá tlačítko v pravém dolním rohu plátna.",
  },
  "draft/zoomWin": {
    what: "Zvětší místo, kolem kterého natáhnete obdélník.",
    when: "Malý detail nebo hustá skupina kót.",
    steps: ["Klikněte na Lupa oknem.", "Táhněte obdélník kolem detailu; samotné klepnutí místo zvětší třikrát."],
    cmd: "zoom okno 0,0 50,50",
    note: "Lupa se po použití sama vypne. Funguje i uprostřed kreslení.",
  },
  "draft/pan": {
    what: "Posouvá výkres tažením levým tlačítkem nebo prstem.",
    when: "Bez kolečka myši, na touchpadu a na telefonu.",
    steps: ["Klikněte na Posun a táhněte výkresem.", "Dalším kliknutím nebo klávesou Esc posun vypnete."],
    cmd: "zoom střed 60,40 100",
  },
  "draft/meas": {
    what: "Změří délku čáry, průměr díry, poloměr, kótu nebo vzdálenost dvou bodů.",
    when: "Potřebujete rozměr, který ve výkresu není okótovaný.",
    steps: ["Klikněte na Změřit.", "Klikněte na čáru nebo kružnici, případně na dva body.", "Výsledek je velkým písmem u místa; tlačítko z něj udělá kótu."],
    cmd: "změřit 0,0 120,80",
    note: "Klik na druhou rovnoběžnou čáru ukáže rozteč. Měří se dál, dokud nedáte Hotovo.",
  },
  "draft/measAngle": {
    what: "Změří úhel mezi dvěma čarami.",
    when: "Kontrola úkosu, sražení nebo natočení.",
    steps: ["Klikněte na Úhel.", "Klikněte na první a na druhou čáru."],
    cmd: "změřit úhel e1 e2",
    note: "Záleží, na kterou stranu čáry kliknete: měří se úhel u vybraných konců.",
  },
  "draft/measArea": {
    what: "Změří plochu uvnitř obrysu. Díry se odečtou.",
    when: "Spotřeba materiálu, nátěr, výpalek.",
    steps: ["Klikněte na Plocha.", "Klikněte dovnitř tvaru."],
    cmd: "změřit plocha 60,40",
    note: "Obrys musí být uzavřený. Osy a čárkované čáry se neberou jako hranice.",
  },
  "draft/scaleFix": {
    what: "Přepočte výkres podle míry, kterou znáte. I zvlášť v ose X a Y.",
    when: "Kóta ukazuje 4,72 a na dílu je 120, nebo je výkres stažený jen do šířky.",
    steps: ["Klikněte na Opravit měřítko a na kótu nebo čáru se známou mírou.", "Napište skutečnou míru a vyberte osy.", "Zkontrolujte náhled a dejte Opravit."],
    cmd: "opravit-měřítko 0,0 60,0 120",
    note: "Celá oprava je jeden krok Zpět. Při různých osách se kružnice změní na elipsy, okno to řekne.",
  },
  "draft/use3d": {
    what: "Udělá z výkresu skicu a rovnou z ní 3D díl. Rámeček, kóty, texty a osy vynechá.",
    when: "Máte DXF nebo DWG a potřebujete 3D model na obrábění nebo pálení.",
    steps: ["Klikněte na Skica do 3D a vyberte pohled.", "Zvolte Vysunout a tloušťku, Rotovat, nebo Jen skicu.", "Zkontrolujte náhled: uzavřený obrys je černý, neuzavřený červený."],
    cmd: "použít-jako-skicu vysunout 12",
    note: "Malé mezery mezi čarami se spojí. Jde i do otevřeného dílu, třeba jako odebrání.",
  },
  "draft/pdf2d": {
    what: "Uloží výkres jako PDF, PNG nebo SVG. Nejdřív ukáže náhled listu.",
    when: "Tisk do dílny, e-mail zákazníkovi, archiv.",
    steps: ["Klikněte na PDF.", "Papír a měřítko se navrhnou samy, můžete je změnit.", "Klikněte na Uložit."],
    cmd: "tisk model pdf A4 mono",
    note: "Čáry a texty jsou vektorové. Celý výkres, část vybraná oknem, nebo list z DWG.",
  },
  "draft/convert2d": {
    what: "Převede DWG na DXF, DXF na DWG nebo obojí do PDF, i víc souborů najednou.",
    when: "Laser nebo CAM chce DXF, zákazník starší DWG.",
    steps: ["Klikněte na Převést DWG / DXF, případně přidejte další soubory.", "Vyberte formát a verzi, dejte Převést.", "Přečtěte si kontrolu a soubor uložte."],
    cmd: "ověřit-převod dwg R2010",
    note: "Výsledek se hned přečte zpět a porovná. Co starší formát neunese, uvidíte před uložením.",
  },
} as Record<string, MicroTip>;
