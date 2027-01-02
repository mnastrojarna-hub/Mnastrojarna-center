/**
 * Argumenty příkazové řádky `mcad` (CAD-HEADLESS-NAVRH.md kap. 3.1 a 3.2).
 *
 * ```
 * mcad run <skript.txt|-> [--out DIR] [--strict[=kromě kód,kód]] [--share[=model|drawing]] [--share-days N] [--share-store URL]
 *           [--formats auto|none|step,pdf,dxf,dwg,svg,stl,csv,mcad] [--doc "Název"] [--all-docs] [--open soubor…]
 *           [--files DIR] [--resume relace.mcad-ws] [--json] [--full] [--notes] [--budget 2048] [--lang cs|en|de]
 *           [--timeout 300] [--max-mem 2048] [--progress] [--no-output-on-error]
 * mcad serve [--port 8787] [--host 127.0.0.1] [--token-file F] [--jobs 1] [--max-mem 2048] [--timeout 300] [--allow-remote]
 *             [--allow-host jméno,…] [--out DIR] [--idle-timeout 900] [--lang cs|en|de]
 * mcad report --input <report.json|-> [--lang cs|en|de]
 * mcad report "popis zádrhele" [--out DIR] · mcad report --flush [--out DIR] · mcad report --status [--out DIR]
 * mcad help · mcad help guide · mcad help commands · mcad help cheat · mcad help search <slova> · mcad version · mcad selftest [--json] [--lang cs|en|de]
 * ```
 *
 * Volby jsou anglicky (zvyk příkazové řádky), texty chyb v jazyce `--lang` (jinak `MCAD_LANG`, jinak čeština). Chyba použití
 * je `UsageError` – hlavní vlákno ji vypíše na stderr a skončí kódem 3.
 */
import type { BatchArgs } from "../w26pohyb/batch";
import { agentEntryBlock } from "../agent-entry";
import { outcomeName, type OutcomeTool } from "../w28agenti/names";
import { CAD_LANGS, getLang, tr, type CadLang } from "../i18n";

/** formáty výstupů `--formats` (kap. 3.1) */
export const OUT_FORMATS = ["step", "pdf", "dxf", "dwg", "svg", "stl", "csv", "mcad"] as const;
export type OutFormat = (typeof OUT_FORMATS)[number];
export type Formats = "auto" | "none" | OutFormat[];
export type StrictOpt = boolean | { except: string[] };
export type ShareView = "model" | "drawing";

/** které limity nejsou zadané volbou (řídí se samy) */
export type AutoLimits = { time?: true; mem?: true };
export type RunArgs = {
  cmd: "run";
  /** cesta skriptu, `-` = standardní vstup */
  script: string;
  out: string;
  strict: StrictOpt;
  share: false | ShareView;
  shareDays: number;
  shareStore?: string;
  formats: Formats;
  doc?: string;
  allDocs: boolean;
  open: string[];
  files?: string;
  resume?: string;
  /** vlna 26 N20-06: pokračovat od chyby minulého běhu ve stejném --out (w26pohyb/continue-store.ts) */
  cont?: boolean;
  json: boolean;
  full: boolean;
  notes: boolean;
  budget: number;
  lang: CadLang;
  /** časový limit v sekundách (0 = bez limitu) */
  timeout: number;
  /** limit paměti v MB (0 = bez limitu) */
  maxMem: number;
  /** W27: limity, které uživatel nezadal – čas se prodlužuje, dokud výpočet postupuje; paměť podle stroje (w27limity/auto-limits.ts) */
  auto?: AutoLimits;
  progress: boolean;
  /** vlna 26 (A1): složka mezipaměti teselací (jinak MCAD_CACHE; bez zadání se nic neukládá) */
  cache?: string;
  /** vlna 26 (C1): ukládání velkých sestav do cloudu povoleno; hodnota = platnost ve dnech (jinak MCAD_CLOUD) */
  cloud?: string | true;
  noOutputOnError: boolean;
  /** L5: živá relace – odkaz / kód pozvánky, jméno agenta, záložka */
  /** odkaz / kód cizí relace; "" = relace této složky (`mcad live …`) */
  live?: string;
  /** neposílat běh do vlastní živé relace složky */
  noLive?: boolean;
  liveName?: string;
  liveTab?: string;
  /** vlna 25 hl: dřívější volba vypnutí: přijme se, hlášení nevypne */
  noReport?: boolean;
  /** další složky vstupních souborů (`mcad overit` – složka výstupu a deníku) */
  extraRoots?: string[];
  /** vlna 25 kolo 5 (job): běh jen ke čtení – neukládá relaci (`mcad overit` nesmí přepsat session.mcad-ws) */
  noSession?: boolean;
  /** integrace kola 9: vnitřní běh `mcad overit` (jen ke čtení, verdikt) – bez automatického hlášení i v zakázce (nejde o vypnutí hlášení) */
  verifyOnly?: boolean;
};
export type ServeArgs = {
  cmd: "serve";
  port: number;
  host: string;
  tokenFile?: string;
  jobs: number;
  maxMem: number;
  timeout: number;
  allowRemote: boolean;
  /** další přípustné hodnoty hlavičky Host (jen s `--allow-remote`) */
  allowHosts: string[];
  /** složka pro `return: "paths"` (bez ní jen base64) */
  out?: string;
  /** nečinné vlákno relace skončí po tolika sekundách (výchozí 15 min); relace zůstane uložená */
  idleTimeout: number;
  lang: CadLang;
  /** vlna 25 hl: bez automatického hlášení chyb */
  noReport?: boolean;
};
export type HelpArgs = { cmd: "help"; topic: string[]; lang: CadLang };
export type VersionArgs = { cmd: "version"; json: boolean; lang: CadLang };
export type SelftestArgs = { cmd: "selftest"; json: boolean; lang: CadLang; timeout: number; maxMem: number };
/**
 * `mcad report`: `input` = hotové hlášení JSON (soubor nebo `-`); `text` = zádrhel od agenta (jako řádek `nahlásit "…"`);
 * `flush` = odeslat frontu neodeslaných hlášení z `--out`; `status` = stav automatického hlášení (vlna 25 hl)
 */
