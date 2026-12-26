/**
 * Vlna 25 kolo 16 (stopa gui2, GUI16-07): Zpět v popisovém poli (razítko výkresu) – jedna úprava pole = jeden krok Zpět,
 * žádné prázdné kroky.
 *
 * Dřív: list výkresu se do dokumentu zapisoval odloženě (500 ms po poslední změně) a každý zápis byl nový krok; pole
 * „Číslo výkresu“, „Kreslil“ a „Revize“ navíc při opuštění zapsala vlastnosti dokumentu (`props`) jako DALŠÍ krok, který na
 * listu nic viditelně nezměnil (prázdný krok). Rychlé vyplnění tří polí dalo jeden společný krok + dva prázdné, pomalé
 * psaní s pauzou víc kroků na jedno pole.
 *
 * Nyní „relace pole“: od zaměření textového pole do jeho opuštění je PRVNÍ zápis listu krokem historie a další zápisy téže
 * relace (odložené uložení během psaní, vlastnosti dokumentu při opuštění) jen upraví tento krok. Bariéra (Zpět, Znovu,
 * přepnutí záložky, export) relaci „střihne“: další změna v témže poli je nový krok. Čistá třída bez Reactu (testovatelná).
 */
export class FieldSession {
  private cur: { stepped: boolean } | null = null;

  /** zaměřeno textové pole (opakované zaměření téže relace nic nemění) */
  begin(): void {
    if (!this.cur) this.cur = { stepped: false };
  }
  /** probíhá relace pole */
  get active(): boolean {
    return this.cur !== null;
  }
  /**
   * zápis listu: `want` = zápis by mimo relaci byl krokem. V relaci je krokem jen první zápis, další zápisy upraví týž
   * krok (vrací false = zapsat bez nového kroku).
   */
  record(want: boolean): boolean {
    if (!want || !this.cur) return want;
    if (this.cur.stepped) return false;
    this.cur.stepped = true;
    return true;
  }
  /** bariéra (Zpět, Znovu, přepnutí, export): další změna téže relace je nový krok */
  cut(): void {
    if (this.cur) this.cur.stepped = false;
  }
  /** opuštění pole: konec relace; vrací, zda relace už krok historie má (vlastnosti dokumentu se do něj přidají) */
  end(): boolean {
    const s = this.cur?.stepped ?? false;
    this.cur = null;
    return s;
  }
}

/** textové pole, které otevírá relaci (input text-like, textarea) */
export function isTextField(t: EventTarget | null): boolean {
  if (!t || typeof (t as { tagName?: unknown }).tagName !== "string") return false;
  const el = t as unknown as { tagName: string; type?: string };
  if (el.tagName === "TEXTAREA") return true;
  if (el.tagName !== "INPUT") return false;
  return !/^(checkbox|radio|file|button|submit|reset|range|color|image|hidden)$/i.test(el.type ?? "text");
}
