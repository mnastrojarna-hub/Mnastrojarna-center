/**
 * Vlna 25 kolo 17b (mask, VER16-HL-A): syntetické věty pro test maskování volného textu v hlášení. Všechny osoby, firmy,
 * adresy, telefony, IČ a označení dílů jsou smyšlené. `secret` = úseky, které se do hlášení NESMÍ dostat; `keep` = technické
 * údaje a slova tvaru věty, která musí zůstat čitelná (reprodukce v pátek).
 */
export type MaskCase = { lang: "cs" | "en" | "de"; text: string; secret: string[]; keep: string[] };

export const MASK_CASES: MaskCase[] = [
  // ── cs ──
  { lang: "cs", text: "Ing. Petra Dvořáková z firmy Strojírna Kovo s.r.o., tel. +420 603 123 456, IČ 12345678 chce výkres 4711-02 do pátku", secret: ["Petra", "Dvořáková", "Kovo", "Strojírna", "603 123 456", "12345678", "4711-02"], keep: ["chce výkres", "do pátku"] },
  { lang: "cs", text: "pošli to na petra.dvorakova@kovo.cz nebo www.kovo.cz/zakazky?id=99 a ulice Dlouhá 12, Brno", secret: ["petra.dvorakova", "kovo.cz", "Dlouhá", "Brno"], keep: ["pošli to na"] },
  { lang: "cs", text: "otvor pro Jana Nováka nesedí, díra Ø20 H7 má být 2× a závit M8", secret: ["Jana", "Nováka"], keep: ["otvor pro", "nesedí", "Ø20", "H7", "2×", "M8"] },
  { lang: "cs", text: "Zákazník Karel Svoboda (karel@firma.example) – díl HX-2000/B, drsnost Ra 3,2", secret: ["Karel", "Svoboda", "karel@", "HX-2000/B"], keep: ["Ra 3,2", "díl"] },
  { lang: "cs", text: "paní Nováková z Kovovýroby Hradec a.s. potřebuje přírubu Ø120 s 6× M10", secret: ["Nováková", "Kovovýroby Hradec"], keep: ["potřebuje přírubu", "Ø120", "6×", "M10"] },
  { lang: "cs", text: "pan Dvořák volal z čísla 777 888 999, že díra Ø10 H7 je posunutá o 0,5 mm", secret: ["Dvořák", "777 888 999"], keep: ["díra", "Ø10", "H7", "0,5 mm"] },
  { lang: "cs", text: "MUDr. Jiří Černý, Na Příkopě 15, 110 00 Praha 1, objednal 50 ks hřídele", secret: ["Jiří", "Černý", "Příkopě", "110 00", "Praha"], keep: ["objednal 50 ks hřídele"] },
  { lang: "cs", text: "výkres VYK-2024-118 rev. B od firmy Alfa Tech spol. s r.o. má kótu 45 ±0,1", secret: ["VYK-2024-118", "Alfa Tech"], keep: ["rev.", "45 ±0,1"] },
  { lang: "cs", text: "Doc. Ing. Marie Procházková, CSc. chce sražení 1×45° na všech hranách", secret: ["Marie", "Procházková"], keep: ["sražení 1×45°", "na všech hranách"] },
  { lang: "cs", text: "dodací adresa: Průmyslová 2473/8, 568 02 Svitavy, kontakt Tomáš Marek", secret: ["Průmyslová", "2473/8", "568 02", "Svitavy", "Tomáš", "Marek"], keep: ["dodací adresa"] },
  { lang: "cs", text: "IČO 274 12 345, DIČ CZ27412345 – faktura pro Josefa Kučeru", secret: ["274 12 345", "CZ27412345", "Josefa", "Kučeru"], keep: ["faktura pro"] },
  { lang: "cs", text: "díl ZK-4471 pro Lenku Horákovou: kapsa 40×20 hloubka 5, R3 v rozích", secret: ["ZK-4471", "Lenku", "Horákovou"], keep: ["kapsa 40×20", "hloubka 5", "R3"] },
  // ── en ──
  { lang: "en", text: "Mr. John Smith from Acme Tooling Ltd. wants drawing DWG-0042 rev C by Friday", secret: ["John", "Smith", "Acme Tooling", "DWG-0042"], keep: ["wants drawing", "by Friday"] },
  { lang: "en", text: "Customer Sarah Connor (sarah.connor@example.org, +44 20 7946 0958) needs 4× M6 threads", secret: ["Sarah", "Connor", "sarah.connor", "7946 0958"], keep: ["needs", "4×", "M6"] },
  { lang: "en", text: "ship to 221B Baker Street, London NW1 6XE, attention Dr. Watson", secret: ["Baker", "London", "NW1 6XE", "Watson"], keep: ["ship to"] },
  { lang: "en", text: "the hole Ø20 H7 for Mike Johnson is 0.2 mm off, see part PN-77812", secret: ["Mike", "Johnson", "PN-77812"], keep: ["the hole", "Ø20", "H7", "0.2 mm off"] },
  { lang: "en", text: "Globex Corporation asked that Emily Brown approves the bracket with Ra 1.6", secret: ["Globex", "Emily", "Brown"], keep: ["approves the bracket", "Ra 1.6"] },
  { lang: "en", text: "call Ms. Taylor on 0161 496 0123 about the 2× counterbore", secret: ["Taylor", "0161 496 0123"], keep: ["call", "about the", "2×", "counterbore"] },
  { lang: "en", text: "Initech Inc., 4120 Freidrich Lane, Austin, TX 78744 – order 2024-00817", secret: ["Initech", "Freidrich", "Austin", "78744", "2024-00817"], keep: ["order"] },
  { lang: "en", text: "Robert Paulson said the M8 tapped hole on part AB-1234 is too shallow", secret: ["Robert", "Paulson", "AB-1234"], keep: ["said the", "M8", "too shallow"] },
  { lang: "en", text: "VAT GB123456789, company reg. no. 09876543, contact Peter Parker", secret: ["GB123456789", "09876543", "Peter", "Parker"], keep: ["contact"] },
  // ── de ──
  { lang: "de", text: "Herr Dipl.-Ing. Hans Müller von der Muster Maschinenbau GmbH braucht Zeichnung Z-40817 bis Freitag", secret: ["Hans", "Müller", "Muster Maschinenbau", "Z-40817"], keep: ["braucht Zeichnung", "bis Freitag"] },
  { lang: "de", text: "Lieferung an Hauptstraße 5, 80331 München, Frau Schneider", secret: ["Hauptstraße", "80331", "München", "Schneider"], keep: ["Lieferung an"] },
  { lang: "de", text: "die Bohrung Ø20 H7 für Klaus Weber ist um 0,3 mm versetzt", secret: ["Klaus", "Weber"], keep: ["die Bohrung", "Ø20", "H7", "0,3 mm versetzt"] },
  { lang: "de", text: "Kunde Thomas Fischer (t.fischer@beispiel.de, Tel. 089 12345678) will 2× Gewinde M8", secret: ["Thomas", "Fischer", "t.fischer", "089 12345678", "12345678"], keep: ["will", "2×", "Gewinde", "M8"] },
  { lang: "de", text: "Beispiel Werkzeugbau AG & Co. KG, Industriestr. 12a, 70173 Stuttgart – Teil TN-55821", secret: ["Beispiel Werkzeugbau", "Industriestr", "70173", "Stuttgart", "TN-55821"], keep: ["Teil"] },
  { lang: "de", text: "Dr. Anna Becker möchte die Fase 1×45° und Ra 3,2 an der Welle", secret: ["Anna", "Becker"], keep: ["möchte die Fase", "1×45°", "Ra 3,2", "an der Welle"] },
  { lang: "de", text: "USt-IdNr. DE123456789, Ansprechpartner Jürgen Wagner, Handy 0171 2345678", secret: ["DE123456789", "Jürgen", "Wagner", "0171 2345678"], keep: ["Ansprechpartner"] },
  { lang: "de", text: "Zeichnungsnummer 4711-0815 Rev. 3 von Schmidt & Söhne OHG passt nicht", secret: ["4711-0815", "Schmidt", "Söhne"], keep: ["passt nicht"] },
  { lang: "de", text: "Petra Schulz sagt, die Tasche 40×20 Tiefe 5 hat Radius R3", secret: ["Petra", "Schulz"], keep: ["sagt", "Tasche 40×20", "Tiefe 5", "R3"] },
  { lang: "de", text: "bitte an Max Mustermann, Gartenweg 3, 01067 Dresden schicken", secret: ["Max", "Mustermann", "Gartenweg", "01067", "Dresden"], keep: ["bitte an", "schicken"] },
  { lang: "cs", text: "rozměr 120 × 40 × 6 je v pořádku, ale Ing. Veselý chce 2× díru Ø8,5 skrz", secret: ["Veselý"], keep: ["120 × 40 × 6", "je v pořádku", "2×", "Ø8,5", "skrz"] },
];

