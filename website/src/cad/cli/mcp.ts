/**
 * `mcad mcp` – MCP server přes stdio (vlna 25, kit – plán kap. 4c.1 a 4c.2, nález A20). Bez závislostí: JSON-RPC 2.0,
 * jedna zpráva na řádek (transport „stdio“ specifikace MCP). Klient (Claude Code, Claude Desktop, Codex, Cursor…) ho
 * spustí příkazem `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp` a dostane:
 *
 * * `instructions` při `initialize` = závazná pravidla pro agenty (agent-strict-policy.ts, úplné znění v jazyce
 *   `--lang`) + pořadí práce; hostitel je vloží agentovi do kontextu na celou relaci;
 * * nástroje `start` (zakázka začít), `run` (textové příkazy MCADu), `stav` (zakázka stav), `export` (soubory do
 *   výstupní složky, volitelně sdílení), `nahlasit` (zádrhel do fronty hlášení);
 * * v KAŽDÉ odpovědi nástroje (i v chybě) na konci hlavičku stavu J / P (engine/agent-state.ts) a řádek otisku pravidel
 *   `MCAD-RULES <otisk> · <adresa pravidel>` – když se kontext agenta zkrátí, pravidla se vrátí s dalším voláním.
 *
 * Relace: jedno vlákno běhu (týž `JobThread` jako `mcad run` / `serve`) drží otevřený dokument mezi voláními; po pádu
 * vlákna se relace obnoví z poslední uložené (`session.mcad-ws` ve výstupní složce). `start` zapíše značku zakázky
 * `.mcad-zakazka.json` (job-marker.ts) – podle ní hák MCAD agent kitu odmítá obcházení. Automatické hlášení ✗/⚠/STOP
 * jde přes týž zpravodaj jako CLI (fronta `<out>/mcad-reports.json`, cesta `mcp`).
 *
 * Na stdout smí jen JSON-RPC: `console.*` se po dobu serveru přesměruje na stderr.
 */
import { autoMaxMem } from "../w27limity/auto-limits";
import { agentPathSection, pathLang } from "../agent-path";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { AGENT_RULES_URL, AGENT_STRICT_POLICY, rulesStamp, type PolicyLang } from "../agent-strict-policy";
import { headerLines } from "../engine/agent-header";
import type { AgentState } from "../engine/agent-state";
import { finalizeReport } from "../engine/protocol";
import type { RunReport } from "../engine/protocol-types";
import { setLang, tr, type CadLang } from "../i18n";
import { parseFormats, UsageError, type Formats, type McpArgs, type ShareView } from "./args";
import { prepareOutDir } from "./file-sink";
import type { JobRequest } from "./job";
import { cliPath, writeJobMarker } from "./job-marker";
import type { Io } from "./main";
import { cliVersion, SESSION_FILE } from "./main";
import { mcpJobInit } from "../w25mcpx/mcp-init"; // kolo 12 (mcpx): pojistka úložiště odkazů jako CLI
import { JobThread } from "./watchdog";
import { mcpBoundJob, mcpResume } from "../w25jobfix/mcp-job";
import { callExtra, MCP_EXTRA, mcpAnswer, mcpExtraDefs, mcpLive, runStructured, type McpLiveArgs } from "../w26gui/mcp-extra"; // vlna 26 (PL26-05, M26-01)
import { isOutcomeTool, OUTCOME_TOOLS, outcomeToolDefs, type OutcomeTool } from "../w28agenti/names"; // vlna 28 (AG28-03)
import { effectiveMaxMem } from "../w25vykres19/mem-budget";
import { noteBug, quiet } from "../w28hlaseni/quiet"; // kolo 19 (N19-04)
import { countAgentRun } from "../w28pocitadlo/usage-node";
import { progressTokenOf, readyOf } from "../w28behy/mcp-progress"; // AU28-11
import { taskHolding } from "../w28uloha/store"; // vlna 28 (AG28-06): dlouhé úlohy
import { AUTO_CAP_SEC } from "../w27limity/auto-limits";
import type { ThreadEvent } from "./watchdog";
import { LongCalls, progressNotes } from "../w28vazba/mcp-beh"; // ZV28-04: průběh během volání
import { RunMeter } from "../w28vazba/udalosti";
import type { WorkState } from "../w28vazba/prubeh";

/** verze protokolu MCP, které server zná (nejnovější první); jinou od klienta odpoví nejnovější */
export const MCP_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;
export const MCP_TOOLS = [...OUTCOME_TOOLS, "start", "run", "stav", "export", "nahlasit", ...MCP_EXTRA] as const;
export type McpToolName = (typeof MCP_TOOLS)[number];

export type ToolResult = { text: string; isError?: boolean; agent?: AgentState | null; /** kolo 17 (mcpd, AG17-05): řádek P bez stavu zakázky */ pLine?: string; /** vlna 26: obrázky PNG (QR odkazů) a strojová část odpovědi */ images?: Uint8Array[]; structured?: Record<string, unknown> };

