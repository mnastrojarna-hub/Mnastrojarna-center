/**
 * Vlna 28, LT28-11 – let v okně: vlákno živého letu, záznam, který z něj přibývá, a přehrávání. Okno se ptá jen „co ukázat teď“
 * (`frame`), takže živý let i záznam kreslí tatáž cesta.
 */
import { getLang, tr } from "../i18n";
import { noteBug, watched } from "../w28hlaseni/quiet";
import type { FlightLog } from "../w28let/log";
import type { Drawn } from "../w28let/craft";
import type { Act } from "./fly";
import type { FromLive, Push, State, ToLive } from "./live";
import type { CockpitCmd } from "./parse";
import { Tape } from "./read";

export type Mode = "idle" | "starting" | "live" | "paused" | "ended" | "file";
/** o kolik s je obraz za výpočtem, aby se mezi řádky prokládal plynule */
const BEHIND = 0.12;
const SPEED_MAX = 8;
export class Session {
  mode: Mode = "idle";
  log: FlightLog | null = null;
  tape: Tape | null = null;
  acts: Act[] = [];
  /** poslední takt */
  n = 0;
  state: State | null = null;
  error: { text: string; fix?: string } | null = null;
  /** zobrazený čas a přehrávání záznamu */
  t = 0;
  playing = false;
  speed = 1;
  private w: Worker | null = null;
  constructor(private make: () => Worker = () => watched(new Worker(new URL("./live.worker.ts", import.meta.url), { type: "module" }), "cockpit")) {}

  start(cmd: CockpitCmd, drawn?: Drawn): void {
    this.stop();
    Object.assign(this, { mode: "starting", error: null, acts: [], n: 0, t: 0, playing: false, state: null, log: null, tape: null });
    try {
      const w = (this.w = this.make());
      w.onmessage = (e: MessageEvent<FromLive>) => this.take(e.data);
      w.onerror = (e) => this.fail(e.message || tr("vlákno výpočtu se nespustilo"));
      this.send({ k: "start", job: cmd.job, lang: getLang(), ...(cmd.acts.length ? { plan: cmd.acts } : {}), ...(cmd.craft && drawn ? { craft: { need: cmd.craft, drawn } } : {}) });
    } catch (e) {
      noteBug(e, "cockpit.start");
      this.fail(e instanceof Error ? e.message : String(e));
    }
  }
  private send(m: ToLive): void {
    this.w?.postMessage(m);
  }
  private fail(text: string, fix?: string): void {
    this.stop();
    this.error = { text, ...(fix ? { fix } : {}) };
    this.mode = this.log?.rows.length ? "ended" : "idle";
  }
  private take(m: FromLive): void {
    if (m.k === "error") return this.fail(m.text, m.fix);
    if (m.k === "ready") {
      this.log = { format: "mcad-flight", version: 1, plane: m.plane, cols: m.cols, rows: [], events: [], ...(m.info ? { info: m.info } : {}) };
      this.tape = new Tape(this.log);
      return;
    }
    if (!this.log) return;
    this.log.rows.push(...m.rows);
    this.log.events = m.events;
    this.acts.push(...m.acts);
    this.n = m.n;
    this.state = m.state;
    if (this.mode === "starting") this.mode = "live";
    if (m.state.end) {
      this.mode = "ended";
      this.t = this.last;
      this.end();
    }
  }
  private end(): void {
    this.w?.terminate();
    this.w = null;
  }
  act(acts: Push[]): void {
    if (this.mode === "live" && acts.length) this.send({ k: "act", acts });
  }
  pause(): void {
    if (this.mode !== "live") return;
    this.send({ k: "pause", on: true });
    this.mode = "paused";
    this.playing = false;
  }
  resume(): void {
    if (this.mode !== "paused") return;
    this.send({ k: "pause", on: false });
    this.mode = "live";
    this.playing = false;
    this.t = this.last;
  }
  /** konec letu; záznam zůstane */
  finish(): void {
    if (this.mode === "live" || this.mode === "paused") (this.mode = "ended"), this.end();
  }
  stop(): void {
    this.end();
    if (this.mode !== "file") this.mode = this.log?.rows.length ? "ended" : "idle";
  }
  open(log: FlightLog): void {
    this.end();
    Object.assign(this, { mode: "file", log, tape: new Tape(log), acts: [], n: 0, state: null, error: null, t: log.rows[0][0], playing: false });
  }
  get first(): number {
    return this.log?.rows[0]?.[0] ?? 0;
  }
  get last(): number {
    return this.tape?.end ?? 0;
  }
  seek(t: number): void {
    if (this.mode === "live") this.pause();
    this.t = Math.min(this.last, Math.max(this.first, t));
  }
  play(on: boolean): void {
    if (on && this.t >= this.last) this.t = this.first;
    this.playing = on;
  }
  /** posune zobrazený čas o `dt` sekund hodin a vrátí ho */
  frame(dt: number): number {
    if (this.mode === "live") {
      const top = Math.max(this.first, this.last - BEHIND / 2);
      // obraz běží rovnoměrně kousek za výpočtem; když moc zaostane nebo ho dožene, srovná se
      const gap = top - this.t;
      this.t = gap > 0.6 ? top : Math.min(top, this.t + dt * Math.min(1.3, Math.max(0, (this.state?.rate ?? 1) + (gap - BEHIND / 2) * 2)));
    } else if (this.playing) {
      this.t = Math.min(this.last, this.t + dt * Math.min(SPEED_MAX, this.speed));
      if (this.t >= this.last) this.playing = false;
    }
    return this.t;
  }
}
/** záznam ze souboru; neplatný řekne proč */
export function readLog(text: string): FlightLog {
  let q: Partial<FlightLog>;
  try {
    q = JSON.parse(text) as Partial<FlightLog>;
  } catch {
    throw new Error(tr("soubor není záznam letu"));
  }
  if (q?.format !== "mcad-flight" || !Array.isArray(q.cols) || !Array.isArray(q.rows) || !q.rows.length) throw new Error(tr("soubor není záznam letu"));
  if (q.version !== 1) throw new Error(tr("záznam je z novější verze programu"));
  const n = q.cols.length;
  if (q.cols[0]?.key !== "t" || q.rows.some((r, i) => !Array.isArray(r) || r.length !== n || !r.every((v) => typeof v === "number") || (i > 0 && r[0] < q.rows![i - 1][0]))) throw new Error(tr("záznam letu je poškozený"));
  const range = (v: unknown) => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "number");
  const i = q.info;
  const good = i && typeof i.fuel === "number" && Array.isArray(i.engines) && Array.isArray(i.circuits) && typeof i.beta === "number" && !!i.ctrls && Object.values(i.ctrls).every(range);
  return { format: "mcad-flight", version: 1, plane: String(q.plane ?? ""), cols: q.cols.map((c) => ({ key: String(c.key), unit: String(c.unit ?? "") })), rows: q.rows, events: Array.isArray(q.events) ? q.events : [], ...(good ? { info: i } : {}) };
}
