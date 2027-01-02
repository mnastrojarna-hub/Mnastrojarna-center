/**
 * Vzdálený MCP server MCADu – složení (vlna 27, PL26-01). Vstup Supabase Edge Function je jen `Deno.serve(makeServer(…))`
 * (supabase-cad/functions/mcad-mcp/index.ts); tatáž funkce běží v Node při zkouškách. Jediný tajný údaj není žádný: server
 * používá veřejný klíč příjmu hlášení a úložiště odkazů na webu.
 */
import { submitCadIssue } from "../issue-report";
import { PhpStore } from "../live/php";
import type { LiveStore } from "../live/php";
import { setDevCopy } from "../w25hlaseni19/dev-copy-state";
import { checkScript } from "./check";
import { handleMcp, type McpHandlers } from "./http";
import { Limiter, LIMITS } from "./limits";
import { SITE } from "./link";
import { RemoteReporter, shapeOfMessage } from "./report";
import { callRemoteTool, headLines, LOCAL_ONLY, REMOTE_TOOLS, remoteToolDefs, langOf, waitForResult, type Json, type RemoteTool, type ToolOut } from "./tools";
import { TX, type RLang } from "./texts";
import { quiet } from "../w28hlaseni/quiet";

export type ServerOptions = {
  version: string;
  /** adresa webu (odkazy, úložiště slotů) – jen pro zkoušky jiná než výchozí */
  site?: string;
  store?: LiveStore;
  /** jiný příjem hlášení (zkoušky); null = nehlásit */
  reportUrl?: string | null;
  waitUntil?(p: Promise<unknown>): void;
  now?(): number;
  fetch?: typeof fetch;
};

const acceptLang = (req: Request): RLang => {
  const v = (req.headers.get("accept-language") ?? "").toLowerCase();
  const m = /\b(cs|sk|en|de)\b/.exec(v)?.[1];
  return m === "sk" ? "cs" : ((m as RLang | undefined) ?? "en");
};
/** weby, ze kterých smí server volat přímo prohlížeč; serveroví klienti hlavičku Origin neposílají */
const ORIGINS = /^https:\/\/(?:(?:www\.)?mnastrojarna\.cz|(?:[a-z0-9-]+\.)?(?:claude\.ai|claude\.com|chatgpt\.com|openai\.com))$|^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/;

/** zdroj volání pro limity: předání na webu posílá nevratný otisk, jinak adresa od brány */
const sourceOf = (req: Request): string => {
  const relay = req.headers.get("x-mcad-source") ?? req.headers.get("x-mncad-source");
  if (relay && /^[0-9a-f]{16}$/.test(relay)) return `r:${relay}`;
  return `ip:${(req.headers.get("x-forwarded-for") ?? "?").split(",")[0].trim().slice(0, 64)}`;
};

const b64 = (b: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};

/** která pole nástroje volající poslal: jen jména ze seznamu, hodnoty ani neznámá jména ne */
const FIELDS = ["brief", "part", "parts", "script", "commands", "file", "dir", "name", "author", "drawing_number", "out", "lang", "query", "code", "task", "wait"];
const fieldsOf = (args: Json) => {
  const sent = Object.keys(args ?? {});
  const unknown = sent.filter((k) => !FIELDS.includes(k)).length;
  return ` | pole: ${FIELDS.filter((k) => sent.includes(k)).join(",") || "žádné"}${unknown ? ` +${unknown} neznámých` : ""}`;
};