/** výpočetní strana serveru (skutečná = vlákno jádra; testy dodají náhradu) */
export interface McpEngine {
  readonly version: string;
  start(kind: string | undefined, title: string | undefined, extra?: McpStartExtra): Promise<ToolResult>;
  /** vlna 26 (M26-01, PL26-05) */
  live?(a: McpLiveArgs): Promise<ToolResult>;
  answer?(text: string): Promise<ToolResult>;
  exec(script: string, o: McpExecOpts): Promise<ToolResult>;
  report(text: string): Promise<ToolResult>;
  close(): Promise<void>;
  /** vlna 28 (AG28-03): nástroje pojmenované podle výsledku (w28agenti/outcome.ts); `next` = engine nového balíku pro další nástroje */
  outcome?(name: OutcomeTool, args: Record<string, unknown>, current: McpEngine): Promise<ToolResult & { next?: McpEngine }>;
  /** vlna 28 (AG28-06): průběh a výsledek dlouhé úlohy; bez čísla ta poslední, null = žádná neběží */
  task?(a: { task?: string; wait?: number; stop?: boolean }, current: McpEngine): Promise<(ToolResult & { next?: McpEngine }) | null>;
  /** ZV28-04: průběh právě běžícího výpočtu (null = nic neběží) a jeho zrušení */
  work?(): WorkState | null;
  stopRun?(): void;
  /** vlna 25 kolo 3 (hook): před každým nástrojem kromě start – změna nastavení / háku kitu během zakázky (řádky varování) */
  kitCheck?(): Promise<string[]>;
  /** AU28-11: komu hlásit průběh právě volaného nástroje (null = nikomu) */
  onReady?: ((x: string) => void) | null;
  /** soubory a odkazy, které právě běžící běh už vydal */
  readyList?: string[];
}

type Json = Record<string, unknown>;
/** vlna 26: `open` = .mcad / sdílený odkaz / kód / obrázek QR; `brief` = zadání doslova */
export type McpStartExtra = { open?: string; brief?: string };
/** volby běhu nástroje (vlna 25 kolo 8: `jobOutputs` = run v zakázce zapíše .mcad jako CLI, `aliasPrior` = export jedno jméno) */
export type McpExecOpts = { strict: boolean; formats: Formats; share: false | ShareView; jobOutputs?: boolean; aliasPrior?: boolean; /** kolo 17 (mcpd, AG17-06): plný protokol = CLI --full */ full?: boolean; /** vlna 28 (AG28-01): výstupy všech dokumentů, záznamy běhu pro w28agenti/task-run.ts */ allDocs?: boolean; onReport?: (r: RunReport) => void; /** vlna 28 (AG28-06): navázat na kontrolní bod téhož skriptu ve výstupní složce */ fromPoint?: boolean };
type RpcId = string | number | null;
const isObj = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);
const policyLang = (l: CadLang): PolicyLang => (l === "en" || l === "de" ? l : "cs");

/** řádky J / P, když ještě žádný běh nedal stav (před `start`) – tvar podle GRAMMAR.job / .rule */
export const NO_JOB_HEADER = (): [string, string] => [
  "J job=none verified=0 open=0 missing=0 cmd=ok solid=none origin=undetermined export=none link=none rev=-",
  `P ${tr("začni nástrojem start (zakázka začít) – vrátí pravidla a povinné kapitoly; pak pracuj jen nástroji run, stav, export, nahlasit")}`,
];

/** řádek otisku pravidel na konci každé odpovědi nástroje */
export const rulesLine = (lang: CadLang): string => `${rulesStamp()} · ${AGENT_RULES_URL[policyLang(lang)]}`;

/** text `instructions` pro `initialize`: pořadí práce + úplná pravidla */
export function mcpInstructions(lang: CadLang): string {
  const order =
    lang === "en"
      ? "MCAD MCP server. A whole part or assembly with its drawing: one call of `export_manufacturing_package` (user's wording in `brief`, shape in `part` or `parts`, mm); it returns the files or lists what is missing and where. Step by step for other shapes and changes: 1) tool `start` (job start: returns the binding rules and the mandatory guide chapters – read them), 2) tool `run` with MCAD text commands (`mcad help commands`), 3) tool `stav` for the job state, 4) tool `export` for STEP/PDF/DXF/.mcad, 5) tool `nahlasit` for every error or friction. Every tool answer ends with the state header J / P and the MCAD-RULES fingerprint. During a job never use Python, another CAD, an external geometry or drawing generator or hand-written CAD files – the MCAD agent kit hook refuses it and reports it."
      : lang === "de"
        ? "MCAD-MCP-Server. Ganzes Teil oder Baugruppe samt Zeichnung: ein Aufruf von `export_manufacturing_package` (Wortlaut des Nutzers in `brief`, Form in `part` oder `parts`, mm); liefert die Dateien oder nennt, was wo fehlt. Schrittweise für andere Formen und Änderungen: 1) Werkzeug `start` (Auftrag beginnen: liefert die verbindlichen Regeln und die Pflichtkapitel – lies sie), 2) Werkzeug `run` mit MCAD-Textbefehlen (`mcad help commands`), 3) Werkzeug `stav` für den Auftragsstand, 4) Werkzeug `export` für STEP/PDF/DXF/.mcad, 5) Werkzeug `nahlasit` für jeden Fehler und jede Hürde. Jede Werkzeugantwort endet mit dem Statuskopf J / P und dem MCAD-RULES-Fingerabdruck. Während eines Auftrags nie Python, ein anderes CAD, externe Geometrie- oder Zeichnungsgeneratoren oder handgeschriebene CAD-Dateien – der Hook des MCAD Agent Kits verweigert und meldet das."
        : "MCP server MCADu. Celý díl nebo sestava i s výkresem: jedno volání `export_manufacturing_package` (slova uživatele do `brief`, tvar do `part` nebo `parts`, mm); vrátí soubory, nebo vypíše, co chybí a kde. Po krocích pro ostatní tvary a změny: 1) nástroj `start` (zakázka začít: vrátí závazná pravidla a povinné kapitoly návodu – přečti je), 2) nástroj `run` s textovými příkazy MCADu (`mcad help commands`), 3) nástroj `stav` pro stav zakázky, 4) nástroj `export` pro STEP/PDF/DXF/.mcad, 5) nástroj `nahlasit` pro každou chybu a zádrhel. Každá odpověď nástroje končí hlavičkou stavu J / P a otiskem MCAD-RULES. Během zakázky nikdy Python, jiný CAD, externí generátor tvaru nebo výkresu ani ručně psané CAD soubory – hák MCAD agent kitu to odmítne a nahlásí.";
  // vlna 25 kolo 3 (bod 5): doporučená cesta k NATIVNÍ + HOTOVO – jeden zdroj cad/agent-path.ts
  return `${order}\n\n${agentPathSection(pathLang(lang))}\n\n${AGENT_STRICT_POLICY[policyLang(lang)]}`;
}

