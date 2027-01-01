/**
 * Plný režim MCP (SV28-06): tytéž nástroje podle výsledku jako místní `mcad mcp`, ale model spočítá tento server a odpověď nese
 * obrázek, protokol a odkazy na soubory. Zapíná se jen nastavením MCAD_SERVER_MCP; dnešní veřejný MCP s ním nemá společný běh ani
 * data a nemění se. Volající musí být přihlášený; výpočet jde frontou jako každá jiná úloha.
 */
import { handleMcp, type McpHandlers } from "../src/cad/w27mcp/http";
import { OUTCOME_TOOLS, OUTCOME_TEXT, outcomeSchema, type OutcomeTool } from "../src/cad/w28agenti/names";
import { REASON, SAY, FAULT, langOf, type Lang } from "./texts";
import { Refused, specOf, type FileRef, type Service } from "./service";
import type { Who } from "./auth";
import type { Job } from "./store";
import { jobJson, linkPath, previewOf, shown } from "./view";

type Json = Record<string, unknown>;
/** klienti čekají na nástroj nejméně 60 s */
const WAIT_MS = 45_000;
const TEXT_MAX = 24_000;
const PICTURE_MAX = 2 * 1048576;
const str = (description: string): Json => ({ type: "string", description });
const FILES: Json = {
  type: "array",
  maxItems: 50,
  description: "input files: small ones inline (name + base64 data, whole request up to 512 KB), larger ones by the id returned from POST /v1/uploads (upload), or an output of an earlier job (job + file)",
  items: { type: "object", properties: { name: str("file name without a path"), data: str("content, base64"), upload: str("id from POST /v1/uploads"), job: str("number of an earlier job"), file: str("file name from that job") }, additionalProperties: false },
};
const AFTER = str("number of a finished job to continue from");

function schema(n: OutcomeTool): Json {
  const s = outcomeSchema(n) as { properties: Json; required?: string[] };
  const { out: _o, dir: _d, file, ...p } = s.properties;
  const own = n === "repair_drawing";
  return { type: "object", properties: { ...p, ...(file ? { file: str("name of one of the files") } : {}), ...(own ? {} : { files: FILES }), ...(own ? { after: str("number of the finished job whose package is to be repaired") } : {}) }, ...(own ? { required: ["after"] } : s.required ? { required: s.required } : {}), additionalProperties: false };
}
const defs = (): Json[] => [
  ...OUTCOME_TOOLS.map((name) => ({ name, title: OUTCOME_TEXT[name].title.en, description: `${OUTCOME_TEXT[name].text.en} Computed on this server; returns a picture, the log and links to the files.`, inputSchema: schema(name), annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false } })),
  {
    name: "run",
    title: "run MCAD commands",
    description: "Runs MCAD text commands and returns the log, a picture of the model and links to the exported files. Use it for a shape the other tools cannot describe, or to change an earlier result (after).",
    inputSchema: { type: "object", properties: { script: str("MCAD text commands, one per line"), files: FILES, after: AFTER, formats: str("auto, none, or a list such as step,pdf,dxf"), strict: { type: "boolean", description: "stop at the first warning or error" } }, required: ["script"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "stav",
    title: "job status and result",
    description: "Progress or the finished result of a job by its number; also gives new file links. stop=true cancels the job.",
    inputSchema: { type: "object", properties: { job: str("job number S-…"), stop: { type: "boolean" } }, required: ["job"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
];
const NAMES = new Set<string>([...OUTCOME_TOOLS, "run", "stav"]);

export function jobAnswer(s: Service, j: Job, lang: Lang): Json {
  const c = s.c;
  const info = jobJson(j, s, lang);
  if (!j.ended) {
    const next = SAY.ask[lang].replace("{0}", j.id);
    const p = j.progress;
    const where = p ? ` (${[p.steps !== undefined ? `steps ${p.steps}` : "", p.line ? `line ${p.line}${p.lines ? `/${p.lines}` : ""}` : ""].filter(Boolean).join(", ")})` : "";
    return { content: [{ type: "text", text: `${SAY[j.status === "queued" ? "queued" : "running"][lang]}${where}\n${next}` }], structuredContent: { ...info, next: { tool: "stav", arguments: { job: j.id } } } };
  }
  const files = shown(j).map(({ f, n }) => ({ name: f.name, format: f.format, bytes: f.bytes, sha256: f.sha256, url: c.publicUrl + linkPath(c.masterKey, j, n) }));
  const at = previewOf(j);
  const pic = at >= 0 && j.outs[at].bytes <= PICTURE_MAX ? Buffer.concat([...s.store.parts(j, `vystup-${at}`)]).toString("base64") : null;
  const text = [
    j.status === "cancelled" ? SAY.cancelled[lang] : j.reason ? REASON[j.reason][lang] : "",
    (j.text ?? "").slice(0, TEXT_MAX),
    files.length ? [SAY.files[lang], ...files.map((f) => `- ${f.name}: ${f.url}`)].join("\n") : "",
    j.outs.length ? SAY.after[lang].replace("{0}", j.id) : "",
  ].filter(Boolean);
  return {
    content: [{ type: "text", text: text.join("\n\n") }, ...(pic ? [{ type: "image", data: pic, mimeType: "image/png" }] : [])],
    structuredContent: { ...info, files },
    ...(j.status === "done" ? {} : { isError: true }),
  };
}

const refs = (v: unknown): FileRef[] => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new Refused("input", "files");
  return v.map((x: Json) => {
    if (!x || typeof x !== "object") throw new Refused("input", "files");
    return { ...(typeof x.name === "string" ? { name: x.name } : {}), ...(typeof x.data === "string" ? { data: Buffer.from(x.data, "base64") } : {}), ...(typeof x.upload === "string" ? { upload: x.upload } : {}), ...(typeof x.job === "string" ? { job: x.job } : {}), ...(typeof x.file === "string" ? { file: x.file } : {}) };
  });
};
export { refs as fileRefs };

/** požadavek už prošel přihlášením (`who`) */
export function mcpCall(s: Service, version: string, token: string, who: Who, origins: readonly string[], waitMs = WAIT_MS) {
  const h: McpHandlers = {
    serverInfo: { name: "mcad-server", title: "MCAD", version },
    instructions: (r) => SAY.instructions[langOf(r.headers.get("accept-language"), "en")],
    tools: defs,
    notHere: () => null,
    known: (n) => NAMES.has(n),
    originOk: (o) => origins.includes(o),
    crashed: (e, where) => s.crash(`mcp ${where}`, e),
    async call(name, args, req) {
      const lang = langOf(req.headers.get("accept-language"), "en");
      try {
        let j: Job;
        if (name === "stav") {
          j = s.find(who, String(args.job ?? "").trim());
          if (args.stop === true) s.cancel(j);
        } else {
          const { files, after, ...input } = args;
          const spec = specOf(name === "run" ? { ...input, lang } : { tool: name, input, lang });
          j = await s.submit(token, who, { spec, files: refs(files), ...(after !== undefined ? { after: String(after) } : {}) });
        }
        await s.wait(j, waitMs, req.signal);
        return jobAnswer(s, j, lang);
      } catch (e) {
        if (!(e instanceof Refused)) throw e;
        return { content: [{ type: "text", text: `✗ ${FAULT[e.code][lang]}${e.detail ? `: ${e.detail}` : ""}` }], structuredContent: { status: "refused", code: e.code, ...(e.detail ? { detail: e.detail } : {}) }, isError: true };
      }
    },
  };
  return (req: Request) => handleMcp(req, h);
}