export function makeServer(o: ServerOptions): (req: Request) => Promise<Response> {
  const now = o.now ?? (() => Date.now());
  const site = (o.site ?? SITE).replace(/\/$/, "");
  const store = o.store ?? new PhpStore(`${site}/cad/share/`, timed(o.fetch ?? fetch, 10_000));
  setDevCopy(null);
  const endpoint = o.reportUrl;
  const reporter = new RemoteReporter({
    version: `mcp-remote ${o.version}`,
    now,
    uuid: () => crypto.randomUUID(),
    submit: endpoint === null ? async (r) => ({ id: r.p_request_id }) : (r) => submitCadIssue(r, { ...(endpoint ? { endpoint } : {}), ...(o.fetch ? { fetch: o.fetch } : {}), timeoutMs: 6_000 }),
    later: (p) => (o.waitUntil ? o.waitUntil(p.catch((bug0) => quiet(bug0, "server.later", undefined))) : void p.catch((bug0) => quiet(bug0, "server.later.2", undefined))),
  });
  const limiter = new Limiter();
  // jazyk textů enginu a relace 2D výkresu jsou globální stav modulů → volání nástrojů běží po jednom
  let chain: Promise<unknown> = Promise.resolve();
  const single = <R>(f: () => Promise<R>): Promise<R> => {
    const p = chain.then(f, f);
    chain = p.catch((bug0) => quiet(bug0, "server.single", undefined));
    return p;
  };
  const toResult = (r: ToolOut, lang: RLang): Json => ({
    content: [{ type: "text", text: `${r.text.replace(/\n+$/, "")}\n\n${headLines(r.head, lang)}` }, ...(r.png ? [{ type: "image", data: b64(r.png), mimeType: "image/png" }] : [])],
    structuredContent: r.structured,
    ...(r.isError ? { isError: true } : {}),
  });
  const h: McpHandlers = {
    serverInfo: { name: "mcad-remote", title: "MCAD", version: o.version, websiteUrl: `${site}/cad`, icons: [{ src: `${site}/cad/agent-kit/icon.png`, mimeType: "image/png", sizes: ["512x512"] }] },
    instructions: (req) => TX[acceptLang(req)].instructions,
    tools: remoteToolDefs,
    known: (n) => (REMOTE_TOOLS as readonly string[]).includes(n),
    notHere: (n, req) => ((LOCAL_ONLY as readonly string[]).includes(n) ? TX[acceptLang(req)].localOnly(n) : null),
    originOk: (x) => ORIGINS.test(x),
    crashed: (e, where) => reporter.crash(where, e),
    call: async (name, args, req) => {
      const fallback = acceptLang(req);
      const lang = langOf(args, fallback);
      const src = sourceOf(req);
      const wait = name === "otevrit" ? limiter.hit(`o|${src}`, LIMITS.open, now()) : name === "nahlasit" ? limiter.hit(`n|${src}`, LIMITS.report, now()) : 0;
      if (wait) return toResult(busy(wait, lang), lang);
      if (name === "stav") await waitForResult(store, args);
      return single(async () => {
        try {
          const r = await callRemoteTool(name as RemoteTool, args, fallback, { store, site, now, report: (t) => reporter.friction(t) });
          // dotaz, jestli už je hotovo, není zádrhel; zádrhel je výpočet, který nedoběhl ani za čtvrt hodiny
          const waits = r.pending && !(r.pending.running && now() - r.pending.at > 15 * 60_000);
          if (!waits && (r.isError || r.structured.ok === false)) await note(name, args, r, lang);
          return toResult(r, lang);
        } catch (e) {
          reporter.crash(`tools/call ${name}`, e);
          const next = TX[lang].next.error;
          return toResult({ text: `✗ ${TX[lang].internal}`, structured: { ok: false, verified: false, next }, isError: true, head: { cmd: "fail", open: 1, next } }, lang);
        }
      });
    },
  };
  /** chyba nástroje → hlášení (tvar příkazu, ne obsah) */
  const note = async (name: string, args: Json, r: ToolOut, lang: RLang) => {
    if (name === "kontrola_zapisu" || (name === "otevrit" && r.structured.issues)) {
      if (typeof args.script === "string") reporter.check(name, r.check ?? (await checkScript(args.script, lang)));
    } else if (name === "hledat") reporter.auto("friction", "mcp.help-miss", `mcp hledat: ${shapeOfMessage(String(args.query ?? ""), "").slice(0, 80)}`, "nápověda najde zápis", "nic nenalezeno");
    else if (name !== "nahlasit") reporter.auto("friction", `mcp.${name}`, `mcp ${name}${fieldsOf(args)}`, "nástroj splní účel", shapeOfMessage(r.text.split("\n")[0], ""));
  };
  const busy = (s: number, lang: RLang): ToolOut => ({ text: `✗ ${TX[lang].busy(s)}`, structured: { ok: false, verified: false, next: TX[lang].busy(s) }, isError: true, head: { cmd: "fail", open: 0, next: TX[lang].busy(s) } });

  return async (req) => {
    try {
      const t = now();
      if (req.method === "GET" && new URL(req.url).searchParams.has("stav")) return Response.json({ ok: true, name: "mcad-remote", version: o.version, tools: REMOTE_TOOLS.length }, { headers: { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } });
      const wait = limiter.hit(sourceOf(req), LIMITS.source, t) || limiter.hit("*", LIMITS.total, t);
      if (wait) return new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32000, message: `Too many requests, retry in ${wait} s` } }), { status: 429, headers: { "Content-Type": "application/json", "Retry-After": String(wait) } });
      return await handleMcp(req, h);
    } catch (e) {
      reporter.crash("http", e);
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32603, message: "Internal error" } }), { status: 500, headers: { "Content-Type": "application/json" } });
    }
  };
}

const timed =
  (f: typeof fetch, ms: number) =>
  (i: string, init?: RequestInit): Promise<Response> =>
    f(i, { ...init, redirect: "error", signal: AbortSignal.timeout(ms) });
