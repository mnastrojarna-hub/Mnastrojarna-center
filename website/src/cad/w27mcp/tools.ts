/**
 * Nástroje vzdáleného MCP serveru MCADu (vlna 27, PL26-01). Server je bezstavový a nepočítá geometrii: nástroje, které dělají
 * totéž co místní `mcad mcp` (start, stav, nahlasit), se jmenují stejně; ostatní místní (run, export, predat…) tu nejsou
 * a volání vysvětlí proč. Pravidla vynucuje kód: odkaz se nevydá na skript s chybou, `verified` je vždy 0 a výsledek
 * z prohlížeče se předává jen jako „hlásí prohlížeč“.
 */
import { AGENT_GUIDE } from "../agent-guide";
import { AGENT_CHEATSHEET } from "../agent-cheatsheet";
import { agentPathScript } from "../agent-path";
import { AGENT_RULES_URL, AGENT_STRICT_POLICY, rulesStamp } from "../agent-strict-policy";
import { helpIndex, slug } from "../help/search-corpus";
import { searchAnswer } from "../help/answer";
import { setLang } from "../i18n";
import { JOB_KINDS, type JobKind } from "../job";
import { jobStartText, newJob } from "../job-start";
import type { LiveStore } from "../live/php";
import { encodeQr } from "../qr";
import { qrPng } from "../w26gui/image-file";
import { checkScript, type CheckResult } from "./check";
import { getResult, inlineLink, jobLink, loadScriptJob, newJobCode, parseScriptLink, putJob, isJobCode, type JobResult, type ScriptJob } from "./link";
import type { Verdict } from "../w28vazba/zaver-vypoctu";
import { workJson, workLine, workText } from "../w28vazba/prubeh";
import { TX, RLANGS, type RLang } from "./texts";
import { calcPlan, calcSchema, calcText, isRemoteCalc, REMOTE_CALC, type RemoteCalc } from "../w28agenti/calc"; // AG28-10: výpočty jako samostatné nástroje
import { isRemoteOutcome, REMOTE_OUTCOME, remoteOutcomeSchema, remoteOutcomeText, remotePlan, type RemoteOutcome } from "../w28agenti/remote"; // vlna 28 (AG28-03): názvy podle výsledku
import { noteBug, quiet } from "../w28hlaseni/quiet";

export type Json = Record<string, unknown>;
export type ToolOut = { text: string; structured: Json; png?: Uint8Array; isError?: boolean; /** přepočet čeká nebo běží od [ms] – není to chyba, do hlášení jde až zaseknutý */ pending?: { running: boolean; at: number }; /** stav do hlavičky J */ head: Head; /** výsledek kontroly pro hlášení (podruhé se nepočítá) */ check?: CheckResult };
type Head = { cmd: "ok" | "fail"; open: number; link?: boolean; next: string };

/** nejdelší čekání nástroje `stav` [s] – odpověď musí projít předávacím skriptem webu i bránou */
export const WAIT_MAX = 20;
/** ZV28-04: počká, než výpočet na stránce skončí nebo čas vyprší; volá se mimo frontu nástrojů, ať neblokuje ostatní */
export async function waitForResult(store: LiveStore, args: Json, stepMs = 3000): Promise<void> {
  const sec = typeof args.wait === "number" ? Math.min(WAIT_MAX, Math.max(0, args.wait)) : 0;
  const raw = typeof args.code === "string" ? args.code.trim() : "";
  const l = isJobCode(raw) ? { code: raw } : parseScriptLink(raw);
  if (!sec || !l || !("code" in l)) return;
  for (const until = Date.now() + sec * 1000; ; ) {
    const r = await getResult(store, l.code).catch((bug0) => quiet(bug0, "tools.wait", null));
    const rest = until - Date.now();
    if (!r || (r.state !== "waiting" && r.state !== "running") || rest <= 0) return;
    await new Promise((f) => setTimeout(f, Math.min(stepMs, rest)));
  }
}

export const REMOTE_TOOLS = [...REMOTE_OUTCOME, ...REMOTE_CALC, "start", "hledat", "navod", "kontrola_zapisu", "otevrit", "stav", "odkaz", "nahlasit"] as const;
export type RemoteTool = (typeof REMOTE_TOOLS)[number];
/** nástroje místního serveru, které vzdálený nemá – volání dostane vysvětlení, ne holé „neznámý nástroj“ */
export const LOCAL_ONLY = ["inspect_step_file", "run", "export", "vykres", "kontrola", "vyrobitelnost", "predat", "sdilet", "odpoved", "live"] as const;