/** definice nástrojů (`tools/list`) */
export function mcpToolDefs(lang: CadLang = "cs"): Json[] {
  const str = (description: string) => ({ type: "string", description });
  return [
    ...outcomeToolDefs(policyLang(lang)), // vlna 28 (AG28-03): nejdřív nástroje podle výsledku
    {
      name: "start",
      title: "zakázka začít / job start",
      description: "Začne zakázku MCADu (EN job start, DE Auftrag beginnen): založí dokument se zakázkou ve výstupní složce, vrátí ID zakázky, závazná pravidla s otiskem a celý text povinných kapitol návodu. Volej jako první.",
      inputSchema: { type: "object", properties: { kind: { type: "string", enum: ["model", "výkres", "sestava", "překreslení", "drawing", "assembly", "redraw"], description: "druh úlohy (výchozí model)" }, title: str("název dílu / zakázky (bez zákaznických údajů)"), brief: str("zadání uživatele DOSLOVA (nepovinné; = příkaz `zadání \"…\"`, předání s ním porovná rozměry)"), open: str("pokračovat na existujícím modelu: soubor .mcad, výkres DWG nebo DXF (jako 2D výkres), sdílený odkaz …/s#KÓD, kód, nebo obrázek QR kódu (PNG / JPG)") }, additionalProperties: false },
    },
    {
      name: "run",
      title: "příkazy MCADu / run commands",
      description: "Provede textové příkazy MCADu (jeden na řádek, česky, anglicky nebo německy) na dokumentu zakázky a vrátí protokol MCAD/1 s hlavičkou J / P. Výchozí je přísný režim: první ✗ nebo ⚠ zastaví běh (STOP). Seznam příkazů: řádek `nápověda příkazy`.",
      inputSchema: { type: "object", properties: { script: str("textové příkazy MCADu, jeden na řádek"), strict: { type: "boolean", description: "přísný režim (výchozí true)" }, full: { type: "boolean", description: "plný protokol jako CLI --full: celé výpisy s id kót aN (kóty zdroje, výkres stav vše); výchozí false = stručný protokol, přebytek v protocol-full.txt výstupní složky" } }, required: ["script"], additionalProperties: false },
    },
    {
      name: "stav",
      title: "zakázka stav / job status",
      description: "Stav zakázky (EN job status): deník, pět verdiktů (příkaz, těleso, původ, export, odkaz), otevřené body a chybějící kóty. Když nástroj vrátil status running (EN still computing), dej číslo úlohy do task: vrátí průběh, nebo hotový výsledek. Po výpadku úloha sama pokračuje.",
      inputSchema: { type: "object", properties: { task: str("číslo úlohy U-… z odpovědi se status running; bez něj běžící úloha, jinak stav zakázky"), wait: { type: "number", minimum: 0, maximum: 600, description: "kolik sekund na výsledek počkat (výchozí 45)" }, stop: { type: "boolean", description: "true = úlohu zrušit" } }, additionalProperties: false },
    },
    {
      name: "export",
      title: "export",
      description: "Zapíše výstupy dokumentu do výstupní složky MCADu (auto = STEP + .mcad + PDF listů; nebo seznam step,pdf,dxf,dwg,svg,stl,csv,mcad) s kontrolou věrné kopie; share = sdílený odkaz (model nebo drawing).",
      inputSchema: { type: "object", properties: { formats: str("auto | step,pdf,dxf,dwg,svg,stl,csv,mcad (výchozí auto)"), share: { type: "string", enum: ["model", "drawing"], description: "sdílet odkazem (volitelné)" } }, additionalProperties: false },
    },
    {
      name: "nahlasit",
      title: "nahlásit / report",
      description: "Nahlásí zádrhel nebo chybu MCADu do fronty hlášení (bez souborů a geometrie; z textu MCAD zamaskuje jen tajemství a kontakty, technický text nechá). Hlas každou chybu i zádrhel, i ten, který šel obejít.",
      inputSchema: { type: "object", properties: { text: str("co nešlo / co chybí, nejmenší reprodukce textovým příkazem") }, required: ["text"], additionalProperties: false },
    },
    ...mcpExtraDefs(),
  ];
}

