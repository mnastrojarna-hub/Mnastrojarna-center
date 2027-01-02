/**
 * Registr operací enginu (CAD-HEADLESS-NAVRH.md kap. 2.3, 2.4): každý druh operace textového skriptu (`AgentOp["k"]`) má
 * jeden soubor v `engine/ops/` a jednu řádku registrace `registerOp("…", handler)`. Smyčka běhu (`runScript`, B2) volá
 * `runEngineOp` – obsluha se nekopíruje mezi aplikací a CLI, obě volají tutéž.
 *
 * Od balíku B2 platí pro všechny týmy: nový textový příkaz = soubor v `engine/ops/` + řádka registrace, ne větev
 * v `cad-app.tsx`. Jeden druh operace = jeden vlastník: druhá registrace téhož druhu je chyba.
 */
import type { AgentOp } from "../../agent";
import { tr } from "../../i18n";
import type { CadDoc, Feature } from "../../types";
import type { ConsoleLog } from "../console";
import type { EngineHost } from "../host";
import type { ReportBuilder } from "../protocol";
import type { RunOptions } from "../protocol-types";
import type { StrictState } from "../strict";
import { beginSheetRun, noteSheetOp } from "../../w26menu/refused-sheet";
import { noteDelete, repeatedDelete } from "../../w28behy/repeat";
import type { Workspace } from "../workspace";

export type OpKind = AgentOp["k"];
export type OpOf<K extends OpKind> = Extract<AgentOp, { k: K }>;

/** stav jednoho běhu skriptu (pracovní dokument a příznaky smyčky, engine/run.ts) */
export interface RunState {
  /** pracovní kopie dokumentu, na kterou se operace aplikují */
  doc: CadDoc;
  /** dokument se během změnil – na konci / při přechodu na jiný dokument se zapíše (`ws.commit` / `ws.openInTab`) */
  changed: boolean;
  /** dokument je nový – zapíše se do nové záložky (stav na konci pak sestavu nepočítá z mezipaměti – jako dřív) */
  openNew: boolean;
  /** nový dokument už v tomto běhu záložku dostal (`flush`) – další změny jdou do ní, nevzniká druhá záložka */
  tabbed?: boolean;
  /** sestava, u které už běh zkusil převzít změny sám (w25asm17/stale-guard.ts `autoRefresh`) */
  autoSeen?: string;
  /** zakázka začatá tímto během (`zakázka začít`) – patří dokumentům, které běh založí za ní, i když mezitím otevře soubor s jinou zakázkou */
  runJob?: import("../../job").CadJob;
  /**
   * klíč nového dokumentu (`Workspace.docKey`) ještě před jeho záložkou – `flush` ho předá `openInTab` jako `docId`, takže
   * stav vazeb a kolizí zapsaný před zápisem do záložky k dokumentu patří i potom (`docKeyOf` v run-doc.ts)
   */
  docId?: string;
  /** původ nového dokumentu běhu (`startDoc`) – `flush` ho předá `openInTab`; opakovaný běh pak záložku převezme (engine/runs.ts) */
  origin?: import("../workspace").RunOrigin;
  /**
   * co běh zapsal do záložek PŘED koncem (`flush` při přechodu na jiný dokument – vlna 22, bod 12): nově založené záložky
   * (zrušený běh je zavře) a názvy dokumentů zapsaných krokem historie (zrušený běh je vyjmenuje – nikdy „beze změny“)
   */
  wrote?: {
    opened: { id: string; name: string; /** záložka byla prázdná úvodní – zrušení vrátí tento dokument */ prev?: CadDoc }[];
    committed: string[];
    /**
     * dřívější záložky, do kterých běh zapsal (kolo 7, bod 12): stav před prvním zápisem běhu (`prev`) a otisk celého
     * dokumentu po posledním zápisu (`lastSig`) – zrušení stav vrátí, nezměnil-li záložku mezitím nikdo jiný (čímkoli)
     */
    restore?: { id: string; name: string; prev: CadDoc; /** otisk celého dokumentu po posledním zápisu běhu (engine/doc-sig.ts) */ lastSig: string }[];
  };
  /** záložka aktivní na začátku běhu (zrušený běh se do ní vrátí) */
  startTab?: string;
  /** prvky přidané během – jejich výsledek (✓ / ⚠ / ✗) se vypíše až po stavbě */
  added?: Feature[];
  /** id prvků, které právě provedená operace přímo upravila (upravit, potlačit, přesunout …) – ověří se a ohlásí na jejím řádku */
  touched?: string[];
  /** těleso zvolené příkazem „těleso N“ – další prvky pracují s ním */
  currentBody?: string | null;
  /** po běhu otevřít výkres (aplikace) */
  openDrawingAfter?: boolean;
  /** holé `výkres` – dokument, kterému se smí při otevření založit první list */
  openDrawingOf?: string;
  /** po běhu zavřít výkresové prostředí (aplikace – `výkres zavřít`, VY-010) */
  closeDrawingAfter?: boolean;
  /** poslední operace skriptu („stav“ na konci vypíše jen závěrečný stav) */
  lastOp?: AgentOp;
  /** díly vložené během do sestavy (název malými písmeny → řádek vložení) – pozdější změna dílu = ⚠ asm.stale-copy */
  inserted?: Map<string, { line: number; origin: import("../../types").CopyOrigin }>;
  /** řádky skriptu (kontrola výslovných slov u tichých normalizací – run-doc.ts `prepare`) */
  srcLines?: string[];
  /**
   * nálezy příkazu výkresu, které rozhodne až konec bloku příkazů `výkres …` (překryv / přesah rámečku poznámky, vynechané
   * Chytré kóty – kap. 5.3); smyčka běhu je po operaci převezme (engine/drawing-track.ts)
   */
  drawIssues?: { line: number; issue: import("../../drawing-issues").DrawingIssue }[];
  /** prvky dílu upraveného v kontextu sestavy, které při `sestava hotovo` selhaly (ohlásí je ověření, jinak řádek operace) */
  partFailures?: { doc: string; name: string; error: string }[];
}

