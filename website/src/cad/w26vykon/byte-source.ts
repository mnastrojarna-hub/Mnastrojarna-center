/**
 * Zdroj bajtů pro velký soubor (vlna 26, A5): čte se po blocích přímo z disku, celý soubor se do paměti nenačítá.
 * Posuny jsou obyčejná čísla JS (přesná do 2⁵³), takže soubor smí být větší než 2 GB i 4 GB.
 *
 * Čtení je synchronní – běží ve workeru (`FileReaderSync`) nebo v Node (`readSync` na otevřeném souboru).
 */
export type ByteSource = {
  size: number;
  /** bajty [s, e); není-li soubor celý v paměti (`bytes`), je to pokaždé nové pole, které čtenář smí zrušit */
  read(s: number, e: number): Uint8Array;
  /** celý soubor, když už v paměti je */
  bytes?: Uint8Array;
  /** kolik stránek po 1 MB se vyplatí podržet (jen během dělení souboru) */
  pages?: number;
  /** pustí podržená data (po rozdělení souboru); další čtení už nejsou */
  close?(): void;
};
/** uvolní paměť bufferu hned, ne až při úklidu paměti (ten u stojícího workeru dlouho nepřijde); starší prohlížeč počká na úklid */
const freeNow = (b: Uint8Array) => void (b.buffer as ArrayBuffer & { transfer?: (n?: number) => ArrayBuffer }).transfer?.(0);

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
/** kolik se čte najednou, když se soubor podrží celý */
const STEP = 16 * PAGE;
/**
 * Soubor, který se celý vejde do povolených stránek, se podrží souvisle v paměti tak, jak ho čte indexování – další průchody
 * (strom, uzávěry, data dílů) už na disk nesahají. Paměti to nezabere víc než stránky; jedno malé čtení z `Blob` přitom stojí
 * kolem milisekundy a velká sestava jich potřebovala deset tisíc (vlna 27). Větší soubor zůstává beze změny po stránkách.
 */
export function heldSource(src: ByteSource): ByteSource {
  if (src.bytes || src.size > (src.pages ?? 64) * PAGE) return src;
  let buf: Uint8Array;
  try {
    buf = new Uint8Array(src.size);
  } catch {
    return src; // souvislý kus paměti není – zůstanou stránky
  }
  let have = 0;
  return {
    size: src.size,
    pages: src.pages,
    get bytes() {
      return have === src.size ? buf : undefined;
    },
    read(s, e) {
      while (have < e) {
        const b = src.read(have, Math.min(src.size, have + STEP));
        if (!b.length) throw new Error("EOF");
        buf.set(b, have);
        have += b.length;
        if (b.byteLength === b.buffer.byteLength) freeNow(b);
      }
      return buf.subarray(s, e);
    },
    close: () => freeNow(buf),
  };
}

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
  /** bajty [s, e); jen ke čtení. Krátký úsek jde přes stránky (díl se z nich právě četl), dlouhý rovnou ze souboru */
  slice(s: number, e: number): Uint8Array {
    if (this.whole) return this.whole.subarray(s, e);
    if (e - s > PAGE) return this.src.read(s, e);
    const out = new Uint8Array(e - s);
    for (let a = s; a < e; ) {
      const p = Math.floor(a / PAGE);
      const z = Math.min(e, (p + 1) * PAGE);
      out.set(this.page(p).subarray(a - p * PAGE, z - p * PAGE), a - s);
      a = z;
    }
    return out;
  }
  close(): void {
    this.b = new Uint8Array(0);
    this.map.clear();
    this.whole = undefined;
    this.src.close?.();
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
