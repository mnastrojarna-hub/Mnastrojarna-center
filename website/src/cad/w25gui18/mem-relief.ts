/**
 * Vlna 25 kolo 18 (gui, bod 4 – CI cad-acceptance padala na paměti: špička 1671 MB > 80 % z 2048).
 *
 * Příčina (profil `mncad run scripts/cad-harness/synth-tool.txt --progress`): halda WASM rostla po celý běh monotónně
 * (100 → 1079 MB; výkresy, měření těles, převod STEP), RSS 559 → 1650 MB. Replicad maže objekty OCCT až v úklidu
 * `FinalizationRegistry` – a ten se spustí, jen když V8 sesbírá obaly JS. Halda JS je ale malá a o paměti WASM V8 neví,
 * takže úklid skoro nenastal: mrtvé objekty OCCT zůstávaly v haldě WASM a každá další operace ji zvětšila (emscripten
 * haldu nikdy nezmenší, uvolněné místo jen znovu použije).
 *
 * Oprava: po operaci, za kterou halda WASM narostla aspoň o `stepMB` (nebo před výstupy), se vynutí úplný úklid V8.
 * Úklid `FinalizationRegistry` pak proběhne v nejbližší makroúloze (odpovědi jádra chodí přes `setImmediate`) a další
 * operace použijí uvolněné místo místo růstu haldy. Bez `--expose-gc` se funkce úklidu získá přes `v8.setFlagsFromString`
 * (stejně jako w25replay/replay-corpus.ts). Mimo Node (prohlížeč) nic nedělá.
 */

type Gc = () => void;

let gcFn: Gc | null | undefined;

/** funkce úplného úklidu V8 (null = nejde, např. prohlížeč) */
export function gcFunction(): Gc | null {
  if (gcFn !== undefined) return gcFn;
  gcFn = null;
  const g = (globalThis as { gc?: Gc }).gc;
  if (typeof g === "function") return (gcFn = g);
  try {
    const req = (globalThis as { process?: { getBuiltinModule?: (id: string) => unknown } }).process?.getBuiltinModule;
    if (typeof req !== "function") return gcFn;
    const v8 = req("node:v8") as { setFlagsFromString(f: string): void };
    const vm = req("node:vm") as { runInNewContext(code: string): unknown };
    v8.setFlagsFromString("--expose-gc");
    const fn = vm.runInNewContext("gc");
    if (typeof fn === "function") gcFn = fn as Gc;
  } catch {
    gcFn = null;
  }
  return gcFn;
}

export type MemRelief = {
  /** po operaci: `heapMB` = halda WASM po operaci, `op` = název operace; vrací true, když proběhl úklid */
  afterOp(heapMB: number, op: string): boolean;
  /** počet vynucených úklidů (pro test a protokol průběhu) */
  readonly collections: number;
};

/** úklid po růstu haldy WASM o `stepMB` (výchozí 48 MB) a vždy před výstupy (`out:*`) */
export function memRelief(o: { stepMB?: number; gc?: Gc | null } = {}): MemRelief {
  const step = o.stepMB ?? 48;
  const gc = o.gc === undefined ? gcFunction() : o.gc;
  let base = -1;
  let n = 0;
  return {
    afterOp(heapMB, op) {
      if (!gc) return false;
      if (base < 0) base = heapMB;
      const grown = heapMB - base >= step;
      const beforeOut = /^(?:build|out:|export)/.test(op) && heapMB > base;
      if (!grown && !beforeOut) return false;
      try {
        gc();
      } catch {
        return false;
      }
      base = heapMB;
      n++;
      return true;
    },
    get collections() {
      return n;
    },
  };
}