export type ToolDeps = {
  store: LiveStore;
  site: string;
  now(): number;
  /** hlášení zádrhelu od asistenta; vrací id nebo null (příjem nedostupný) */
  report(text: string): Promise<string | null>;
};

/* ───────────────────────── definice ───────────────────────── */
const str = (description: string, extra: Json = {}) => ({ type: "string", description, ...extra });
const LANG = { type: "string", enum: [...RLANGS], description: "jazyk odpovědi / answer language (cs, en, de)" };
const obj = (properties: Json, required: string[] = []): Json => ({ type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: false });
/** pole, která nese každá strojová odpověď */
const COMMON = {
  ok: { type: "boolean", description: "volání splnilo účel / the call did what was asked" },
  verified: { type: "boolean", const: false, description: "vždy false: tento server model nepočítá / always false: this server does not compute the model" },
  next: { type: "string", description: "další krok / next step" },
};
const out = (p: Json, required: string[] = []): Json => ({ type: "object", properties: { ...COMMON, ...p }, required: ["ok", "verified", "next", ...required] });
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const ISSUES = { type: "array", items: { type: "object", properties: { line: { type: "integer" }, level: { type: "string", enum: ["error", "warning", "note"] }, code: { type: "string" }, text: { type: "string" }, source: { type: "string" }, fix: { type: "string" } }, required: ["line", "level", "code", "text"] } };
const SCRIPT = str("textové příkazy MCADu, jeden na řádek / MCAD text commands, one per line");

