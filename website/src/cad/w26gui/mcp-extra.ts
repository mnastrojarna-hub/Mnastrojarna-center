/**
 * MCP server – celá zakázka jako nástroje (vlna 26, PL26-05 a M26-01). Dřív jen start / run / stav / export / nahlasit;
 * výkres, kontrolu, předání, odkaz s QR, kontrolu odpovědi a živou relaci musel agent skládat z textu návodu.
 * Každý nástroj je tenký: textový příkaz MCADu nebo tatáž funkce jako v CLI – pravidla vynucuje jádro, ne popis nástroje.
 */
import path from "node:path";
import { tr } from "../i18n";
import type { ShareView } from "../cli/args";
import type { AgentState } from "../engine/agent-state";
import type { McpEngine, ToolResult } from "../cli/mcp";
import type { RunReport } from "../engine/protocol-types";
import { planLimits } from "../w28tarify/limit";
import type { LiveOut } from "./live-cmd";

import { DFM_TECHS } from "../w26vyroba/dfm-types";

type Json = Record<string, unknown>;
export const MCP_EXTRA = ["vykres", "kontrola", "vyrobitelnost", "predat", "sdilet", "odpoved", "live"] as const;
export type McpExtraName = (typeof MCP_EXTRA)[number];
export type McpLiveArgs = { action: "start" | "join" | "status" | "link" | "get" | "end"; link?: string; name?: string; edit?: boolean };

const str = (description: string) => ({ type: "string", description });
export function mcpExtraDefs(): Json[] {
  const empty = { type: "object", properties: {}, additionalProperties: false };
  return [
    {
      name: "vykres",
      title: "výkres z modelu / drawing from model",
      description: "Vytvoří výkres z modelu zakázky sám (pohledy, řezy, kóty, razítko) – příkaz `výkres z modelu`. Kóty modelu nepřepisuj ručně.",
      inputSchema: { type: "object", properties: { options: str("volby příkazu, např. `měřítko 1:2 list A3` (nepovinné)") }, additionalProperties: false },
    },
    { name: "kontrola", title: "kontrola přesně / exact check", description: "Přesná kontrola tělesa a dokumentu (`kontrola přesně`) – před předáním.", inputSchema: empty },
    {
      name: "vyrobitelnost",
      title: "kontrola vyrobitelnosti / manufacturability check",
      description: "Najde na aktivním dílu místa, která půjdou těžko vyrobit (hluboké a malé díry, ostré vnitřní rohy, tenké stěny, výběh závitů, díry u ohybu, tolerance). Každý nález říká kde, proč a návrh opravy. Nálezy nic neblokují; bez nálezu netvrď, že je díl vyrobitelný – řekni, co se kontrolovalo a co zůstalo neurčené.",
      inputSchema: { type: "object", properties: { technology: { type: "string", enum: [...DFM_TECHS, "auto"], description: "výchozí auto = podle dílu" }, limits: str("vlastní meze, např. `holeDepth=8 wallMin=1.5` (nepovinné)") }, additionalProperties: false },
    },
    {
      name: "predat",
      title: "předat / deliver",
      description: "Předá zakázku: ověří původ, těleso a zadání, zapíše výstupy (STEP, .mcad, PDF) a vrátí předávací zprávu – tu pošli člověku beze změny. share = rovnou krátký odkaz a QR.",
      inputSchema: { type: "object", properties: { share: { type: "string", enum: ["model", "drawing"], description: "k předání přidat sdílený odkaz s QR (nepovinné)" } }, additionalProperties: false },
    },
    {
      name: "sdilet",
      title: "sdílet odkazem + QR / share",
      description: "Krátký odkaz a QR kód (obrázek v odpovědi i ve výstupní složce). Člověk ho otevře v telefonu i na počítači: model i výkresy. Statický snímek – pro sledování práce naživo použij nástroj live.",
      inputSchema: { type: "object", properties: { view: { type: "string", enum: ["model", "drawing"], description: "co se otevře první (výchozí model)" }, days: { type: "integer", minimum: 0, maximum: 90, description: "platnost ve dnech (výchozí 10; 0 = trvale)" }, password: str("heslo odkazu (nepovinné)") }, additionalProperties: false },
    },
    {
      name: "odpoved",
      title: "kontrola odpovědi / answer check",
      description: "Zkontroluje text, který chceš poslat člověku, proti předávací zprávě MCADu (pravidlo R24). Volej před odesláním odpovědi po předání.",
      inputSchema: { type: "object", properties: { text: str("celá odpověď člověku") }, required: ["text"], additionalProperties: false },
    },
    {
      name: "live",
      title: "živá relace / live session",
      description:
        "Člověk sleduje konstrukci naživo. action=start: založí relaci, vrátí odkaz a QR k nahlížení (pošli je člověku) – každý další run se mu ukáže sám. action=join + link: připojí se k relaci, kterou založil člověk (odkaz …/l#KÓD, nebo cesta k obrázku QR), další run pracuje na jeho dokumentu. status, link (znovu odkaz a QR), get (uložit stav i se změnami člověka), end.",
      inputSchema: {
        type: "object",
        properties: { action: { type: "string", enum: ["start", "join", "status", "link", "get", "end"], description: "výchozí status" }, link: str("odkaz, kód nebo cesta k obrázku QR (jen join)"), name: str("jméno v relaci (výchozí Agent)"), edit: { type: "boolean", description: "start / link: odkaz, kterým smí člověk i upravovat (výchozí jen nahlížet)" } },
        additionalProperties: false,
      },
    },
  ];
}