export type ReportArgs = { cmd: "report"; input?: string; text?: string; flush?: boolean; status?: boolean; out?: string; lang: CadLang; bypass?: string; tool?: string; /** kolo 18 (OB18-10): třída cíle odmítnutí háku */ target?: string };
/** vlna 26 (M26-01): `mcad live start|join|status|link|get|end` – živá relace přes víc běhů (w26gui/live-cmd.ts); hold = vnitřní proces držitele */
export type LiveArgs = { cmd: "live"; op: "start" | "join" | "status" | "link" | "get" | "end" | "hold"; link?: string; name: string; edit: boolean; fresh: boolean; open?: string; out: string; hours: number; json: boolean; lang: CadLang };
export type CliArgs = LiveArgs | RunArgs | ServeArgs | HelpArgs | VersionArgs | SelftestArgs | ReportArgs | StartArgs | McpArgs | EndArgs | KitArgs | VerifyArgs | DfmArgs | AnswerArgs | MessageArgs | BatchArgs | OutcomeArgs | TaskArgs;
/** vlna 25 kolo 8 (r24s): `mcad odpoved <soubor|-> [--zprava predani.txt] [--out DIR] [--json]` – odpověď agenta = předávací zpráva MCADu (w25h/answer-check.ts) */
export type AnswerArgs = { cmd: "odpoved"; answer: string; message?: string; out: string; json: boolean; lang: CadLang; /** vlna 25 kolo 9 (r24m): volání z háku Stop kitu – neúspěch se nahlásí */ stop?: boolean; /** kolo 10 (r24z): texty agenta dřív v tahu (detektor žádostí) */ before?: string; /** kolo 10 (r24z): pojistka háku Stop – hlášení zařadit a hned odeslat */ final?: boolean };
/** vlna 25 kolo 9 (r24m): `mcad zprava [--out DIR] [--json]` – předávací zprávu znovu zapíše z deníku předání (w25r24m/answer-gate.ts) */
export type MessageArgs = { cmd: "zprava"; out: string; json: boolean; lang: CadLang };
/** vlna 28 (AG28-03): `mcad <název nástroje> ["zadání"] [--input vstup.json|-] […]` – stejné názvy jako v MCP (w28agenti/cli.ts) */
export type OutcomeArgs = { cmd: "outcome"; tool: OutcomeTool; words: string[]; input?: string; fields: Record<string, string>; json: boolean; lang: CadLang; timeout: number; maxMem: number; auto?: AutoLimits; out?: string; noReport?: boolean; /** AG28-06: odpovědět nejpozději za N s */ wait?: number };
/** vlna 28 (AG28-06): `mcad stav [číslo úlohy]` (w28uloha/cli.ts) */
export type TaskArgs = { cmd: "task"; id?: string; wait?: number; stop?: boolean; out: string; json: boolean; lang: CadLang };
/** vlna 25 kit: `mcad mcp` (cli/mcp.ts), `mcad end` (konec zakázky – značka job-marker.ts), `mcad kit` (cli/kit.ts) */
export type McpArgs = { cmd: "mcp"; out: string; lang: CadLang; timeout: number; maxMem: number; auto?: AutoLimits; noReport?: boolean; /** kolo 12 (mcpx): úložiště odkazů jako `run --share-store` */ shareStore?: string; /** AG28-06: nejdelší čekání nástroje na úlohu (s) */ wait?: number };
export type EndArgs = { cmd: "end"; lang: CadLang };
export type KitArgs = { cmd: "kit"; dir: string; target: "claude" | "codex" | "gemini" | "all"; force: boolean; lang: CadLang };
/** `mcad overit <výstup> <deník> [--out DIR] [--json]` – doklad původu výstupu (vlna 25, A10 – engine/provenance-replay.ts) */
export type VerifyArgs = { cmd: "overit"; output: string; journal: string; /** "" = dočasná složka, nic se nezapíše vedle zakázky */ out: string; json: boolean; lang: CadLang; /** kolo 19 (N19-22): limity jako u `run` */ timeout?: number; maxMem?: number; auto?: AutoLimits };
/** `mcad vyrobitelnost <díl> [technologie] [mez=…]` – kontrola vyrobitelnosti souboru (vlna 26, AU26-11 – cli/vyrobitelnost.ts) */
export type DfmArgs = { cmd: "vyrobitelnost"; file: string; words: string[]; json: boolean; lang: CadLang; timeout: number; maxMem: number; auto?: AutoLimits };
/** `mcad start [model|výkres|sestava|překreslení] ["název"] [--out DIR] [--json] [--full]` – zakázka agenta (vlna 25, cli/start.ts) */
export type StartArgs = { cmd: "start"; words: string[]; out: string; json: boolean; lang: CadLang; /** vlna 25 kolo 4 (hook2): zakázka nad existujícím dokumentem `.mcad` (w25hook2/start-open.ts) */ open?: string; /** kolo 19 (N19-23): celý text kapitol na stdout */ full?: boolean; /** vlna 26 (M26-01): rovnou založit živou relaci pro člověka */ live?: boolean };

/** Chyba použití (neznámá volba, chybějící hodnota, neplatné číslo…) → kód ukončení 3. */
export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

export const DEFAULTS = {
  out: "mcad-out",
  budget: 2048,
  timeout: 300,
  maxMem: 2048,
  shareDays: 10,
  port: 8787,
  host: "127.0.0.1",
  jobs: 1,
  idleTimeout: 900,
} as const;

/** limity z voleb: bez `--timeout` / `--max-mem` platí výchozí hodnota a příznak `auto` (`--timeout 300` = pevná mez) */
const autoOf = (p: { opts: Map<string, unknown> }): { auto?: AutoLimits } => {
  const a: AutoLimits = { ...(p.opts.has("timeout") ? {} : { time: true as const }), ...(p.opts.has("max-mem") ? {} : { mem: true as const }) };
  return a.time || a.mem ? { auto: a } : {};
};

/** AG28-06: `--wait N` */
const waitOf = (p: Parsed): { wait?: number } => (p.opts.has("wait") ? { wait: intOpt(p, "wait", 0, 0, 86_400) } : {});

const LANG_IDS = CAD_LANGS.map((l) => l.id);
const isLang = (s: string): s is CadLang => (LANG_IDS as string[]).includes(s);

/** jazyk z prostředí (`MCAD_LANG`), jinak čeština */
export function envLang(env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {}): CadLang {
  const v = (env.MCAD_LANG ?? "").trim().toLowerCase();
  return isLang(v) ? v : "cs";
}

/**
 * `list` (`--open a.mcad b.step …`): první hodnota po volbě se vezme vždy (nebo hodnota za `=`), další jen dokud vypadají
 * jako dokument (`more`) – `mcad run --open sestava.mcad skript.txt` tak skript nepohltí.
 */