/** kontext operace: porty, volby běhu, report, protokol konzole a stav běhu */
export interface OpCtx {
  ws: Workspace;
  host: EngineHost;
  opts: RunOptions;
  report: ReportBuilder;
  run: RunState;
  /** řádek skriptu právě prováděné operace (nastaví `runEngineOp`) */
  line: number;
  /** protokol konzole (dnešní text) souběžně se záznamy s kódem – engine/console.ts; bez něj jen report */
  log?: ConsoleLog;
  /** druh právě prováděné operace (nastaví `runEngineOp`) – druh výpisu `=` */
  kind?: OpKind;
  /** právě prováděná operace (nastaví `runEngineOp`) – výpočet ji uloží s modelem (AU28-15) */
  op?: AgentOp;
  /** výsledek výpočtu této operace (`sayProof`) k uložení s modelem */
  calc?: { kind: import("../../w28protokol/proof").CalcKind; kv: string };
  /** přísný režim běhu (volba běhu + řádky `přísně`, engine/strict.ts) */
  strict?: StrictState;
  /**
   * bloky příkazů výkresu běhu (engine/drawing-track.ts): export listu, který běh měnil, ohlásí jeho nálezy (řez mimo těleso)
   * na řádky příkazů výkresu, ne podruhé na řádku exportu (22i kolo 6)
   */
  /** bloky výkresu a vyhodnocení listů (engine/drawing-track.ts); `exportFindings` = export listů ohlásil nález listu (22i kolo 7) */
  draw?: { reportNow(sheetId: string, codes: readonly string[]): Promise<boolean>; exportFindings?(sheetIds: readonly string[], line: number): void };
}

export type OpHandler<K extends OpKind> = (op: OpOf<K>, ctx: OpCtx) => Promise<void>;

const handlers = new Map<OpKind, OpHandler<OpKind>>();
const owners = new Map<OpKind, string>();

