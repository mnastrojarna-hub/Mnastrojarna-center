/**
 * Celý úkol jedním voláním (vlna 28, AG28-01): zadání → model → výkres → kontrola → automatická oprava → balík (STEP, PDF,
 * DXF, .mcad, předávací zpráva `predani.txt`, `balik.json`). Stejná cesta pro CLI i místní MCP – nad týmž enginem, zakázkou
 * a předáním jako ruční práce (`NodeMcpEngine`), takže platí stejná pravidla původu.
 *
 * Stav balíku je VŽDY stav předání MCADu: `done` jen když `předat` řekl HOTOVO a všechny soubory vznikly. Co se opravilo,
 * co zůstalo otevřené (místo + příkaz) a co MCAD předpokládal, je v odpovědi i v balik.json.
 */
import fs from "node:fs";
import path from "node:path";
import type { McpArgs } from "../cli/args";
import type { Io } from "../cli/main";
import type { EngineOpts, NodeMcpEngine, ToolResult } from "../cli/mcp";
import type { TaskJournal } from "../w28uloha/journal";
import type { Entry, OutFile, RunReport } from "../engine/protocol-types";
import { tr } from "../i18n";
import { handoverDataOf, type HandoverMsgData } from "../w25h/handover-message";
import { noteBug } from "../w28hlaseni/quiet";
import { hasHandover, plan, slugOf, taskName, type TaskGoal, type TaskInput } from "./plan";
import { DEFAULT_GENERAL, DISMISS, generalOfBrief } from "./no-drawing";
import { fixTypos, openPoints, sheetRepairs, smallerCandidates, type OpenPoint, type Repair } from "./repair";
import { SpecError, autoNumber, cleanText, type PartSpec } from "./task-spec";

export type TaskStatus = "done" | "needs_confirmation" | "blocked" | "needs_input";
export type TaskFile = { name: string; path: string; format: string; bytes: number; sha256: string };
export type TaskResult = {
  status: TaskStatus;
  /** složka balíku (absolutní); null = nic nevzniklo */
  dir: string | null;
  name: string;
  files: TaskFile[];
  /** předávací zpráva MCADu beze změny */
  message?: string;
  repairs: Repair[];
  open: OpenPoint[];
  assumed: string[];
  /** díl přečtený ze zadání – agent ho doplní a pošle znovu */
  part?: PartSpec | null;
  /** protokol posledního běhu a hlavička stavu J / P (do balik.json nepatří) */
  log?: string;
  agent?: ToolResult["agent"];
};
export type TaskHost = { io: Io; args: McpArgs; /** `mcad mcp`: hotový balík se stane aktuální zakázkou serveru */ adopt?: (e: NodeMcpEngine) => Promise<void>;
  /** AG28-06 (jen v procesu dlouhé úlohy): volby enginů, deník kroků, složky jiných úloh */
  x?: EngineOpts;
  journal?: TaskJournal;
  taken?: (dir: string) => boolean;
};

const FORMATS = { nodrawing: ["step", "mcad"], package: ["step", "pdf", "dxf", "mcad"], assembly: ["step", "pdf", "dxf", "mcad"], drawing: ["pdf", "dxf", "mcad"], model: ["step", "mcad"] } as const;
const ROUNDS = 3;
export const PACKAGE_FILE = "balik.json";


/** nová složka balíku: `<out>/<název>`, obsazená dostane číslo – cizí výsledek se nepřepíše */
function newDir(h: TaskHost, out: string, slug: string): string {
  const base = path.resolve(h.io.cwd, out);
  const make = () => freeDir(base, slug, h.taken);
  return h.journal ? h.journal.folder(make) : make();
}
function freeDir(base: string, slug: string, taken?: (dir: string) => boolean): string {
  for (let i = 1; ; i++) {
    const d = path.join(base, i === 1 ? slug : `${slug}-${i}`);
    if ((!fs.existsSync(d) || !fs.readdirSync(d).length) && !taken?.(d)) return d;
  }
}

/** I/O enginu balíku: vlastní složka; háky kitu se dál hledají v projektu agenta */
export function packIo(io: Io, dir: string): Io {
  const proj = io.env.CLAUDE_PROJECT_DIR ?? (fs.existsSync(path.join(io.cwd, ".claude")) || fs.existsSync(path.join(io.cwd, ".mcp.json")) ? io.cwd : undefined);
  return { ...io, cwd: dir, env: { ...io.env, ...(proj ? { CLAUDE_PROJECT_DIR: proj } : {}) } };
}