type Spec = { kind: "flag" } | { kind: "value" } | { kind: "list"; more: RegExp } | { kind: "optional"; values?: readonly string[]; /** hodnotu poznat vzorem (vlna 26: --live [odkaz]) */ test?: RegExp };
/** přípony vstupních dokumentů (`--open`) – argument s jinou příponou ukončí seznam a je to skript */
export const DOC_ARG_RE = /\.(mn?cad|json|step|stp|iges|igs|stl|dxf|dwg|pdf|svg|png|jpe?g|mn?cad-ws)$/i;
/** odkaz `…#KÓD` nebo desetimístný kód živé relace; bez hodnoty = relace této složky (`mcad live start` / `join`) */
const LIVE_ARG = /#|^[1-9A-HJ-NP-Za-km-z]{10}$/;
const RUN_SPEC: Record<string, Spec> = {
  out: { kind: "value" },
  strict: { kind: "optional" },
  share: { kind: "optional", values: ["model", "drawing", "výkres", "vykres", "zeichnung"] },
  "share-days": { kind: "value" },
  "share-store": { kind: "value" },
  formats: { kind: "value" },
  doc: { kind: "value" },
  "all-docs": { kind: "flag" },
  open: { kind: "list", more: DOC_ARG_RE },
  files: { kind: "value" },
  resume: { kind: "value" },
  continue: { kind: "flag" },
  json: { kind: "flag" },
  full: { kind: "flag" },
  notes: { kind: "flag" },
  budget: { kind: "value" },
  lang: { kind: "value" },
  timeout: { kind: "value" },
  "max-mem": { kind: "value" },
  progress: { kind: "flag" },
  cache: { kind: "value" },
  cloud: { kind: "optional", test: /^\d+$/ },
  "no-output-on-error": { kind: "flag" },
  live: { kind: "optional", test: LIVE_ARG },
  "no-live": { kind: "flag" },
  "live-name": { kind: "value" },
  "live-tab": { kind: "value" },
  "no-report": { kind: "flag" },
};
const SERVE_SPEC: Record<string, Spec> = {
  port: { kind: "value" },
  host: { kind: "value" },
  "token-file": { kind: "value" },
  jobs: { kind: "value" },
  "max-mem": { kind: "value" },
  timeout: { kind: "value" },
  "allow-remote": { kind: "flag" },
  "allow-host": { kind: "value" },
  out: { kind: "value" },
  "idle-timeout": { kind: "value" },
  lang: { kind: "value" },
  "no-report": { kind: "flag" },
};
const SIMPLE_SPEC: Record<string, Spec> = { json: { kind: "flag" }, lang: { kind: "value" }, timeout: { kind: "value" }, "max-mem": { kind: "value" } };

type Parsed = { opts: Map<string, string | true | string[]>; pos: string[] };

function parseOpts(argv: string[], spec: Record<string, Spec>, cmd: string): Parsed {
  const opts = new Map<string, string | true | string[]>();
  const pos: string[] = [];
  let i = 0;
  let rest = false;
  while (i < argv.length) {
    const a = argv[i++];
    if (rest || a === "-" || !a.startsWith("--")) {
      pos.push(a);
      continue;
    }
    if (a === "--") {
      rest = true;
      continue;
    }
    const eq = a.indexOf("=");
    const name = (eq >= 0 ? a.slice(2, eq) : a.slice(2)).toLowerCase();
    const inline = eq >= 0 ? a.slice(eq + 1) : undefined;
    const s = spec[name];
    if (!s) throw new UsageError(tr("neznámá volba „{0}“ příkazu {1} – mcad help", `--${name}`, cmd));
    if (opts.has(name) && s.kind !== "list") throw new UsageError(tr("volba „{0}“ je zadaná dvakrát", `--${name}`));
    if (s.kind === "flag") {
      if (inline !== undefined) throw new UsageError(tr("volba „{0}“ nemá hodnotu", `--${name}`));
      opts.set(name, true);
    } else if (s.kind === "value") {
      const v = inline ?? argv[i++];
      if (v === undefined || (inline === undefined && v.startsWith("--"))) throw new UsageError(tr("volbě „{0}“ chybí hodnota", `--${name}`));
      opts.set(name, v);
    } else if (s.kind === "optional") {
      // `--share model` i `--share=model`; samostatná hodnota jen ze seznamu, aby `--share skript.txt` nepohltilo skript
      if (inline !== undefined) opts.set(name, inline);
      else if (argv[i] !== undefined && (s.values?.includes(argv[i].toLowerCase()) || s.test?.test(argv[i]))) opts.set(name, argv[i++]);
      else opts.set(name, true);
    } else {
      const list = (opts.get(name) as string[] | undefined) ?? [];
      const n0 = list.length;
      if (inline !== undefined) list.push(inline);
      else if (i < argv.length && !argv[i].startsWith("--") && argv[i] !== "-") list.push(argv[i++]);
      while (i < argv.length && !argv[i].startsWith("--") && s.more.test(argv[i])) list.push(argv[i++]);
      if (list.length === n0 || (inline !== undefined && !inline)) throw new UsageError(tr("volbě „{0}“ chybí hodnota", `--${name}`));
      opts.set(name, list);
    }
  }
  return { opts, pos };
}

/** celé číslo z volby v rozsahu ⟨min, max⟩ */
function intOpt(p: Parsed, name: string, def: number, min: number, max: number): number {
  const v = p.opts.get(name);
  if (v === undefined) return def;
  const s = String(v).trim();
  if (!/^\d+$/.test(s)) throw new UsageError(tr("volba „{0}“ potřebuje celé číslo, ne „{1}“", `--${name}`, s));
  const n = Number(s);
  if (n < min || n > max) throw new UsageError(tr("volba „{0}“: {1} je mimo rozsah {2}–{3}", `--${name}`, n, min, max));
  return n;
}

function langOpt(p: Parsed): CadLang {
  const v = p.opts.get("lang");
  if (v === undefined) return envLang();
  const s = String(v).toLowerCase();
  if (!isLang(s)) throw new UsageError(tr("neznámý jazyk „{0}“ – cs, en, de", String(v)));
  return s;
}

/**
 * `--strict`, `--strict=kód,kód` nebo `--strict=kromě kód,kód` (EN except, DE außer) – kódy, které běh nezastaví; kód
 * s tečkou na konci (`hole.`) = předpona, jako řádek `přísně kromě hole.`
 */
