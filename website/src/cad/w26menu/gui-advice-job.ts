/**
 * Vlna 26, AU26-07: textové příkazy zakázky, předání, kontrol, předlohy, kót, výkresu a měření v hláškách okna aplikace →
 * tlačítko nebo cesta v menu. Doplňuje tabulku úryvků v `cad/gui-advice.ts` (`guiAdvice` ji volá jako poslední krok).
 *
 * Tady se příkaz pozná podle hlavy v cs / en / de i s argumenty (uvozovky, volby), protože hlášky ho uvádějí s různými
 * ukázkami („zakázka začít model "název"“, „kóta a4 doplní zákazník“). Konzole, CLI a protokol dostávají dál přesný příkaz.
 * Cesty odpovídají skutečným tlačítkům – hlídá to test `gui-advice-job.test.ts` a pokrytí `command-paths.test.ts`.
 */
import { getLang, tr } from "../i18n";

/** popisky tlačítek a záložek panelu – jediné místo, z něhož je bere pás karet, panel i rady */
export const UI = {
  job: () => tr("Zakázka"),
  handover: () => tr("Předání"),
  checks: () => tr("Kontroly"),
  lists: () => tr("Díry a válce"),
  sources: () => tr("Zdroje kót"),
  template: () => tr("Podle předlohy"),
  holeCircle: () => tr("Díry na kružnici"),
};
const Q = '(?:\\s+(?:"[^"]*"|„[^“”]*[“”]))';
const path = (tab: string, btn: string, what?: string) => tr("karta {0} › {1}", tab, btn) + (what ? ` › ${what}` : "");

type Row = { re: RegExp; gui: () => string };
const re = (s: string) => new RegExp(s, "gu");
/** hranice slova i s diakritikou */
const B = "(?<![\\p{L}\\p{N}])";
const E = "(?![\\p{L}\\p{N}])";

/** argumenty příkazu v hlášce: číslo, id, volba s = | < > … nebo uvozovky a několik slov volby; běžná slova věty nezabere */
const ARGS =
  '(?: (?:"[^"]*"|[^\\s();,„“”"]*[\\d=<>…|\\[\\]±{}][^\\s();,„“”"]*|aN|PN|na|on|auf|ano|ne|yes|no|ja|nein|list|sheet|blatt|nad|above|über|smazat|delete|löschen|pohled|view|ansicht|pomocný|auxiliary|hilfsansicht|směr|direction|richtung|střed|center|centre|mitte|místo|replace|statt|úhel|angle|winkel|průměr|diameter|durchmesser|poloměr|radius|vodorovně|horizontal|svisle|vertical|vertikal|tolerance|toleranz|poloha|position|kóta|dim|maß|plocha|face|fläche|pracovní|working|pohyblivé|moving|beweglich|min|H7))*';
const cmd = (alts: string) => re(`${B}(?:${alts})${E}${ARGS}`);

