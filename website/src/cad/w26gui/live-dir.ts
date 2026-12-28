/**
 * Složka živé relace agenta `.mncad-live/` (vlna 26, M26-01) – jediné místo, přes které spolu mluví běhy a DRŽITEL relace
 * (`mncad live hold`, samostatný proces na pozadí). Relace tak drží přes libovolný počet `mncad run` / volání MCP: běh sám
 * k síti nepotřebuje nic, po každé operaci jen odloží dokument do `box/`; držitel ho sloučí do společného stavu a rozešle.
 *
 *   session.json   klíče a pozvánky relace (tajné – jen pro vlastníka, 0600; složka má vlastní .gitignore „*“)
 *   hold.json      tep držitele: pid, spojení, účastníci, chyba
 *   workspace.json společný stav (pro `live get` a běh v cizí relaci)
 *   box/           dokumenty od běhů (<běh>-<pořadí>.json), držitel je po odeslání smaže = potvrzení
 *   cmd.json       povel držiteli (end / stop)
 */
import fs from "node:fs";
import path from "node:path";
import type { LiveHostSaved } from "../live/session";
import type { LiveConnState } from "../live/transport";
import type { WsTab } from "../live/workspace";
import type { CadDoc } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

export const LIVE_DIR = ".mncad-live";
/** tep starší než tolik ms = držitel neběží */
export const BEAT_STALE_MS = 6000;

export type LiveState = {
  v: 1;
  /** own = relaci založil agent (člověk sleduje), join = agent je host v relaci člověka */
  mode: "own" | "join";
  name: string;
  /** stránka CADu, na kterou vedou odkazy */
  page: string;
  created: number;
  /** own: uložený stav zakladatele (obnovení po pádu / restartu) */
  host?: LiveHostSaved;
  view?: string;
  edit?: string;
  /** konec platnosti pozvánky k nahlížení */
  exp?: number;
  /** join: odkaz od člověka */
  link?: string;
  role?: "edit" | "view";
  /** poslední dokument agenta po záložkách – základ pro sloučení se změnami lidí */
  bases?: Record<string, CadDoc>;
  /** výchozí dokument při založení (cesta .mncad) */
  open?: string;
  ended?: string;
};
export type HoldState = { pid: number; at: number; conn: LiveConnState | "starting"; ready: boolean; me: string; role: string; peers: { name: string; role: string }[]; sent: number; /** přípona textových id entit skici (OPP-2) */ tag?: string; error?: string; reason?: string };
export type BoxMsg = { run: string; seq: number; key: string; title: string; kind: WsTab["kind"]; doc: CadDoc; /** join: dokument, který běh otevřel */ base?: CadDoc; tab?: string };
export type LiveCmdFile = { do: "end" | "stop"; at: number };
export type WorkspaceFile = { at: number; active: string | null; tabs: WsTab[] };

export const liveDir = (cwd: string) => path.join(cwd, LIVE_DIR);
const read = <T>(f: string): T | null => {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8")) as T;
  } catch (bug0) {
    noteBug(bug0, "live-dir.read");
    return null;
  }
};
/** atomický zápis; soubor čte jen vlastník */
export function writeJson(f: string, v: unknown): void {
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(v), { mode: 0o600 });
  fs.renameSync(tmp, f);
}
export function ensureLiveDir(dir: string): void {
  fs.mkdirSync(path.join(dir, "box"), { recursive: true, mode: 0o700 });
  const gi = path.join(dir, ".gitignore");
  if (!fs.existsSync(gi)) fs.writeFileSync(gi, "*\n");
}
export const readState = (dir: string) => {
  const s = read<LiveState>(path.join(dir, "session.json"));
  return s?.v === 1 ? s : null;
};
export const writeState = (dir: string, s: LiveState) => writeJson(path.join(dir, "session.json"), s);
export const readHold = (dir: string) => read<HoldState>(path.join(dir, "hold.json"));
export const readWorkspace = (dir: string) => read<WorkspaceFile>(path.join(dir, "workspace.json"));

const pidAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
};
/** běží držitel (čerstvý tep a živý proces) */
export function holderAlive(dir: string, now = Date.now()): HoldState | null {
  const h = readHold(dir);
  return h && now - h.at < BEAT_STALE_MS && pidAlive(h.pid) ? h : null;
}
/** relace této složky, která ještě neskončila */
export function activeLive(cwd: string): { dir: string; state: LiveState } | null {
  const dir = liveDir(cwd);
  const state = readState(dir);
  return state && !state.ended ? { dir, state } : null;
}

export function putBox(dir: string, m: BoxMsg): void {
  writeJson(path.join(dir, "box", `${m.run}-${String(m.seq).padStart(6, "0")}.json`), m);
}
export function boxFiles(dir: string, run?: string): string[] {
  try {
    return fs.readdirSync(path.join(dir, "box")).filter((f) => f.endsWith(".json") && (!run || f.startsWith(`${run}-`))).sort();
  } catch (bug0) {
    noteBug(bug0, "live-dir.boxFiles");
    return [];
  }
}
/** nejstarší nevyřízená zpráva běhů (poškozená = zahodí se); `drop` = potvrzení (smazání) po odeslání */
export function nextBox(dir: string): { msg: BoxMsg | null; left: number; drop(): void } | null {
  const files = boxFiles(dir);
  if (!files.length) return null;
  const f = path.join(dir, "box", files[0]);
  const m = read<BoxMsg>(f);
  return { msg: m?.doc ? m : null, left: files.length - 1, drop: () => fs.rmSync(f, { force: true }) };
}