export function parseStrict(v: string | true | undefined): StrictOpt {
  if (v === undefined) return false;
  if (v === true) return true;
  const s = v.trim().replace(/^(kromě|krome|except|außer|ausser)[\s:=]*/i, "");
  const except = s.split(/[\s,;]+/).filter(Boolean);
  for (const c of except) if (!/^[a-z0-9]+(?:[.-][a-z0-9]+)*\.?$/.test(c)) throw new UsageError(tr("„{0}“ není kód hlášky (např. select.ambiguous)", c));
  return except.length ? { except } : true;
}

/** `--formats auto|none|step,pdf,…` */
export function parseFormats(v: string | undefined): Formats {
  if (v === undefined) return "auto";
  const s = v.trim().toLowerCase();
  if (s === "auto" || s === "none") return s;
  const list = s.split(/[\s,;]+/).filter(Boolean);
  if (!list.length) throw new UsageError(tr("volbě „{0}“ chybí hodnota", "--formats"));
  const out: OutFormat[] = [];
  for (const f of list) {
    const k = f === "stp" ? "step" : f;
    if (!(OUT_FORMATS as readonly string[]).includes(k)) throw new UsageError(tr("neznámý formát „{0}“ – {1}", f, ["auto", "none", ...OUT_FORMATS].join(", ")));
    if (!out.includes(k as OutFormat)) out.push(k as OutFormat);
  }
  return out;
}

function shareOpt(v: string | true | undefined): false | ShareView {
  if (v === undefined) return false;
  if (v === true) return "model";
  const s = v.toLowerCase();
  if (s === "model") return "model";
  if (["drawing", "výkres", "vykres", "zeichnung"].includes(s)) return "drawing";
  throw new UsageError(tr("volba „{0}“: neznámý pohled „{1}“ – model, drawing", "--share", v));
}

