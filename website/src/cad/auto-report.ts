/**
 * Automatické hlášení chyb MNCADu (vlna 25, stopa hl – plán kap. 4a.2 a 4.3, nálezy A19 a A17). Jedno společné místo pro
 * CLI (`mncad run`), agentní API (`mncad serve`, window.mncad) i konzoli v prohlížeči: po každém běhu dostane `RunReport`
 * a text skriptu a sám sestaví hlášení bez tajemství a kontaktů ve tvaru `cad_agent_submit_report` (issue-report.ts).
 *
 * * Kdy: každé ✗ (`bug`), ⚠ (`friction`), STOP, pád, překročení času nebo paměti (`blocker`), zrušení výpočtu (`friction`),
 *   zádrhel od agenta `nahlásit "…"` (`friction`) a podezření na obejití (`blocker`, kód `bypass.suspected`). Stavy
 *   verdiktu zakázky (K POTVRZENÍ, BLOKOVÁNO, zakázka už běží, list sestavy čeká na díly) jdou jen jako denní souhrn
 *   s počty `report.verdict-summary` (vlna 26, Q26-09).
 * * Obsah: verze, řádek příkazu tak, jak byl napsán (kolo 17c, rozhodnutí majitele: maskují se jen tajemství a přímé
 *   kontakty – `maskCommand` → `redactSecrets`), kód, šablona hlášky, krok (řádek), doba, cesta (`cli` / `browser` /
 *   `http` + upřesnění), typ prvku, počty těles a volných ploch. Nikdy soubory, geometrie ani celé protokoly.
 * * Bez opakování: otisk = kód + typ prvku + verze + normalizovaný příkaz; v jedné relaci / zakázce odejde jednou, dál se
 *   jen počítá.
 * * Selhání odeslání nikdy nezastaví práci: hlášení čeká ve frontě neodeslaných (CLI soubor v `--out`, prohlížeč
 *   localStorage) a odejde příště.
 *
 * Modul je izomorfní (žádné DOM ani Node API) – úložiště stavu a odeslání dodá hostitel (`AutoReportStore`, `AutoTransport`).
 */
import { PROTOCOL_WORDS } from "./w25msg4/report-words";
import { AGENT_COMMANDS } from "./agent";
import { stripLineComment } from "./agent-comment";
import { codeDef } from "./engine/codes";
import { filledTemplate } from "./w25g/report-template";
import type { DocSummary, Entry, RunReport } from "./engine/protocol-types";
import { tr } from "./i18n";
import { CAD_ISSUE_LIMITS, type CadIssueReport, type CadIssueRequest } from "./issue-report";
import { REPORT_DISABLED_CODE, reportDisabledIssue } from "./w25f/report-disabled-issue";
import { redactSentence } from "./w25hlas16/redact"; // kolo 17b (mask): jedno očištění volného textu pro všechny cesty
import { kernelIssue } from "./w28hlaseni/kernel-fails"; // HL28-03: chyby jádra, které okolní kód zahodil
import { redactSecrets } from "./w25mask17/redact-secrets"; // kolo 17b (mask): jen tajemství a kontakty (rozhodnutí majitele)
import { groupRepeatedWarnings } from "./w25obejit18/run-dedup";
import { devCopyBlock } from "./w25hlaseni19/dev-copy-state"; // kolo 19 (hlaseni, N19-01): vývojová kopie nikdy na výchozí příjem
import { chainRun } from "./w25hlaseni19/report-chain"; // kolo 19 (hlaseni, N19-24/N19-12): vazby hlášení běhu
import { SUMMARY_CODES, splitVerdicts, utcDay } from "./w26hlaseni/verdict-summary"; // vlna 26 (Q26-09): stavy verdiktu jako souhrn
import { briefDetail } from "./w25hlas16/a21-detail"; // kolo 16 (hlas, HL16-7): zadání k reprodukci A21
import { capQueue, DEAD_MAX, mergeState, overflowDelivered, overflowIssue, permanentFailure, rejectedIssue, safeRequest, type DeadItem } from "./w25hlas16/queue-state";
import { noteBug, quiet } from "./w28hlaseni/quiet"; // kolo 16 (hlas): fronta bez ztráty

export type AutoSource = "cli" | "browser" | "http";
/** upřesnění cesty: textová konzole, GUI (klik), window.mncad, `mncad serve`, CLI, `mncad mcp` (vlna 25 kit) */
export type AutoPath = "console" | "gui" | "api" | "serve" | "cli" | "mcp";

/** jedno hlášení ve frontě / v otiscích */
export type QueuedReport = { fp: string; request: CadIssueRequest; tries: number; /** kolo 16 (hlas): souhrn přetečení fronty – zahozené počty podle kódu */ dropped?: Record<string, number> };
export type SeenReport = { count: number; id?: string };

/** uložený stav relace (CLI: soubor v --out, prohlížeč: localStorage + paměť stránky) */
export type AutoReportState = {
  v: 1;
  /** otisk → počet výskytů a potvrzené ID z fronty */
  seen: Record<string, SeenReport>;
  /** neodeslaná hlášení (nejstarší první) */
  queue: QueuedReport[];
  /** selhané nativní operace relace (kód a typ prvku) – podklad podezření na obejití */
  failures: { code: string; feature: string }[];
  /** kódy selhání, ke kterým už odešlo podezření na obejití */
  bypassed: string[];
  /** vypnuto příkazem `nahlásit vyp` / `nastavení hlášení vyp` / přepínačem v Nastavení */
  disabled?: boolean;
  /** oznámení o odesílání už bylo ukázáno */
  noticeShown?: boolean;
  runs: number;
  /** kolo 16 (hlas, HL16-5): zahozeno při přetečení fronty a ještě nenahlášeno (kód → počet) */
  dropped?: Record<string, number>;
  /** kolo 16 (hlas, HL16-6): trvale odmítnutá hlášení odložená stranou (neblokují frontu) */
  dead?: DeadItem[];
};

