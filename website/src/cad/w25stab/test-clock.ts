/**
 * Vlna 25 kolo 14 (stab): deterministické hodiny pro testy, které porovnávají TEXT protokolu (Σ `t=`, `slow=`).
 *
 * Nález ver13 (bod 7): `w22/share-doc-example` porovnával řádek Σ z návodu se skutečným výstupem na nástěnných hodinách –
 * při studeném startu trvá první příkaz ≥ 0,1 s a Σ dostane `slow=L1:new:0.1`, který příklad v návodu nemá → test padal
 * podle zátěže stroje (izolovaně 3/3). Časová pole nejsou obsahem dokumentace; test obsahu proto běží na hodinách
 * `stepClock` (každé čtení +`stepMs`, start na pevném okamžiku) – výstup je pro týž skript vždy stejný. Hlášení skutečně
 * pomalého příkazu dál dokládá test se skutečnými hodinami a uměle zpomaleným jádrem (`delayFirstCall`).
 */

/**
 * hodiny pro `host.now`: první čtení = `startMs` (začátek běhu), druhé o `runMs` později, pak každé čtení +`stepMs`
 * (monotónní – smyčky s časovým limitem doběhnou). Výchozí: celý běh 0,1 s (`t=0.1` jako příklady v návodu), každá operace
 * ≈ 0 ms (žádné `slow=`).
 */
export function stepClock(o: { startMs?: number; runMs?: number; stepMs?: number } = {}): () => number {
  const start = o.startMs ?? Date.UTC(2026, 11, 1);
  const step = o.stepMs ?? 0.001;
  let t: number | null = null;
  return () => (t = t === null ? start : t === start ? start + (o.runMs ?? 100) : t + step);
}

/**
 * Obal klienta jádra: PRVNÍ volání některé z asynchronních metod `methods` (výchozí `build`) počká `ms` skutečných milisekund –
 * příkaz, který jako první staví model, je tak skutečně pomalý (důkaz, že `slow=` v Σ se dál hlásí). Ostatní metody
 * (i synchronní `busy`, `progress` …) beze změny.
 */
export function delayFirstCall<T extends object>(target: T, ms: number, methods: readonly string[] = ["build"]): T {
  let first = true;
  return new Proxy(target, {
    get(obj, key, recv) {
      const v = Reflect.get(obj, key, recv) as unknown;
      if (typeof v !== "function" || typeof key !== "string" || !methods.includes(key)) return v;
      return (...args: unknown[]) => {
        if (!first) return (v as (...a: unknown[]) => unknown).apply(obj, args);
        first = false;
        return new Promise((r) => setTimeout(r, ms)).then(() => (v as (...a: unknown[]) => unknown).apply(obj, args));
      };
    },
  });
}
