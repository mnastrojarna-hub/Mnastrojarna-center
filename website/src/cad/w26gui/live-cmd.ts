/**
 * `mcad live start | join | status | link | get | end` (vlna 26, M26-01). Oba směry:
 *  a) agent založí relaci a pošle člověku odkaz + QR k nahlížení – telefon i počítač sledují konstrukci živě;
 *  b) člověk založí relaci v aplikaci (Soubor › Živá relace / Sdílet › Živě) a pošle agentovi odkaz, ten se připojí.
 * Relaci drží proces na pozadí (live-hold-run.ts), takže vydrží přes víc běhů; spadne-li, další běh ji obnoví týmž odkazem.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { UsageError, type LiveArgs } from "../cli/args";
import { tr } from "../i18n";
import { liveCodeFrom, liveUrl } from "../live/link";
import { encodeQr } from "../qr";
import type { CadDoc } from "../types";
import { activeLive, ensureLiveDir, holderAlive, liveDir, readHold, readState, readWorkspace, writeJson, writeState, type HoldState, type LiveState } from "./live-dir";
import { cliStore, cliTransport, originOf, proxyEnv } from "./live-net";
import { decodeQrImage } from "./qr-image";
import { imagePixels } from "./image-file";
import { qrText, writeQr, type QrOut } from "./share-qr-out";
import { packProject } from "../w28rychlost/pack-file";

export type LiveIo = { cwd: string; env: Record<string, string | undefined>; entry: string };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** spustí držitele na pozadí (přežije konec běhu i terminálu) */
function spawnHolder(io: LiveIo, dir: string, hours: number): void {
  const entry = io.entry.startsWith("file:") ? fileURLToPath(io.entry) : io.entry;
  const log = fs.openSync(path.join(dir, "hold.log"), "a", 0o600);
  const c = spawn(process.execPath, [entry, "live", "hold", "--hours", String(hours)], { cwd: path.dirname(dir), detached: true, windowsHide: true, stdio: ["ignore", log, log], env: proxyEnv(io.env) as NodeJS.ProcessEnv });
  c.on("error", () => undefined);
  c.unref();
  fs.closeSync(log);
}
/** držitel běží a je připojen; spadlý se spustí znovu. `ready` = čekat i na spojení */
export async function ensureHolder(io: LiveIo, dir: string, o: { ready?: boolean; hours?: number; waitMs?: number } = {}): Promise<HoldState | null> {
  let h = holderAlive(dir);
  if (!h) {
    fs.rmSync(path.join(dir, "hold.json"), { force: true });
    spawnHolder(io, dir, o.hours ?? 24);
  }
  const t0 = Date.now();
  while (Date.now() - t0 < (o.waitMs ?? 25_000)) {
    h = holderAlive(dir);
    if (h?.ready || (h && !o.ready)) return h;
    const dead = readHold(dir);
    if (!h && dead?.error && dead.at === 0) return dead; // skončil s důvodem
    await sleep(80);
  }
  return h;
}
/** před během: relace složky (vlastní = sama od sebe, cizí jen s `--live`); vrací složku pro vlákno běhu, nebo null */
export async function liveForRun(io: LiveIo, want: boolean): Promise<{ dir: string } | null> {
  const a = activeLive(io.cwd);
  if (!a) {
    if (!want) return null;
    throw new UsageError(tr("živá relace není založená nebo skončila – založte ji: mcad live start (nebo se připojte: mcad live join <odkaz>)"));
  }
  if (a.state.mode === "join" && !want) return null;
  await ensureHolder(io, a.dir, { ready: a.state.mode === "join", waitMs: 20_000 });
  return { dir: a.dir };
}

const joinFail = (h: HoldState | null): string =>
  h?.reason === "revoked"
    ? tr("pozvánka do živé relace byla zneplatněna")
    : h?.reason === "expired"
      ? tr("platnost pozvánky do živé relace vypršela")
      : h?.reason === "ended"
        ? tr("živá relace byla ukončena")
        : h?.reason === "full"
          ? tr("živá relace je plná (nejvýš 10 účastníků)")
          : h?.reason === "version"
            ? tr("živá relace má jinou verzi protokolu")
            : h?.reason === "restricted"
            ? tr("Pozvánka má omezení – otevřete ji v prohlížeči; příkazový řádek a agent se s ní nepřipojí.")
            : h?.reason === "notfound"
              ? tr("živá relace nenalezena (kód, nebo zakladatel není připojen)")
              : tr("spojení se nepodařilo navázat: {0}", h?.error ?? tr("bez odpovědi – podrobnosti v {0}", ".mcad-live/hold.log"));

