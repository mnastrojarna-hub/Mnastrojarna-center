/** Mikronávody: zakázka, předání, kontroly, předloha a díry na kružnici (vlna 26, AU26-06). */
import type { MicroTip } from "../tips";

export default {
  "job.job": {
    what: "Založí zakázku, zapíše zadání zákazníka a vede deník všech kroků.",
    when: "Na začátku práce, dřív než začnete modelovat nebo kreslit.",
    steps: ["Klikněte na Zakázka, vyberte druh práce a zapište název.", "Klikněte na Začít zakázku.", "Vložte zadání tak, jak přišlo, a klikněte na Zapsat zadání."],
    cmd: "zakázka začít model \"Deska\"",
    note: "Změnu od zákazníka zapište jako doplněk, původní zadání zůstane.",
  },
  "job.handover": {
    what: "Zkontroluje model, výkres a zadání, vydá soubory a sestaví předávací zprávu.",
    when: "Když je díl hotový, nebo když práci bez dalších podkladů nejde dokončit.",
    steps: ["Zaškrtněte soubory: PDF výkres, STEP model, sdílený odkaz.", "Klikněte na Předat a přečtěte otevřené body.", "Zprávu zkopírujte tlačítkem Kopírovat zprávu."],
    cmd: "předat pdf step",
    note: "Chybí-li podklad, napište důvod a klikněte na Označit jako blokované.",
  },
  "job.checks": {
    what: "Ověří těleso, soubor STEP, sestavu, výstup výkresu, sdílený odkaz a původ dílu.",
    when: "Před předáním a před odesláním souborů zákazníkovi.",
    steps: ["Vyberte, co chcete ověřit, a klikněte na tlačítko v daném rámečku.", "Výsledek se ukáže dole: nejdřív chyby, pak varování a co je v pořádku."],
    cmd: "kontrola přesně step",
    note: "Přesná kontrola složitého dílu trvá i desítky sekund.",
  },
  "job.lists": {
    what: "Vypíše najednou všechny díry, válce, pomocné prvky nebo údaje o tělese.",
    when: "Kontrola průměrů, hloubek a poloh bez klikání na každou díru zvlášť.",
    steps: ["Klikněte na Díry, Válce, Pomocné prvky nebo Těleso.", "Seznam s rozměry se ukáže v panelu."],
    cmd: "měřit díry",
  },
  "job.dims": {
    what: "Ukáže u každé kóty výkresu, odkud její hodnota je, a umožní zdroj zapsat.",
    when: "Před předáním výkresu a když kótu musí potvrdit zákazník.",
    steps: ["Klikněte na Vypsat zdroje kót.", "Klikněte na kótu bez zdroje a vyberte zdroj.", "Doplňte, kdo a kdy hodnotu určil, a klikněte na Zapsat zdroj."],
    cmd: "kóty zdroje",
    note: "Doplní zákazník: kóta dostane na výkresu otazník.",
  },
  "job.template": {
    what: "Překreslí výkres zákazníka nebo podle něj připraví model a porovná je kótu po kótě.",
    when: "Zákazník poslal výkres DWG, DXF nebo PDF.",
    steps: ["Klikněte na Vybrat výkres.", "Klikněte na Překreslit nebo Vymodelovat; MNCAD sepíše kóty předlohy.", "Vymodelujte díl a klikněte znovu – porovnají se kóty."],
    cmd: "překreslit \"predloha.dxf\"",
  },
  "holeCircle": {
    what: "Vyvrtá celou roztečnou kružnici děr jedním zadáním.",
    when: "Příruby, víka a náboje s dírami po obvodu.",
    steps: ["Zadejte průměr roztečné kružnice, počet děr a úhel první díry.", "Zadejte průměr díry nebo závit, hloubku a zahloubení.", "Klikněte na Vytvořit díry."],
    cmd: "díra 9 skrz polárně Ø216 0 polárně Ø216 180",
    note: "Střed kružnice je v počátku dílu; nerovnoměrné díry zadejte výčtem úhlů.",
  },
} satisfies Record<string, MicroTip>;