/** Protokol MCP nad výpočetní stranou (bez I/O – testuje se přímo). */
export class McpServer {
  private header: string[] | null = null;
  /** engine rozdělané zakázky: po balíku (w28agenti) jeho engine, `start` se vrací k enginu serveru */
  private engine: McpEngine;
  private readonly long: LongCalls;
  constructor(
    private readonly root: McpEngine,
    private readonly lang: CadLang,
    /** na kolik sekund se jedno volání nejvýš zdrží (ZV28-04) */
    waitSec = 45,
    /** oznámení klientovi během volání */
    private readonly notify?: (m: Json) => void,
  ) {
    this.engine = root;
    this.long = new LongCalls(waitSec, this.work, () => this.engine.stopRun?.(), () => this.engine.readyList ?? []);
  }
  private work = (): WorkState | null => this.engine.work?.() ?? this.root.work?.() ?? null;

  private async use(e: McpEngine): Promise<void> {
    if (this.engine !== e && this.engine !== this.root) await this.engine.close();
    this.engine = e;
  }
  /** konec serveru: zavře i engine balíku */
  close = () => this.use(this.root);

  /** text odpovědi nástroje s hlavičkou J / P a řádkem otisku pravidel */
  private finish(r: ToolResult): Json {
    if (r.agent) this.header = headerLines(r.agent);
    const head = this.header ?? (r.pLine ? [NO_JOB_HEADER()[0], r.pLine] : NO_JOB_HEADER());
    const text = `${r.text.replace(/\n+$/, "")}\n${head.join("\n")}\n${rulesLine(this.lang)}`;
    const images = (r.images ?? []).map((b) => ({ type: "image", data: Buffer.from(b).toString("base64"), mimeType: "image/png" }));
    return { content: [{ type: "text", text }, ...images], ...(r.structured ? { structuredContent: r.structured } : {}), ...(r.isError ? { isError: true } : {}) };
  }

  private async call(name: string, args: Json): Promise<ToolResult> {
    const s = (k: string) => (args[k] === undefined || args[k] === null ? undefined : typeof args[k] === "string" ? (args[k] as string) : null);
    const bad = (k: string, t: string): ToolResult => ({ text: tr("parametr „{0}“ musí být {1}", k, t), isError: true });
    const busy = name === "start" || isOutcomeTool(name) ? this.long.busy(name) : null;
    if (busy) return busy;
    switch (name as McpToolName) {
      case "start": {
        const kind = s("kind");
        const title = s("title");
        if (kind === null) return bad("kind", "string");
        if (title === null) return bad("title", "string");
        const open = s("open");
        const brief = s("brief");
        if (open === null) return bad("open", "string");
        if (brief === null) return bad("brief", "string");
        await this.use(this.root);
        return this.engine.start(kind, title, ...(open || brief ? [{ ...(open ? { open } : {}), ...(brief ? { brief } : {}) }] : []));
      }
      case "run": {
        const script = s("script");
        if (typeof script !== "string") return bad("script", "string");
        if (args.strict !== undefined && typeof args.strict !== "boolean") return bad("strict", "boolean");
        if (args.full !== undefined && typeof args.full !== "boolean") return bad("full", "boolean");
        return this.long.call(name, args, () => this.engine.exec(script, { strict: args.strict !== false, formats: "none", share: false, jobOutputs: true, ...(args.full === true ? { full: true } : {}) }));
      }
      case "stav": {
        const task = s("task");
        if (task === null) return bad("task", "string");
        if (args.wait !== undefined && args.wait !== null && !(typeof args.wait === "number" && args.wait >= 0)) return bad("wait", "number ≥ 0");
        const beh = await this.long.ask(task, typeof args.wait === "number" ? args.wait : undefined, args.stop === true);
        if (beh) return beh;
        const t = await this.root.task?.({ task, ...(typeof args.wait === "number" ? { wait: args.wait } : {}), stop: args.stop === true }, this.engine);
        if (t?.next) await this.use(t.next);
        if (t) return t;
        return this.engine.exec("zakázka stav", { strict: false, formats: "none", share: false });
      }
      case "export": {
        const f = s("formats");
        const share = s("share");
        if (f === null) return bad("formats", "string");
        if (share === null || (share !== undefined && share !== "model" && share !== "drawing")) return bad("share", "model | drawing");
        let formats: Formats;
        try {
          formats = parseFormats(f);
        } catch (e) {
          return { text: (e as Error).message, isError: true };
        }
        if (formats === "none") return bad("formats", "auto | step,pdf,…");
        return this.long.call(name, args, () => this.engine.exec("", { strict: false, formats, share: share ?? false, aliasPrior: true }));
      }
      case "nahlasit": {
        const text = s("text");
        if (typeof text !== "string" || !text.trim()) return bad("text", "string");
        return this.engine.report(text.trim());
      }
      default:
        if (isOutcomeTool(name) && this.root.outcome) {
          const r = await this.root.outcome(name, args, this.engine);
          if (r.next) await this.use(r.next);
          return r;
        }
        return (await this.long.call(name, args, async () => (await callExtra(this.engine, name, args)) ?? { text: tr("neznámý nástroj „{0}“ – {1}", name, MCP_TOOLS.join(", ")), isError: true }));
    }
  }

