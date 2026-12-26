/**
 * Zdroj bajtů pro velký soubor (vlna 26, A5): čte se po blocích přímo z disku, celý soubor se do paměti nenačítá.
 * Posuny jsou obyčejná čísla JS (přesná do 2⁵³), takže soubor smí být větší než 2 GB i 4 GB.
 *
 * Čtení je synchronní – běží ve workeru (`FileReaderSync`) nebo v Node (`readSync` na otevřeném souboru).
 */
export type ByteSource = {
  size: number;
  /** bajty [s, e) */
  read(s: number, e: number): Uint8Array;
  /** celý soubor, když už v paměti je */
  bytes?: Uint8Array;
  /** kolik stránek po 1 MB se vyplatí podržet (jen během dělení souboru) */
  pages?: number;
};

/** Soubor v prohlížeči; jen ve workeru. Změní-li se soubor na disku během čtení, čtení vyhodí chybu. */
export function fileSource(f: Blob): ByteSource {
  const Reader = (globalThis as unknown as { FileReaderSync?: new () => { readAsArrayBuffer(b: Blob): ArrayBuffer } }).FileReaderSync;
  if (!Reader) throw new Error("FileReaderSync");
  const r = new Reader();
  // čtení z `Blob` je proti disku v Node pomalé (stojí i cestu mezi procesy) – podle paměti zařízení se podrží víc stránek
  const gb = (globalThis as { navigator?: { deviceMemory?: number } }).navigator?.deviceMemory ?? 8;
  return { size: f.size, pages: gb >= 8 ? 512 : gb >= 4 ? 256 : 64, read: (s, e) => new Uint8Array(r.readAsArrayBuffer(f.slice(s, e))) };
}

export const arraySource = (b: Uint8Array): ByteSource => ({ size: b.length, bytes: b, read: (s, e) => b.subarray(s, e) });

const PAGE = 1 << 20;
/**
 * Náhodný přístup přes stránky po 1 MB (nejvýš `pages` v paměti, vyřadí se nejdéle nepoužitá). `at(s, e)` nastaví `b` a `o`:
 * bajty [s, e) leží v `b` od pozice `o` – bez kopie, když se vejdou do jedné stránky.
 */
export class PagedBytes {
  b: Uint8Array = new Uint8Array(0);
  o = 0;
  private map = new Map<number, Uint8Array>();
  private last = -1;
  private whole: Uint8Array | undefined;
  readonly size: number;
  constructor(
    private src: ByteSource,
    private pages = src.pages ?? 64,
  ) {
    this.size = src.size;
    this.whole = src.bytes; // soubor už v paměti: žádné stránky
  }
  at(s: number, e: number): void {
    if (this.whole) {
      this.b = this.whole;
      this.o = s;
      return;
    }
    const p = Math.floor(s / PAGE);
    if (e <= (p + 1) * PAGE) {
      if (p !== this.last || this.b !== this.map.get(p)) this.b = this.page(p);
      this.last = p;
      this.o = s - p * PAGE;
      return;
    }
    this.b = this.src.read(s, e);
    this.o = 0;
    this.last = -1;
  }
  /** bajty [s, e) mimo stránky (delší úsek); jen ke čtení */
  slice(s: number, e: number): Uint8Array {
    return this.whole ? this.whole.subarray(s, e) : this.src.read(s, e);
  }
  private page(p: number): Uint8Array {
    let d = this.map.get(p);
    if (d) this.map.delete(p);
    else {
      d = this.src.read(p * PAGE, Math.min(this.size, (p + 1) * PAGE));
      if (this.map.size >= this.pages) this.map.delete(this.map.keys().next().value!);
    }
    this.map.set(p, d);
    return d;
  }
}