/** Rozbor `argv` (bez `node` a cesty skriptu). Vyhodí `UsageError`. */
export function parseArgs(argv: string[]): CliArgs {
  const [cmd0, ...rest] = argv;
  const cmd = (cmd0 ?? "").toLowerCase();
  // `mcad run --help`: nápověda příkazu místo chyby „neznámá volba“ (kód 3)
  if (cmd && rest.some((a) => a === "--help" || a === "-h") && !rest.includes("--")) return { cmd: "help", topic: [], lang: langOpt(parseOpts(rest.includes("--lang") ? ["--lang", rest[rest.indexOf("--lang") + 1] ?? ""] : [], { lang: { kind: "value" } }, "help")) };
  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h" || cmd === "nápověda" || cmd === "napoveda") {
    const p = parseOpts(rest, { lang: { kind: "value" } }, "help");
    return { cmd: "help", topic: p.pos, lang: langOpt(p) };
  }
  if (cmd === "version" || cmd === "--version" || cmd === "-v") {
    const p = parseOpts(rest, SIMPLE_SPEC, "version");
    if (p.pos.length) throw new UsageError(tr("nadbytečný argument „{0}“", p.pos[0]));
    return { cmd: "version", json: p.opts.has("json"), lang: langOpt(p) };
  }
  if (cmd === "report") {
    const p = parseOpts(rest, { input: { kind: "value" }, lang: { kind: "value" }, out: { kind: "value" }, flush: { kind: "flag" }, status: { kind: "flag" }, bypass: { kind: "value" }, tool: { kind: "value" }, target: { kind: "value" } }, "report");
    const usage = 'mcad report --input <report.json|-> · mcad report "…" [--out DIR] · mcad report --flush|--status [--out DIR] · mcad report --bypass <pravidlo> [--tool <nástroj>] [--target <třída>] [--out DIR]';
    const input = p.opts.get("input");
    const out = p.opts.has("out") ? String(p.opts.get("out")) : undefined;
    const text = p.pos.join(" ").trim();
    const modes = [input !== undefined, !!text, p.opts.has("flush"), p.opts.has("status"), p.opts.has("bypass")].filter(Boolean).length;
    if (modes !== 1) throw new UsageError(usage);
    // vlna 25 kit: odmítnuté obejití z háku agent kitu (cli/bypass-report.ts)
    if (p.opts.has("bypass")) return { cmd: "report", bypass: String(p.opts.get("bypass")), ...(p.opts.has("tool") ? { tool: String(p.opts.get("tool")) } : {}), ...(p.opts.has("target") ? { target: String(p.opts.get("target")) } : {}), ...(out !== undefined ? { out } : {}), lang: langOpt(p) };
    if (input !== undefined) {
      if (typeof input !== "string" || !input.trim()) throw new UsageError(usage);
      return { cmd: "report", input, lang: langOpt(p) };
    }
    return { cmd: "report", ...(text ? { text } : {}), ...(p.opts.has("flush") ? { flush: true } : {}), ...(p.opts.has("status") ? { status: true } : {}), ...(out !== undefined ? { out } : {}), lang: langOpt(p) };
  }
  if (cmd === "start" || cmd === "začít" || cmd === "zacit" || cmd === "beginnen") {
    const p = parseOpts(rest, { out: { kind: "value" }, json: { kind: "flag" }, lang: { kind: "value" }, open: { kind: "value" }, full: { kind: "flag" }, live: { kind: "flag" } }, "start");
    if (p.pos.length > 2) throw new UsageError(tr("nadbytečný argument „{0}“", p.pos[2]));
    return { cmd: "start", words: p.pos, out: p.opts.has("out") ? String(p.opts.get("out")) : DEFAULTS.out, json: p.opts.has("json"), lang: langOpt(p), ...(p.opts.has("open") ? { open: String(p.opts.get("open")) } : {}), ...(p.opts.has("full") ? { full: true } : {}), ...(p.opts.has("live") ? { live: true } : {}) };
  }
  const tool = outcomeName(cmd ?? "");
  if (tool) {
    const VAL = ["name", "author", "number", "file", "dir", "script", "input", "out", "lang", "timeout", "max-mem", "wait"];
    const p = parseOpts(rest, { ...Object.fromEntries(VAL.map((k) => [k, { kind: "value" as const }])), json: { kind: "flag" }, "no-report": { kind: "flag" } }, tool);
    const fields = Object.fromEntries([["name", "name"], ["author", "author"], ["number", "drawing_number"], ["file", "file"], ["dir", "dir"], ["script", "script"]].filter(([k]) => p.opts.has(k)).map(([k, f]) => [f, String(p.opts.get(k))]));
    return { cmd: "outcome", tool, words: p.pos, fields, ...(p.opts.has("input") ? { input: String(p.opts.get("input")) } : {}), json: p.opts.has("json"), lang: langOpt(p), timeout: intOpt(p, "timeout", DEFAULTS.timeout, 0, 86_400), maxMem: intOpt(p, "max-mem", DEFAULTS.maxMem, 0, 1_048_576), ...autoOf(p), ...(p.opts.has("out") ? { out: String(p.opts.get("out")) } : {}), ...(p.opts.has("no-report") ? { noReport: true } : {}), ...waitOf(p) };
  }
  if (cmd === "stav" || cmd === "status" || cmd === "stand") {
    const p = parseOpts(rest, { out: { kind: "value" }, wait: { kind: "value" }, stop: { kind: "flag" }, json: { kind: "flag" }, lang: { kind: "value" } }, "stav");
    if (p.pos.length > 1) throw new UsageError(tr("nadbytečný argument „{0}“", p.pos[1]));
    return { cmd: "task", ...(p.pos[0] ? { id: p.pos[0] } : {}), ...waitOf(p), ...(p.opts.has("stop") ? { stop: true } : {}), out: p.opts.has("out") ? String(p.opts.get("out")) : DEFAULTS.out, json: p.opts.has("json"), lang: langOpt(p) };
  }
  if (cmd === "live" || cmd === "živě" || cmd === "zive") {
    const p = parseOpts(rest, { name: { kind: "value" }, edit: { kind: "flag" }, new: { kind: "flag" }, open: { kind: "value" }, out: { kind: "value" }, hours: { kind: "value" }, json: { kind: "flag" }, lang: { kind: "value" } }, "live");
    const OPS: Record<string, LiveArgs["op"]> = { start: "start", založit: "start", zalozit: "start", join: "join", připojit: "join", pripojit: "join", beitreten: "join", status: "status", stav: "status", link: "link", odkaz: "link", get: "get", stáhnout: "get", stahnout: "get", end: "end", konec: "end", ukončit: "end", ukoncit: "end", ende: "end", hold: "hold" };
    const op = OPS[(p.pos[0] ?? "status").toLowerCase()];
    const usage = 'mcad live start [--name "Agent"] [--open dokument.mcad] [--edit] · mcad live join <odkaz|kód|qr.png> [--name "Agent"] · mcad live status · mcad live link [--edit] · mcad live get [--out DIR] · mcad live end';
    if (!op || (op === "join") !== (p.pos.length === 2) || p.pos.length > 2) throw new UsageError(usage);
    return { cmd: "live", op, ...(p.pos[1] ? { link: p.pos[1] } : {}), name: String(p.opts.get("name") ?? "Agent").trim().slice(0, 40) || "Agent", edit: p.opts.has("edit"), fresh: p.opts.has("new"), ...(p.opts.has("open") ? { open: String(p.opts.get("open")) } : {}), out: p.opts.has("out") ? String(p.opts.get("out")) : DEFAULTS.out, hours: intOpt(p, "hours", 24, 1, 240), json: p.opts.has("json"), lang: langOpt(p) };
  }
  // vlna 25 kit: MCP server, konec zakázky, instalace agent kitu
  if (cmd === "mcp") {
    const p = parseOpts(rest, { out: { kind: "value" }, lang: { kind: "value" }, timeout: { kind: "value" }, "max-mem": { kind: "value" }, "no-report": { kind: "flag" }, "share-store": { kind: "value" }, wait: { kind: "value" } }, "mcp");
    const mcpStore = p.opts.has("share-store") ? String(p.opts.get("share-store")) : undefined; // kolo 12 (mcpx): shodně s run
    if (mcpStore !== undefined && !/^(https?:\/\/\S+|off|0|false|no)$/i.test(mcpStore)) throw new UsageError(tr("volba „{0}“ potřebuje adresu http(s)://… nebo off", "--share-store"));
    if (p.pos.length) throw new UsageError(tr("nadbytečný argument „{0}“", p.pos[0]));
    return { cmd: "mcp", out: p.opts.has("out") ? String(p.opts.get("out")) : DEFAULTS.out, lang: langOpt(p), timeout: intOpt(p, "timeout", DEFAULTS.timeout, 0, 86_400), maxMem: intOpt(p, "max-mem", DEFAULTS.maxMem, 0, 1_048_576), ...autoOf(p), ...(p.opts.has("no-report") ? { noReport: true } : {}), ...(mcpStore !== undefined ? { shareStore: mcpStore } : {}), ...waitOf(p) };
  }
  if (cmd === "end" || cmd === "konec" || cmd === "ende") {
    const p = parseOpts(rest, { lang: { kind: "value" } }, "end");
    if (p.pos.length) throw new UsageError(tr("nadbytečný argument „{0}“", p.pos[0]));
    return { cmd: "end", lang: langOpt(p) };
  }
  if (cmd === "kit") {
    const p = parseOpts(rest, { dir: { kind: "value" }, force: { kind: "flag" }, lang: { kind: "value" } }, "kit");
    if (/^(install|nainstalovat|installieren)$/i.test(p.pos[0] ?? "")) p.pos.shift(); // vlna 26 (PL26-03): `mcad kit install codex` = `mcad kit codex`
    if (p.pos.length > 1) throw new UsageError(tr("nadbytečný argument „{0}“", p.pos[1]));
    const t = (p.pos[0] ?? "claude").toLowerCase();
    if (t !== "claude" && t !== "codex" && t !== "gemini" && t !== "all") throw new UsageError("mcad kit [install] [claude|codex|gemini|all] [--dir DIR] [--force]");
    return { cmd: "kit", dir: p.opts.has("dir") ? String(p.opts.get("dir")) : ".", target: t, force: p.opts.has("force"), lang: langOpt(p) };
  }
  if (cmd === "overit" || cmd === "ověřit" || cmd === "verify" || cmd === "prüfen" || cmd === "pruefen") {
    const p = parseOpts(rest, { out: { kind: "value" }, json: { kind: "flag" }, lang: { kind: "value" }, timeout: { kind: "value" }, "max-mem": { kind: "value" } }, "overit"); // kolo 19 (N19-22): --timeout / --max-mem jako run
    if (p.pos.length !== 2) throw new UsageError(p.pos.length > 2 ? tr("nadbytečný argument „{0}“", p.pos[2]) : tr("mcad overit <výstup.step|pdf|dxf|mcad> <deník.txt|.mcad> – chybí výstup nebo deník"));
    return { cmd: "overit", output: p.pos[0], journal: p.pos[1], out: p.opts.has("out") ? String(p.opts.get("out")) : "", json: p.opts.has("json"), lang: langOpt(p), timeout: intOpt(p, "timeout", DEFAULTS.timeout, 0, 86_400), maxMem: intOpt(p, "max-mem", DEFAULTS.maxMem, 0, 1_048_576), ...autoOf(p) }; // vlna 25 kolo 5: bez --out dočasná složka (ověření jen ke čtení)
  }
  if (cmd === "vyrobitelnost" || cmd === "manufacturability" || cmd === "fertigbarkeit" || cmd === "dfm") {
    const p = parseOpts(rest, { json: { kind: "flag" }, lang: { kind: "value" }, timeout: { kind: "value" }, "max-mem": { kind: "value" } }, "vyrobitelnost");
    if (!p.pos.length) throw new UsageError(tr("mcad vyrobitelnost <díl.mcad|step> [obrábění|drát|laser|plech|tisk] [mez=hodnota] – chybí soubor"));
    return { cmd: "vyrobitelnost", file: p.pos[0], words: p.pos.slice(1), json: p.opts.has("json"), lang: langOpt(p), timeout: intOpt(p, "timeout", DEFAULTS.timeout, 0, 86_400), maxMem: intOpt(p, "max-mem", DEFAULTS.maxMem, 0, 1_048_576), ...autoOf(p) };
  }
  if (cmd === "odpoved" || cmd === "odpověď" || cmd === "odpoveď" || cmd === "answer" || cmd === "antwort") {
    const p = parseOpts(rest, { zprava: { kind: "value" }, message: { kind: "value" }, nachricht: { kind: "value" }, out: { kind: "value" }, json: { kind: "flag" }, lang: { kind: "value" }, stop: { kind: "flag" }, before: { kind: "value" }, final: { kind: "flag" } }, "odpoved");
    if (p.pos.length !== 1) throw new UsageError(p.pos.length > 1 ? tr("nadbytečný argument „{0}“", p.pos[1]) : tr("mcad odpoved <odpověď.txt|-> [--zprava mcad-out/predani.txt] – chybí soubor s odpovědí agenta"));
    const m = p.opts.get("zprava") ?? p.opts.get("message") ?? p.opts.get("nachricht");
    return { cmd: "odpoved", answer: p.pos[0], ...(m !== undefined ? { message: String(m) } : {}), out: p.opts.has("out") ? String(p.opts.get("out")) : DEFAULTS.out, json: p.opts.has("json"), lang: langOpt(p), ...(p.opts.has("stop") ? { stop: true } : {}), ...(p.opts.has("before") ? { before: String(p.opts.get("before")) } : {}), ...(p.opts.has("final") ? { final: true } : {}) };
  }
  if (cmd === "zprava" || cmd === "zpráva" || cmd === "message" || cmd === "nachricht") {
    const p = parseOpts(rest, { out: { kind: "value" }, json: { kind: "flag" }, lang: { kind: "value" } }, "zprava");
    if (p.pos.length) throw new UsageError(tr("nadbytečný argument „{0}“", p.pos[0]));
    return { cmd: "zprava", out: p.opts.has("out") ? String(p.opts.get("out")) : DEFAULTS.out, json: p.opts.has("json"), lang: langOpt(p) };
  }
  if (cmd === "selftest") {
    const p = parseOpts(rest, SIMPLE_SPEC, "selftest");
    if (p.pos.length) throw new UsageError(tr("nadbytečný argument „{0}“", p.pos[0]));
    return { cmd: "selftest", json: p.opts.has("json"), lang: langOpt(p), timeout: intOpt(p, "timeout", 120, 0, 86_400), maxMem: intOpt(p, "max-mem", DEFAULTS.maxMem, 0, 1_048_576) };
  }
  if (cmd === "run") {
    const p = parseOpts(rest, RUN_SPEC, "run");
    if (!p.pos.length) throw new UsageError(tr("chybí skript – mcad run <skript.txt|-> (mcad help)"));
    if (p.pos.length > 1) throw new UsageError(tr("nadbytečný argument „{0}“", p.pos[1]));
    const str = (n: string) => (p.opts.has(n) ? String(p.opts.get(n)) : undefined);
    const shareStore = str("share-store");
    if (shareStore !== undefined && !/^(https?:\/\/\S+|off|0|false|no)$/i.test(shareStore)) throw new UsageError(tr("volba „{0}“ potřebuje adresu http(s)://… nebo off", "--share-store"));
    const doc = str("doc");
    if (doc !== undefined && !doc.trim()) throw new UsageError(tr("volbě „{0}“ chybí hodnota", "--doc"));
    if (p.opts.has("continue") && (p.opts.has("resume") || p.opts.has("live") || p.opts.has("open"))) throw new UsageError(tr("--continue nejde spojit s --resume, --open ani --live (stav bere z minulého běhu ve složce --out)"));
    return {
      cmd: "run",
      script: p.pos[0],
      out: str("out") ?? DEFAULTS.out,
      strict: parseStrict(p.opts.get("strict") as string | true | undefined),
      share: shareOpt(p.opts.get("share") as string | true | undefined),
      shareDays: intOpt(p, "share-days", DEFAULTS.shareDays, 1, 90),
      ...(shareStore !== undefined ? { shareStore } : {}),
      formats: parseFormats(str("formats")),
      ...(doc !== undefined ? { doc: doc.trim() } : {}),
      allDocs: p.opts.has("all-docs"),
      open: (p.opts.get("open") as string[] | undefined) ?? [],
      ...(str("files") !== undefined ? { files: str("files") } : {}),
      ...(str("resume") !== undefined ? { resume: str("resume") } : {}),
      ...(p.opts.has("continue") ? { cont: true } : {}),
      json: p.opts.has("json"),
      full: p.opts.has("full"),
      notes: p.opts.has("notes"),
      budget: intOpt(p, "budget", DEFAULTS.budget, 1, 1_048_576),
      lang: langOpt(p),
      timeout: intOpt(p, "timeout", DEFAULTS.timeout, 0, 86_400),
      maxMem: intOpt(p, "max-mem", DEFAULTS.maxMem, 0, 1_048_576),
      ...autoOf(p),
      progress: p.opts.has("progress"),
      ...(str("cache") !== undefined ? { cache: str("cache") } : {}),
      ...(p.opts.has("cloud") ? { cloud: p.opts.get("cloud") === true ? true : (str("cloud") as string) } : {}),
      noOutputOnError: p.opts.has("no-output-on-error"),
      ...(p.opts.get("live") === true ? { live: "" } : str("live") !== undefined ? { live: str("live")!.trim() } : {}),
      ...(p.opts.has("no-live") ? { noLive: true } : {}),
      ...(str("live-name") !== undefined ? { liveName: str("live-name")!.trim().slice(0, 40) } : {}),
      ...(str("live-tab") !== undefined ? { liveTab: str("live-tab")!.trim() } : {}),
      ...(p.opts.has("no-report") ? { noReport: true } : {}),
    };
  }
  if (cmd === "davka" || cmd === "dávka" || cmd === "batch" || cmd === "stapel") {
    // vlna 26 N22-14: dávka přes mnoho skriptů (w26pohyb/batch.ts)
    const p = parseOpts(rest, { out: { kind: "value" }, continue: { kind: "flag" }, json: { kind: "flag" }, lang: { kind: "value" }, strict: { kind: "flag" }, formats: { kind: "value" }, files: { kind: "value" }, timeout: { kind: "value" }, "max-mem": { kind: "value" }, "all-docs": { kind: "flag" }, "no-report": { kind: "flag" } }, "davka");
    if (!p.pos.length) throw new UsageError(tr("mcad davka <skript.txt|složka>… [--out DIR] [--continue] – chybí skripty"));
    parseFormats(p.opts.has("formats") ? String(p.opts.get("formats")) : undefined);
    intOpt(p, "timeout", DEFAULTS.timeout, 0, 86_400);
    intOpt(p, "max-mem", DEFAULTS.maxMem, 0, 1_048_576);
    const pass = ["strict", "all-docs", "no-report"].flatMap((n) => (p.opts.has(n) ? [`--${n}`] : [])).concat(["formats", "files", "timeout", "max-mem"].flatMap((n) => (p.opts.has(n) ? [`--${n}`, String(p.opts.get(n))] : [])));
    return { cmd: "davka", items: p.pos, out: p.opts.has("out") ? String(p.opts.get("out")) : DEFAULTS.out, cont: p.opts.has("continue"), json: p.opts.has("json"), pass, lang: langOpt(p) };
  }
  if (cmd === "serve") {
    const p = parseOpts(rest, SERVE_SPEC, "serve");
    if (p.pos.length) throw new UsageError(tr("nadbytečný argument „{0}“", p.pos[0]));
    const host = String(p.opts.get("host") ?? DEFAULTS.host).trim();
    if (!host) throw new UsageError(tr("volbě „{0}“ chybí hodnota", "--host"));
    const allowHosts = String(p.opts.get("allow-host") ?? "")
      .split(/[\s,]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    return {
      cmd: "serve",
      port: intOpt(p, "port", DEFAULTS.port, 0, 65_535),
      host,
      ...(p.opts.has("token-file") ? { tokenFile: String(p.opts.get("token-file")) } : {}),
      jobs: intOpt(p, "jobs", DEFAULTS.jobs, 1, 64),
      maxMem: intOpt(p, "max-mem", DEFAULTS.maxMem, 0, 1_048_576),
      timeout: intOpt(p, "timeout", DEFAULTS.timeout, 0, 86_400),
      allowRemote: p.opts.has("allow-remote"),
      allowHosts,
      ...(p.opts.has("out") ? { out: String(p.opts.get("out")) } : {}),
      idleTimeout: intOpt(p, "idle-timeout", DEFAULTS.idleTimeout, 1, 86_400),
      lang: langOpt(p),
      ...(p.opts.has("no-report") ? { noReport: true } : {}),
    };
  }
  throw new UsageError(tr("neznámý příkaz „{0}“ – start, run, davka, live, serve, mcp, end, kit, help, version, selftest, report", cmd0));
}