/**
 * Zaregistruje obsluhu druhu operace. Druhá registrace téhož druhu jiným vlastníkem vyhodí chybu (jeden vlastník na druh
 * operace); tentýž `owner` smí obsluhu nahradit (nové vyhodnocení modulu – Fast Refresh ve vývojovém serveru).
 */
export function registerOp<K extends OpKind>(k: K, h: OpHandler<K>, owner?: string): void {
  if (handlers.has(k) && (owner === undefined || owners.get(k) !== owner)) throw new Error(tr("operace „{0}“ už má obsluhu – každý druh operace má jednoho vlastníka", k));
  handlers.set(k, h as unknown as OpHandler<OpKind>);
  if (owner !== undefined) owners.set(k, owner);
  else owners.delete(k);
}

/**
 * Provede operaci registrovanou obsluhou: nastaví `ctx.line`, změří čas a zapíše ho do reportu (`report.op`, 5 nejpomalejších
 * jde do JSON `timing` a `slow=` v Σ). Vrací false, když druh operace v registru není (smyčka pak hlásí chybu sama).
 * Chyby obsluhy se nepolykají – smyčka je převede na ✗ s kódem.
 */
export async function runEngineOp(op: AgentOp, ctx: OpCtx): Promise<boolean> {
  const h = handlers.get(op.k);
  if (!h) return false;
  const now = ctx.host.now ?? (() => Date.now());
  ctx.line = op.line;
  ctx.kind = op.k;
  ctx.op = op;
  ctx.calc = undefined;
  const t0 = now();
  // AU26-03: zamítnutá změna listu = otevřený bod výstupu běhu (w26menu/refused-sheet.ts)
  beginSheetRun(ctx.ws, ctx.report);
  const sheetOp = async (error?: unknown) => {
    const d = ctx.run?.doc;
    if (!d || !ctx.ws) return;
    const sheet = error !== undefined && d.drawings?.length ? (d.drawings[(await import("../../drawing-agent")).activeSheetIndex(d)]?.id ?? null) : null;
    noteSheetOp(op, { ws: ctx.ws, report: ctx.report, line: op.line, srcLines: ctx.run.srcLines, doc: d, sheet, ...(error !== undefined ? { error } : {}) });
  };
  const said = (d: typeof ctx.run.doc | undefined) => ({ ws: ctx.ws, report: ctx.report, src: ctx.run?.srcLines?.[op.line - 1], line: op.line, doc: d! });
  const tell = (text: string) => void (ctx.log ? ctx.log.coded(op.line, "msg.note", { text, doc: ctx.run.doc.name }) : ctx.report.code("msg.note", { line: op.line, text, doc: ctx.run.doc.name }));
  const target = ctx.run?.doc; // mazání se pamatuje k dokumentu, na kterém začalo
  try {
    await h(op as OpOf<OpKind>, ctx);
    if (ctx.calc) await (await import("./util")).keepCalc(ctx); // AU28-15
    await sheetOp();
    const again = target && ctx.ws ? noteDelete(op, said(target)) : null; // AU28-17
    if (again) tell(again);
  } catch (e) {
    const done = target && ctx.ws ? repeatedDelete(op, { ...said(target), error: e }) : null; // AU28-17: totéž už je smazané
    if (done) {
      await sheetOp();
      tell(done);
      return true;
    }
    await sheetOp(e ?? new Error("?"));
    throw e;
  } finally {
    ctx.report.op(op.line, op.k, Math.max(0, now() - t0));
  }
  return true;
}

/** je druh operace v registru? */
export const hasOp = (k: OpKind): boolean => handlers.has(k);
/** zaregistrované druhy operací (seřazené) – pro kontrolu pokrytí v testech a `mcad selftest` */
export const registeredOps = (): OpKind[] => [...handlers.keys()].sort();
/** odebere obsluhu (jen testy) */
export const unregisterOp = (k: OpKind): boolean => (owners.delete(k), handlers.delete(k));
