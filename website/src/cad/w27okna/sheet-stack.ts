/**
 * Telefon: otevřená okna jsou spodní listy a vidět je jen jeden (OK27-01). Tady se drží jejich pořadí: navrchu je naposledy
 * otevřené nebo přepnuté, ostatní jsou záložky v jeho hlavičce. Po zavření se vrátí předchozí.
 */
export type Sheet<I = unknown> = { key: string; title: string; icon: string; info?: I; /** v okně je chyba nebo varování */ alert?: "chyba" | "pozor" | null; /** okno příkazu */ command: boolean; at: number };

export class SheetStack<I = unknown> {
  private n = 0;
  private map = new Map<string, Sheet<I>>();
  private subs = new Set<() => void>();
  private view: { top: string | null; all: Sheet<I>[] } = { top: null, all: [] };

  private emit() {
    const all = [...this.map.values()];
    this.view = { all, top: all.reduce<Sheet<I> | null>((m, x) => (!m || x.at > m.at ? x : m), null)?.key ?? null };
    for (const f of this.subs) f();
  }
  /** `quiet` = údaje o výběru: rozdělaný příkaz nezakryjí, čekají v záložce za ním */
  open(s: Omit<Sheet<I>, "at">, quiet = false) {
    const cmd = quiet ? Math.max(-1, ...[...this.map.values()].filter((x) => x.command).map((x) => x.at)) : -1;
    this.map.set(s.key, { ...s, at: cmd >= 0 ? cmd - 0.5 : ++this.n });
    this.emit();
  }
  /** nový název (hlavička kolizí se během kontroly mění) – pořadí zůstává */
  rename(key: string, p: Partial<Pick<Sheet<I>, "title" | "icon" | "info" | "alert">>) {
    const s = this.map.get(key);
    if (!s || (Object.keys(p) as (keyof typeof p)[]).every((k) => s[k] === p[k])) return;
    this.map.set(key, { ...s, ...p });
    this.emit();
  }
  show(key: string) {
    const s = this.map.get(key);
    if (!s || this.view.top === key) return;
    this.map.set(key, { ...s, at: ++this.n });
    this.emit();
  }
  close(key: string) {
    if (this.map.delete(key)) this.emit();
  }
  get = () => this.view;
  subscribe = (f: () => void) => {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  };
}