/** pořadí je stálé (klienti seznam ukládají do mezipaměti) */
export function remoteToolDefs(): Json[] {
  return [
    ...[...REMOTE_OUTCOME, ...REMOTE_CALC].map((name) => ({
      name,
      ...(isRemoteCalc(name) ? calcText(name) : remoteOutcomeText(name)),
      inputSchema: isRemoteCalc(name) ? calcSchema(name, LANG) : remoteOutcomeSchema(name, LANG),
      outputSchema: out({ status: { type: "string", enum: ["link_ready", "needs_input"] }, url: { type: "string" }, code: { type: "string" }, expires: { type: "string" }, returns_result: { type: "boolean" }, script: { type: "string" }, assumed: { type: "array", items: { type: "string" } }, repaired: { type: "array", items: { type: "string" } }, missing: { type: "array", items: { type: "string" } }, part: { type: ["object", "null"] }, issues: ISSUES }, ["status"]),
      annotations: { title: `MCAD: ${name.replace(/_/g, " ")}`, readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    })),
    {
      name: "start",
      title: "zakázka začít / job start",
      description:
        "Use this when you are going to write an MCAD script yourself, because the shape or the job does not fit the tools above. Returns the binding rules, the mandatory guide chapters and a script template. Not needed for the create tools. | Jen když píšeš skript sám: pravidla, povinné kapitoly návodu a vzor skriptu.",
      inputSchema: obj({ kind: { type: "string", enum: ["model", "výkres", "sestava", "překreslení", "drawing", "assembly", "redraw"], description: "druh úlohy / kind of job (default model)" }, title: str("název dílu / part name, without customer data", { maxLength: 120 }), lang: LANG }),
      outputSchema: out({ kind: { type: "string" }, rules: { type: "string" }, rules_url: { type: "string" }, template: { type: "string" } }, ["rules", "template"]),
      annotations: { title: "MCAD: job start", ...RO },
    },
    {
      name: "hledat",
      title: "hledat v nápovědě / search help",
      description: "Use this to find the exact MCAD command syntax (feature, dimension, drawing, 2D command) before writing a script. | Najde přesný zápis příkazu v návodu, tabulce příkazů, taháku a příručce.",
      inputSchema: obj({ query: str("co hledáš, např. „závit“ / what to look for, e.g. “thread”", { minLength: 2, maxLength: 200 }), lang: LANG }, ["query"]),
      outputSchema: out({ query: { type: "string" }, hits: { type: "array", items: { type: "object", properties: { title: { type: "string" }, source: { type: "string" }, text: { type: "string" }, commands: { type: "array", items: { type: "string" } } }, required: ["title", "text"] } } }, ["hits"]),
      annotations: { title: "MCAD: search help", ...RO },
    },
    {
      name: "navod",
      title: "návod a tahák / guide and cheat sheet",
      description: "Use this to read the MCAD cheat sheet, the full rules or one chapter of the guide. Without a topic it returns the cheat sheet and the list of chapters. | Tahák, pravidla nebo kapitola návodu.",
      inputSchema: obj({ tema: str("tahak | pravidla | název kapitoly / cheatsheet | rules | chapter title", { maxLength: 200 }), lang: LANG }),
      outputSchema: out({ topic: { type: "string" }, chapters: { type: "array", items: { type: "string" } } }, ["topic"]),
      annotations: { title: "MCAD: guide", ...RO },
    },
    {
      name: "kontrola_zapisu",
      title: "kontrola zápisu skriptu / script syntax check",
      description:
        "Use this on an MCAD script you wrote, before otevrit (the create tools check their script themselves). Runs the same parser as MCAD and really executes 2D drafting commands; it does not compute 3D geometry. Fix the script until there are 0 errors. | Přesná kontrola zápisu stejným parserem; 2D příkazy skutečně provede, 3D těleso nepočítá.",
      inputSchema: obj({ script: SCRIPT, lang: LANG }, ["script"]),
      outputSchema: out({ syntax_ok: { type: "boolean" }, commands: { type: "integer" }, errors: { type: "integer" }, warnings: { type: "integer" }, issues: ISSUES }, ["syntax_ok", "errors", "warnings", "issues"]),
      annotations: { title: "MCAD: syntax check", ...RO },
    },
    {
      name: "otevrit",
      title: "otevřít a přepočítat v MCADu / open and compute in MCAD",
      description:
        "Use this for a script you wrote, once it passes kontrola_zapisu. Stores an encrypted copy of the script and returns a link and QR code; the link stops working after 10 days. When the user opens it, MCAD computes the script in the browser and shows the 3D model, drawings and log. Anyone with the link can see the content. A script with errors gets no link. | Odkaz a QR, který skript v prohlížeči sám přepočítá.",
      inputSchema: obj({ script: SCRIPT, title: str("název pro člověka / title shown to the user", { maxLength: 120 }), lang: LANG }, ["script"]),
      outputSchema: out({ url: { type: "string" }, code: { type: "string" }, expires: { type: "string" }, returns_result: { type: "boolean" }, issues: ISSUES }),
      annotations: { title: "MCAD: open in browser", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    {
      name: "stav",
      title: "zakázka stav / job status",
      description: "Use this after the user has opened an MCAD link from any of these tools. Returns the real result computed by MCAD in the browser (log, errors, files) or says that nobody has opened it yet. While it is computing: percent, remaining time and whether to wait; `wait` holds the answer until it is done. | Skutečný výsledek přepočtu z prohlížeče, nebo že odkaz ještě nikdo neotevřel.",
      inputSchema: obj({ code: str("kód nebo celý odkaz, který vrátil některý nástroj / code or link returned by any of these tools", { maxLength: 8000 }), wait: { type: "integer", minimum: 0, maximum: WAIT_MAX, description: "kolik sekund na výsledek počkat / seconds to wait for the result (default 0)" }, lang: LANG }, ["code"]),
      outputSchema: out({ state: { type: "string", enum: ["waiting", "running", "done", "failed", "unknown", "unavailable"] }, verdict: { type: "string", enum: ["passed", "open", "failed"], description: "jen po doběhnutí / only when finished: prošel, prošel s otevřenými body, neprošel" }, progress: { type: "object", description: "jen running / only while running: percent, remaining_s (null = neznámo / unknown), wait, ask_again_s" }, browser_reports: { type: "object" } }, ["state"]),
      annotations: { title: "MCAD: job status", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    {
      name: "odkaz",
      title: "QR kód odkazu / link QR code",
      description: "Use this to make a QR code for an existing MCAD link (shared model or drawing, live session, script link) and to learn what kind of link it is. Accepts only links on mnastrojarna.cz; it does not open the link. | QR kód a druh existujícího odkazu MCADu.",
      inputSchema: obj({ url: str("odkaz na mnastrojarna.cz / link on mnastrojarna.cz", { maxLength: 2000 }), lang: LANG }, ["url"]),
      outputSchema: out({ url: { type: "string" }, kind: { type: "string", enum: ["script", "share", "live", "cloud", "page"] } }),
      annotations: { title: "MCAD: link QR code", ...RO },
    },
    {
      name: "nahlasit",
      title: "nahlásit / report",
      description: "Use this to report an MCAD error or missing feature to its developers. Secrets and contacts are masked; do not include customer data. | Nahlásí chybu nebo zádrhel MCADu; tajemství a kontakty se zamaskují.",
      inputSchema: obj({ text: str("co nešlo a nejmenší příkaz, na kterém se to ukáže / what failed, with the smallest command", { minLength: 3, maxLength: 4000 }), lang: LANG }, ["text"]),
      outputSchema: out({ delivered: { type: "boolean" }, id: { type: "string" } }, ["delivered"]),
      annotations: { title: "MCAD: report a problem", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
  ];
}

/* ───────────────────────── společné kousky ───────────────────────── */
/** řádky J / P / MCAD-RULES – tvar jako místní server; `verified=0` natvrdo */
export function headLines(h: Head, lang: RLang): string {
  return [
    `J job=none verified=0 open=${h.open} missing=0 cmd=${h.cmd} solid=unchecked origin=undetermined export=none link=${h.link ? "unverified" : "none"} rev=-`,
    `P ${h.next}`,
    `${rulesStamp()} · ${AGENT_RULES_URL[lang]}`,
  ].join("\n");
}

/** v odpovědi nesmí cizí text (skript, výsledek z prohlížeče) vypadat jako hlavička serveru */
const quoteLines = (s: string): string => s.split(/\r?\n/).map((l) => `│ ${l}`).join("\n");

function checkText(r: CheckResult, lang: RLang): string {
  const t = TX[lang];
  const mark = { error: "✗", warning: "⚠", note: "ℹ" } as const;
  const total = r.counts.errors + r.counts.warnings + r.counts.notes;
  return [
    r.ok ? `✓ ${t.checkOk(r.commands)}` : `✗ ${t.checkBad(r.counts.errors)}`,
    t.counts(r.counts.errors, r.counts.warnings, r.draft.run),
    ...r.entries.map((e) => `${mark[e.level]} ${e.line ? `L${e.line} ` : ""}[${e.code}] ${e.text}${e.source ? `\n    │ ${e.source}` : ""}${e.fix ? `\n    ? ${e.fix}` : ""}`),
    ...(total > r.entries.length ? [t.more(total - r.entries.length)] : []),
    t.notComputed,
  ].join("\n");
}

const KINDS: Record<string, JobKind> = { model: "model", výkres: "drawing", drawing: "drawing", sestava: "assembly", assembly: "assembly", překreslení: "redraw", redraw: "redraw" };
const START: Record<RLang, (k: JobKind, title: string) => string> = {
  cs: (k, title) => `zakázka začít ${{ model: "model", drawing: "výkres", assembly: "sestava", redraw: "překreslení" }[k]} "${title}"`,
  en: (k, title) => `job start ${k} "${title}"`,
  de: (k, title) => `auftrag beginnen ${{ model: "modell", drawing: "zeichnung", assembly: "baugruppe", redraw: "nachzeichnen" }[k]} "${title}"`,
};
const clean = (s: string) => s.replace(/["„“”\r\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);

/** vzor skriptu podle druhu úlohy – každý prochází kontrolou zápisu (tools.test.ts) */
export function template(kind: JobKind, title: string, lang: RLang): string {
  const name = clean(title);
  if (kind === "drawing" || kind === "redraw") {
    const n = name || { cs: "Rám", en: "Frame", de: "Rahmen" }[lang];
    return [`2d nový "${n}" mm`, "2d obdélník 0,0 120,80", "2d kružnice 60,40 10", "2d dimlinear 0,0 120,0 60,-12", "2d dimlinear 0,0 0,80 -12,40"].map((l) => (lang === "cs" ? l : TRANSLATE_2D[lang](l))).join("\n");
  }
  const [, ...rest] = agentPathScript(lang);
  const n = name || { cs: "Deska", en: "Plate", de: "Platte" }[lang];
  return [START[lang](kind === "assembly" ? "model" : kind, n), ...rest].join("\n");
}
const swap = (pairs: [RegExp, string][]) => (l: string) => pairs.reduce((s, [a, b]) => s.replace(a, b), l);
const TRANSLATE_2D: Record<"en" | "de", (l: string) => string> = {
  en: swap([[/nový/, "new"], [/obdélník/, "rectangle"], [/kružnice/, "circle"]]),
  de: swap([[/nový/, "neu"], [/obdélník/, "rechteck"], [/kružnice/, "kreis"]]),
};

/** kapitoly návodu (nadpisy ## a ###) */
let chapterCache: { title: string; text: string }[] | null = null;
export function guideChapters(): { title: string; text: string }[] {
  if (chapterCache) return chapterCache;
  const res: { title: string; text: string }[] = [];
  for (const block of AGENT_GUIDE.split(/^(?=##\s)/m)) {
    const m = /^##\s+(.+)/.exec(block);
    if (m) res.push({ title: m[1].trim(), text: block.trim() });
  }
  return (chapterCache = res);
}
const CHAPTER_MAX = 24_000;

/* ───────────────────────── odkazy ───────────────────────── */
/** jen odkazy na vlastní web (žádné QR na cizí adresu – jinak by šlo pod jménem MCADu šířit cokoli) */
export function linkKind(text: string): { url: string; kind: "script" | "share" | "live" | "cloud" | "page" } | null {
  let u: URL;
  try {
    u = new URL(text.trim());
  } catch (bug0) {
    noteBug(bug0, "tools.linkKind");
    return null;
  }
  if (u.protocol !== "https:" || !/^(www\.)?mnastrojarna\.cz$/.test(u.hostname) || u.port || u.username || u.password) return null;
  const p = u.pathname.replace(/\/+$/, "");
  const cad = /^(\/(en|de))?\/cad$/.test(p);
  const kind = parseScriptLink(u.hash) ? "script" : /#c=/.test(u.hash) ? "cloud" : /\/l$/.test(p) || /[?&]zive=1/.test(u.search) || /^#l=/.test(u.hash) ? "live" : (cad || /\/s$/.test(p)) && u.hash.length > 1 ? "share" : "page";
  return { url: u.href, kind };
}

/* ───────────────────────── volání ───────────────────────── */
const fail = (text: string, lang: RLang, next = TX[lang].next.error): ToolOut => ({ text: `✗ ${text}`, structured: { ok: false, verified: false, next }, isError: true, head: { cmd: "fail", open: 0, next } });

export const langOf = (args: Json, fallback: RLang): RLang => (RLANGS.includes(args.lang as RLang) ? (args.lang as RLang) : fallback);

/** jedno volání nástroje; jazyk textů enginu je globální, proto volající volání řadí za sebe (server.ts) */
export async function callRemoteTool(name: RemoteTool, args: Json, fallback: RLang, d: ToolDeps): Promise<ToolOut> {
  const lang = langOf(args, fallback);
  const t = TX[lang];
  setLang(lang);
  if (isRemoteOutcome(name) || isRemoteCalc(name)) return outcomeCall(name, args, lang, d);
  const def = remoteToolDefs().find((x) => x.name === name)!;
  const bad = badArg(def.inputSchema as Json, args);
  if (bad) return fail(t.param(bad[0], bad[1]), lang);
  const s = (k: string) => (typeof args[k] === "string" ? (args[k] as string) : "");
  switch (name) {
    case "start": {
      const kind = KINDS[s("kind") || "model"];
      const script = template(kind, s("title"), lang);
      const text = [
        t.limits,
        "",
        ...jobStartText(newJob(kind, clean(s("title")) || undefined, d.now()), lang).slice(1), // 1. řádek („zakázka … začata“) by tvrdil, že zakázka běží
        "",
        t.template,
        "```mcad",
        script,
        "```",
      ].join("\n");
      return { text, structured: { ok: true, verified: false, next: t.next.start, kind: JOB_KINDS.includes(kind) ? kind : "model", rules: rulesStamp(), rules_url: AGENT_RULES_URL[lang], template: script }, head: { cmd: "ok", open: 0, next: t.next.start } };
    }
    case "hledat": {
      const a = searchAnswer(s("query"), lang, 6000);
      const hits = a.sections.map((x) => ({ title: [x.chunk.title, x.chunk.sub].filter(Boolean).join(" › ").slice(0, 160), source: x.chunk.src, text: x.chunk.text.slice(0, 600), commands: x.chunk.cmds.slice(0, 8).map((c) => c.slice(0, 200)) }));
      return { text: hits.length ? a.lines.join("\n") : `${a.lines.join("\n")}\n${t.noHit}`, structured: { ok: hits.length > 0, verified: false, next: t.next.hledat, query: s("query"), hits }, head: { cmd: "ok", open: 0, next: t.next.hledat } };
    }
    case "navod": {
      const q = s("tema").trim();
      const chapters = guideChapters();
      const list = chapters.map((c) => c.title);
      const key = slug(q);
      let text: string;
      let topic: string;
      if (!q || /^(tahak|cheat-?sheet|spickzettel)$/.test(key)) {
        topic = "tahak";
        text = `${AGENT_CHEATSHEET[lang]}\n\n${t.chapters}\n${list.map((c) => `- ${c}`).join("\n")}`;
      } else if (/^(pravidla|rules|regeln)$/.test(key)) {
        topic = "pravidla";
        text = AGENT_STRICT_POLICY[lang];
      } else {
        const hit = chapters.find((c) => slug(c.title) === key) ?? chapters.find((c) => slug(c.title).includes(key));
        if (!hit) return { ...fail(`${t.noChapter(q.slice(0, 80))}\n${t.chapters}\n${list.map((c) => `- ${c}`).join("\n")}`, lang, t.next.navod) };
        topic = hit.title;
        text = hit.text.length > CHAPTER_MAX ? `${hit.text.slice(0, CHAPTER_MAX)}\n…` : hit.text;
      }
      return { text, structured: { ok: true, verified: false, next: t.next.navod, topic, chapters: list }, head: { cmd: "ok", open: 0, next: t.next.navod } };
    }
    case "kontrola_zapisu": {
      const r = await checkScript(s("script"), lang);
      const next = r.ok ? t.next.open : t.next.fix;
      return { text: checkText(r, lang), structured: { ok: r.ok, verified: false, next, syntax_ok: r.ok, commands: r.commands, errors: r.counts.errors, warnings: r.counts.warnings, issues: r.entries }, check: r, head: { cmd: r.ok ? "ok" : "fail", open: r.counts.errors + r.counts.warnings, next } };
    }
    case "otevrit": {
      const r = await checkScript(s("script"), lang);
      if (!r.ok) return { text: `✗ ${t.openRefused}\n${checkText(r, lang)}`, structured: { ok: false, verified: false, next: t.next.fix, issues: r.entries }, isError: true, check: r, head: { cmd: "fail", open: r.counts.errors, next: t.next.fix } };
      const title = clean(s("title") || r.title);
      // skript bez zakázky: MCAD by vedl výsledek bez deníku a původu – řádek doplní server a přizná to
      const auto = !r.job && !r.draftFirst; // samostatný 2D výkres zakázku nemá
      const script = auto ? `${START[lang]("model", title || "MCAD")}\n${s("script")}` : s("script");
      const job: ScriptJob = { v: 1, script, title, lang, at: d.now() };
      const code = newJobCode();
      const stored = await putJob(d.store, code, job).catch((bug0) => quiet(bug0, "tools.stored", false));
      const site = lang === "cs" ? d.site : `${d.site}/${lang}`;
      const url = stored ? jobLink(code, site) : await inlineLink(job, site);
      if (!url) return fail(t.openTooBig, lang, t.next.open);
      const expires = new Date(d.now() + 10 * 86_400_000).toISOString().slice(0, 10);
      const text = [`✓ ${t.openHead}`, url, "", t.openTell, stored ? t.openValid : t.openNoStore, ...(auto ? [t.autoJob] : []), ...(r.counts.warnings ? [checkText(r, lang)] : [t.notComputed]), ...(stored ? [`code=${code}`] : [])].join("\n");
      let png: Uint8Array | undefined;
      try {
        png = await qrPng(encodeQr(url, stored ? "M" : "L"), stored ? 8 : 4);
      } catch (bug0) {
        noteBug(bug0, "tools.callRemoteTool");
        /* dlouhý vložený odkaz se do QR nevejde – odkaz stačí */
      }
      const next = t.next.opened;
      return { text, structured: { ok: true, verified: false, next, url, ...(stored ? { code, expires } : {}), returns_result: stored, issues: r.entries }, ...(png ? { png } : {}), head: { cmd: "ok", open: r.counts.warnings, link: true, next } };
    }
    case "stav": {
      const raw = s("code").trim();
      const l = isJobCode(raw) ? { code: raw } : parseScriptLink(raw);
      if (!l) return fail(t.stBad, lang);
      if (!("code" in l)) return { text: t.stInline, structured: { ok: true, verified: false, next: t.next.waiting, state: "unknown" }, head: { cmd: "ok", open: 1, link: true, next: t.next.waiting } };
      const r = await getResult(d.store, l.code).catch((bug0) => quiet(bug0, "tools.r", "down" as const));
      if (r === "down") return { ...fail(t.stDown, lang, t.next.retry), structured: { ok: false, verified: false, next: t.next.retry, state: "unavailable" } };
      if (!r) return { ...fail(t.stNone, lang, t.next.open), structured: { ok: false, verified: false, next: t.next.open, state: "unknown" } };
      return statusOut(r, lang, d.now());
    }
    case "odkaz": {
      const l = linkKind(s("url"));
      if (!l) return fail(t.linkBad, lang);
      let png: Uint8Array | undefined;
      try {
        png = await qrPng(encodeQr(l.url), 8);
      } catch (bug0) {
        noteBug(bug0, "tools.callRemoteTool.2");
        /* moc dlouhý odkaz */
      }
      return { text: `✓ ${l.url}\n${t.linkKind[l.kind]}`, structured: { ok: true, verified: false, next: t.next.link, url: l.url, kind: l.kind }, ...(png ? { png } : {}), head: { cmd: "ok", open: 0, link: true, next: t.next.link } };
    }
    case "nahlasit": {
      const id = await d.report(s("text").trim());
      return { text: id ? `✓ ${t.reported} (${id})` : `⚠ ${t.reportQueued}`, structured: { ok: !!id, verified: false, next: t.next.reported, delivered: !!id, ...(id ? { id } : {}) }, head: { cmd: id ? "ok" : "fail", open: 0, next: t.next.reported } };
    }
  }
}

/** nástroj podle výsledku: skript → kontrola zápisu → odkaz; chybějící údaje se vrátí, nic se nedomýšlí */
async function outcomeCall(name: RemoteOutcome | RemoteCalc, args: Json, lang: RLang, d: ToolDeps): Promise<ToolOut> {
  const t = TX[lang];
  let title = "";
  let again = false;
  // odkaz z dřívějška místo skriptu: uživatel má odkaz, ne příkazy
  if (typeof args.code === "string" && args.code.trim() && !args.script) {
    const raw = args.code.trim();
    const l = isJobCode(raw) ? { code: raw } : parseScriptLink(raw);
    if (!l) return fail(t.stBad, lang);
    const job = await loadScriptJob(d.store, l).catch((bug0) => quiet(bug0, "tools.outcomeCode", "down" as const));
    if (job === "down") return fail(t.stDown, lang, t.next.retry);
    if (!job) return fail(t.stNone, lang, t.next.open);
    const { code: _code, ...rest } = args;
    args = { ...rest, script: job.script };
    title = job.title;
    again = true;
  }
  const p = isRemoteCalc(name) ? calcPlan(name, args) : remotePlan(name, args);
  if ("missing" in p) {
    const part = p.part ? [`part: ${JSON.stringify(p.part)}`] : [];
    return { text: [`✗ ${t.needsInput}`, ...p.missing.map((m) => `- ${m}`), ...part].join("\n"), structured: { ok: false, verified: false, next: t.next.needs, status: "needs_input", missing: p.missing, ...(p.part ? { part: p.part } : {}) }, isError: true, head: { cmd: "fail", open: p.missing.length, next: t.next.needs } };
  }
  const o = await callRemoteTool("otevrit", { script: p.script, title: p.title || title, lang }, lang, d);
  const notes = [...(again && !o.isError ? [t.newCode] : []), ...(p.repairs.length ? [t.repaired, ...p.repairs.map((x) => `- ${x}`)] : []), ...(p.assumed.length ? [t.assumed, ...p.assumed.map((x) => `- ${x}`)] : [])];
  return { ...o, text: [o.text, ...notes, "", "```mcad", p.script, "```"].join("\n"), structured: { ...o.structured, status: o.isError ? "needs_input" : "link_ready", script: p.script, assumed: p.assumed, repaired: p.repairs } };
}

/** déle bez ohlášení stránky = nejspíš ji někdo zavřel nebo uspal telefon */
const GONE_MS = 45_000;
/** výsledek od starší stránky verdikt nenese: zastavený běh pozná podle hlavičky protokolu */
const verdictOf = (r: JobResult): Verdict => r.verdict ?? (r.ok ? "passed" : !r.counts || r.counts.errors > 0 || /^MCAD\/1 STOP/.test(r.text ?? "") ? "failed" : "open");
function statusOut({ shot, ...r }: JobResult, lang: RLang, now: number): ToolOut {
  const t = TX[lang];
  const gone = !!r.work && now - (r.beat ?? 0) > GONE_MS;
  const ago = Math.round((now - (r.beat ?? 0)) / 1000);
  const end = r.state === "failed" ? "failed" : r.state !== "done" ? null : verdictOf(r);
  const bad = end === "failed";
  const next = r.state === "waiting" ? t.next.waiting : r.state === "running" ? (gone ? t.next.open : t.next.running) : r.calc === "bad" ? t.next.calc : bad ? t.next.failed : end === "open" ? t.next.points : t.next.done;
  const lines =
    r.state === "waiting"
      ? [t.stWaiting]
      : r.state === "running"
        ? [...(r.work ? [gone ? t.stGone(ago) : t.stWork, workText(r.work), workLine(r.work)] : [t.stRunning]), ...(r.ready?.length ? [t.stReady, quoteLines(r.ready.join("\n"))] : [])]
        : [
            bad ? `✗ ${t.stFailed}` : end === "open" ? `⚠ ${t.stOpen}` : `✓ ${t.stDone}`,
            ...(r.calc === "bad" ? [t.stCalc] : []),
            ...(r.counts ? [`✓ ${r.counts.ok} · ⚠ ${r.counts.warnings} · ✗ ${r.counts.errors}`] : []),
            t.stUnverified,
            ...(r.text ? [quoteLines(r.text)] : []),
          ];
  return {
    text: lines.join("\n"),
    structured: { ok: r.state === "done" && !bad, verified: false, next, state: r.state === "done" && bad ? "failed" : r.state, ...(end ? { verdict: end } : {}), ...(r.work ? { progress: { ...workJson(r.work), reported_s_ago: ago, page_open: !gone } } : {}), ...(r.state === "done" || r.state === "failed" || r.ready?.length ? { browser_reports: r as unknown as Json } : {}) },
    ...(shot ? { png: Uint8Array.from(atob(shot), (c) => c.charCodeAt(0)) } : {}),
    ...(r.state === "waiting" || r.state === "running" ? { pending: { running: r.state === "running", at: r.beat ?? r.at } } : {}),
    head: { cmd: bad ? "fail" : "ok", open: bad ? Math.max(1, r.counts?.errors ?? 1) : end === "open" ? Math.max(1, r.counts?.warnings ?? 1) : end ? 0 : 1, link: true, next },
  };
}

/** kontrola argumentů podle vlastního inputSchema (typ, výčet, délka, neznámá pole) → [jméno, co se čeká] */
export function badArg(schema: Json, args: Json): [string, string] | null {
  const props = schema.properties as Record<string, { type?: string; enum?: string[]; minLength?: number; maxLength?: number; minimum?: number; maximum?: number }>;
  for (const k of Object.keys(args)) if (!Object.prototype.hasOwnProperty.call(props, k)) return [k.slice(0, 40), Object.keys(props).join(" | ")];
  for (const k of (schema.required as string[] | undefined) ?? []) if (args[k] === undefined || args[k] === null) return [k, "string"];
  for (const [k, v] of Object.entries(args)) {
    const p = props[k];
    if (v === undefined || v === null) continue;
    if (p.type === "integer") {
      if (!Number.isInteger(v) || (v as number) < (p.minimum ?? 0) || (v as number) > (p.maximum ?? Infinity)) return [k, `${p.minimum ?? 0}–${p.maximum ?? "…"}`];
      continue;
    }
    if (typeof v !== "string") return [k, "string"];
    if (p.enum && !p.enum.includes(v)) return [k, p.enum.join(" | ")];
    if (p.maxLength && v.length > p.maxLength) return [k, `≤ ${p.maxLength}`];
    if (p.minLength && v.trim().length < p.minLength) return [k, `≥ ${p.minLength}`];
  }
  return null;
}

/** pro zahřátí pracovníka: sestaví rejstřík nápovědy */
export const warmUp = (lang: RLang) => void helpIndex(lang);