/** hodnota do uvozovek textového příkazu */
const quoted = (s: string) => `"${s.replace(/["\r\n]/g, " ").trim()}"`;

/** null = není to nástroj z tohoto souboru */
export async function callExtra(engine: McpEngine, name: string, args: Json): Promise<ToolResult | null> {
  if (!(MCP_EXTRA as readonly string[]).includes(name)) return null;
  const bad = (k: string, t: string): ToolResult => ({ text: tr("parametr „{0}“ musí být {1}", k, t), isError: true });
  const opt = (k: string): string | undefined | null => (args[k] === undefined || args[k] === null ? undefined : typeof args[k] === "string" ? (args[k] as string).trim() : null);
  const view = (k: string): { ok: true; v: ShareView | undefined } | { ok: false } => {
    const v = opt(k);
    return v === undefined || v === "model" || v === "drawing" ? { ok: true, v } : { ok: false };
  };
  switch (name as McpExtraName) {
    case "vykres": {
      const o = opt("options");
      if (o === null || (o && /[\r\n]/.test(o))) return bad("options", "string");
      return engine.exec(`výkres z modelu${o ? ` ${o}` : ""}`, { strict: true, formats: "none", share: false, jobOutputs: true });
    }
    case "kontrola":
      return engine.exec("kontrola přesně", { strict: false, formats: "none", share: false });
    case "vyrobitelnost": {
      const t = opt("technology");
      const l = opt("limits");
      if (t === null || (t && ![...DFM_TECHS, "auto"].includes(t))) return bad("technology", [...DFM_TECHS, "auto"].join(" | "));
      if (l === null || (l && !/^[A-Za-z]+=[\d.,]+(\s+[A-Za-z]+=[\d.,]+)*$/.test(l))) return bad("limits", "mez=číslo …");
      return engine.exec(`vyrobitelnost ${t || "auto"}${l ? ` ${l}` : ""}`, { strict: false, formats: "none", share: false });
    }
    case "predat": {
      const s = view("share");
      if (!s.ok) return bad("share", "model | drawing");
      return engine.exec("předat", { strict: true, formats: "auto", share: s.v ?? false, jobOutputs: true, aliasPrior: true });
    }
    case "sdilet": {
      const s = view("view");
      if (!s.ok) return bad("view", "model | drawing");
      const d = args.days;
      if (d !== undefined && !(Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 90)) return bad("days", "0–90");
      const pw = opt("password");
      if (pw === null) return bad("password", "string");
      const words = ["sdílet", "úložiště", s.v === "drawing" ? "výkres" : "model", ...(d === 0 ? ["bez omezení"] : d ? ["dní", String(d)] : []), ...(pw ? ["heslo", quoted(pw)] : [])];
      return engine.exec(words.join(" "), { strict: false, formats: "none", share: false });
    }
    case "odpoved": {
      const t = opt("text");
      if (!t) return bad("text", "string");
      return engine.answer ? engine.answer(t) : { text: "–", isError: true };
    }
    case "live": {
      const action = opt("action") ?? "status";
      if (action === null || !["start", "join", "status", "link", "get", "end"].includes(action)) return bad("action", "start | join | status | link | get | end");
      const link = opt("link");
      const nm = opt("name");
      if (link === null || (action === "join" && !link)) return bad("link", "string");
      if (nm === null) return bad("name", "string");
      if (args.edit !== undefined && typeof args.edit !== "boolean") return bad("edit", "boolean");
      return engine.live ? engine.live({ action: action as McpLiveArgs["action"], ...(link ? { link } : {}), ...(nm ? { name: nm } : {}), ...(args.edit ? { edit: true } : {}) }) : { text: "–", isError: true };
    }
  }
}

