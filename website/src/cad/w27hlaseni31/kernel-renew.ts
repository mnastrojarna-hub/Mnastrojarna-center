/**
 * Vlna 27: obnova jádra uprostřed dlouhé studie. Hranoly drah a zmenšené tvary (spojitá kontrola pohybu) nechá OCCT v haldě WASM
 * i po `delete()` – deska s 16 otvory ~0,25 MB na jednu dráhu – a haldu nejde zmenšit; tisíce mezipoloh ji dovedly ke stropu 4 GB
 * a výpočet spadl. Kontrola kolizí a vůle ale nese celé zadání v požadavku a její výsledky jsou čísla, takže se jádro mezi dvěma
 * požadavky vymění za čisté: díly se postaví znovu, výsledek je stejný.
 */
/**
 * požadavky, před kterými jde jádro vyměnit: nesou celé zadání a na stavu jádra nezávisí. KT28-17: i výkresy, stavby a kontroly –
 * kontrola platnosti (BRepCheck) a síťování v OCCT nechají v haldě ~0,3 MB na jedno volání, takže 189 výkresů jedné sestavy
 * došlo ke stropu 4 GB; totéž po hodinách práce v prohlížeči
 */
export const RENEW_OPS: ReadonlySet<string> = new Set(["interference", "clearance", "drawing", "build", "check", "export", "exportStats", "validity", "asmParts", "asmPartJob", "stepStats"]);
/** o kolik musí halda od minulé výměny narůst, aby se další vyplatila (nové postavení dílů) */
const GAIN_MB = 400;
/** výchozí mez (prohlížeč, bez limitu paměti) */
const LIMIT_MB = 2400;

export class KernelRenewal {
  private limit = LIMIT_MB;
  /** halda po prvním požadavku nového jádra (díly postavené) */
  private base = 0;
  private fresh = false;
  /** počet výměn (testy, protokol) */
  count = 0;
  constructor(private readonly gainMB = GAIN_MB) {}
  /** mez podle `--max-mem` (0 = bez limitu) */
  configure(maxMemMB: number, limitMB?: number): void {
    this.limit = limitMB ?? (maxMemMB > 0 ? Math.min(LIMIT_MB, Math.max(700, maxMemMB * 0.45)) : LIMIT_MB);
  }
  get limitMB(): number {
    return Math.round(this.limit);
  }
  due(heapMB: number): boolean {
    if (this.fresh) [this.fresh, this.base] = [false, heapMB];
    return heapMB >= Math.max(this.limit, this.base + this.gainMB);
  }
  done(): void {
    this.fresh = true;
    this.count++;
  }
}
export const renewal = new KernelRenewal();