export type LiveOut = { text: string; json: Record<string, unknown>; qr?: QrOut; code: number };

function stateOut(st: LiveState, h: HoldState | null): Record<string, unknown> {
  return { mode: st.mode, name: st.name, ...(st.view ? { view: st.view } : {}), ...(st.link ? { link: st.link, role: st.role ?? null } : {}), ...(st.exp ? { exp: new Date(st.exp).toISOString().slice(0, 10) } : {}), ended: st.ended ?? null, running: !!h, connection: h?.conn ?? "offline", peers: h?.peers ?? [], sent: h?.sent ?? 0 };
}
async function linkOut(io: LiveIo, dir: string, st: LiveState, h: HoldState | null, edit: boolean, head: string): Promise<LiveOut> {
  const url = (edit ? st.edit : st.view) ?? "";
  const qr = await writeQr(dir, edit ? "zive-upravy" : "zive", url);
  const rel = path.relative(io.cwd, qr.file);
  const lines = [
    head,
    `URL: ${url}`,
    tr("QR: {0}", rel),
    "",
    qrText(encodeQr(url)),
    "",
    edit
      ? tr("Pošli člověku tento odkaz i QR kód. Smí model i UPRAVOVAT; jeho změny stáhneš příkazem mcad live get. Platí do {0}.", new Date(st.exp ?? 0).toISOString().slice(0, 10))
      : tr("Pošli člověku tento odkaz i QR kód (obrázek). Otevře ho v telefonu i na počítači a vidí konstrukci živě, nic nemůže změnit. Platí do {0}.", new Date(st.exp ?? 0).toISOString().slice(0, 10)),
    tr("Dál pracuj normálně ze stejné složky (mcad run …, MCP nástroj run) – každá operace se člověku ukáže sama, i v dalších bězích. Konec: mcad live end."),
  ];
  return { text: lines.join("\n"), json: { ...stateOut(st, h), ...(edit ? { edit: st.edit } : {}), qr: rel }, qr, code: 0 };
}

export async function liveStart(io: LiveIo, a: Pick<LiveArgs, "name" | "edit" | "open" | "hours" | "fresh">): Promise<LiveOut> {
  const dir = liveDir(io.cwd);
  const run = activeLive(io.cwd);
  if (run && run.state.mode === "own" && !a.fresh) {
    const h = await ensureHolder(io, dir, { ready: true, hours: a.hours });
    return linkOut(io, dir, readState(dir) ?? run.state, h, !!a.edit, tr("✓ živá relace už běží – stejný odkaz platí dál"));
  }
  if (run) await liveEnd(io);
  ensureLiveDir(dir);
  for (const f of ["workspace.json", "hold.json", "cmd.json"]) fs.rmSync(path.join(dir, f), { force: true });
  fs.rmSync(path.join(dir, "box"), { recursive: true, force: true });
  ensureLiveDir(dir);
  const st: LiveState = { v: 1, mode: "own", name: a.name || "Agent", page: `${originOf(io.env)}/cad`, created: Date.now(), ...(a.open ? { open: path.resolve(io.cwd, a.open) } : {}) };
  if (st.open && !fs.existsSync(st.open)) throw new UsageError(tr("mcad live start: soubor „{0}“ neexistuje", a.open!));
  writeState(dir, st);
  const h = await ensureHolder(io, dir, { ready: true, hours: a.hours, waitMs: 30_000 });
  const now = readState(dir);
  if (!h?.ready || !now?.view) {
    if (!holderAlive(dir)) writeState(dir, { ...st, ended: "failed" });
    return { text: tr("✗ živou relaci se nepodařilo založit: {0}", joinFail(h)), json: { ok: false, error: h?.error ?? "timeout" }, code: 1 };
  }
  return linkOut(io, dir, now, h, !!a.edit, tr("✓ živá relace založena – drží na pozadí i mezi běhy"));
}