async function engineFor(h: TaskHost, dir: string, x: { roots?: string[]; open?: string } = {}): Promise<NodeMcpEngine> {
  const { NodeMcpEngine } = await import("../cli/mcp");
  fs.mkdirSync(dir, { recursive: true });
  const a = [packIo(h.io, dir), { ...h.args, out: "." }, { ...h.x, ...x }] as const;
  return h.journal ? new (await import("../w28uloha/journal")).JournalEngine(...a, h.journal) : new NodeMcpEngine(...a);
}

/** zkusí menší hodnoty selhaného zaoblení / sražení stranou od zakázky; vrátí první příkaz, který projde */
async function proposeSmaller(h: TaskHost, before: readonly string[], line: string): Promise<string | null> {
  const cands = smallerCandidates(line);
  if (!cands.length) return null;
  const dir = fs.mkdtempSync(path.join(await import("node:os").then((o) => o.tmpdir()), "mcad-navrh-"));
  const eng = await engineFor({ ...h, args: { ...h.args, noReport: true }, journal: undefined }, dir);
  try {
    for (const c of cands) {
      const r = await eng.exec(["nový díl nový", ...before.filter((l) => !/^\s*(?:zakázka|zadání|název|nový|nová)\b/iu.test(l)), c].join("\n"), { strict: true, formats: "none", share: false });
      if (!r.isError) return c.trim();
    }
    return null;
  } catch (bug0) {
    noteBug(bug0, "task-run.proposeSmaller");
    return null;
  } finally {
    await eng.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const fileRow = (f: OutFile, dir: string): TaskFile => ({ name: f.name, path: f.path ?? path.join(dir, f.name), format: f.format, bytes: f.bytes, sha256: f.sha256 });

/** jeden běh enginu se záznamy */
async function step(e: NodeMcpEngine, script: string, o: Partial<Parameters<NodeMcpEngine["exec"]>[1]> = {}): Promise<{ r: ToolResult; entries: Entry[]; report: RunReport | null; lines: string[] }> {
  let report: RunReport | null = null;
  const r = await e.exec(script, { strict: false, formats: "none", share: false, ...o, onReport: (x) => (report = x) });
  return { r, report, entries: (report as RunReport | null)?.entries ?? [], lines: script.split("\n") };
}

/** opravy listu, dokud pomáhají; vrací záznamy posledního stavu */
async function repairSheet(e: NodeMcpEngine, first: Entry[], lines: string[], done: Set<string>, repairs: Repair[]): Promise<{ entries: Entry[]; lines: string[] }> {
  let cur = { entries: first, lines };
  for (let k = 0; k < ROUNDS; k++) {
    const fix = sheetRepairs(cur.entries, done);
    if (!fix.length) break;
    fix.forEach((f) => done.add(f.command));
    const n = await step(e, [...fix.map((f) => f.command), "výkres stav"].join("\n"));
    // příkaz, který sám skončil chybou, opravou není
    fix.forEach((f, i) => {
      if (!n.entries.some((x) => x.level === "error" && x.line === i + 1)) repairs.push(f);
    });
    cur = { entries: n.entries, lines: n.lines };
  }
  return cur;
}

/** výkres → oprava → předání; společné pro nový balík i opravu existujícího */
async function finish(e: NodeMcpEngine, dir: string, drawing: string[], o: { goal: TaskGoal | "nodrawing"; assembly: boolean; repairs: Repair[]; assumed?: string[] }): Promise<Pick<TaskResult, "status" | "files" | "open" | "message" | "log" | "agent">> {
  const done = new Set<string>(drawing);
  let left: OpenPoint[] = [];
  const files = new Map<string, TaskFile>();
  if (o.goal === "nodrawing") {
    // balíček jde v jednom běhu s předáním, aby legenda byla i v předávací zprávě
    const d = await step(e, drawing.slice(0, -1).join("\n"));
    left = openPoints(d.entries, d.lines);
    const no = d.entries.find((x) => x.line === drawing.indexOf(DISMISS) + 1 && x.level === "ok" && x.text.includes(":"));
    if (no) o.assumed?.push(tr("návrhy MCADu, které zadání neuvádí, v modelu nejsou ({0})", no.text.slice(no.text.indexOf(":") + 1).trim()));
  } else if (o.goal !== "model") {
    const d = await step(e, [...drawing, "výkres stav"].join("\n"), { jobOutputs: false });
    const last = await repairSheet(e, d.entries, d.lines, done, o.repairs);
    left = openPoints(last.entries, last.lines);
  }
  let msg: HandoverMsgData | null = null;
  let r: ToolResult = { text: "" };
  let entries: Entry[] = [];
  const formats = o.goal === "nodrawing" ? (["step", "mcad"] as const).slice() : [...FORMATS[o.goal]];
  for (let k = 0; k < 2; k++) {
    const p = await step(e, o.goal === "nodrawing" ? `${drawing.at(-1)}\npředat` : "předat", { formats, aliasPrior: true, ...(o.assembly ? { allDocs: true } : {}) });
    r = p.r;
    entries = p.entries;
    msg = p.report ? handoverDataOf(p.report) : null;
    for (const f of p.report?.files ?? []) files.set(f.name, fileRow(f, dir));
    if (msg?.state === "hotovo" || o.goal === "model" || o.goal === "nodrawing") break;
    const fix = sheetRepairs(p.entries, done);
    if (!fix.length) break;
    await repairSheet(e, p.entries, p.lines, done, o.repairs);
  }
  for (const [n, f] of files) if (!fs.existsSync(f.path)) files.delete(n);
  const have = [...files.values()];
  const missing = FORMATS[o.goal].filter((f) => !have.some((x) => x.format === f));
  const open: OpenPoint[] = [
    ...(msg?.open ?? []).map((what) => ({ where: tr("předání"), what })),
    ...(msg?.asks ?? []).map((what) => ({ where: tr("otázka pro člověka"), what })),
    ...(msg?.questions ?? []).map((q) => ({ where: `${tr("kóta")} ${q.ann}`, what: q.label })),
    ...openPoints(entries, ["předat"]),
    ...missing.map((f) => ({ where: tr("balík"), what: tr("soubor {0} nevznikl", f.toUpperCase()) })),
  ].filter((x, i, a) => a.findIndex((y) => y.what === x.what) === i);
  if (msg?.state !== "hotovo") for (const x of left) if (!open.some((y) => y.what === x.what)) open.push(x);
  const status: TaskStatus = !msg || msg.state === "blokovano" || missing.length ? "blocked" : msg.state === "k-potvrzeni" ? "needs_confirmation" : "done";
  let message: string | undefined;
  try {
    if (msg) message = fs.readFileSync(path.join(dir, "predani.txt"), "utf8").trim();
  } catch (bug0) {
    noteBug(bug0, "task-run.finish");
  }
  return { status, files: have, open, ...(message ? { message } : {}), log: r.text, agent: r.agent };
}

function writeSummary(r: TaskResult, brief?: string): void {
  if (!r.dir) return;
  const { log: _log, agent: _agent, dir, ...rest } = r;
  const body = { mcadPackage: 1, ...rest, files: r.files.map((f) => ({ ...f, path: path.basename(f.path) })), ...(brief ? { brief } : {}) };
  fs.writeFileSync(path.join(dir, PACKAGE_FILE), JSON.stringify(body, null, 2) + "\n");
}

/** celý úkol */
export async function runTask(i: TaskInput, h: TaskHost): Promise<TaskResult> {
  const slug = slugOf(taskName(i));
  const empty = { dir: null, name: i.name ?? "", files: [], repairs: [], open: [], assumed: [] };
  let p: ReturnType<typeof plan>;
  const repairs: Repair[] = [];
  try {
    if (i.script !== undefined) {
      const t = fixTypos(i.script);
      if (t.open.length) return { ...empty, status: "needs_input", open: t.open, repairs: t.repairs };
      repairs.push(...t.repairs);
      i = { ...i, script: t.script };
    }
    p = plan(i, slug);
  } catch (e) {
    if (!(e instanceof SpecError)) throw e;
    return { ...empty, status: "needs_input", open: [{ where: e.field, what: e.message }], ...(i.part ? { part: i.part } : {}) };
  }
  if ("missing" in p) return { ...empty, status: "needs_input", open: p.missing.map((what) => ({ where: tr("zadání"), what })), assumed: p.assumed, part: p.part };
  const dir = newDir(h, i.out ?? h.args.out, slug);
  const e = await engineFor(h, dir, { roots: [h.io.cwd] });
  let keep = false;
  try {
    const st = await e.start(p.kind, p.name, i.brief ? { brief: i.brief } : {});
    if (st.isError) return { ...empty, status: "blocked", dir, name: p.name, open: [{ where: tr("zakázka"), what: st.text.split("\n\n").pop()! }], log: st.text };
    const m = await step(e, p.model, { strict: true });
    if (m.r.isError) {
      // selhaná operace: tvar se sám nemění – označené místo, důvod a (u zaoblení / sražení) vyzkoušený příkaz
      const open = openPoints(m.entries, m.lines);
      const at = m.report?.stopped?.line ?? m.entries.find((x) => x.level === "error" || x.level === "warn")?.line ?? null;
      const cmd = at ? await proposeSmaller(h, m.lines.slice(0, at - 1), m.lines[at - 1]) : null;
      if (cmd && open[0]) open[0] = { ...open[0], command: cmd, advice: tr("menší hodnotu MCAD vyzkoušel, ale sám nepoužil – je to změna zadání; rozhodni a pošli úkol s tímto řádkem znovu") };
      const res: TaskResult = { ...empty, status: "blocked", dir, name: p.name, repairs, open: open.length ? open : [{ where: tr("celý běh"), what: m.r.text.split("\n")[0] }], assumed: p.assumed, log: m.r.text };
      writeSummary(res, i.brief);
      return res;
    }
    const f = await finish(e, dir, p.drawing, { goal: p.noDrawing ? "nodrawing" : i.goal, assembly: p.assembly, repairs, assumed: p.assumed });
    const res: TaskResult = { ...f, dir, name: p.name, repairs, assumed: p.assumed };
    writeSummary(res, i.brief);
    if (h.adopt) {
      keep = true;
      await h.adopt(e);
    }
    return res;
  } finally {
    if (!keep) await e.close();
  }
}

/** výkres z hotového souboru (.mcad, STEP): list, kontrola a oprava; model z cizího souboru MCAD nevydává za vlastní */
export async function runFileDrawing(i: TaskInput & { file: string }, h: TaskHost): Promise<TaskResult> {
  const src = path.resolve(h.io.cwd, i.file);
  const name = cleanText(i.name ?? path.parse(src).name);
  const slug = slugOf(name);
  const empty = { dir: null, name, files: [], repairs: [], open: [], assumed: [] };
  if (!fs.existsSync(src) || !fs.statSync(src).isFile()) return { ...empty, status: "needs_input", open: [{ where: "file", what: tr("soubor „{0}“ neexistuje", i.file) }] };
  const dir = newDir(h, i.out ?? h.args.out, slug);
  const e = await engineFor(h, dir, { roots: [path.dirname(src)] });
  if (!/\.m(?:n)?cad$/i.test(src)) return importedDrawing(i, src, e, dir, { name, slug });
  let keep = false;
  try {
    // .mcad pokračuje ve své zakázce (bez ní dostane novou)
    const st = await e.start(undefined, undefined, { open: src, ...(i.brief ? { brief: i.brief } : {}) });
    if (st.isError) return { ...empty, status: "blocked", dir, open: [{ where: tr("zakázka"), what: st.text.split("\n\n").pop()! }], log: st.text };
    const m = await step(e, "stav", { strict: false });
    if (m.entries.some((x) => x.level === "error")) return { ...empty, status: "blocked", dir, open: openPoints(m.entries, m.lines), log: m.r.text };
    const main = m.report?.docs.find((d) => d.main) ?? m.report?.docs[0];
    const asm = main?.kind === "assembly";
    const repairs: Repair[] = [];
    const number = cleanText(i.drawing_number ?? "") || autoNumber(slug);
    if (main?.sheets) {
      // list už má – přepočítá se z modelu a zkontroluje, razítko se bez pokynu nemění
      const title = [...(i.drawing_number ? [`číslo="${number}"`] : []), ...(i.author ? [`kreslil="${cleanText(i.author)}"`] : [])];
      const f = await finish(e, dir, ["výkres přepočítat", ...(title.length ? [`výkres razítko ${title.join(" ")}`] : [])], { goal: "drawing", assembly: asm, repairs });
      const res: TaskResult = { ...f, dir, name, repairs, assumed: [] };
      writeSummary(res, i.brief);
      if (h.adopt) {
        keep = true;
        await h.adopt(e);
      }
      return res;
    }
    const f = await finish(e, dir, ["výkres auto", ...titleOf(i.brief, asm), `výkres razítko číslo="${number}" kreslil="${cleanText(i.author ?? "") || "MCAD"}"`], { goal: "drawing", assembly: false, repairs });
    const res: TaskResult = { ...f, dir, name, repairs, assumed: i.drawing_number ? [] : [tr("číslo výkresu {0} přidělil MCAD – vlastní zadej v drawing_number", number)] };
    writeSummary(res, i.brief);
    if (h.adopt) {
      keep = true;
      await h.adopt(e);
    }
    return res;
  } finally {
    if (!keep) await e.close();
  }
}

/** obecná tolerance a drsnost razítka: ze zadání, jinak běžná třída */
function titleOf(brief: string | undefined, asm: boolean): string[] {
  if (asm) return [];
  const g = generalOfBrief(brief ?? "");
  return [`výkres nepředepsané ${g.general_tolerance ?? DEFAULT_GENERAL}`, ...(g.roughness !== undefined ? [`výkres drsnost Ra ${String(g.roughness).replace(".", ",")}`] : [])];
}

/**
 * Výkres cizího tělesa (STEP, IGES…): mimo zakázku, protože zakázka přijímá jen model postavený v MCADu. Soubory vzniknou
 * s původem S IMPORTEM na listu a stav je vždy nejvýš needs_confirmation – tolerance a materiál v souboru nejsou a neodhadují se.
 */
async function importedDrawing(i: TaskInput, src: string, e: NodeMcpEngine, dir: string, n: { name: string; slug: string }): Promise<TaskResult> {
  const empty = { dir, name: n.name, files: [], repairs: [], open: [], assumed: [] };
  const number = cleanText(i.drawing_number ?? "") || autoNumber(n.slug);
  try {
    const m = await step(e, `otevřít "${path.basename(src)}"\nstav`);
    if (m.entries.some((x) => x.level === "error")) return { ...empty, status: "blocked", open: openPoints(m.entries, m.lines), log: m.r.text };
    const asm = m.report?.docs.some((d) => d.kind === "assembly") ?? false;
    const repairs: Repair[] = [];
    const drawing = ["výkres auto", ...titleOf(i.brief, asm), `výkres razítko číslo="${number}" kreslil="${cleanText(i.author ?? "") || "MCAD"}"`];
    const d = await step(e, [...drawing, "výkres stav"].join("\n"));
    const last = await repairSheet(e, d.entries, d.lines, new Set(drawing), repairs);
    const x = await step(e, "výkres export pdf\nvýkres export dxf", { formats: ["mcad"] });
    const files = (x.report?.files ?? []).map((f) => fileRow(f, dir)).filter((f) => fs.existsSync(f.path));
    const missing = FORMATS.drawing.filter((f) => !files.some((y) => y.format === f));
    const open: OpenPoint[] = [
      { where: path.basename(src), what: tr("model je z cizího souboru: tolerance, uložení a materiál v něm nejsou, obecná tolerance, drsnost a materiál v razítku jsou výchozí hodnoty – doplň je z podkladů a potvrď s člověkem; výkres nese původ S IMPORTEM") },
      ...(i.brief ? [{ where: tr("zadání"), what: tr("MCAD cizí model se zadáním neporovnal – porovnej rozměry na výkrese") }] : []),
      ...openPoints(last.entries, last.lines),
      ...openPoints(x.entries, x.lines),
      ...missing.map((f) => ({ where: tr("balík"), what: tr("soubor {0} nevznikl", f.toUpperCase()) })),
    ].filter((p, k, a) => a.findIndex((y) => y.what === p.what) === k);
    const res: TaskResult = { status: missing.length ? "blocked" : "needs_confirmation", dir, name: n.name, files, repairs, open, assumed: i.drawing_number ? [] : [tr("číslo výkresu {0} přidělil MCAD – vlastní zadej v drawing_number", number)], log: x.r.text, agent: x.r.agent };
    writeSummary(res, i.brief);
    return res;
  } finally {
    await e.close();
  }
}

/** oprava existujícího balíku: příkazy agenta (nepovinné), automatická oprava listu a nové předání */
export async function runRepair(i: { dir?: string; commands?: string }, h: TaskHost, current?: NodeMcpEngine): Promise<TaskResult> {
  const dir = current && i.dir === undefined ? current.outDir : path.resolve(h.io.cwd, i.dir ?? h.args.out);
  const empty = { dir, name: path.basename(dir), files: [], repairs: [] as Repair[], open: [], assumed: [] };
  if (!fs.existsSync(dir)) return { ...empty, dir: null, status: "needs_input", open: [{ where: "dir", what: tr("složka „{0}“ neexistuje", i.dir ?? h.args.out) }] };
  const repairs: Repair[] = [];
  let commands = i.commands ?? "";
  if (commands.trim()) {
    const t = fixTypos(commands);
    if (t.open.length) return { ...empty, status: "needs_input", open: t.open };
    repairs.push(...t.repairs);
    commands = t.script;
  }
  const own = !(current && i.dir === undefined);
  const e = own ? await engineFor(h, dir) : current!;
  try {
    const m = await step(e, commands.split(/\r?\n/).filter((l) => !hasHandover(l)).join("\n"), { strict: true });
    if (m.r.isError && commands.trim()) return { ...empty, status: "blocked", repairs, open: openPoints(m.entries, m.lines), log: m.r.text };
    const main = m.report?.docs.find((d) => d.main) ?? m.report?.docs[0];
    if (!main) return { ...empty, status: "needs_input", open: [{ where: "dir", what: tr("ve složce „{0}“ není rozdělaná zakázka MCADu", dir) }], log: m.r.text };
    const f = await finish(e, dir, main.sheets ? ["výkres přepočítat"] : ["výkres auto"], { goal: "package", assembly: main.kind === "assembly", repairs });
    const res: TaskResult = { ...f, dir, name: main.name, repairs, assumed: [] };
    writeSummary(res);
    return res;
  } finally {
    if (own) await e.close();
  }
}

const STATE_TEXT = (s: TaskStatus) => (s === "done" ? tr("HOTOVO") : s === "needs_confirmation" ? tr("K POTVRZENÍ – hotovo to není, dokud člověk nepotvrdí body níže") : s === "blocked" ? tr("BLOKOVÁNO – nepředávej, vyřeš body níže") : tr("CHYBÍ ÚDAJE – nic se nestavělo, doplň body níže a zavolej znovu"));

/** text odpovědi pro CLI i MCP */
export function taskText(r: TaskResult, cwd: string, how: string): string {
  const rel = (p: string) => {
    const x = path.relative(cwd, p);
    return x && !x.startsWith("..") ? x : p;
  };
  return [
    `${tr("Balík „{0}“: {1}", r.name || "–", STATE_TEXT(r.status))}`,
    ...(r.files.length ? [tr("Soubory:"), ...r.files.map((f) => `  ${f.format.toUpperCase()}  ${rel(f.path)}`)] : []),
    ...(r.repairs.length ? [tr("Automaticky opraveno ({0}):", r.repairs.length), ...r.repairs.map((x) => `  ${x.command} – ${x.why}`)] : []),
    ...(r.open.length ? [tr("Otevřené body ({0}):", r.open.length), ...r.open.flatMap((x, i) => [`  ${i + 1}) ${x.where}: ${x.what}`, ...(x.command ? [`     → ${x.command}`] : []), ...(x.advice ? [`     ${x.advice}`] : [])])] : []),
    ...(r.assumed.length ? [tr("Předpoklady MCADu (zadání je neříká):"), ...r.assumed.map((x) => `  ${x}`)] : []),
    ...(r.part && r.status === "needs_input" ? [tr("Přečteno ze zadání – doplň a pošli v poli part:"), `  ${JSON.stringify(r.part)}`] : []),
    ...(r.dir && r.status !== "done" && r.status !== "needs_input" ? [how.replace("{dir}", rel(r.dir) || ".")] : []),
    ...(r.message ? ["", r.message] : []),
  ].join("\n");
}
