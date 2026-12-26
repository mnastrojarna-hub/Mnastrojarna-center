/** Mikronávody – balík „tvary“ (vlna 27, TV27), cs. Klíče: src/cad/help/tips-manifest.ts. */
import type { MicroTip } from "../tips";

export default {
  "prim.prism": {
    what: "Vloží hranol s libovolným počtem hran (3 až 100) s rovnými boky.",
    when: "Šestihranná hlava šroubu nebo matice, čtyřhran, trojúhelníkový čep, osmihranná tyč, s Odebrat zapuštěný šestihran.",
    steps: ["Zvolte Počet hran (nejčastější jsou tlačítka).", "Zadejte Přes plochy (klíč), Přes rohy, nebo Délku strany a Výšku.", "Zvolte Operace a potvrďte OK."],
    cmd: "nhranol 6 18 7,5 v 0 0 40",
    note: "Hlavu šroubu podle ISO 4014 doplní seznam závitů ve formuláři.",
  },
  "prim.pyramid": {
    what: "Vloží jehlan s libovolným počtem hran, špičatý nebo komolý.",
    when: "Hrot, stříška, náběh razníku, komolý přechod mezi dvěma stejnými n-úhelníky.",
    steps: ["Zvolte Počet hran.", "Zadejte Rozměr dole, Rozměr nahoře (0 = špička) a Výšku.", "Zvolte Operace a potvrďte OK."],
    cmd: "jehlan 4 30 20 nahoře 10",
    note: "Rozměr nahoře se měří stejně jako dole (přes plochy, přes rohy, nebo strana).",
  },
  "prim.wedge": {
    what: "Vloží klín: kvádr, jehož horní plocha je kratší, nebo přejde do ostré hrany.",
    when: "Vačka střihadla, dorazový klínek, podložka pod úhel, s Odebrat šikmá plocha.",
    steps: ["Zadejte Délku X, Šířku Y a Výšku.", "Délka nahoře 0 = ostrá hrana, jinak zůstane rovná plocha.", "Zvolte Operace a potvrďte OK."],
    cmd: "klín 40 20 15 nahoře 10",
    note: "Šikmá plocha padá směrem k +X.",
  },
  "prim.torus": {
    what: "Vloží kruhový prstenec zadaný vnějším průměrem a průměrem průřezu.",
    when: "O-kroužek, závěsné oko, s Odebrat drážka pro O-kroužek nebo rádius v osazení.",
    steps: ["Zadejte Vnější průměr a Průměr průřezu.", "Poloha je střed prstence, osa jeho osa otáčení.", "Zvolte Operace a potvrďte OK."],
    cmd: "prstenec 40 5",
    note: "Vnější průměr musí být větší než dvojnásobek průřezu.",
  },
} satisfies Record<string, MicroTip>;
