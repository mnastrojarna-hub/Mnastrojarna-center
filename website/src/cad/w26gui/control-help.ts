/**
 * UI26-08: vysvětlivka pro každý ovládací prvek CADu. Tlačítka pásu mají mikronávod (help/tips), část prvků vlastní `title`; všechno
 * ostatní vysvětlí tenhle modul: přesná věta podle popisku (EXACT), jinak věta podle druhu prvku a panelu, ve kterém je.
 * Prvek bez popisku vysvětlit nejde (`null`) – to hlídá test pokrytí i e2e průchod živou aplikací.
 */
import { tr } from "@/cad/i18n";

export type ControlKind = "button" | "toggle" | "option" | "number" | "text" | "select" | "range" | "color" | "file" | "summary";
export type ControlInfo = { kind: ControlKind; /** popisek prvku */ label: string; /** název panelu / dialogu / skupiny voleb */ group?: string; /** vlastní věta prvku (data-help) */ help?: string; pressed?: boolean; disabled?: boolean };

/** popisek (česky) → co se stane; klíče i věty se překládají, hledá se podle přeloženého popisku */
const EXACT: () => [string, string][] = () => [
  [tr("OK"), tr("Potvrdí hodnoty a zavře okno (Enter).")],
  [tr("Storno"), tr("Zavře okno bez změny (Esc).")],
  [tr("Zrušit"), tr("Ukončí rozdělaný krok bez změny (Esc).")],
  [tr("Zavřít"), tr("Zavře okno; provedené změny zůstanou.")],
  [tr("Hotovo"), tr("Potvrdí výběr a vrátí se zpět.")],
  [tr("Hotovo (Enter)"), tr("Uzavře zadávání bodů a příkaz provede.")],
  [tr("Použít"), tr("Zapíše nastavené hodnoty do modelu, okno zůstane otevřené.")],
  [tr("Uložit"), tr("Uloží zadané údaje.")],
  [tr("Smazat"), tr("Odstraní položku; vrátíte ji krokem Zpět (Ctrl+Z).")],
  [tr("Odebrat"), tr("Vyřadí položku ze seznamu, model kolem zůstane.")],
  [tr("Přidat"), tr("Přidá novou položku do seznamu.")],
  [tr("Upravit"), tr("Otevře položku k úpravě hodnot.")],
  [tr("Přejmenovat"), tr("Změní název; odkazy na položku zůstanou platné.")],
  [tr("Vložit"), tr("Vloží zvolený prvek do dokumentu.")],
  [tr("Přepočítat"), tr("Spočítá výsledek znovu podle aktuálního modelu.")],
  [tr("Přepočítat vše"), tr("Přepočítá model, výkresy i kopie dílů v sestavě.")],
  [tr("Zkusit znovu"), tr("Zopakuje poslední krok, který se nepovedl.")],
  [tr("Obnovit z dílu"), tr("Načte aktuální tvar a údaje z otevřeného dílu.")],
  [tr("Obnovit z dílů"), tr("Nahradí kopie v sestavě aktuálními díly ze záložek.")],
  [tr("Obnovit automaticky"), tr("Po každé změně modelu se výstup přepočítá sám.")],
  [tr("Nastavit aktuální"), tr("Nové prvky budou používat tuto položku.")],
  [tr("Export CSV (Excel)"), tr("Stáhne tabulku, kterou otevře Excel.")],
  [tr("Tabulka CSV"), tr("Stáhne vypočtené hodnoty jako tabulku pro Excel.")],
  [tr("Protokol CSV"), tr("Stáhne naměřené hodnoty jako tabulku.")],
  [tr("Protokol PDF"), tr("Stáhne protokol k tisku nebo odeslání.")],
  [tr("Snímky PNG"), tr("Stáhne jednotlivé snímky pohybu jako obrázky.")],
  [tr("Video"), tr("Uloží pohyb jako video.")],
  [tr("Video WebM"), tr("Uloží pohyb jako video ve formátu WebM.")],
  [tr("Zkontrolovat kolize"), tr("Najde díly, které do sebe zasahují.")],
  [tr("Vypočítat pohyb"), tr("Spočítá polohy dílů v celém čase studie.")],
  [tr("Prohodit D1 ↔ D2"), tr("Zamění obě vzdálenosti sražení.")],
  [tr("Prohodit R1 ↔ R2"), tr("Zamění oba poloměry.")],
  [tr("Otočit stranu"), tr("Obrátí směr na opačnou stranu.")],
  [tr("Obrátit směr"), tr("Obrátí směr na opačnou stranu.")],
  [tr("Všechny hrany"), tr("Vybere všechny hrany tělesa.")],
  [tr("Ze seznamu / pravidlem…"), tr("Vybere hrany nebo plochy ze seznamu či podle pravidla, bez klikání do modelu.")],
  [tr("Zrušit výběr"), tr("Odznačí všechno vybrané.")],
  [tr("Změřit znovu"), tr("Zahodí výsledek a začne nové měření.")],
  [tr("Nové měření"), tr("Zahodí výsledek a začne nové měření.")],
  [tr("Zebra"), tr("Pruhy na ploše ukážou zlomy a hladkost návaznosti.")],
  [tr("Mapa křivosti"), tr("Obarví plochu podle křivosti – náhlá změna barvy je vada tvaru.")],
  [tr("Bez mapy"), tr("Vypne zebru i mapu křivosti.")],
  [tr("Na výšku"), tr("List bude otočený na výšku.")],
  [tr("Na šířku"), tr("List bude otočený na šířku.")],
  [tr("Vejít na papír"), tr("Zvolí měřítko tak, aby se výkres vešel na list.")],
  [tr("Větší formát"), tr("Zvětší list na nejbližší větší formát.")],
  [tr("PDF všech rozvržení"), tr("Stáhne jedno PDF se všemi listy.")],
  [tr("+ Přidat proměnnou"), tr("Založí proměnnou, kterou pak napíšete do kót místo čísla.")],
  [tr("+ Přidat revizi"), tr("Přidá řádek do tabulky revizí na výkresu.")],
  [tr("Proč nevidím 3D?"), tr("Vysvětlí, co prohlížeči chybí, a poradí nápravu.")],
  [tr("Zkopírovat diagnostiku"), tr("Zkopíruje technické údaje pro nahlášení chyby.")],
  [tr("Zapnout šifrované úložiště"), tr("Rozdělaná práce se v prohlížeči uloží zašifrovaná vaším heslem.")],
  [tr("Vymazat vše uložené v prohlížeči"), tr("Smaže uloženou práci a nastavení z tohoto počítače. Nejde vrátit.")],
  [tr("Zamknout (do zavření karty)"), tr("Uzamkne úložiště; pro další práci bude potřeba heslo.")],
  [tr("Zahodit"), tr("Neuloží rozdělané změny.")],
  [tr("Barevně"), tr("Výtisk zachová barvy čar.")],
  [tr("Černobíle"), tr("Všechny čáry budou černé.")],
  [tr("Odstíny šedi"), tr("Barvy se převedou na šedou.")],
  [tr("Sjednotit"), tr("Nový tvar se přidá k tělesu.")],
];
let dict: Map<string, string> | null = null;
const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/** Vysvětlivka prvku; `null` = prvek nemá popisek, nejde vysvětlit. */
export function controlHelp(c: ControlInfo): { title: string; text: string } | null {
  const title = norm(c.label).replace(/^[▾▸▼▶]\s*/, "").replace(/[:*]\s*$/, "").slice(0, 120);
  if (!title) return null;
  dict ??= new Map(EXACT().map(([k, v]) => [norm(k), v]));
  if (c.help) return { title, text: c.help };
  const exact = dict.get(title);
  const where = c.group && norm(c.group) !== title ? norm(c.group).slice(0, 60) : "";
  if (exact) return { title, text: exact };
  const t: Record<ControlKind, () => string> = {
    button: () => (where ? tr("Tlačítko panelu „{0}“ – klepnutím se příkaz provede.", where) : tr("Klepnutím se příkaz provede.")),
    toggle: () => (c.pressed ? tr("Zapnuto – klepnutím vypnete.") : tr("Vypnuto – klepnutím zapnete.")),
    option: () => (c.pressed ? tr("Právě zvolená možnost{0}.", where ? ` „${where}“` : "") : tr("Klepnutím zvolíte tuto možnost{0}.", where ? ` „${where}“` : "")),
    number: () => tr("Napište číslo nebo výpočet (např. 23,5 nebo 23.5, 40/2+1); čárka i tečka platí stejně. Enter potvrdí."),
    text: () => tr("Napište text; uloží se po Enteru nebo opuštění pole."),
    select: () => tr("Rozbalte seznam a vyberte hodnotu; vybírat jde i šipkami na klávesnici."),
    range: () => tr("Táhněte jezdcem, jemně šipkami vlevo a vpravo."),
    color: () => tr("Klepnutím otevřete výběr barvy."),
    file: () => tr("Klepnutím vyberete soubor z počítače nebo telefonu."),
    summary: () => tr("Klepnutím rozbalíte nebo sbalíte podrobnosti."),
  };
  return { title, text: t[c.kind]() };
}
/** Karty pásu: co na kartě je. */
export function tabHelp(t: string): string | undefined {
  const m: Record<string, () => string> = {
    create: () => tr("Skica, vysunutí, díry, zaoblení, pole a další prvky tělesa."),
    sketch: () => tr("Kreslení skici: čáry, vazby, úpravy a uchopení."),
    surface: () => tr("Tvorba a úpravy ploch, uzavření ploch do tělesa."),
    sheet: () => tr("Plech: základ, ohyby, výřezy, tvarování a rozvin."),
    weld: () => tr("Rámy z profilů, svary a jejich tabulky."),
    asm: () => tr("Vkládání dílů, vazby, normálie, pohyb a kusovník."),
    tools: () => tr("Měření, hmotnost, kontroly modelu, proměnné a stavy dílu."),
    view: () => tr("Pohledy, styl zobrazení, řez a vzhled modelu."),
    drawing: () => tr("Výkres z modelu a jeho otevření."),
    data: () => tr("Ukládání, otevření, export a sdílení odkazem s QR."),
  };
  return m[t]?.();
}
/** jen test: znovu načíst slovník po změně jazyka */
export const resetControlHelp = () => void (dict = null);
export const exactHelp = () => EXACT();