export interface AutoReportStore {
  load(): AutoReportState | null;
  save(s: AutoReportState): void;
  /** kolo 16 (hlas, HL16-4): načíst → sloučit → zapsat pod zámkem (souběžné procesy); bez něj load + save */
  transact?(fn: (cur: AutoReportState | null) => AutoReportState): AutoReportState;
}
export type AutoTransport = (req: CadIssueRequest) => Promise<{ id: string }>;

export type AutoReporterInit = {
  source: AutoSource;
  version: string;
  store: AutoReportStore;
  /** null = neodesílat (test, vývojová verze, místní stránka) – hlášení zůstanou ve frontě */
  transport: AutoTransport | null;
  /** proč se neodesílá (zobrazí se v oznámení), když `transport` je null */
  offlineReason?: string;
  /** vypnuto volbou hostitele (`--no-report`, `MNCAD_REPORT=0`) – nic se nesestavuje ani neukládá */
  optOut?: boolean;
  uuid: () => string;
  /** nejvýš hlášení z jednoho běhu (zbytek se jen započítá) */
  perRun?: number;
  /** nejdelší fronta */
  maxQueue?: number;
  /** vlna 25 kolo 6 (guard): běží zakázka – `nahlásit vyp` hlášení nevypne, jen se nahlásí kit.report-disabled (w25f/job-report-lock.ts) */
  locked?: { job: string };
  /** řádky pro výpis při prvním běhu (zámek zakázky: ignorovaný --no-report …) */
  notices?: string[];
  /** vlna 26 (Q26-09): dnešní den `RRRR-MM-DD` (UTC) pro denní souhrn stavů verdiktu; výchozí podle hodin */
  today?: () => string;
  /** vlna 27: kniha denních souhrnů stroje (w27hlaseni31/day-ledger.ts) – souhrn odejde jednou denně i z různých výstupních složek */
  ledger?: DayLedger;
};
/** otisk denního souhrnu → potvrzené ID z fronty */
export type DayLedger = { get(fp: string): string | null; set(fp: string, id: string): void };

export type AutoRunInfo = {
  script: string;
  path: AutoPath;
  /** soubory otevřené před skriptem (CLI `--open`, HTTP `open`) – import před skriptem */
  preOpened?: string[];
};

export type AutoOutcome = {
  /** řádky pro konzoli / stderr (oznámení, výsledek odeslání, NEHLÁŠENO) – lokalizované */
  lines: string[];
  sent: number;
  queued: number;
  /** jen započítané opakování */
  repeated: number;
  /** ✗/⚠/STOP běhu bez potvrzeného ID z fronty */
  unreported: number;
};

// ── maskování ────────────────────────────────────────────────────────────────────────────────────────────────────────

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");

/** slova textových příkazů (cs / en / de) – jen ta projdou maskováním; ostatní slovo = `*` */
let VOCAB: Set<string> | null = null;
const EXTRA_WORDS = ["nahlasit", "issue", "melden", "report", "vyp", "zap", "stav", "off", "on", "aus", "an", "status", "prisne", "strict", "streng", "kromě", "except", "nastaveni", "settings", "hlaseni"];
export function commandVocabulary(): Set<string> {
  if (VOCAB) return VOCAB;
  const v = new Set<string>([...EXTRA_WORDS, ...PROTOCOL_WORDS].map(fold)); // kolo 13 (msg4): slova stavů protokolu (w25msg4/report-words.ts)
  for (const c of AGENT_COMMANDS) for (const s of [c.cmd, c.en, c.de]) for (const w of s.match(/\p{L}{2,}/gu) ?? []) v.add(fold(w));
  VOCAB = v;
  return v;
}

const BODY_EXT = new Set(["step", "stp", "brep", "brp", "stl", "iges", "igs", "obj", "3mf", "x_t", "sat"]);
const SHEET_EXT = new Set(["dxf", "dwg", "pdf", "svg"]);
/**
 * Řádek příkazu do automatického hlášení (✗ / ⚠ / STOP, šablona hlášky). Kolo 17c – ROZHODNUTÍ MAJITELE 19. 12. 2026:
 * řádek jde CELÝ, jak ho uživatel nebo agent napsal (technický text, poznámky v uvozovkách, názvy souborů zakázky, čísla);
 * maskují se jen tajemství a přímé kontakty (jedno jádro `redactSecrets`, w25mask17/redact-secrets.ts: tokeny, hesla,
 * tajné části odkazu, e-maily, telefony, domovská složka uživatele). Řídicí znaky → mezera, jeden řádek.
 * `_vocab` zůstal kvůli volajícím (dřív slovník slov, která prošla maskováním).
 */
export function maskCommand(line: string, _vocab?: Set<string>): string {
  return redactSecrets(line.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, " ")).replace(/\s+/g, " ").trim();
}

/**
 * Volný text zádrhele od agenta (`nahlásit "…"`). Kolo 17b – rozhodnutí majitele: text zůstane, jak ho agent napsal;
 * maskují se jen tajemství a přímé kontakty (jedno jádro `redactSecrets`, w25mask17/redact-secrets.ts).
 */
export function maskProse(text: string): string {
  return redactSecrets(text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, " ")).replace(/\s+/g, " ").trim();
}

// ── otisk ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** FNV-1a 32 bitů (stejný v prohlížeči i v Node, bez kryptografie – jen klíč deduplikace) */
function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** normalizovaný příkaz otisku: maskovaný, čísla → #, malá písmena, bez mezer navíc */
export const normalizeCommand = (masked: string) => masked.toLowerCase().replace(/[-+]?\d+(?:[.,]\d+)?/g, "#").replace(/\s+/g, " ").trim();

/** otisk hlášení: kód + typ prvku + verze + normalizovaný příkaz */
export function fingerprint(code: string, feature: string, version: string, maskedCommand: string): string {
  return fnv([code, feature, version, normalizeCommand(maskedCommand)].join("\u0001"));
}

// ── sestavení hlášení z běhu ─────────────────────────────────────────────────────────────────────────────────────────