/** čistě technické věty: po maskování se nesmí změnit nic podstatného (stejná slova a čísla) */
export const TECH_CASES: { text: string; keep: string[] }[] = [
  { text: "Ø20 H7, M8, Ra 3,2, 2× díra", keep: ["Ø20 H7", "M8", "Ra 3,2", "2× díra"] },
  { text: "kvádr 120 40 6, díra Ø10 H7 skrz, sražení 1×45°", keep: ["kvádr 120 40 6", "Ø10 H7 skrz", "1×45°"] },
  { text: "Bohrung Ø12 H7 durch, Gewinde M10×1,25, Rz 6,3", keep: ["Bohrung Ø12 H7 durch", "M10×1,25", "Rz 6,3"] },
  { text: "hole Ø6.6 thru, 4× M5, tolerance ±0.05, Ra 0.8", keep: ["hole Ø6.6 thru", "4× M5", "±0.05", "Ra 0.8"] },
  { text: "Tiefe 5, Radius R3, Breite 40, Höhe 12", keep: ["Tiefe 5", "Radius R3", "Breite 40", "Höhe 12"] },
  { text: "Díra 10, hloubka 5, kapsa 40×20 a deska 120 × 80 × 10", keep: ["Díra 10", "hloubka 5", "kapsa 40×20", "120 × 80 × 10"] },
  { text: "Hole 5, depth 12, the Fillet R2 on edge E4 failed", keep: ["Hole 5", "depth 12", "Fillet R2", "E4", "failed"] },
  { text: "výkres se nevygeneroval, F3 a E2 chybí, R10 na hraně", keep: ["výkres se nevygeneroval", "F3", "E2", "R10 na hraně"] },
];
