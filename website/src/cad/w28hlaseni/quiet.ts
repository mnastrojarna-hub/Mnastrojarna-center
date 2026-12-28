/**
 * Místo, kde kód chybu zahodí a použije náhradu (HL28-03). Očekávaný nezdar (neplatný JSON, vypnuté úložiště, geometrie, kterou jádro
 * neumí změřit, výpadek sítě) je v pořádku a zůstane tichý. Chyba v NAŠEM kódu (volání na nedefinovaném, neznámé jméno, rekurze
 * bez konce) a pád jádra (WASM trap) se zapíší a odejdou jako hlášení `code.swallowed` – jinak by se o nich nikdo nedozvěděl.
 * Že žádné tiché místo tenhle záznam nevynechá, hlídá quiet-places.test.ts (soupis dělá scripts/ticha-mista.mjs).
 */
import { noteKernelFail, onKernelFail } from "./kernel-fails";

/** síť, neplatná adresa, poškozená komprimovaná data, nezapsatelný objekt a prostředí bez okna se hlásí taky jako TypeError, ale naše chyba to není */
const OUTSIDE = /fetch|network|load failed|invalid url|dynamically imported|importing a module|compressed data|incorrect header|junk found|cancel|abort|circular structure|cyclic|serialize a BigInt|^(localStorage|sessionStorage|indexedDB|navigator|document|window|crypto|caches) is not defined/i;

/** chyba programu nebo pád jádra – nikdy ne očekávaný výsledek pokusu */
export function isBug(e: unknown): boolean {
  const x = e as { name?: unknown; message?: unknown; code?: unknown; cause?: unknown } | null | undefined;
  if (!x || typeof x !== "object") return false;
  const text = String(x.message ?? "");
  // chyba z prostředí (Node, zlib, síť) nese kód, přímo nebo v příčině; chyba v našem kódu nikdy
  if (typeof x.code === "string" || typeof (x.cause as { code?: unknown } | undefined)?.code === "string") return false;
  if (x.name === "TypeError" || x.name === "ReferenceError") return !OUTSIDE.test(text);
  if (x.name === "RangeError") return /call stack|array buffer|array length/i.test(text);
  return x.name === "RuntimeError"; // WebAssembly: memory access out of bounds, unreachable, …
}

let inside = false;
/** zapíše chybu programu z místa `where`; nikdy nevyhodí */
export function noteBug(e: unknown, where: string): void {
  if (inside) return;
  inside = true;
  try {
    if (isBug(e)) noteKernelFail(`js.${where}`, `${(e as Error).name}: ${(e as Error).message}`);
  } catch {
    /* hlášení nikdy nezastaví práci */
  } finally {
    inside = false;
  }
}

/** náhrada za zahozenou chybu: `.catch((e) => quiet(e, "soubor.místo", null))` */
export function quiet<T>(e: unknown, where: string, value: T): T {
  noteBug(e, where);
  return value;
}

/**
 * Pracovní vlákno, které celé spadlo nebo se nenačetlo: volající přejde na náhradní cestu, chyba se ale musí ohlásit. Každé
 * `new Worker(…)` v programu jde přes tohle (hlídá quiet-places.test.ts). Bez připojení je nenačtení očekávané.
 */
export function watched<W extends Pick<EventTarget, "addEventListener">>(w: W, name: string): W {
  const note = (text: string) => noteKernelFail(`js.worker.${name}`, text);
  w.addEventListener?.("error", (e) => {
    const m = (e as ErrorEvent).message;
    if (m) note(m);
    else if (typeof navigator === "undefined" || navigator.onLine !== false) note("the worker did not load");
  });
  w.addEventListener?.("messageerror", () => note("a message could not be read"));
  return w;
}

const CHANNEL = "mncad.w28.chyby";
type Note = { op: string; text: string };
const saneNote = (v: unknown): v is Note => typeof (v as Note | null)?.op === "string" && typeof (v as Note).text === "string";
/** ostatní pracovní vlákna stránky (import výkresu, cloud, kreslení bez karty, ukázky): zapsané chyby pošlou stránce */
export function sendBugsToPage(): void {
  if (typeof BroadcastChannel === "undefined") return;
  onKernelFail((f) => {
    const c = new BroadcastChannel(CHANNEL);
    c.postMessage(f);
    c.close();
  });
}
/** stránka přijme chyby svých vláken; vrací odhlášení */
export function takeBugsFromWorkers(): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const c = new BroadcastChannel(CHANNEL);
  c.onmessage = (e) => saneNote(e.data) && noteKernelFail(e.data.op.slice(0, 80), e.data.text.slice(0, 600));
  return () => c.close();
}
