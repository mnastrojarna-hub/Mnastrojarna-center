/**
 * Vlna 24, kolo 4, stopa nq – B10d / Q-X7: plný audit hlášek jádra a rozborů zobrazovaných v okně aplikace.
 * Hlášky radí agentovi textový příkaz; v GUI je společné místo `guiAdvice` (gui-advice.ts) přepíše na tlačítko / volbu /
 * cestu v panelu. Test bere skutečné výstupy (sweepLabel, sheetIssueLine) a přesné věty z jádra (tr se stejnými klíči
 * a argumenty jako zdroj) a ověří: v GUI žádný textový příkaz, v konzoli / CLI beze změny. Česky, anglicky i německy.
 */
import { afterAll, describe, expect, it } from "vitest";
import { setLang, tr, type CadLang } from "../i18n";
import { guiAdvice, guiAdviceTable } from "../gui-advice";
import { sweepLabel } from "../clearance-report";
import { sheetIssueLine } from "../doc-outputs";
import { emptyDoc, type CadDoc } from "../types";
import { derivedStateText } from "../derived-part";

afterAll(() => setLang("cs"));

/** Věty, které GUI ukazuje (soubor:řádek zdroje v komentáři) – klíče a argumenty jako v kódu. */
function guiMessages(): { where: string; text: string }[] {
  const doc: CadDoc = { ...emptyDoc("Deska"), drawings: [{ name: "List 1", meta: {} } as never] };
  const sweepOff = { steps: [{ clashes: [] }, { clashes: [] }], collisionsChecked: true, sweep: { mode: "discrete", why: "off", poses: 2, refined: 0, bounded: 0, swept: 0, contacts: 0, covered: 0, unproven: 0, unprovenContact: 0, unprovenAt: [], maxStep: 5, maxTurn: 0, between: "none" } };
  return [
    // pohybová studie – motion-panel (motionFindings, motorNotes), motion-clearance-panel (sweepLabel, clearanceSummaryLines)
    { where: "motion.ts motor-limit", text: tr("motor {0} stojí na mezi v krocích {1}: žádáno {2}, dosaženo {3} – brání: {4}; příčina: motor žádá hodnotu, kterou tvrdé podmínky (meze, dorazy, pevné vazby) nedovolí – díly stojí v poslední dosažitelné poloze (motor na mezi: stop; neplatné kroky místo zastavení: pohyb motor … na mezi chyba)", 1, "3–7", "40 mm", "32 mm", "doraz") + tr(" … a další {0} (pohyb krok {1})", 2, 3) },
    { where: "motion.ts invalid/mates", text: tr("vazby si odporují i bez motoru – opravte nebo potlačte některou z nich (sestava vazba N potlačit | hodnota)") },
    { where: "motion.ts invalid/limit", text: tr("motor žádá hodnotu, kterou tvrdé podmínky nedovolí (motor na mezi: chyba; zastavení motoru: pohyb motor … na mezi stop)") },
    { where: "motion.ts undetermined", text: tr("bez pružiny a bez preferované strany zůstává, kde byla – sestava vazba {0} preferovat min|max", 2) },
    { where: "motion.ts undetermined/spring", text: tr("kinematika ji nechává, kde byla (posune ji jen doraz meze), a výsledek závisí na předchozím pohybu – sestava vazba {0} preferovat min|max, nebo pružina a pohyb kvazistatika", 4) },
    { where: "motion.ts start-jump/prefer", text: tr("výpočet drží preferovanou stranu meze „{0}“ ({1}), v sestavě ji přebila rovnováha pružiny / vazby – kinematika pružinou netlačí; fyzikální poloha = pohyb kvazistatika, jinak sestava vazba {2} preferovat ne", "Mez 1", "min", 3) },
    { where: "motion.ts start-jump/mates", text: tr("vazby sestavy v uložené poloze nesplněné nebo neurčené – sestava (přepočet) a pak pohyb spustit") },
    { where: "motion.ts start-jump/dyn", text: tr("uložená poloha není v rovnováze pružin – kvazistatika začíná v rovnováze (díl se v kroku 0 posune); přechodový děj z uložené polohy počítá pohyb dynamika") },
    { where: "motor-model.ts start", text: tr("motor {0}: začátek {1} se liší od aktuální hodnoty vazby „{2}“ {3} – v kroku 0 díl přeskočí o {4}; zdvih od aktuální hodnoty: pohyb motor … zdvih Δ", 1, "0 mm", "Vzdálenost 1", "5 mm", "5 mm") },
    { where: "motor-model.ts below-zero", text: tr("motor {0}: hodnota vazby „{1}“ klesne pod nulu ({2} mm) – plochy vazby se prostoupí a díly do sebe mohou vnikat; kolize se v této studii nekontrolují (pohyb kolize)", 1, "Vzdálenost 1", "-2") },
    { where: "clearance-report.ts sweepLabel", text: sweepLabel(sweepOff as never) },
    { where: "clearance-report.ts summary", text: tr(" … a dalších {0} dvojic (pohyb vůle seznam)", 4) },
    { where: "clearance-report.ts clash.uncertain", text: tr("kolize mezi polohami nepotvrzeny v {0} úsecích (od kroku {1}) – tam jen v polohách; jemnější kroky: pohyb kroky N", 2, "4, 9") + tr("; nebo vyšší mez zjemnění (nyní hloubka {0}, mezipolohy {1}): pohyb vůle zjemnit hloubka N mezipolohy M", 6, 64) },
    // výkres – drawing-issue / outputs-panel (sheetIssueLine), drawing-workspace (upozornění listu)
    { where: "doc-outputs.ts sheetIssueLine", text: sheetIssueLine(doc, doc.drawings![0]) },
    { where: "doc-outputs.ts stale", text: tr("⚠ Vydání: rev. {0} z modelu {1} ({2}) – model je teď {3}: list je ZASTARALÝ – vydejte novou revizi: výkres vydat {4}", "A", "A1", "1. 12. 2026", "A2", "B") },
    { where: "drawing.ts bom-fit", text: tr("Pohledy se na list {0} nevejdou ani v měřítku {1} – zvolte větší formát, kusovník ve sloupcích nebo na samostatném listu (výkres kusovník sloupce | list)", "A3", "1:5") },
    { where: "drawing.ts pmi-lost", text: tr("{0}: plocha modelu se změnila – na listu se nekreslí; označte plochu znovu (výkres stav ukáže plochy)", "popis „X“ (F3)") },
    { where: "drawing.ts pmi-unplaced", text: tr("{0}: žádný pohled neukazuje plochu z boku – přidejte pohled (výkres pohledy …)", "oblastní úprava Z1 „kalit“ (F2)") },
    // stav prvku – feature-state / formulář (build.ts)
    { where: "build.ts stale head", text: tr('Uložené zahloubení {0} se nevrtá – závitová díra nemá head (starší zápis). Zahloubit: upravit "{1}" head={2}; smazat: upravit "{1}" head=none', "Ø11×6", "Díra 1", "counterbore") },
  ];
}