const OPEN_WORDS = new Set(["otevrit", "otevri", "open", "offnen", "oeffnen", "import", "importovat", "importieren", "nacist", "load", "laden", "vlozit", "insert", "einfugen"]);
const SKIP_IMPORT_HEADS = new Set(["predloha", "reference", "vorlage", "porovnat", "compare", "vergleichen", "kontrola", "check", "prufen", "nastaveni", "settings", "einstellungen", "podklad", "underlay"]);
/** kódy, které nejsou selháním nativní operace (zápis skriptu, chybějící soubor, hlášení samo) */
const NOT_NATIVE = /^(?:parse\.|report\.|file\.missing|usage\.|run\.interrupted)/;
const INTERRUPT_KIND: Record<string, CadIssueReport["kind"]> = {
  "run.crash": "blocker",
  // vlna 25 kolo 4 (hook2): soubory CADu / výkresu ve výstupní složce bez záznamu MNCADu (předat) = blokace, ne zádrhel
  "bypass.suspected": "blocker",
  "run.timeout": "blocker",
  "run.memory": "blocker",
  "run.cancelled": "friction",
  "run.cancelled-partial": "friction",
  "run.interrupted": "friction",
};

/** import hotového tělesa nebo převzatého listu na řádku skriptu; null = žádný */
export function importOnLine(line: string): { kind: "body" | "sheet"; ext: string } | null {
  const t = stripLineComment(line).trim();
  if (!t) return null;
  const words = t.split(/\s+/);
  let head = fold(words[0] ?? "");
  let i = 1;
  if (head === "2d" || head === "draft" || head === "zeichnen" || head === "vykres" || head === "drawing" || head === "zeichnung") {
    head = fold(words[1] ?? "");
    i = 2;
  }
  if (SKIP_IMPORT_HEADS.has(head) || !OPEN_WORDS.has(head)) return null;
  const rest = words.slice(i).join(" ");
  const ext = /\.([A-Za-z0-9_]{1,5})["“”']?\s*$/.exec(rest)?.[1]?.toLowerCase() ?? /\.([A-Za-z0-9_]{1,5})["“”']/.exec(rest)?.[1]?.toLowerCase();
  if (!ext) return null;
  if (BODY_EXT.has(ext)) return { kind: "body", ext };
  if (SHEET_EXT.has(ext)) return { kind: "sheet", ext };
  return null;
}

/** typ prvku řádku: první slovo příkazu ze slovníku (2d / výkres + druhé slovo), jinak `?` */
export function featureOf(line: string, vocab: Set<string> = commandVocabulary()): string {
  const words = stripLineComment(line).trim().split(/\s+/).map(fold);
  const first = words[0] ?? "";
  if (!first) return "?";
  if (/^[[{]/.test(first)) return "json";
  const pick = (w: string) => (vocab.has(w) ? w : "?");
  if (["2d", "draft", "zeichnen", "vykres", "drawing", "zeichnung", "sestava", "assembly", "skica", "sketch", "skizze", "pohyb", "motion"].includes(first) && words[1]) return `${first}:${pick(words[1].replace(/[^\p{L}]/gu, ""))}`;
  return pick(first.replace(/[^\p{L}\d]/gu, ""));
}

const SYM: Record<string, string> = { error: "✗", warn: "⚠" };
const trunc = (s: string, n: number) => (Array.from(s).length > n ? `${Array.from(s).slice(0, n - 1).join("")}…` : s);

function mainDoc(run: RunReport): DocSummary | undefined {
  return run.docs.find((d) => d.main) ?? run.docs[run.docs.length - 1];
}

/** stav modelu do hlášení: počty těles a volných ploch, platnost, výsledky prvků – bez názvů */
function modelState(run: RunReport): string {
  const d = mainDoc(run);
  if (!d) return "doc=-";
  const f = d.features;
  return [
    `doc=${d.kind}`,
    d.solids !== undefined ? `solids=${d.solids}` : "",
    d.faces !== undefined ? `faces=${d.faces}` : "",
    d.free !== undefined ? `freeFaces=${d.free}` : "",
    d.valid !== undefined ? `valid=${d.valid === null ? "unchecked" : d.valid ? 1 : 0}` : "",
    f ? `features=${f.ok}/${f.warn}/${f.error}` : "",
    d.components !== undefined ? `components=${d.components}` : "",
    d.sheets !== undefined ? `sheets=${d.sheets}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

const OUTSIDE_CAUSE: ReadonlySet<string> = new Set(["share.fallback-link", "share.store-unavailable"]);

export type Candidate = { fp: string; report: CadIssueReport; trigger: "error" | "warn" | "stop" | "interrupt" | "friction" | "bypass" };

/** hlášení z jednoho běhu (bez deduplikace); `vocab` jen pro testy */
export function candidatesFromRun(run: RunReport, info: AutoRunInfo & { source: AutoSource; version: string }): Candidate[] {
  const vocab = commandVocabulary();
  const lines = info.script.split(/\r?\n/);
  const out: Candidate[] = [];
  const base = (e: Entry) => {
    // vlna 27: příčina mimo model (nedostupné úložiště odkazů) je jedna, ať ji potká „sdílet“, --share nebo jiné znění řádku
    if (e.code && OUTSIDE_CAUSE.has(e.code)) return { op: "sdílet", feature: "sdilet" };
    const raw = e.line ? (lines[e.line - 1] ?? "") : "";
    const op = raw.trim() ? maskCommand(raw, vocab) : `(${info.path})`;
    const feature = raw.trim() ? featureOf(raw, vocab) : "-";
    return { op, feature };
  };
  const stopCode = run.stopped?.code;
  for (const e of run.entries) {
    if (e.code === "report.friction") {
      // kolo 17b (mask): stejné jádro jako věta R24/A21/gate – text beze změny, jen tajemství a kontakty (rozhodnutí majitele)
      const text = redactSentence(String((e.data as { text?: unknown } | undefined)?.text ?? e.text), run.docs.map((d) => d.name), CAD_ISSUE_LIMITS.expected);
      const report: CadIssueReport = {
        kind: "friction",
        source: info.source,
        version: info.version,
        operation: trunc(`nahlásit · path=${info.path}`, CAD_ISSUE_LIMITS.operation),
        expected: trunc(text || "-", CAD_ISSUE_LIMITS.expected),
        actual: trunc(`agent friction · ${modelState(run)} · run errors=${run.counts.errors} warnings=${run.counts.warnings} ops=${run.counts.ops}`, CAD_ISSUE_LIMITS.actual),
        code: "report.friction",
        ...(e.line ? { step: e.line } : {}),
      };
      out.push({ fp: fingerprint("report.friction", "-", info.version, normalizeCommand(text)), report, trigger: "friction" });
      continue;
    }
    if (e.level !== "error" && e.level !== "warn") continue;
    const code = e.code ?? (e.level === "error" ? "msg.error" : "msg.warn");
    if (/^report\./.test(code)) continue;
    const { op, feature } = base(e);
    const interrupt = INTERRUPT_KIND[code];
    const stopped = stopCode === code && (run.stopped?.line ?? null) === e.line;
    const kind: CadIssueReport["kind"] = interrupt ?? (stopped ? "blocker" : e.level === "error" ? "bug" : "friction");
    const key = codeDef(code)?.key;
    // vlna 25 kolo 7 (qr): zástupce {0} vyplněný maskovaným argumentem (w25g/report-template.ts)
    const template = key ? filledTemplate(key, code, e.text, (a) => maskCommand(a, vocab)) : "-";
    // kolo 16 (hlas, HL16-7): A21 – očištěné zadání (jména dokumentů běhu → <name>), aby šel spor v pátek zopakovat
    const brief = code.startsWith("handover.") ? briefDetail(e.data, run.docs.map((d) => d.name)) : "";
    const report: CadIssueReport = {
      kind,
      source: info.source,
      version: info.version,
      operation: trunc(`${op} · path=${info.path}`, CAD_ISSUE_LIMITS.operation),
      expected: "auto-report: command completes without ✗/⚠/STOP",
      actual: trunc(`${SYM[e.level]} ${code}${stopped ? " STOP" : ""} · ${template} · feature=${feature} · ${modelState(run)}${e.count && e.count > 1 ? ` · count=${e.count}` : ""}${brief ? ` · ${brief}` : ""}`, CAD_ISSUE_LIMITS.actual),
      code: trunc(code, CAD_ISSUE_LIMITS.code),
      ...(e.line ? { step: Math.min(e.line, CAD_ISSUE_LIMITS.step) } : {}),
      duration_ms: Math.max(0, Math.min(Math.round(run.ms), CAD_ISSUE_LIMITS.duration_ms)),
    };
    out.push({ fp: fingerprint(code, feature, info.version, op), report, trigger: interrupt ? "interrupt" : stopped ? "stop" : e.level === "error" ? "error" : "warn" });
  }
  for (const f of run.kernelFails ?? []) {
    const { key, report } = kernelIssue(f, info);
    out.push({ fp: fingerprint(report.code ?? "kernel.swallowed", f.op, info.version, key), report, trigger: "friction" });
  }
  // kolo 18 (obejit, AG1-17): opakované ⚠ téhož kódu v jednom běhu = jedno hlášení s počtem a všemi odlišnými popisy
  return groupRepeatedWarnings(out, (code, steps) => fingerprint(code, "run-group", info.version, `${code} ${steps}`));
}

/** selhání nativní operace v běhu (podklad podezření na obejití): ✗ a STOP mimo zápis skriptu a hlášení */
function nativeFailures(run: RunReport, script: string): { code: string; feature: string; line: number }[] {
  const lines = script.split(/\r?\n/);
  const out: { code: string; feature: string; line: number }[] = [];
  for (const e of run.entries) {
    const code = e.code ?? "";
    const stop = run.stopped && run.stopped.code === code && run.stopped.line === e.line;
    if ((e.level !== "error" && !stop) || !code || NOT_NATIVE.test(code)) continue;
    // ✗ na řádku importu samotného (soubor nejde načíst) není selhání nativní operace
    const raw = e.line ? (lines[e.line - 1] ?? "") : "";
    if (raw && importOnLine(raw)) continue;
    out.push({ code, feature: raw ? featureOf(raw) : "-", line: e.line ?? 0 });
  }
  return out;
}

// ── zpravodaj relace ─────────────────────────────────────────────────────────────────────────────────────────────────

const emptyState = (): AutoReportState => ({ v: 1, seen: {}, queue: [], failures: [], bypassed: [], runs: 0 });

function sane(s: AutoReportState | null): AutoReportState {
  if (!s || s.v !== 1 || typeof s.seen !== "object" || !Array.isArray(s.queue)) return emptyState();
  return { ...emptyState(), ...s, failures: Array.isArray(s.failures) ? s.failures : [], bypassed: Array.isArray(s.bypassed) ? s.bypassed : [] };
}

export class AutoReporter {
  private state: AutoReportState;
  /** vlna 25 kolo 7 (guard2): zámek zakázky nastavený za běhu (GUI v prohlížeči otevře / zavře zakázku) */
  private lock: { job: string } | null;
  /** kolo 16 (hlas, HL16-4): stav při posledním načtení / zápisu – základ trojcestného sloučení */
  private base: AutoReportState | null;
  constructor(private readonly o: AutoReporterInit) {
    const loaded = o.store.load();
    this.state = sane(loaded);
    this.base = loaded ? sane(JSON.parse(JSON.stringify(loaded)) as AutoReportState) : null;
    this.lock = o.locked ?? null;
    if (this.lock && this.state.disabled) this.state.disabled = false; // zakázka: vypnutí z dřívějška neplatí
  }

  /** běžící zakázka (null = žádná) */
  get locked(): { job: string } | null {
    return this.lock;
  }
  /**
   * Vlna 25 kolo 7 (guard2): zakázka otevřená v GUI zamkne hlášení stejně jako značka zakázky v CLI / MCP – vypnutí
   * z dřívějška neplatí a další vypnutí se jen nahlásí jako kit.report-disabled (w25g2/browser-report-lock.test.ts).
   */
  setLocked(lock: { job: string } | null): void {
    this.lock = lock;
    if (lock && this.state.disabled) {
      this.state.disabled = false;
      this.save();
    }
  }

  /** vlna 25 kolo 6: zařadí hotové hlášení (bez opakování podle otisku) a uloží frontu; true = nové */
  note(fp: string, report: CadIssueReport): boolean {
    const seen = this.state.seen[fp];
    if (seen) {
      seen.count++;
      this.save();
      return false;
    }
    this.state.seen[fp] = { count: 1 };
    const q = this.enqueue({ fp, trigger: "friction", report } as Candidate);
    this.save();
    return !!q;
  }

  /** hlášení převzatá ze souboru projektu (w28hlaseni/unsent.ts), která odtud ještě neodešla */
  undelivered(list: readonly CadIssueRequest[]): CadIssueRequest[] {
    return list.filter((r) => !this.state.seen[`file:${r.p_request_id}`]?.id);
  }
  /** zařadí převzatá hlášení a hned je odešle; vrací, kolik jich zůstalo ve frontě */
  async adopt(list: readonly CadIssueRequest[]): Promise<number> {
    const fresh = this.undelivered(list).filter((r) => !this.state.queue.some((q) => q.request.p_request_id === r.p_request_id));
    for (const request of fresh) this.state.queue.push({ fp: `file:${request.p_request_id}`, request, tries: 0 });
    capQueue(this.state, this.o.maxQueue ?? 50, (d) => this.overflowItem(d));
    this.save();
    await this.flush(list.length + 10);
    return list.filter((r) => this.state.queue.some((q) => q.request.p_request_id === r.p_request_id)).length;
  }

  get enabled(): boolean {
    return !this.o.optOut && !this.state.disabled;
  }
  get pending(): number {
    return this.state.queue.length;
  }
  snapshot(): AutoReportState {
    return JSON.parse(JSON.stringify(this.state)) as AutoReportState;
  }
  /** přepínač Nastavení / `nahlásit vyp|zap`; během zakázky vypnutí neplatí a zařadí se jako kit.report-disabled (vrací false) */
  setEnabled(on: boolean): boolean {
    if (!on && this.lock) {
      this.note(fingerprint(REPORT_DISABLED_CODE, "gui-toggle", this.o.version, this.lock.job), reportDisabledIssue("gui-toggle", this.lock.job, this.o.version, this.o.source));
      void this.flush();
      return false;
    }
    this.state.disabled = !on;
    this.save();
    return true;
  }

  private save(): boolean {
    try {
      // kolo 16 (hlas, HL16-4): sloučit se stavem na disku (jiný proces mezitím zapsal) – nic cizího se nepřepíše
      const merge = (cur: AutoReportState | null): AutoReportState => {
        const m = mergeState(this.base, this.state, cur ? sane(cur) : null);
        capQueue(m, this.o.maxQueue ?? 50, (d) => this.overflowItem(d));
        return m;
      };
      let merged: AutoReportState;
      if (this.o.store.transact) merged = this.o.store.transact(merge);
      else {
        merged = merge(this.o.store.load());
        this.o.store.save(merged);
      }
      // stav na místě (odkazy `st = this.state` v observeInner zůstanou platné)
      for (const k of Object.keys(this.state) as (keyof AutoReportState)[]) if (!(k in merged)) delete this.state[k];
      Object.assign(this.state, merged);
      this.base = JSON.parse(JSON.stringify(merged)) as AutoReportState;
      return true;
    } catch (bug0) {
      noteBug(bug0, "auto-report.save");
      /* úložiště nedostupné – práce pokračuje, stav zůstane v paměti */
      return false;
    }
  }

  /**
   * Kolo 16 (hlas, HL16-4): zápis stavu upraveného mimo zpravodaje (`snapshot()` → úprava → `commit`) se sloučením pod
   * zámkem – náhrada `fileStore(dir).save(st)`, které přepsalo souběžně zařazená hlášení. Vrací false, když zápis selhal.
   */
  commit(next: AutoReportState): boolean {
    for (const k of Object.keys(this.state) as (keyof AutoReportState)[]) if (!(k in next)) delete this.state[k];
    Object.assign(this.state, JSON.parse(JSON.stringify(next)) as AutoReportState);
    capQueue(this.state, this.o.maxQueue ?? 50, (d) => this.overflowItem(d));
    return this.save();
  }

  /** kolo 16 (hlas): zařadí hotové hlášení do stavu `st` (očištěné – nikdy nevyhodí výjimku); null = nejde opravit */
  queueInto(st: AutoReportState, fp: string, report: CadIssueReport, id?: string): QueuedReport | null {
    const request = safeRequest(id ?? this.o.uuid(), report);
    if (!request) return null;
    const q: QueuedReport = { fp, request, tries: 0 };
    st.queue.push(q);
    return q;
  }

  private overflowItem(dropped: Record<string, number>): QueuedReport | null {
    const request = safeRequest(this.o.uuid(), overflowIssue(dropped, this.o.version, this.o.source, this.o.maxQueue ?? 50));
    return request ? { fp: `overflow:${Object.keys(dropped).sort().join(",")}`, request, tries: 0, dropped } : null;
  }

  /** stav do konzole: zapnuto / vypnuto, fronta, otisky */
  statusLine(): string {
    const why = this.o.optOut ? tr("vypnuto volbou hostitele (--no-report / MNCAD_REPORT=0)") : this.state.disabled ? tr("vypnuto (nahlásit zap)") : this.o.transport ? tr("zapnuto") : tr("zapnuto, neodesílá se: {0}", this.o.offlineReason ?? "-");
    const sent = Object.values(this.state.seen).filter((x) => x.id).length;
    const base = tr("automatické hlášení: {0} · odesláno {1} · ve frontě {2} · otisků {3}", why, sent, this.state.queue.length, Object.keys(this.state.seen).length);
    return base + this.lossNote();
  }

  /** kolo 16 (hlas): zahozené (přetečení) a odložené (trvale odmítnuté) – nikdy tiše */
  lossNote(): string {
    const dropped = Object.values(this.state.dropped ?? {}).reduce((a, b) => a + b, 0);
    const dead = this.state.dead?.length ?? 0;
    return (dropped ? tr(" · zahozeno při přetečení {0} (počet se nahlásí: report.queue-overflow)", dropped) : "") + (dead ? tr(" · odloženo (příjem trvale odmítl) {0}", dead) : "");
  }

  private flushing: Promise<number> | null = null;
  /** pokus odeslat frontu (nejvýš `limit` položek); vrací počet potvrzených. Souběžná volání se řadí za sebe (vlna 25 kolo 3:
   *  dvě hlášení GUI krátce po sobě poslala tutéž položku fronty dvakrát). */
  async flush(limit = 10): Promise<number> {
    while (this.flushing) await this.flushing.catch((bug0) => quiet(bug0, "auto-report.flush", 0));
    this.flushing = this.flushInner(limit);
    try {
      return await this.flushing;
    } finally {
      this.flushing = null;
    }
  }

  private async flushInner(limit: number): Promise<number> {
    const t = this.o.transport;
    if (!t || !this.enabled) return 0;
    let ok = 0;
    let budget = limit;
    // kolo 16 (hlas, HL16-6): trvale odmítnuté hlášení se odloží stranou a fronta pokračuje; výpadek sítě = konec pokusu
    for (let pass = 0; pass < 2 && budget > 0; pass++) {
      let rejected = false;
      let down = false;
      // položky se porovnávají podle p_request_id: souběžný zápis (save → sloučení) nahrazuje objekty fronty kopiemi
      const rid = (x: QueuedReport) => x.request.p_request_id;
      const live = (q: QueuedReport) => this.state.queue.find((x) => rid(x) === rid(q));
      for (const q0 of this.state.queue.slice(0, budget)) {
        const q = live(q0);
        if (!q) continue; // mezitím odesláno jinde
        budget--;
        try {
          const r = await t(q.request);
          if (q.dropped) overflowDelivered(this.state, q);
          else (this.state.seen[q.fp] ??= { count: 1 }).id = r.id;
          if (SUMMARY_CODES.has(q.request.p_report.code ?? "")) this.o.ledger?.set(q.fp, r.id);
          this.state.queue = this.state.queue.filter((x) => rid(x) !== rid(q));
          ok++;
        } catch (e) {
          const cur = live(q) ?? q;
          cur.tries++;
          const why = permanentFailure(e);
          if (!why) {
            down = true;
            break; // síť nejde – další pokus příště
          }
          const dead: DeadItem = { fp: q.fp, request: q.request, why };
          this.state.queue = this.state.queue.filter((x) => rid(x) !== rid(q));
          this.state.dead = [...(this.state.dead ?? []), dead].slice(-DEAD_MAX);
          if (!q.fp.startsWith("rejected:")) rejected = !!this.queueInto(this.state, `rejected:${q.fp}`, rejectedIssue(dead, this.o.version, this.o.source)) || rejected;
        }
      }
      if (down || !rejected) break;
    }
    this.save();
    return ok;
  }

  private enqueue(c: Candidate): QueuedReport | null {
    // kolo 16 (hlas, HL16-2/5/6): očištěné hlášení (nikdy výjimka), přetečení se nezahazuje tiše (capQueue při zápisu)
    const q = this.queueInto(this.state, c.fp, c.report);
    if (q) capQueue(this.state, this.o.maxQueue ?? 50, (d) => this.overflowItem(d));
    return q && this.state.queue.includes(q) ? q : null;
  }

  /**
   * Po běhu: řízení (`nahlásit vyp|zap`), sestavení hlášení, deduplikace, podezření na obejití, odeslání a fronta.
   * Nikdy nevyhodí výjimku – chyba odeslání skončí ve frontě.
   */
  async observe(run: RunReport, info: AutoRunInfo): Promise<AutoOutcome> {
    const res: AutoOutcome = { lines: [], sent: 0, queued: 0, repeated: 0, unreported: 0 };
    if (this.o.notices?.length) res.lines.push(...this.o.notices.splice(0));
    if (this.o.optOut) return res;
    try {
      return await this.observeInner(run, info, res);
    } catch (e) {
      res.lines.push(tr("ℹ automatické hlášení selhalo: {0}", e instanceof Error ? e.message : String(e)));
      return res;
    }
  }

  private async observeInner(run: RunReport, info: AutoRunInfo, res: AutoOutcome): Promise<AutoOutcome> {
    const st = this.state;
    st.runs++;
    let statusAsked = false;
    for (const e of run.entries) {
      if (e.code === "report.off" && this.lock) {
        // vlna 25 kolo 6: během zakázky hlášení vypnout nejde – pokus se nahlásí
        this.note(fingerprint(REPORT_DISABLED_CODE, "nahlasit-vyp", this.o.version, this.lock.job), reportDisabledIssue("nahlasit-vyp", this.lock.job, this.o.version, this.o.source));
        res.lines.push(tr("⚠ kit.report-disabled: automatické hlášení během zakázky vypnout nejde – „nahlásit vyp“ se neuplatnil a pokus je ve frontě hlášení"));
      } else if (e.code === "report.off") st.disabled = true;
      else if (e.code === "report.on") st.disabled = false;
      else if (e.code === "report.status") statusAsked = true;
    }
    const meta = { ...info, source: this.o.source, version: this.o.version };
    // ✗ bez řádku na konci běhu (stav otevřeného dokumentu) jen opakuje selhání, které relace už zná nebo které tento běh
    // hlásí u řádku – nové hlášení by bylo šumem (otisk „(api)“ / „(cli)“ místo příkazu)
    const known = new Set([...this.state.failures.map((f) => f.code), ...nativeFailures(run, info.script).filter((f) => f.line > 0).map((f) => f.code)]);
    // vlna 26 (Q26-09): stavy verdiktu (K POTVRZENÍ, BLOKOVÁNO, zakázka běží, list sestavy čeká na díly) nejsou závady –
    // místo hlášení za každou zakázku jeden souhrn s počty za relaci a den (w26hlaseni/verdict-summary.ts)
    const verdicts = splitVerdicts(candidatesFromRun(run, meta), { version: this.o.version, source: this.o.source, path: info.path, day: (this.o.today ?? utcDay)(), ms: run.ms, fingerprint });
    const all0 = verdicts.rest.filter((c) => !(c.report.step === undefined && c.trigger === "error" && c.report.code && known.has(c.report.code)));
    // kolo 19 (hlaseni, N19-24 + N19-12): příčina × následek, seskupení klíče, náhradní cesta, fáze/rozsah/změna; ⚠ předpokladů na zakázku
    const all: Candidate[] = chainRun(all0, { run, script: info.script, version: this.o.version, source: this.o.source, job: this.lock?.job ?? null, earlierFailures: [...this.state.failures] }, { featureOf: (l) => featureOf(l), maskCommand: (l) => maskCommand(l), fingerprint });
    for (const s of [verdicts.summary, verdicts.results]) {
      if (!s) continue;
      all.push(s);
      const id = st.seen[s.fp] ? null : this.o.ledger?.get(s.fp); // odesláno dnes z jiné složky téhož stroje
      if (id) st.seen[s.fp] = { count: 0, id };
    }
    // podezření na obejití: selhání dřív v relaci / dřív v běhu, potom import hotového tělesa nebo převzatého listu
    const lines = info.script.split(/\r?\n/);
    const fails = nativeFailures(run, info.script);
    const imports: { line: number; kind: "body" | "sheet"; ext: string }[] = [];
    for (const f of info.preOpened ?? []) {
      const ext = /\.([A-Za-z0-9_]{1,5})$/.exec(f)?.[1]?.toLowerCase();
      if (ext && (BODY_EXT.has(ext) || SHEET_EXT.has(ext))) imports.push({ line: 0, kind: BODY_EXT.has(ext) ? "body" : "sheet", ext });
    }
    lines.forEach((l, i) => {
      const imp = importOnLine(l);
      if (imp) imports.push({ line: i + 1, ...imp });
    });
    const earlier = [...st.failures];
    for (const imp of imports) {
      const before = [...earlier, ...fails.filter((f) => f.line > 0 && f.line < imp.line).map(({ code, feature }) => ({ code, feature }))];
      const failed = before[before.length - 1];
      if (!failed || st.bypassed.includes(failed.code)) continue;
      st.bypassed.push(failed.code);
      const what = imp.kind === "body" ? "import of a finished solid" : "import of a taken-over sheet";
      all.push({
        fp: fingerprint("bypass.suspected", failed.feature, this.o.version, failed.code),
        trigger: "bypass",
        report: {
          kind: "blocker",
          source: this.o.source,
          version: this.o.version,
          operation: trunc(`${imp.line ? maskCommand(lines[imp.line - 1] ?? "") : `--open <file.${imp.ext}>`} · path=${info.path}`, CAD_ISSUE_LIMITS.operation),
          expected: "after a failed native operation the job stays in MNCAD: last valid revision, BLOCKED, report",
          actual: trunc(`bypass.suspected · failed=${failed.code} feature=${failed.feature} · then ${what} (.${imp.ext}) · ${modelState(run)}`, CAD_ISSUE_LIMITS.actual),
          code: "bypass.suspected",
          ...(imp.line ? { step: imp.line } : {}),
          duration_ms: Math.max(0, Math.min(Math.round(run.ms), CAD_ISSUE_LIMITS.duration_ms)),
        },
      });
    }
    for (const f of fails) if (!st.failures.some((x) => x.code === f.code && x.feature === f.feature)) st.failures.push({ code: f.code, feature: f.feature });
    if (st.failures.length > 50) st.failures.splice(0, st.failures.length - 50);

    if (st.disabled) {
      this.save();
      if (statusAsked) res.lines.push(this.statusLine());
      res.unreported = all.filter((c) => c.trigger !== "friction").length;
      if (run.strict && res.unreported) res.lines.push(tr("NEHLÁŠENO: {0} – automatické hlášení je vypnuté (nahlásit zap), nahlaste ručně: mncad report", res.unreported));
      return res;
    }
    // deduplikace a fronta
    const perRun = this.o.perRun ?? 8;
    const droppedBefore = Object.values(st.dropped ?? {}).reduce((a, b) => a + b, 0);
    let fresh = 0;
    for (const c of all) {
      const seen = st.seen[c.fp];
      if (seen) {
        seen.count++;
        res.repeated++;
        continue;
      }
      st.seen[c.fp] = { count: 1 };
      // kolo 16 (hlas, HL16-3): každé nové hlášení se zařadí; `perRun` omezuje jen okamžité odeslání (zbytek odejde příště
      // nebo `mncad report --flush`), dřív se 9. a další jen započítalo a nikdy neodešlo
      fresh++;
      if (this.enqueue(c)) res.queued++;
    }
    this.save();
    const before = this.state.queue.length;
    const sent = await this.flush(perRun + 2);
    res.sent = sent;
    res.queued = Math.max(0, Math.min(res.queued, before - sent));
    if (sent > 0 && !st.noticeShown) {
      st.noticeShown = true;
      this.save();
      // vlna 25 kolo 8 (jobfix, ver7 P3): během zakázky vypnutí neplatí – patička neradí nefunkční vypínač
      res.lines.push(
        this.lock
          ? tr("ℹ MNCAD odeslal hlášení chyby (verze, kód, řádek příkazu, počty těles) bez tajemství a kontaktů – žádné soubory ani geometrie. Během zakázky {0} hlášení vypnout nejde (pravidlo 3: hlas každou chybu); vypnout jde jen mimo zakázku, nastavením před mncad start.", this.lock.job)
          : tr("ℹ MNCAD odeslal hlášení chyby (verze, kód, řádek příkazu, počty těles) bez tajemství a kontaktů – žádné soubory ani geometrie. Vypnout (jen mimo zakázku): nahlásit vyp · nastavení hlášení vyp · CLI --no-report nebo MNCAD_REPORT=0."),
      );
    }
    if (sent) res.lines.push(tr("ℹ odesláno hlášení: {0}", sent));
    if (this.state.queue.length) res.lines.push(tr("ℹ ve frontě neodeslaných hlášení: {0}{1}", this.state.queue.length, this.o.transport ? "" : ` (${this.o.offlineReason ?? "offline"})`));
    const droppedNow = Object.values(this.state.dropped ?? {}).reduce((a, b) => a + b, 0) - droppedBefore;
    if (droppedNow > 0) res.lines.push(tr("⚠ fronta hlášení je plná ({0}): {1} starších nebo shodných hlášení sloučeno / zahozeno – jejich počet odejde jako report.queue-overflow", this.o.maxQueue ?? 50, droppedNow));
    if (fresh > perRun + 2 && this.state.queue.length) res.lines.push(tr("ℹ {0} nových hlášení z běhu: odesláno nejvýš {1} hned, zbytek čeká ve frontě (odejde dalším během nebo mncad report --flush)", fresh, perRun + 2));
    if (statusAsked) res.lines.push(this.statusLine());
    // NEHLÁŠENO: ✗/⚠/STOP/pád běhu, ke kterým není potvrzené ID z fronty
    const problems = all.filter((c) => c.trigger !== "friction");
    res.unreported = problems.filter((c) => !st.seen[c.fp]?.id).length;
    if (run.strict && problems.length) res.lines.push(res.unreported ? tr("NEHLÁŠENO: {0} – chyby bez potvrzeného ID z fronty hlášení (odešle se příště, nebo mncad report)", res.unreported) : tr("NEHLÁŠENO: 0 – všechny chyby běhu mají potvrzené hlášení"));
    return res;
  }
}

// ── cíl odeslání ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** místní náhrada příjmu (e2e, testy): jen smyčka 127.0.0.1 / localhost / [::1] */
export function isLoopbackUrl(u: string): boolean {
  try {
    const x = new URL(u);
    return (x.protocol === "http:" || x.protocol === "https:") && ["127.0.0.1", "localhost", "[::1]", "::1"].includes(x.hostname);
  } catch (bug0) {
    noteBug(bug0, "auto-report.isLoopbackUrl");
    return false;
  }
}

/**
 * Cíl odeslání v Node (CLI, `mncad serve`): `{ off }` = hlášení vypnuto (--no-report, MNCAD_REPORT=0), `{ url: null }` =
 * sestavuje se a ukládá do fronty, ale neodesílá (test, CI, vývojová verze), jinak adresa příjmu. Skutečná adresa jen
 * v distribuci mimo testy; MNCAD_REPORT_URL přijme pouze místní náhradu.
 */
export function nodeReportTarget(env: Record<string, string | undefined>, o: { noReport?: boolean; version: string; defaultUrl: string }): { off: true; url?: undefined; reason?: undefined } | { off?: false; url: string | null; reason?: string } {
  const flag = (env.MNCAD_REPORT ?? "").trim().toLowerCase();
  if (o.noReport || ["0", "off", "false", "no", "vyp", "ne"].includes(flag)) return { off: true };
  const own = env.MNCAD_REPORT_URL?.trim();
  if (own) return isLoopbackUrl(own) ? { url: own } : { url: null, reason: "MNCAD_REPORT_URL: only a local loopback address is accepted" };
  // test, CI, e2e: bez místní náhrady je hlášení vypnuté úplně (žádný soubor fronty v --out, žádný řádek navíc)
  if (env.NODE_ENV === "test" || env.VITEST || env.CI || env.MNCAD_E2E) return { off: true };
  if (/-dev$/.test(o.version)) return { url: null, reason: "development build" };
  // běh ze zdrojového stromu (`npm run mncad`, scripts/cad-cli-build.mjs): jen fronta, odeslat vědomě MNCAD_REPORT=1
  if (env.MNCAD_REPORT_CHECKOUT === "1" && !["1", "on", "true", "yes", "zap", "ano"].includes(flag)) return { url: null, reason: "source checkout (MNCAD_REPORT=1 sends)" };
  if (devCopyBlock()) return { url: null, reason: tr("vývojová kopie: skutečný příjem vypnut, nastav MNCAD_REPORT_URL") }; // kolo 19 (N19-01): checkout repozitáře / vitest
  return { url: o.defaultUrl };
}

/** cíl odeslání v prohlížeči: skutečný příjem jen na mnastrojarna.cz, i když stránku ovládá asistent (GPT v prohlížeči – HL28-04);
 *  zkoušky mají vždy náhradu a ven nejdou; jinak místní náhrada nebo fronta */
export function browserReportTarget(loc: { hostname: string }, override: string | null, defaultUrl: string): { url: string | null; reason?: string } {
  if (override) return isLoopbackUrl(override) ? { url: override } : { url: null, reason: "override is not a loopback address" };
  if (!/(^|\.)mnastrojarna\.cz$/i.test(loc.hostname)) return { url: null, reason: "local page" };
  return { url: defaultUrl };
}

/** paměťové úložiště (mncad serve, testy) */
export function memoryStore(): AutoReportStore & { data: AutoReportState | null } {
  const s = {
    data: null as AutoReportState | null,
    load: () => (s.data ? (JSON.parse(JSON.stringify(s.data)) as AutoReportState) : null),
    save: (x: AutoReportState) => {
      s.data = JSON.parse(JSON.stringify(x)) as AutoReportState;
    },
  };
  return s;
}