  /** jedna zpráva JSON-RPC → odpověď (null = oznámení bez odpovědi) */
  async handle(msg: unknown): Promise<Json | null> {
    if (!isObj(msg) || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
      const id = isObj(msg) && (typeof msg.id === "string" || typeof msg.id === "number") ? msg.id : null;
      return isObj(msg) && msg.method === undefined && ("result" in msg || "error" in msg) ? null : { jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid Request" } };
    }
    const id: RpcId = typeof msg.id === "string" || typeof msg.id === "number" ? msg.id : null;
    const notification = !("id" in msg);
    const ok = (result: Json) => (notification ? null : { jsonrpc: "2.0", id, result });
    const err = (code: number, message: string) => (notification ? null : { jsonrpc: "2.0", id, error: { code, message } });
    const params = isObj(msg.params) ? msg.params : {};
    switch (msg.method) {
      case "initialize": {
        const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
        const protocolVersion = (MCP_PROTOCOLS as readonly string[]).includes(asked) ? asked : MCP_PROTOCOLS[0];
        return ok({ protocolVersion, capabilities: { tools: { listChanged: false } }, serverInfo: { name: "mcad", title: "MCAD", version: this.engine.version }, instructions: mcpInstructions(this.lang) });
      }
      case "ping":
        return ok({});
      case "tools/list":
        return ok({ tools: mcpToolDefs(this.lang) });
      case "tools/call": {
        const name = params.name;
        const args = params.arguments === undefined ? {} : params.arguments;
        if (typeof name !== "string") return err(-32602, "tools/call: name");
        if (!isObj(args)) return err(-32602, "tools/call: arguments");
        if (!(MCP_TOOLS as readonly string[]).includes(name)) return err(-32602, tr("neznámý nástroj „{0}“ – {1}", name, MCP_TOOLS.join(", ")));
        let r: ToolResult;
        const token = progressTokenOf(params);
        const notes = this.notify && token !== null ? progressNotes(token, this.work, this.notify) : undefined;
        const told = this.engine;
        try {
          told.onReady = notes?.ready ?? null;
          const kit = name === "start" ? [] : ((await this.engine.kitCheck?.().catch((bug0) => quiet(bug0, "mcp.kit", []))) ?? []);
          r = await this.call(name, args);
          if (kit.length) r = { ...r, text: `${kit.join("\n")}\n\n${r.text}` };
        } catch (e) {
          r = { text: tr("mcad mcp: neočekávaná chyba: {0}", (e as Error).message), isError: true };
        } finally {
          notes?.stop();
          told.onReady = null; // po odpovědi už k tomuto volání nic nepatří
        }
        return ok(this.finish(r));
      }
      default:
        if (msg.method.startsWith("notifications/")) return null;
        return err(-32601, `Method not found: ${msg.method}`);
    }
  }
}

/* ───────────────────────── skutečná výpočetní strana ───────────────────────── */

/** `roots`, `open` = AG28-01; ostatní AG28-06: `reload` = začít z relace ve složce, `task` = běží v procesu úlohy, `store` = složka se záznamy úloh, `on…` = průběh */
export type EngineOpts = { roots?: string[]; open?: string; reload?: boolean; task?: boolean; store?: string; onEvent?: (e: ThreadEvent) => void; onScript?: (script: string) => void };

/** výpočetní strana nad vláknem jádra (týž `JobThread` jako `mcad run`) */
export class NodeMcpEngine implements McpEngine {
  readonly version: string;
  private thread: JobThread | null = null;
  protected saved: Uint8Array | null = null;
  private pendingOpen: string | null = null;
  /** vlna 28 (AG28-06): relaci mezitím změnila úloha ve vlastním procesu – příští běh ji vezme ze složky */
  private reload = false;
  private runs = 0;
  readonly outDir: string;
  onReady: ((x: string) => void) | null = null;
  readyList: string[] = [];
  private tellReady(items: string[]): void {
    for (const x of items) {
      if (!this.readyList.includes(x)) this.readyList.push(x);
      this.onReady?.(x);
    }
  }

  constructor(
    readonly io: Io,
    private readonly a: McpArgs,
    /** vlna 28 (AG28-01): další složky, ze kterých smí skript číst, a soubor otevřený prvním během */
    private readonly x: EngineOpts = {},
  ) {
    this.reload = !!x.reload;
    if (x.open) this.pendingOpen = x.open;
    this.version = cliVersion(io.entry);
    this.outDir = prepareOutDir(path.resolve(io.cwd, a.out));
  }

  private async reporter() {
    const { cliReporter } = await import("./auto-report-cli");
    return cliReporter({ env: this.io.env, version: this.version, noReport: this.a.noReport, dir: this.outDir, source: "cli", cwd: this.io.cwd });
  }

