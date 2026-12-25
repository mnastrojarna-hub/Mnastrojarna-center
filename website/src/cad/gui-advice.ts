/**
 * B10d / Q-X7 (vlna 24, kolo 4): hlášky jádra a rozborů radí agentovi textový příkaz („… pohyb kroky N“, „výkres vydat B“).
 * V okně aplikace se stejná rada má ukázat jako tlačítko / volba / cesta v panelu – uživatel neopisuje příkazy.
 *
 * Jedno společné místo pro všechny GUI výpisy (stav prvku, upozornění výkresu, nálezy pohybové studie, vydání listu):
 * `guiAdvice(text)` nahradí známé úryvky textových příkazů jejich GUI ekvivalentem. Úryvky jsou samostatné klíče
 * překladu (tr), takže náhrada platí v každém jazyce, kde překlad celé věty obsahuje přeložený úryvek; jinak text projde
 * beze změny (nikdy se neztratí). Konzole, CLI, HTTP a protokol běhu dostávají dál přesný textový příkaz.
 * Funkce s parametrem `gui` (asm-refresh staleCopyText, agent-asm bomWarnings, derived-part derivedStateText) zůstávají.
 */
import { tr } from "./i18n";
import { jobAdvice } from "./w26menu/gui-advice-job"; // vlna 26 (AU26-07): zakázka, předání, kontroly, kóty, předloha

type Advice = { agent: string; gui: string };

/** Úryvek příkazu → GUI cesta. `{0}` v úryvku zachytí hodnotu (krok, revize, číslo vazby) a předá ji GUI textu. Delší úryvky dřív. */
export function guiAdviceTable(): Advice[] {
  return [
    // pohybová studie (nálezy, poznámky k motorům, vůle a spojitost)
    { agent: tr("sestava (přepočet) a pak pohyb spustit"), gui: tr("tlačítko Přepočítat vazby (karta Sestava) a pak Vypočítat pohyb") },
    { agent: tr("sestava vazba N potlačit | hodnota"), gui: tr("karta Sestava › seznam vazeb: Potlačit, nebo změňte hodnotu vazby") },
    { agent: tr("sestava vazba {0} preferovat min|max"), gui: tr("karta Sestava › vazba {0}: Preferovaná strana min / max") },
    { agent: tr("sestava vazba {0} preferovat ne"), gui: tr("karta Sestava › vazba {0}: Preferovaná strana žádná") },
    { agent: tr("pohyb motor … na mezi chyba"), gui: tr("v řádku motoru volba „na mezi: chyba“") },
    { agent: tr("pohyb motor … na mezi stop"), gui: tr("v řádku motoru volba „na mezi: stop“") },
    { agent: tr("pohyb motor … zdvih Δ"), gui: tr("v úpravě motoru volba „zdvih (relativní posun)“") },
    { agent: tr("pohyb kolize spojitě"), gui: tr("zaškrtněte „Kolize i mezi kroky (spojitě – zjemnění u kontaktu)“") },
    { agent: tr("(pohyb kolize)"), gui: tr("(zaškrtněte „Kontrolovat kolize v pohybu“)") },
    { agent: tr("(pohyb vůle seznam)"), gui: tr("(všechny dvojice: Tabulka CSV)") },
    { agent: tr("pohyb kvazistatika"), gui: tr("režim Kvazistatika v panelu studie") },
    { agent: tr("pohyb dynamika"), gui: tr("režim Dynamika v panelu studie") },
    { agent: tr("pohyb vůle zjemnit hloubka N mezipolohy M"), gui: tr("pole Hloubka zjemnění a Mezipolohy celkem v nastavení vůle") },
    { agent: tr("pohyb kroky N"), gui: tr("pole Počet kroků v panelu studie") },
    { agent: tr("pohyb krok {0}"), gui: tr("krok {0} v přehrávači studie") },
    // sestava
    { agent: tr("sestava obnovit {0}"), gui: tr("tlačítko „Obnovit z dílů“") },
    // výkres (vydání listu, upozornění listu)
    { agent: tr("vydejte novou revizi: výkres vydat {0}"), gui: tr("vydejte novou revizi: tlačítko „Vydat novou revizi {0}“") },
    { agent: tr("vydat: výkres vydat {0}"), gui: tr("vydat: tlačítko „Vydat list jako rev. {0}“") },
    { agent: tr("(výkres kusovník sloupce | list)"), gui: tr("(panel Pozice a překryvy › Kusovník: ve sloupcích vlevo od razítka)") },
    { agent: tr("(výkres stav ukáže plochy)"), gui: tr("(plochy ukáže strom modelu › Popisy ploch)") },
    { agent: tr("(výkres pohledy …)"), gui: tr("(sekce Pohledy v okně výkresu)") },
    // U7 (w24r4-ux2): tabulky ozubení, které se na list nevešly
    { agent: tr("příkazem kolo tabulka vše"), gui: tr("tlačítkem „Tabulky všech kol“ v panelu výkresu (Zobrazení a kóty)") },
    // stav prvku (závitová díra se starším zápisem zahloubení)
    { agent: tr('Zahloubit: upravit "{0}" head={1}; smazat: upravit "{0}" head=none'), gui: tr("Zahloubit nebo zahloubení smazat: formulář díry › Typ díry") },
  ];
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Úryvek s `{n}` → regulární výraz; hodnota uvnitř textu = nejkratší shoda, na konci úryvku = slovo bez mezer a závorek. */
function patternOf(agent: string): { re: RegExp; slots: number[] } {
  const slots: number[] = [];
  const parts = agent.split(/\{(\d+)\}/);
  let src = "";
  parts.forEach((p, i) => {
    if (i % 2 === 0) src += esc(p);
    else {
      const n = Number(p);
      if (slots.includes(n)) src += `\\${slots.indexOf(n) + 1}`;
      else {
        slots.push(n);
        src += i === parts.length - 2 && parts[parts.length - 1] === "" ? "([^\\s;,()]+)" : "(.+?)";
      }
    }
  });
  return { re: new RegExp(src, "g"), slots };
}

/** Text hlášky pro okno aplikace: textové příkazy nahradí tlačítka / volby panelu. Bez známého úryvku vrátí text beze změny. */
export function guiAdvice(text: string): string;
export function guiAdvice(text: string | undefined): string | undefined;
export function guiAdvice(text: string | undefined): string | undefined {
  if (!text) return text;
  let out = text;
  for (const a of guiAdviceTable()) {
    if (!a.agent) continue;
    const { re, slots } = patternOf(a.agent);
    out = out.replace(re, (...m: unknown[]) => a.gui.replace(/\{(\d+)\}/g, (k, n) => {
      const at = slots.indexOf(Number(n));
      return at >= 0 ? String(m[at + 1]) : k;
    }));
  }
  return jobAdvice(out);
}