/** strojová část odpovědi (`structuredContent`) – klient nemusí číst protokol */
export function runStructured(report: RunReport, agent: AgentState | null | undefined): Json {
  return {
    ok: report.counts.errors === 0,
    counts: report.counts,
    ...(agent ? { job: { id: agent.job?.id ?? null, verified: agent.verified, open: agent.open, missing: agent.missing, verdicts: agent.verdicts } } : {}),
    documents: report.docs.map((d) => ({ name: d.name, kind: d.kind })),
    files: report.files.map((f) => ({ name: f.name, bytes: f.bytes })),
    ...planLimits(report),
    links: (report.shares ?? (report.share ? [report.share] : [])).map((s) => s.url),
  };
}

type EngIo = { cwd: string; env: Record<string, string | undefined>; entry: string; stdout(s: string): void; stderr(s: string): void };
/** nástroj live nad týmiž funkcemi jako `mcad live …` */
export async function mcpLive(a: McpLiveArgs, io: EngIo, out: string): Promise<ToolResult> {
  const m = await import("./live-cmd");
  const base = { name: a.name || "Agent", edit: !!a.edit, hours: 24, fresh: false };
  try {
    const r: LiveOut = a.action === "start" ? await m.liveStart(io, base) : a.action === "link" ? await m.liveLink(io, base) : a.action === "join" ? await m.liveJoin(io, { ...base, link: a.link }) : a.action === "get" ? await m.liveGet(io, out) : a.action === "end" ? await m.liveEnd(io) : await m.liveStatus(io);
    return { text: r.text, structured: r.json, ...(r.qr ? { images: [r.qr.png] } : {}), ...(r.code && a.action !== "status" ? { isError: true } : {}) };
  } catch (e) {
    return { text: (e as Error).message, isError: true };
  }
}
/** nástroj odpoved = `mcad odpoved` (R24) */
export async function mcpAnswer(text: string, io: EngIo, out: string, version: string): Promise<ToolResult> {
  const { runGate } = await import("../w25r24m/answer-gate");
  const r = await runGate({ answer: "-", out: path.relative(io.cwd, out) || ".", json: false }, { ...io, stdout: () => undefined, stderr: () => undefined, version, readStdin: async () => text });
  return { text: r.lines.join("\n"), structured: r.json, ...(r.code ? { isError: true } : {}) };
}