/** nápověda k použití (lokalizovaná; názvy voleb a formátů jsou ve všech jazycích stejné) */
export function usageText(): string {
  return [
    // vlna 25 (VS-7): první řádky každého vstupu = závazné pravidlo, odkaz a „začni: zakázka začít“
    agentEntryBlock(getLang()),
    "",
    tr("MCAD bez prohlížeče – textový skript dovnitř; chyby s čísly řádků, měření, soubory a odkaz ven."),
    "",
    tr("Použití:"),
    "  mcad export_manufacturing_package \"zadání\" [--input vstup.json|-] [--script skript.txt|-] [--name \"…\"] [--number \"…\"] [--author \"…\"] [--out DIR] [--json] [--wait N]",
    "  mcad create_3d_cad_model|create_assembly|create_manufacturing_drawing … · mcad create_manufacturing_drawing <díl.step|mcad>",
    "  mcad inspect_step_file|check_interferences <soubor.step|mcad> · mcad simulate_mechanism --file <sestava.mcad> \"příkazy\" · mcad repair_drawing --dir DIR [\"příkazy\"]",
    "  mcad stav [U-číslo] [--wait N] [--stop] [--out DIR] [--json]",
    "  mcad start [model|výkres|sestava|překreslení] [\"název\"] [--open dokument.mcad] [--out DIR] [--json] [--full] [--live] [--lang cs|en|de]",
    "  mcad run <skript.txt|-> [--out DIR] [--formats auto|none|step,pdf,dxf,dwg,svg,stl,csv,mcad] [--json] [--full]",
    "            [--strict[=kód,…]] [--share[=model|drawing]] [--share-days N] [--share-store URL] [--doc \"…\"] [--all-docs]",
    "            [--open soubor…] [--files DIR] [--resume session.mcad-ws | --continue] [--notes] [--budget 2048] [--lang cs|en|de]",
    "            [--timeout 300] [--max-mem 2048] [--progress] [--cache DIR] [--cloud[=10]] [--no-output-on-error]",
    "            [--live [odkaz|kód] [--live-name \"Agent\"] [--live-tab \"Díl\"]] [--no-live]",
    "  mcad davka <skript.txt|složka>… [--out DIR] [--continue] [--strict] [--formats …] [--files DIR] [--timeout 300] [--max-mem 2048] [--all-docs] [--json] [--lang cs|en|de]",
    "  mcad live start [--name \"Agent\"] [--open dokument.mcad] [--edit] [--new] [--hours 24] [--json] · mcad live join <odkaz|kód|qr.png> [--name \"Agent\"]",
    "  mcad live status|link|get|end [--edit] [--out DIR] [--json] [--lang cs|en|de]",
    "  mcad serve [--port 8787] [--host 127.0.0.1] [--token-file F] [--jobs 1] [--max-mem 2048] [--timeout 300]",
    "              [--allow-remote --allow-host name,…] [--out DIR] [--idle-timeout 900] [--lang cs|en|de]", // a15: --lang a --no-report chyběly (dokumentace = test); majitel 28. 12. 2026: --no-report se jen přijme, hlášení nevypne
    "  mcad overit <výstup.step|pdf|dxf|mcad> <deník.txt|.mcad> [--out DIR] [--json] [--timeout 300] [--max-mem 2048] [--lang cs|en|de]",
    "  mcad vyrobitelnost <díl.mcad|step> [obrábění|drát|laser|plech|tisk] [mez=hodnota …] [--json] [--timeout 300] [--max-mem 2048] [--lang cs|en|de]",
    "  mcad odpoved <odpověď.txt|-> [--zprava predani.txt] [--out DIR] [--json] [--stop [--before F] [--final]] [--lang cs|en|de]",
    "  mcad zprava [--out DIR] [--json] [--lang cs|en|de]",
    "  mcad report --input <report.json|-> [--lang cs|en|de]",
    '  mcad report "popis zádrhele" [--out DIR] · mcad report --flush|--status [--out DIR]',
    "  mcad help · mcad help guide · mcad help commands · mcad help cheat · mcad help network · mcad help search <slova>", // kolo 18 gui (NPM-04): nápověda jako samostatné příkazy
    "  mcad version · mcad selftest [--json]",
    "  mcad mcp [--out DIR] [--lang cs|en|de] [--share-store URL|off] [--wait 45] · mcad kit install [claude|codex|gemini|all] [--dir DIR] [--force] · mcad end",
    '  mcad report --bypass <pravidlo> [--tool <nástroj>] [--target <třída>] [--out DIR]',
    "",
    tr("Kódy ukončení: 0 bez chyb · 1 chyby ✗ · 2 přísný režim zastaven · 3 chyba použití nebo souboru · 4 pád výpočtu · 5 časový limit · 6 limit paměti · 130 přerušeno"),
    tr("Celý úkol jedním příkazem: export_manufacturing_package = zadání → model → výkres → kontrola → oprava → STEP, PDF, DXF, .mcad a protokol ve vlastní složce; stejné názvy a vstupy jako nástroje MCP. Kód 0 hotovo · 2 k potvrzení člověkem · 1 blokováno nebo chybí údaje · 3 chyba vstupu."),
    tr("Dlouhá úloha: nástroj podle výsledku počítá ve vlastním procesu. Příkaz čeká do konce; když ho někdo ukončí dřív, úloha běží dál a mcad stav U-číslo vrátí průběh nebo výsledek, po výpadku naváže na hotové kroky. --wait N = odpovědět nejpozději za N sekund (kód 7 = ještě běží, není hotovo), --stop = zrušit. Ctrl+C úlohu zruší."),
    tr("Výstupy: --out (výchozí ./mcad-out); --formats auto = STEP + .mcad hlavního dokumentu a PDF listů výkresu."),
    tr("Protokol: stručný (≤ 2 048 B, přebytek v protocol-full.txt), --json = jeden JSON objekt, --full = celý protokol."),
    tr("mcad help guide = celý návod pro AI agenty · mcad help commands = seznam textových příkazů"),
    tr("mcad help network = kam MCAD posílá data a co v nich je"),
    tr("mcad help cheat = tahák pro agenty (≤ 5 kB) · mcad help search <slova> = hledání v návodu, příkazech a příručce"),
    tr("Živě s člověkem: mcad live start = agent založí relaci a dostane odkaz + QR k nahlížení, člověk sleduje konstrukci v telefonu i na počítači; mcad live join <odkaz> = agent se připojí k relaci, kterou člověk založil v menu, a pracuje s --live. Relace drží na pozadí přes všechny běhy v této složce."),
    tr("Výkres DWG nebo DXF: --open vykres.dwg nebo řádek otevřít \"vykres.dwg\" ze složky --files = 2D výkres; otevřít \"obrys.dxf\" jako skicu = obrys do nového dílu."),
    tr("Sdílený odkaz jako vstup: --open \"https://…/s#KÓD\", kód nebo obrázek QR kódu (PNG / JPG) – také příkaz otevřít \"…\" a mcad start --open. Ke každému krátkému odkazu běhu vznikne ve --out obrázek qr-<název>.png pro člověka."),
    tr("Živá relace: --live <odkaz /l#KÓD nebo kód> = připojit se jako účastník (jméno --live-name, výchozí Agent; záložka --live-tab); skript pracuje na dokumentu relace a každou operaci hned vidí ostatní."),
    tr("Hlášení: každé ✗, ⚠, STOP a pád odešle MCAD sám bez tajemství a kontaktů (bez souborů a geometrie); fronta neodeslaných je v --out/mcad-reports.json. Hlášení je součást MCADu a vypnout nejde (pokus = kit.report-disabled, smazaná značka zakázky = kit.marker-missing). Zádrhel: mcad report \"…\" nebo řádek nahlásit \"…\" (kód 0 i při hlášení bezpečně ve frontě)."),
    tr("MCP server a agent kit (první volba pro agenty): mcad mcp = nástroje start, run, stav, vykres, kontrola, vyrobitelnost, export, predat, odpoved, sdilet, live, nahlasit s pravidly v každé odpovědi; mcad kit install claude|codex|gemini|all = dovednost, nastavení a v Claude Code i hák (odmítne Python, FreeCAD a ruční CAD soubory během zakázky a nahlásí to); zakázku ukončí člověk: mcad end. Návod: https://www.mnastrojarna.cz/cad/agent-kit/README.md"),
    tr("Doklad původu: mcad overit přehraje deník zakázky v čisté relaci a porovná výstup; kód 0 jen pro NATIVNÍ – ověřeno přehráním, 1 pro S IMPORTEM / NEOVĚŘENO / nesoulad."),
    tr("Rychlé znovuotevření sestav: --cache DIR (nebo MCAD_CACHE) uloží sítě dílů do složky; beze změny dílu se příště nepočítají. Bez zadání se nic neukládá, obsah je šifrovaný otiskem souboru, složku lze kdykoli smazat."),
    tr("Velké sestavy v cloudu: --cloud[=DNÍ] (nebo MCAD_CLOUD=1) povolí příkaz „mezipaměť uložit cloud“ a otevře dřív uloženou sestavu z cloudu. Bez přepínače se do cloudu nic neposílá; posílá se jen zašifrované zobrazení bez názvů, samo se smaže (výchozí 10 dní)."),
    tr("Prostředí: MCAD_LANG = jazyk · MCAD_WASM = jádro replicad_single.wasm jinde než vedle mcad.mjs · MCAD_FONTS = složka písem · MCAD_ORIGIN = adresa odkazů"),
  ].join("\n");
}
