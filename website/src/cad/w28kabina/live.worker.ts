/// <reference lib="webworker" />
/** Vlákno živého letu (vlna 28, LT28-11): počítá po taktech podle hodin a posílá oknu nové řádky záznamu. */
import { loadLang, setLang } from "../i18n";
import { noteBug, sendBugsToPage } from "../w28hlaseni/quiet";
import { FlightError } from "../w28let/plane";
import { craftJob } from "./craft";
import { Cockpit } from "./fly";
import { Live, type FromLive, type ToLive } from "./live";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
sendBugsToPage();
const say = (m: FromLive) => ctx.postMessage(m);
let live: Live | null = null;
function fail(err: unknown): void {
  live = null;
  if (err instanceof FlightError) return say({ k: "error", text: err.what, ...(err.fix ? { fix: err.fix } : {}) });
  noteBug(err, "live.worker");
  say({ k: "error", text: err instanceof Error ? err.message : String(err) });
}
function loop(): void {
  if (!live) return;
  try {
    const m = live.pump();
    if (m) say(m);
    if (live.c.end) return;
  } catch (e) {
    return fail(e);
  }
  setTimeout(loop, 15);
}
ctx.onmessage = async (e: MessageEvent<ToLive>) => {
  const m = e.data;
  try {
    if (m.k === "act") return live?.push(m.acts);
    if (m.k === "pause") return live?.pause(m.on);
    await loadLang(m.lang);
    setLang(m.lang);
    const c = new Cockpit(m.craft ? craftJob(m.craft.need, m.craft.drawn).job : m.job);
    live = new Live(c, () => performance.now(), m.plan);
    say({ k: "ready", plane: c.log.plane, cols: c.log.cols, ...(c.log.info ? { info: c.log.info } : {}) });
    say(live.news());
    loop();
  } catch (err) {
    fail(err);
  }
};
