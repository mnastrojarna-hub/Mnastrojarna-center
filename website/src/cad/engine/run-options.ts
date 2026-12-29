/**
 * Volby běhu textových příkazů a jejich kontrola – bez stroje příkazů, aby je stránka měla od startu (VE28-11;
 * stroj sám načítá w28rychlost/text-engine.ts). Vlastní běh a protokoly: run-protocol.ts.
 */
import { tr } from "../i18n";

export const RUN_PROTOCOLS = ["console", "short", "full", "json"] as const;
export type RunProtocol = (typeof RUN_PROTOCOLS)[number];
/** volby `window.mcad.run(text, opts)`: druh protokolu, rozpočet stručného protokolu v bajtech, ℹ ve stručném protokolu */
export type RunApiOptions = {
  protocol?: RunProtocol;
  budget?: number;
  notes?: boolean;
  /** zrušení běhu (vlna 22, bod 12): `AbortController().signal` – čekající běh se vyřadí, běžící skončí ✗ run.cancelled */
  signal?: AbortSignal;
};

/** počet řádků skriptu do hlavičky (`lines=`) – stejně jako CLI (`cli/watchdog.ts scriptLines`) */
export const scriptLineCount = (text: string): number => (text ? text.replace(/\r?\n$/, "").split(/\r?\n/).length : 0);

/** neznámý druh protokolu → chyba s výčtem (nikdy tiše jiný protokol) */
export function checkProtocol(p: unknown): RunProtocol {
  if (p === undefined || p === null) return "console";
  if (typeof p === "string" && (RUN_PROTOCOLS as readonly string[]).includes(p)) return p as RunProtocol;
  throw new Error(tr("run: neznámý protokol „{0}“ – console, short, full, json", String(p)));
}

/** rozpočet stručného protokolu – stejný rozsah jako CLI `--budget` (cli/args.ts) */
export const BUDGET_MIN = 1;
export const BUDGET_MAX = 1_048_576;
const OPTION_KEYS = ["protocol", "budget", "notes", "signal"] as const;

/**
 * Volby `window.mcad.run(text, opts)` (a konzole) → `RunApiOptions`, nebo chyba s výčtem – žádná volba se tiše
 * nezahodí: `opts` = objekt `{ protocol, budget, notes }` nebo jen název protokolu; neznámý klíč (překlep `protocoll`),
 * `budget` mimo celé číslo 1…1 048 576, `notes` jiné než true / false, `budget` mimo `short` a `notes` u `console`.
 */
export function checkRunOptions(o: unknown): RunApiOptions {
  if (o === undefined || o === null) return {};
  if (typeof o === "string") return { protocol: checkProtocol(o) };
  if (typeof o !== "object" || Array.isArray(o)) throw new Error(tr("run: volby musí být objekt {0} nebo název protokolu – dostal jsem {1}", "{ protocol, budget, notes }", Array.isArray(o) ? "array" : typeof o));
  const rec = o as Record<string, unknown>;
  const unknown = Object.keys(rec).filter((k) => !(OPTION_KEYS as readonly string[]).includes(k));
  if (unknown.length) throw new Error(tr("run: neznámá volba „{0}“ – protocol, budget, notes, signal", unknown.join(", ")));
  const protocol = checkProtocol(rec.protocol);
  const out: RunApiOptions = rec.protocol !== undefined && rec.protocol !== null ? { protocol } : {};
  if (rec.budget !== undefined) {
    const b = rec.budget;
    if (typeof b !== "number" || !Number.isInteger(b) || b < BUDGET_MIN || b > BUDGET_MAX) throw new Error(tr("run: budget musí být celé číslo {0}–{1} (bajty) – dostal jsem {2}", BUDGET_MIN, BUDGET_MAX, JSON.stringify(b) ?? String(b)));
    if (protocol !== "short" && protocol !== "json") throw new Error(tr("run: budget platí jen pro protokol short (a json) – zvolený protokol: {0}", protocol));
    out.budget = b;
  }
  if (rec.notes !== undefined) {
    if (typeof rec.notes !== "boolean") throw new Error(tr("run: notes musí být true nebo false – dostal jsem {0}", JSON.stringify(rec.notes) ?? String(rec.notes)));
    if (protocol === "console") throw new Error(tr("run: notes platí jen pro protokol short, full a json – výchozí text konzole ℹ vypisuje vždy"));
    out.notes = rec.notes;
  }
  if (rec.signal !== undefined) {
    const sg = rec.signal as { aborted?: unknown; addEventListener?: unknown } | null;
    if (!sg || typeof sg !== "object" || typeof sg.aborted !== "boolean" || typeof sg.addEventListener !== "function") throw new Error(tr("run: signal musí být AbortSignal (new AbortController().signal)"));
    out.signal = rec.signal as AbortSignal;
  }
  return out;
}
