/**
 * Omezení počtu volání (vlna 27). Drží se v paměti jednoho pracovníka: brzdí smyčky a zaplavení, není to účetnictví –
 * tvrdý strop výpočtu dává Supabase (čas CPU a paměť na požadavek). Claude i ChatGPT volají všechny své uživatele z několika
 * společných adres, proto jsou stropy na zdroj volné.
 */
export type LimitRule = { max: number; windowMs: number };
export const LIMITS = {
  source: { max: 300, windowMs: 60_000 },
  total: { max: 1500, windowMs: 60_000 },
  open: { max: 60, windowMs: 600_000 },
  report: { max: 20, windowMs: 600_000 },
} satisfies Record<string, LimitRule>;

export class Limiter {
  private readonly m = new Map<string, { n: number; until: number }>();
  /** 0 = v pořádku, jinak za kolik sekund to zkusit znovu */
  hit(key: string, r: LimitRule, now: number): number {
    if (this.m.size > 5000) for (const [k, v] of this.m) if (v.until <= now) this.m.delete(k);
    if (this.m.size > 20_000) this.m.clear();
    const x = this.m.get(key);
    if (!x || x.until <= now) {
      this.m.set(key, { n: 1, until: now + r.windowMs });
      return 0;
    }
    return ++x.n > r.max ? Math.max(1, Math.ceil((x.until - now) / 1000)) : 0;
  }
}