export function jobAdviceTable(): Row[] {
  const data = tr("Data");
  const tools = tr("Nástroje");
  const drw = tr("Výkres");
  return [
    // zakázka a zadání
    { re: re(`${B}(?:zakázka začít(?: (?:model|výkres|sestava|překreslení))?|job start(?: (?:model|drawing|assembly|redraw))?|auftrag beginnen(?: (?:modell|zeichnung|baugruppe|nachzeichnen))?)${E}${Q}?`), gui: () => path(data, UI.job(), tr("Začít zakázku")) },
    { re: re(`${B}(?:zakázka konec|job end|auftrag ende)${E}`), gui: () => path(data, UI.job(), tr("Ukončit zakázku")) },
    { re: re(`${B}(?:zakázka stav|job status|auftrag status)${E}`), gui: () => path(data, UI.job(), tr("Stav zakázky")) },
    { re: re(`${B}(?:zakázka deník|job journal|auftrag protokoll)${E}${Q}?`), gui: () => path(data, UI.job(), tr("Deník")) },
    { re: re(`${B}(?:zakázka ověřit|job verify|auftrag prüfen)${E}${Q}{0,2}`), gui: () => path(tools, UI.checks(), tr("Ověřit původ")) },
    { re: re(`${B}(?:zadání doplnit|brief amend|vorgabe ergänzen)${E}${Q}?`), gui: () => path(data, UI.job(), tr("Doplnit zadání")) },
    { re: re(`${B}(?:zadání|brief|vorgabe)${Q}`), gui: () => path(data, UI.job(), tr("Zapsat zadání")) },
    // předání
    { re: re(`${B}(?:předat blokováno|deliver blocked|übergeben blockiert)${E}${Q}?`), gui: () => path(data, UI.handover(), tr("Označit jako blokované")) },
    { re: re(`${B}(?:předat odblokovat|deliver unblock|übergeben entsperren)${E}`), gui: () => path(data, UI.handover(), tr("Zrušit blokaci")) },
    { re: re(`${B}(?:předat(?: (?:pdf|step|odkaz))+|deliver(?: (?:pdf|step|link))+|übergeben(?: (?:pdf|step|link))+)${E}${Q}?|${B}(?:předat|deliver|übergeben)${Q}`), gui: () => path(data, UI.handover(), tr("Předat")) },
    // zdroje kót (kóta aN …) – id kóty zůstane
    { re: re(`${B}(?:kóty zdroje|dims sources|maße quellen)${E}`), gui: () => path(drw, UI.sources()) },
    {
      re: re(`${B}(?:kóta|dim|maß) (a\\d+|aN) (?:odhad|doplní zákazník(?: (?:poloha|tolerance))?|odvozeno|zadal uživatel|změna|zrušit|zdroj|estimate|customer(?: (?:position|tolerance))?|derived|entered(?: user)?|change|clear|source|schätzung|kunde(?: (?:lage|toleranz))?|abgeleitet|eingegeben|änderung|aufheben|quelle)${E}${Q}?`),
      gui: () => path(drw, UI.sources(), tr("kóta $1")),
    },
    // kontroly
    { re: re(`${B}(?:kontrola přesně step|check exactly step|prüfung genau step)${E}`), gui: () => path(tools, UI.checks(), tr("Zkontrolovat přesně i soubor STEP")) },
    { re: re(`${B}(?:kontrola přesně|check exactly|check exact|prüfung genau|kontrolle genau)${E}`), gui: () => path(tools, UI.checks(), tr("Zkontrolovat těleso přesně")) },
    { re: re(`${B}(?:kontrola sestava|check assembly|prüfung baugruppe|kontrolle baugruppe)${E}`), gui: () => path(tools, UI.checks(), tr("Zkontrolovat sestavu")) },
    { re: re(`${B}(?:odkaz ověřit|link verify|link prüfen)${E}${Q}?`), gui: () => path(tools, UI.checks(), tr("Ověřit odkaz")) },
    { re: re(`${B}(?:výkres ověřit výstup|drawing verify output|zeichnung prüfen ausgabe)${E}(?: (?:pdf|dxf|dwg|svg))?${Q}?`), gui: () => path(tools, UI.checks(), tr("Ověřit výstup výkresu")) },
    // předloha
    { re: re(`${B}(?:překreslit|redraw|nachzeichnen)${Q}`), gui: () => path(drw, UI.template(), tr("Překreslit")) },
    { re: re(`${B}(?:vymodelovat podle|model from|modellieren nach)${Q}`), gui: () => path(drw, UI.template(), tr("Vymodelovat")) },
    { re: re(`${B}(?:předloha (?:soupis|kontrolní výkres|protokol(?: (?:csv|pdf))?)|reference (?:inventory|control drawing|protocol(?: (?:csv|pdf))?)|vorlage (?:verzeichnis|kontrollzeichnung|protokoll(?: (?:csv|pdf))?))${E}`), gui: () => tr("okno výkresu › Kontrola podle předlohy") },
    // měření
    { re: re(`${B}(?:měřit díry|measure holes|messen bohrungen)${E}`), gui: () => path(tools, UI.lists(), tr("Díry")) },
    { re: re(`${B}(?:měřit válce|measure cylinders|messen zylinder)${E}`), gui: () => path(tools, UI.lists(), tr("Válce")) },
    { re: re(`${B}(?:měřit pomocné|measure datums|messen hilfs\\p{L}*)${E}`), gui: () => path(tools, UI.lists(), tr("Pomocné prvky")) },
    { re: re(`${B}(?:měřit těleso|measure body|messen körper)${E}`), gui: () => path(tools, UI.lists(), tr("Těleso")) },
    { re: re(`${B}(?:měřit|measure|messen) (?:…|[FEV]\\d+(?: [FEV]\\d+)?)`), gui: () => path(tools, tr("Měřit")) },
    // výkres
    { re: re(`${B}(?:výkres (?:kontrola kót|kontrola úplnosti|doplnit kóty|dokótovat)|drawing (?:check dimensions|check completeness|add dimensions)|zeichnung (?:maße prüfen|maße ergänzen))${E}(?: (?:polohy|velikosti|vše))?`), gui: () => tr("okno výkresu › Kontrola kót – co chybí") },
    { re: re(`${B}(?:přepočítat vše|recompute all|alles neu berechnen)${E}`), gui: () => tr("Výstupy › Přepočítat vše") },
    { re: re(`${B}(?:výkres export|drawing export|zeichnung export) (?:pdf|dxf|dwg|svg|png|csv|…)(?![\\p{L}\\p{N}])(?: (?:vše|dokument|all|document|alle|dokument|list \\d+|sheet \\d+|blatt \\d+))?`), gui: () => tr("okno výkresu › Export") },
    { re: re(`${B}export (step|stl|brep|obj|glb|3mf|wrl)${E}`), gui: () => tr("Soubor › Export 3D › {0}", "$1") },
    // okno výkresu: kóty, značky, razítko, listy (rady kontrol listu a otevřených bodů)
    { re: re(`${B}(?:výkres upravit|drawing edit|zeichnung bearbeiten) \\S+ (?:pomocná|aux|hilfsmass|hilfsmaß)=(?:ano|ne|yes|no|ja|nein)`), gui: () => tr("okno výkresu › Kontrola kót – co chybí › Závorky kót") },
    { re: cmd("výkres upravit|drawing edit|zeichnung bearbeiten"), gui: () => tr("okno výkresu › klikněte na kótu › Text a tolerance") },
    { re: cmd("výkres smazat|drawing delete|zeichnung löschen"), gui: () => tr("okno výkresu › klikněte na kótu › Smazat") },
    { re: cmd("výkres tolerance|drawing tolerance|zeichnung toleranz"), gui: () => tr("okno výkresu › klikněte na kótu › Tolerance") },
    { re: cmd("výkres kóta|drawing dim|zeichnung maß"), gui: () => tr("okno výkresu › nástroj Kóta") },
    { re: cmd("výkres značka tolerance|drawing symbol tolerance|zeichnung symbol toleranz"), gui: () => tr("okno výkresu › nástroj Geom. tolerance") },
    { re: cmd("výkres značka středu|drawing symbol center(?: mark)?|zeichnung symbol mitte"), gui: () => tr("okno výkresu › nástroj Značka středu") },
    { re: cmd("výkres poznámka|drawing note|zeichnung notiz"), gui: () => tr("okno výkresu › nástroj Poznámka") },
    { re: cmd("výkres přepočítat|drawing recompute|zeichnung neu berechnen|zeichnung aktualisieren"), gui: () => tr("okno výkresu › Přepočítat výkres") },
    { re: cmd("výkres nepředepsané|drawing general|zeichnung allgemeintoleranz|zeichnung allgemein"), gui: () => tr("okno výkresu › Razítko › Nepředepsané tolerance") },
    { re: cmd("výkres razítko|drawing titleblock|zeichnung schriftfeld"), gui: () => tr("okno výkresu › Razítko") },
    { re: cmd("výkres kusovník|drawing bom|zeichnung stückliste"), gui: () => tr("okno výkresu › Pozice a překryvy › Kusovník") },
    { re: cmd("výkres pohled|drawing view|zeichnung ansicht"), gui: () => tr("okno výkresu › Pomocné pohledy a řezy") },
    { re: cmd("výkres řez|drawing section|zeichnung schnitt"), gui: () => tr("okno výkresu › Pohledy › Řez") },
    { re: cmd("výkres vydat|drawing issue|zeichnung freigeben"), gui: () => tr("okno výkresu › Vydat list") },
    { re: cmd("výkres stav|drawing status|zeichnung status"), gui: () => tr("okno výkresu › Kóty a poznámky") },
    { re: cmd("předloha položka|reference item|vorlage eintrag"), gui: () => tr("okno výkresu › Kontrola podle předlohy › Přidat položku") },
    { re: cmd("předloha výtah|reference extract|vorlage auszug|porovnat předloha|compare reference|vergleichen vorlage"), gui: () => tr("okno výkresu › Kontrola podle předlohy") },
    // sestava
    { re: cmd("kolize pravidlo|clash rule|kollision regel"), gui: () => tr("Sestava › Kolize › Pravidla kolizí") },
    { re: cmd("pohyb vůle|motion clearance|bewegung spiel"), gui: () => tr("Pohybová studie › Sledovaná vůle") },
    { re: cmd("sestava svar|assembly weld|baugruppe naht"), gui: () => tr("Sestava › Značka svaru") },
    { re: cmd("sestava vazby|assembly mates|baugruppe verknüpfungen"), gui: () => tr("panel sestavy › Vazby › Přepočítat vazby") },
    { re: re(`${B}(?:pohyb spustit|motion run|bewegung starten)${E}`), gui: () => tr("Pohybová studie › Vypočítat pohyb") },
    { re: re(`${B}(?:sestava obnovit(?: vše)?|assembly refresh(?: all)?|baugruppe aktualisieren(?: alle)?)${E}`), gui: () => tr("tlačítko „Obnovit z dílů“") },
  ];
}

let kept: { lang: string; rows: Row[] } | null = null;
/** hlášky okna aplikace: hlava příkazu → cesta v menu; text bez známého příkazu beze změny */
export function jobAdvice(text: string): string {
  let out = text;
  // sestavení a první použití stovky výrazů stojí na telefonu čtvrt vteřiny a hláška přichází zrovna při otevření souboru
  const lang = getLang();
  if (kept?.lang !== lang) kept = { lang, rows: jobAdviceTable() };
  for (const { re: r, gui } of kept.rows) if (out.search(r) >= 0) out = out.replace(r, gui());
  return out;
}

/** samostatný příkaz ve sloupci „oprava“ (Výstupy): celý text je příkaz – jednoslovné hlavy jinde v textu znamenají běžné slovo */
export function fixAdvice(fix: string): string {
  const t = fix.trim();
  const only: Record<string, () => string> = {
    kolize: () => tr("Sestava › Kolize"),
    kontrola: () => tr("Nástroje › Kontrola geometrie"),
    "měřit …": () => tr("Nástroje › Měřit"),
    "porovnat …": () => tr("Nástroje › Porovnat s referencí"),
  };
  return only[t]?.() ?? jobAdvice(t);
}