/** odkaz / kód, nebo obrázek QR kódu živé relace */
async function liveLinkOf(io: LiveIo, text: string): Promise<string> {
  const p = path.resolve(io.cwd, text);
  if (/\.(png|jpe?g)$/i.test(text) && fs.existsSync(p)) {
    const t = decodeQrImage(await imagePixels(new Uint8Array(fs.readFileSync(p))));
    if (!t) throw new UsageError(tr("V obrázku „{0}“ není čitelný QR kód – pošlete ostřejší nebo větší snímek (celý kód i s bílým okrajem), nebo přímo odkaz.", text));
    return t;
  }
  return text;
}
export async function liveJoin(io: LiveIo, a: Pick<LiveArgs, "link" | "name" | "hours">): Promise<LiveOut> {
  const link = await liveLinkOf(io, a.link ?? "");
  const code = liveCodeFrom(link);
  if (!code) throw new UsageError(tr("mcad live join: „{0}“ není odkaz ani kód živé relace (…/l#KÓD)", link));
  if (/\/s\/?#/.test(link)) throw new UsageError(tr("„{0}“ je statický odkaz (snímek), ne živá relace – otevřete ho: mcad run skript.txt --open \"{0}\"", link));
  const dir = liveDir(io.cwd);
  const run = activeLive(io.cwd);
  if (run && !(run.state.mode === "join" && liveCodeFrom(run.state.link ?? "") === code)) await liveEnd(io);
  ensureLiveDir(dir);
  if (!run || run.state.mode !== "join") {
    for (const f of ["workspace.json", "hold.json", "cmd.json"]) fs.rmSync(path.join(dir, f), { force: true });
    writeState(dir, { v: 1, mode: "join", name: a.name || "Agent", page: `${originOf(io.env)}/cad`, created: Date.now(), link: /#/.test(link) ? link : liveUrl(code, `${originOf(io.env)}/cad`) });
  }
  const h = await ensureHolder(io, dir, { ready: true, hours: a.hours, waitMs: 45_000 });
  const st = readState(dir)!;
  if (!h?.ready) {
    if (!holderAlive(dir)) writeState(dir, { ...st, ended: "failed" });
    return { text: tr("✗ připojení k živé relaci selhalo: {0}", joinFail(h)), json: { ok: false, reason: h?.reason ?? "timeout" }, code: 1 };
  }
  const tabs = (readWorkspace(dir)?.tabs ?? []).filter((t) => t.doc).map((t) => `„${t.title}“`);
  return {
    text: [
      tr("✓ připojeno do živé relace jako „{0}“ ({1}); v relaci: {2}", st.name, st.role === "view" ? tr("jen nahlíží") : tr("upravuje"), h.peers.map((p) => p.name).join(", ") || "–"),
      tr("Záložky: {0}", tabs.join(", ") || "–"),
      st.role === "view"
        ? tr("Odkaz je jen k nahlížení: model přečteš (mcad run skript.txt --live), změny se nepošlou – vyžádej si odkaz „K úpravám“.")
        : tr("Pracuj ze stejné složky s přepínačem --live (mcad run skript.txt --live [--live-tab \"název\"]); v MCP stačí nástroj run. Připojení drží i mezi běhy. Odchod: mcad live end."),
    ].join("\n"),
    json: { ok: true, ...stateOut(st, h), tabs },
    code: 0,
  };
}

export async function liveEnd(io: LiveIo): Promise<LiveOut> {
  const a = activeLive(io.cwd);
  if (!a) return { text: tr("ℹ v této složce žádná živá relace neběží"), json: { ok: true, running: false }, code: 0 };
  // ukončit umí jen držitel (podpis zakladatele): spadlý se kvůli tomu spustí
  await ensureHolder(io, a.dir, { ready: true, waitMs: 12_000 });
  writeJson(path.join(a.dir, "cmd.json"), { do: "end", at: Date.now() });
  const t0 = Date.now();
  while (holderAlive(a.dir) && !readState(a.dir)?.ended && Date.now() - t0 < 10_000) await sleep(80);
  const st = readState(a.dir);
  if (st && !st.ended) writeState(a.dir, { ...st, ended: "ended" });
  return { text: a.state.mode === "own" ? tr("✓ živá relace ukončena – odkazy přestaly platit, sledujícím zůstal poslední stav") : tr("✓ odchod z živé relace (relace člověka běží dál)"), json: { ok: true, ended: true }, code: 0 };
}

export async function liveStatus(io: LiveIo): Promise<LiveOut> {
  const st = readState(liveDir(io.cwd));
  if (!st || st.ended) return { text: tr("ℹ v této složce žádná živá relace neběží"), json: { running: false, ...(st?.ended ? { ended: st.ended } : {}) }, code: 1 };
  const h = holderAlive(liveDir(io.cwd));
  const who = (h?.peers ?? []).map((p) => `${p.name}${p.role === "view" ? tr(" (nahlíží)") : ""}`).join(", ") || tr("zatím nikdo");
  return {
    text: [
      st.mode === "own" ? tr("živá relace agenta „{0}“: {1}", st.name, st.view ?? "") : tr("připojeno k relaci člověka: {0} ({1})", st.link ?? "", st.role === "view" ? tr("jen nahlíží") : tr("upravuje")),
      h ? tr("spojení: {0} · v relaci: {1} · odesláno změn: {2}", h.conn, who, h.sent) : tr("držitel relace neběží – další mcad run (nebo mcad live start) ji obnoví pod stejným odkazem"),
    ].join("\n"),
    json: stateOut(st, h),
    code: 0,
  };
}

/** uloží společný stav relace jako .mcad (převzít změny člověka) */
export async function liveGet(io: LiveIo, out: string): Promise<LiveOut> {
  const a = activeLive(io.cwd);
  if (!a) throw new UsageError(tr("živá relace není založená nebo skončila – založte ji: mcad live start (nebo se připojte: mcad live join <odkaz>)"));
  await ensureHolder(io, a.dir, { ready: true });
  const [{ internBlobs }, { projectFile, plainName }, { prepareOutDir }, { recordOutput, sha256 }] = await Promise.all([import("../blobs"), import("../engine/files"), import("../cli/file-sink"), import("../w25hook2/out-ledger")]);
  const dir = prepareOutDir(path.resolve(io.cwd, out));
  const files: string[] = [];
  for (const t of readWorkspace(a.dir)?.tabs ?? []) {
    if (!t.doc) continue;
    const name = `${plainName(t.title)}-zive.mcad`;
    const data = await packProject(projectFile(internBlobs(t.doc) as CadDoc, name).data);
    fs.writeFileSync(path.join(dir, name), data);
    recordOutput(dir, path.join(dir, name), sha256(data));
    files.push(path.relative(io.cwd, path.join(dir, name)));
  }
  return { text: files.length ? tr("✓ stav živé relace uložen: {0} – pokračuj s ním: mcad run skript.txt --open {0}", files.join(", ")) : tr("ℹ v živé relaci zatím není žádný dokument"), json: { ok: true, files }, code: 0 };
}

export async function cmdLive(a: LiveArgs, io: LiveIo & { stdout(s: string): void; stderr(s: string): void; onSignal?: (fn: (sig: string) => void) => () => void }): Promise<number> {
  if (a.op === "hold") {
    const { holdLoop } = await import("./live-hold-run");
    let stop = false;
    const off = io.onSignal?.(() => (stop = true));
    const store = cliStore(io.env);
    try {
      return await holdLoop({ dir: liveDir(io.cwd), transport: () => cliTransport(io.env), ...(store ? { store } : {}), idleHours: a.hours, stop: () => stop, log: (m) => io.stderr(`${new Date().toISOString()} ${m}`) });
    } finally {
      off?.();
    }
  }
  const r =
    a.op === "start" ? await liveStart(io, a) : a.op === "join" ? await liveJoin(io, a) : a.op === "end" ? await liveEnd(io) : a.op === "get" ? await liveGet(io, a.out) : a.op === "link" ? await liveLink(io, a) : await liveStatus(io);
  (a.json ? io.stdout : r.code && a.op !== "status" ? io.stderr : io.stdout)(a.json ? JSON.stringify(r.json) : r.text);
  return r.code;
}
/** znovu vypíše odkaz a QR běžící relace */
export async function liveLink(io: LiveIo, a: Pick<LiveArgs, "edit" | "hours">): Promise<LiveOut> {
  const s = activeLive(io.cwd);
  if (s?.state.mode !== "own") throw new UsageError(tr("v této složce agent žádnou živou relaci nezaložil – mcad live start"));
  return liveStart(io, { ...a, fresh: false, name: s.state.name });
}