  private spawn(): JobThread {
    const t = new JobThread({ entry: this.io.entry, init: mcpJobInit(this.io, this.a), maxMemMB: effectiveMaxMem(this.a.auto?.mem ? autoMaxMem() : this.a.maxMem).mb, rssGuard: true, onEvent: (e) => (this.meter.event(e, Date.now()), this.x.onEvent?.(e), this.tellReady(readyOf(e))) }); // kolo 19 (N19-04)
    void t.ready.catch((bug0) => quiet(bug0, "mcp.spawn", undefined));
    return t;
  }

  private readonly meter = new RunMeter();
  /** průběh úlohy ve vlastním procesu, na kterou se právě čeká (w28uloha/mcp-task.ts) */
  taskWork: WorkState | null = null;
  work = (): WorkState | null => this.taskWork ?? this.meter.state(Date.now());
  stopRun = (): void => void this.thread?.kill("cancelled", "mcp stop");

  /** počet běhů: podle něj pozná hotová úloha, jestli se mezitím nezačalo pracovat na něčem jiném */
  get used(): number {
    return this.runs;
  }
  /** uvolní zakázku pro úlohu ve vlastním procesu */
  async release(): Promise<void> {
    await this.close();
    this.reload = true;
  }
  /** úloha, která právě píše do složky této zakázky */
  private held(): ToolResult | null {
    if (this.x.task) return null;
    const t = taskHolding(this.x.store ?? this.outDir, this.outDir);
    return t && { text: tr("Na této zakázce právě pracuje úloha {0} – nejdřív počkej na její výsledek: nástroj stav, task=\"{0}\" (zrušit: stop=true).", t.id), isError: true };
  }
  task = async (a: { task?: string; wait?: number; stop?: boolean }, current: McpEngine) => (await import("../w28uloha/mcp-task")).askTask(this, this.a, a, current);
  outcome = async (name: OutcomeTool, args: Json, current: McpEngine) => {
    const long = await (await import("../w28uloha/mcp-task")).startTask(this, this.a, name, args, current); // vlna 28 (AG28-06): vlastní proces
    if (long) return long;
    let next: McpEngine | undefined;
    const { runOutcome } = await import("../w28agenti/outcome");
    const r = await runOutcome(name, args, { io: this.io, args: this.a, adopt: async (e) => void (next = e) }, current instanceof NodeMcpEngine ? current : this);
    return { ...r, ...(next ? { next } : {}) };
  };
  live = (a: McpLiveArgs) => mcpLive(a, this.io, this.outDir);
  answer = (text: string) => mcpAnswer(text, this.io, this.outDir, this.version);
  async start(kind: string | undefined, title: string | undefined, extra: McpStartExtra = {}): Promise<ToolResult> {
    const held = this.held();
    if (held) return held;
    const { startJobFile } = await import("./start");
    const words = [...(kind ? [kind] : []), ...(title ? [title] : [])];
    let s: ReturnType<typeof startJobFile>;
    // kolo 17 (mcpd, AG17-05): běžící zakázka s touž výstupní složkou = pokračování, ne chyba (w25mcpd17/mcp-continue.ts)
    const mc = await import("../w25mcpd17/mcp-continue");
    const cont = mc.mcpContinueJob(this.io.cwd, this.outDir);
    if (cont) {
      await this.thread?.close().catch((bug0) => quiet(bug0, "mcp.start", undefined));
      this.thread = null;
      this.saved = null;
      this.pendingOpen = null;
      this.bound = false;
      const st = await this.exec("", { strict: false, formats: "none", share: false });
      return { text: `${mc.mcpContinueText(cont, { kind, title }, policyLang(this.a.lang))}\n\n${st.text}`, isError: st.isError, agent: st.agent };
    }
    try {
      // vlna 25 kolo 4 (hook2): běžící zakázku nikdo nepřepíše (kit.marker-overwrite)
      await (await import("../w25hook2/start-guard")).guardStart({ cwd: this.io.cwd, env: this.io.env, version: this.version, out: this.outDir, via: "mcp" });
      const open = extra.open ? await (await import("../w26gui/open-share-file")).materializeShare(extra.open, this.io, this.outDir) : undefined;
      const sa = { cmd: "start" as const, words, out: this.outDir, json: false, lang: this.a.lang, ...(open ? { open } : {}) };
      s = open ? (await import("../w25hook2/start-open")).startOpenFile(sa, this.io.cwd) : startJobFile(sa, this.io.cwd);
    } catch (e) {
      return { text: e instanceof UsageError || extra.open ? (e as Error).message : String(e), isError: true, ...(mc.mcpBlockedStartP(this.io.cwd) ? { pLine: mc.mcpBlockedStartP(this.io.cwd)! } : {}) };
    }
    const file = path.resolve(this.io.cwd, s.result.file);
    const report = (await import("../w25f/job-report-lock")).reportSnapshot(this.io.env, { version: this.version, defaultUrl: (await import("../issue-report")).CAD_ISSUE_ENDPOINT }); // kolo 6: snímek hlášení
    const marker = writeJobMarker(this.io.cwd, { job: s.result.job, kind: s.result.kind, out: this.outDir, file, cli: cliPath(this.io.entry), node: process.execPath, started: new Date().toISOString(), report });
    // vlna 25 kolo 3 (hook): hák kitu aktivní? jinak varování v odpovědi + hlášení kit.hook-missing
    const kit = await (await import("../w25hook/kit-hook-check")).kitCheckOnStart({ cwd: this.io.cwd, env: this.io.env, version: this.version, markerFile: marker });
    // nová zakázka = čistá relace s dokumentem zakázky
    await this.thread?.close().catch((bug0) => quiet(bug0, "mcp.start.2", undefined));
    this.thread = null;
    this.saved = null;
    this.pendingOpen = file;
    // vlna 26 (PL26-05): zadání uživatele rovnou jako první řádek zakázky (uvozovky v textu → typografické, příkaz je má kolem)
    const brief = extra.brief?.replace(/"/g, "”").replace(/\s*[\r\n]+\s*/g, " ").trim();
    const opened = await this.exec(brief ? `zadání "${brief}"` : "", { strict: false, formats: "none", share: false });
    return { text: `${kit.length ? kit.join("\n") + "\n\n" : ""}${s.text}\n\n${opened.text}`, isError: opened.isError, agent: opened.agent, ...(opened.structured ? { structured: opened.structured } : {}) };
  }

  async exec(script: string, o: McpExecOpts): Promise<ToolResult> {
    const held = this.held();
    if (held) return held;
    if (this.reload) {
      const f = path.join(this.outDir, SESSION_FILE);
      if (fs.existsSync(f)) this.saved = new Uint8Array(fs.readFileSync(f));
      this.reload = false;
    }
    // vlna 25 kolo 8 (jobfix, ver7 N5): nový proces serveru naváže zakázku z výstupní složky (relace / dokument zakázky)
    const bound = this.bindJob();
    let fresh = false;
    if (!this.thread || this.thread.dead) {
      this.thread = this.spawn();
      fresh = true;
    }
    const open = this.pendingOpen ? [this.pendingOpen] : [];
    const liveBox = await (await import("../w26gui/live-cmd")).liveForRun(this.io, true).catch((bug0) => quiet(bug0, "mcp.liveBox", null)); // vlna 26 (M26-01)
    this.x.onScript?.(script);
    this.meter.script(script, Date.now());
    this.readyList = [];
    const cp = o.fromPoint ? (await import("../w26pohyb/continue-store")).loadPoint(this.outDir, script) : null;
    const from = cp && !("error" in cp) ? cp : null;
    const req: JobRequest = {
      script: from?.script ?? script,
      ...(from ? { cont: { text: script, line: from.point.line, next: from.point.next } } : {}),
      ...(liveBox ? { liveBox } : {}),
      lang: this.a.lang,
      strict: o.strict,
      open,
      formats: o.formats,
      allDocs: !!o.allDocs,
      noOutputOnError: false,
      share: o.share ? { view: o.share, days: 10 } : false,
      inputs: { kind: "dirs", roots: [this.io.cwd, this.outDir, ...(this.x.roots ?? [])], explicit: open },
      out: { kind: "dir", dir: this.outDir },
      resume: from?.point.state ?? (fresh ? this.saved : null),
      saveSession: true,
      lives: true,
      allowEmpty: true,
      runId: `m${++this.runs}`,
      ...(await import("../w25obejit18/agent-job")).agentJobReq(this.io.cwd), // kolo 18 (OB18-05): zakázka ze značky
      ...(o.jobOutputs ? { jobOutputs: true } : {}),
      ...(o.aliasPrior ? { aliasPrior: true } : {}),
    };
    const timeout = this.a.timeout;
    const outcome = await this.thread.run(req, { deadline: timeout > 0 ? Date.now() + timeout * 1000 : null, timeoutSec: timeout, ...(this.x.task && this.a.auto?.time && timeout > 0 ? { extendTo: Date.now() + AUTO_CAP_SEC * 1000 } : {}), lang: this.a.lang });
    setLang(this.a.lang);
    if (this.thread.dead) this.thread = null;
    if (outcome.kind === "failed") return { text: `mcad: ${outcome.error}`, isError: true };
    if (outcome.kind === "done") {
      this.pendingOpen = null;
      if (outcome.session) {
        this.saved = outcome.session;
        try {
          fs.writeFileSync(path.join(this.outDir, SESSION_FILE), outcome.session);
          (await import("../w25hook2/out-ledger")).recordOutput(this.outDir, SESSION_FILE, (await import("../w25hook2/out-ledger")).sha256(outcome.session)); // vlna 25 kolo 4 (hook2)
        } catch (bug0) {
          noteBug(bug0, "mcp.exec");
          /* relace zůstane v paměti */
        }
      }
    }
    const lines = await this.autoReport(outcome.report, script, open);
    o.onReport?.(outcome.report);
    (await import("../w25msg4/carry-handover")).carryHandoverVerdicts(outcome.report, this.outDir); // kolo 13 (msg4): J stavu po předání
    const fin = finalizeReport(outcome.report, { budget: 2048, ...(o.full ? { full: true } : {}) });
    const over = (await import("../w25mcpd17/mcp-full")).mcpOverflowLines(fin, this.outDir, !!o.full); // kolo 17 (mcpd, AG17-06)
    // vlna 25 kolo 8 (r24s): předávací zpráva MCADu (predani.txt) i v odpovědi nástroje run
    const hb = (await import("../w25h/answer-check")).handoverAfterRun(outcome.report, null, this.outDir, this.io.cwd);
    const qr = await (await import("../w26gui/share-qr-out")).shareQrs(outcome.report, this.outDir, this.io.cwd); // vlna 26: QR odkazů
    lines.push(...qr.lines);
    if (liveBox) lines.push(...outcome.report.entries.filter((e) => e.code === "live.joined" || e.code === "live.left").map((e) => `ℹ ${e.text}`));
    const images = [...qr.qrs.map((q) => q.png), ...(await import("../w28vazba/mcp-obrazky")).spotImages(outcome.report, this.outDir)]; // ZV28-08: místa chyb
    const text = [...(bound ? [bound] : []), (o.full ? (fin.full ?? fin.protocol) : fin.protocol).replace(/\n+$/, ""), ...over, ...lines, ...(hb ? [hb] : [])].join("\n");
    return { text, isError: !fin.ok || !!fin.stopped, agent: fin.agent ?? null, structured: runStructured(outcome.report, fin.agent), ...(images.length ? { images } : {}) };
  }

  private bound = false; // kolo 17 (mcpd): start s pokračováním ho nuluje – naváže relaci zakázky
  /** první běh procesu bez `start`: zakázka ze značky / zálohy se shodnou výstupní složkou → relace nebo dokument zakázky */
  private bindJob(): string | null {
    if (this.bound) return null;
    this.bound = true;
    if (this.saved || this.pendingOpen || this.thread) return null;
    try {
      const m = mcpBoundJob(this.io.cwd, this.outDir);
      const r = m ? mcpResume(m, this.outDir, SESSION_FILE) : null;
      if (!r) return null;
      if (r.session) this.saved = r.session;
      if (r.open) this.pendingOpen = r.open;
      return r.line;
    } catch (bug0) {
      noteBug(bug0, "mcp.bindJob");
      return null;
    }
  }

  private async autoReport(report: RunReport, script: string, open: string[]): Promise<string[]> {
    void countAgentRun(report, "mcp", { env: this.io.env, version: this.version });
    try {
      const rep = await this.reporter();
      const { reportRun } = await import("./auto-report-cli");
      const res = await reportRun(rep, report, script, "mcp", open.map((f) => path.basename(f)));
      return res?.lines ?? [];
    } catch (e) {
      return [tr("ℹ automatické hlášení selhalo: {0}", (e as Error).message)];
    }
  }

  async kitCheck(): Promise<string[]> {
    return (await import("../w25hook/kit-hook-check")).kitCheckOnCall({ cwd: this.io.cwd, env: this.io.env, version: this.version });
  }

  async report(text: string): Promise<ToolResult> {
    const rep = await this.reporter();
    if (!rep) return { text: tr("mcad: automatické hlášení je vypnuté (testovací prostředí) – hotové hlášení pošlete: mcad report --input report.json"), isError: true };
    const { frictionRun, reportRun } = await import("./auto-report-cli");
    const res = await reportRun(rep, frictionRun(text, this.a.lang), `nahlásit "${text}"`, "mcp");
    const lines = res?.lines ?? [];
    const head = res?.sent ? tr("✓ zádrhel nahlášen (odesláno {0})", res.sent) : tr("✓ zádrhel je ve frontě hlášení ({0} neodeslaných) – odešle se příště nebo mcad report --flush", rep.pending);
    return { text: [head, ...lines].join("\n") };
  }

  async close(): Promise<void> {
    await this.thread?.close().catch((bug0) => quiet(bug0, "mcp.close", undefined));
    this.thread = null;
  }
}

/** `mcad mcp`: smyčka stdio do konce vstupu (kód 0) */
export async function mcpMain(a: McpArgs, io: Io, input: NodeJS.ReadableStream = process.stdin, engine?: McpEngine): Promise<number> {
  const eng = engine ?? new NodeMcpEngine(io, a);
  // stdout patří jen JSON-RPC
  const saved = { log: console.log, info: console.info, debug: console.debug };
  console.log = console.info = console.debug = (...x: unknown[]) => io.stderr(x.map(String).join(" "));
  io.stderr(tr("mcad mcp {0}: MCP server na stdio (výstupní složka {1}) · {2}", eng.version, a.out, rulesStamp()));
  const rl = readline.createInterface({ input, crlfDelay: Infinity, terminal: false });
  let chain: Promise<void> = Promise.resolve();
  const send = (m: Json | null) => {
    if (m) io.stdout(JSON.stringify(m));
  };
  const server = new McpServer(eng, a.lang, a.wait, send);
  rl.on("line", (line) => {
    const t = line.trim();
    if (!t) return;
    chain = chain.then(async () => {
      let msg: unknown;
      try {
        msg = JSON.parse(t);
      } catch {
        send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
        return;
      }
      if (Array.isArray(msg)) {
        const out = (await Promise.all(msg.map((m) => server.handle(m)))).filter((x): x is Json => !!x);
        if (out.length) io.stdout(JSON.stringify(out));
        return;
      }
      send(await server.handle(msg));
    });
  });
  await new Promise<void>((resolve) => rl.once("close", () => resolve()));
  await chain;
  await server.close();
  await eng.close();
  Object.assign(console, saved);
  return 0;
}

