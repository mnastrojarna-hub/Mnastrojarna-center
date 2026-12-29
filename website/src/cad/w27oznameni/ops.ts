import { quiet } from "../w28hlaseni/quiet";

/**
 * Průběhy a oznámení programu (vlna 27, OK27-07): jedna operace = jeden řádek společného zásobníku. Stav leží mimo React strom
 * aplikace; změny průběhu se hlásí nejvýš 4× za sekundu, změna stavu (hotovo, chyba, zrušeno) hned.
 */
export type OpState = "wait" | "run" | "done" | "warn" | "error" | "cancelled";
export type OpAction = { id: string; label: string; run: () => void; danger?: boolean };
export type Op = {
  id: string;
  /** kdy vznikla (řazení: nejnovější nahoře) */
  at: number;
  /** co dělá: „PDF · Ukazka_vykres.pdf“ */
  title: string;
  state: OpState;
  /** krok nebo výsledek */
  text?: string;
  pct?: number;
  startedAt?: number;
  endedAt?: number;
  cancel?: () => void;
  /** značka tlačítka Zrušit pro automatizaci (výchozí `data-op-cancel`) */
  cancelAttr?: string;
  actions?: OpAction[];
  /** výpočty jádra, které k operaci patří (nedostanou vlastní řádek) */
  kernel?: readonly string[];
  /** místo pro tlačítka pod textem je připravené od začátku (řádek pak při dokončení nenaroste) */
  tall?: boolean;
  /** hotový řádek nabízí další krok: zůstane do zavření */
  keep?: boolean;
  /** nic, na co by uživatel čekal: ukáže se až po chvilce (otevření malého souboru) */
  lazy?: boolean;
  attrs?: Record<string, string>;
};
export const isLive = (s: OpState) => s === "wait" || s === "run";
/** chyba a varování zůstanou, dokud je uživatel nezavře */
export const stays = (s: OpState) => s === "error" || s === "warn";

const GAP_MS = 250;
let list: readonly Op[] = [];
let seq = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let last = 0;
const subs = new Set<() => void>();
const tell = () => {
  if (timer) clearTimeout(timer);
  timer = null;
  last = Date.now();
  subs.forEach((f) => f());
};
/** průběh: nejvýš jednou za `GAP_MS`, poslední hodnota se neztratí */
const soon = () => {
  timer ??= setTimeout(tell, Math.max(0, GAP_MS - (Date.now() - last)));
};
export const ops = {
  list: () => list,
  subscribe(f: () => void) {
    subs.add(f);
    return () => void subs.delete(f);
  },
  dismiss(id: string) {
    if (!list.some((o) => o.id === id)) return;
    list = list.filter((o) => o.id !== id);
    tell();
  },
};

export type OpEnd = { text?: string; actions?: OpAction[]; keep?: boolean; attrs?: Record<string, string> };
export type OpHandle = {
  id: string;
  /** průběh; `pct` 0–100, undefined = neznámý */
  step(pct: number | undefined, text?: string, attrs?: Record<string, string>): void;
  set(p: Partial<Op>): void;
  done(o?: OpEnd): void;
  warn(o?: OpEnd): void;
  fail(text: string, o?: OpEnd): void;
  cancelled(text?: string): void;
  remove(): void;
};

export function beginOp(o: Omit<Op, "id" | "at" | "state"> & { state?: OpState }): OpHandle {
  const id = `o${++seq}`;
  const at = Date.now();
  list = [...list, { ...o, id, at, state: o.state ?? "run", ...(o.state === "wait" ? {} : { startedAt: at }) }];
  tell();
  const patch = (p: Partial<Op>, now: boolean) => {
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return;
    list = list.map((x) => (x.id === id ? { ...x, ...p } : x));
    if (now) tell();
    else soon();
  };
  const end = (state: OpState, e: OpEnd = {}) => {
    const cur = list.find((x) => x.id === id);
    if (cur && isLive(cur.state)) patch({ state, endedAt: Date.now(), cancel: undefined, pct: undefined, text: e.text, actions: e.actions, keep: e.keep, ...(e.attrs ? { attrs: { ...cur.attrs, ...e.attrs } } : {}) }, true);
  };
  return {
    id,
    step: (pct, text, attrs) => patch({ pct, ...(text !== undefined ? { text } : {}), ...(attrs ? { attrs } : {}) }, false),
    set: (p) => patch(p, true),
    done: (e) => end("done", e),
    warn: (e) => end("warn", e),
    fail: (text, e) => end("error", { ...e, text }),
    cancelled: (text) => end("cancelled", { text }),
    remove: () => ops.dismiss(id),
  };
}

/** operace zrušená uživatelem */
export class OpCancelled extends Error {}

const lanes = new Map<string, Promise<unknown>>();
/**
 * Operace ve frontě: v jedné řadě (`lane`) běží vždy jen jedna, další čekají ve svém řádku a nic se nezahodí. Zrušená se
 * nezapíše: `fn` se po ní už nespustí, běžící ji pozná podle `alive()`.
 */
export function queueOp<T>(lane: string, spec: Omit<Op, "id" | "at" | "state" | "cancel">, fn: (h: OpHandle, alive: () => void) => Promise<T>): Promise<T | null> {
  let stop = false;
  const h = beginOp({
    ...spec,
    state: "wait",
    cancel: () => {
      stop = true;
      h.cancelled();
    },
  });
  const alive = () => {
    if (stop) throw new OpCancelled();
  };
  const run = async () => {
    if (stop) return null;
    h.set({ state: "run", startedAt: Date.now() });
    try {
      const r = await fn(h, alive);
      h.done();
      return r;
    } catch (e) {
      if (e instanceof OpCancelled) return null;
      h.fail((e as Error).message || String(e));
      throw e;
    }
  };
  const p = (lanes.get(lane) ?? Promise.resolve()).then(run, run);
  lanes.set(
    lane,
    p.catch((bug0) => quiet(bug0, "ops.queueOp", undefined)),
  );
  return p;
}

/* ── soubory hotových operací: „Otevřít“ a „Uložit znovu“, dokud je řádek vidět ── */
export type OpFile = { name: string; mime: string; data: BlobPart };
const KEEP = 60 * 1048576;
const sizeOf = (d: BlobPart) => (typeof d === "string" ? d.length : "byteLength" in d ? d.byteLength : d.size);
const OPENS = /^(application\/pdf|image\/(svg\+xml|png))/;
export function fileActions(f: OpFile, o: { open: (f: OpFile) => void; save: (f: OpFile) => void; label: { open: string; save: string } }): OpAction[] {
  if (sizeOf(f.data) > KEEP) return [];
  return [OPENS.test(f.mime) ? { id: "open", label: o.label.open, run: () => o.open(f) } : { id: "save", label: o.label.save, run: () => o.save(f) }];
}

/** zbývající čas z podílu hotové práce; dřív než po 1,5 s a 3 % je odhad nespolehlivý */
export function etaMs(pct: number | undefined, ms: number): number | null {
  if (pct === undefined || pct < 3 || pct >= 100 || ms < 1500) return null;
  return (ms / pct) * (100 - pct);
}