/** textový příkaz v hlášce (česky / anglicky / německy) */
const CMD: Record<CadLang, RegExp> = {
  cs: /\b(pohyb (krok|kroky|kolize|vůle|motor|kvazistatika|dynamika|spustit)|sestava (vazba (N|\d)|obnovit|\(přepočet\))|výkres (vydat|kusovník|stav|pohledy)|upravit ")/,
  en: /\b(motion (step|steps|collisions|clearance|motor|quasistatic|dynamics|run)|(assembly|asm) (mate (N|\d)|refresh|\(recompute\))|drawing (issue|bom|status|views)|edit ")/,
  de: /\b(bewegung (schritt|schritte|kollision|kollisionen|spiel|antrieb|quasistatisch|dynamik|starten)|baugruppe (verknüpfung (N|\d)|aktualisieren|\(Neuberechnung\))|zeichnung (freigeben|stückliste|status|ansichten)|bearbeiten ")/,
};

describe("B10d – hlášky v GUI radí tlačítka a volby, ne textové příkazy", () => {
  for (const lang of ["cs", "en"] as const) {
    it(`${lang}: každá hláška zobrazená v GUI je po guiAdvice bez textového příkazu; konzole beze změny`, () => {
      setLang(lang);
      for (const m of guiMessages()) {
        expect(m.text, `${m.where}: zdroj má radit příkaz (pro konzoli)`).toMatch(CMD[lang]);
        const g = guiAdvice(m.text);
        expect(g, `${m.where}: ${g}`).not.toMatch(CMD[lang]);
        expect(g.length, m.where).toBeGreaterThan(20);
      }
    });
  }

  it("de: každá hláška také (překlad vět používá stejný tvar úryvku – bewegung quasistatisch sjednoceno)", () => {
    setLang("de");
    for (const m of guiMessages()) {
      expect(m.text, `${m.where}: zdroj má radit příkaz`).toMatch(CMD.de);
      expect(guiAdvice(m.text), m.where).not.toMatch(CMD.de);
    }
  });

  it("konkrétní GUI cesty: hodnota z úryvku se přenese (krok, revize, číslo vazby)", () => {
    setLang("cs");
    expect(guiAdvice(tr(" … a další {0} (pohyb krok {1})", 2, 13))).toBe(" … a další 2 (krok 13 v přehrávači studie)");
    expect(guiAdvice(sheetIssueLine({ ...emptyDoc("Deska") }, { name: "List 1", meta: {} } as never))).toMatch(/\(vydat: tlačítko „Vydat list jako rev\. A“\)$/);
    expect(guiAdvice(tr("bez pružiny a bez preferované strany zůstává, kde byla – sestava vazba {0} preferovat min|max", 7))).toMatch(/karta Sestava › vazba 7: Preferovaná strana min \/ max$/);
    expect(guiAdvice(tr("⚠ Vydání: rev. {0} z modelu {1} ({2}) – model je teď {3}: list je ZASTARALÝ – vydejte novou revizi: výkres vydat {4}", "A", "A1", "x", "A2", "B"))).toMatch(/tlačítko „Vydat novou revizi B“$/);
    expect(guiAdvice(tr('Uložené zahloubení {0} se nevrtá – závitová díra nemá head (starší zápis). Zahloubit: upravit "{1}" head={2}; smazat: upravit "{1}" head=none', "Ø11×6", "Díra se jménem", "counterbore"))).toMatch(/Zahloubit nebo zahloubení smazat: formulář díry › Typ díry$/);
    // text bez známého úryvku projde beze změny (nic se neztratí), prázdný vstup také
    expect(guiAdvice("Prvek je v pořádku.")).toBe("Prvek je v pořádku.");
    expect(guiAdvice(undefined)).toBeUndefined();
    // stávající varianty gui=true (kolo 3) zůstávají: odvozený díl radí tlačítko
    expect(derivedStateText({ id: "x", source: "Rám", state: "stale", count: 2 }, true)).toMatch(/tlačítko „Obnovit ze sestavy“/);
  });

  it("každý úryvek tabulky má anglický i německý překlad (náhrada funguje ve všech jazycích aplikace)", async () => {
    setLang("cs");
    const keys = guiAdviceTable();
    const { dictOf } = await import("../i18n");
    for (const lang of ["en", "de"] as const) {
      const d = dictOf(lang);
      for (const k of keys) {
        expect(d[k.agent], `${lang}: ${k.agent}`).toBeTruthy();
        expect(d[k.gui], `${lang}: ${k.gui}`).toBeTruthy();
      }
    }
  });
});
