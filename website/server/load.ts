/**
 * Měření zatížení (VE28-07) pro pozdější přehled v CRM. Jen čísla: kolik úloh běží a čeká, kolik lidí pracuje, procesor, paměť,
 * disk, délky a pády. Žádné názvy, firmy ani obsah. Poslední den po minutách je v paměti, delší řada v `zatez/RRRR-MM-DD.jsonl`.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type Sample = {
  at: string;
  running: number;
  waiting: number;
  /** nejdéle čekající úloha teď [s] */
  wait_s: number;
  /** lidé a firmy s úlohou za posledních 15 minut */
  people: number;
  firms: number;
  cpu_pct: number;
  mem_mb: number;
  mem_total_mb: number;
  disk_used_pct: number;
  /** za poslední minutu */
  done: number;
  failed: number;
  crashed: number;
  /** medián a 95. percentil délky výpočtu a čekání úloh za poslední hodinu [s] */
  run_p50_s: number;
  run_p95_s: number;
  wait_p95_s: number;
  job_mem_p95_mb: number;
  alert: ("cpu" | "memory" | "disk" | "wait" | "crash")[];
};
type Ended = { at: number; sec: number; wait: number; memMB: number; status: "done" | "failed" | "cancelled"; crashed: boolean };
export type Now = { running: number; waiting: number; oldest: number | null };

export const pct = (v: readonly number[], p: number): number => {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)];
};
/** obsazená paměť stroje; v omezeném kontejneru jen vlastní skupina bez mezipaměti souborů, kterou jádro kdykoli uvolní */
function usedMemory(): number {
  const cap = process.constrainedMemory?.() ?? 0;
  if (cap > 0 && cap < os.totalmem())
    for (const [dir, file] of [["/sys/fs/cgroup", "memory.current"], ["/sys/fs/cgroup/memory", "memory.usage_in_bytes"]])
      try {
        const all = Number(fs.readFileSync(`${dir}/${file}`, "utf8"));
        const cache = Number(/^(?:total_)?inactive_file (\d+)/m.exec(fs.readFileSync(`${dir}/memory.stat`, "utf8"))?.[1] ?? 0);
        return Math.max(0, all - cache);
      } catch {
        /* jiná verze skupin, nebo bez přístupu */
      }
  return os.totalmem() - (process.availableMemory?.() ?? os.freemem());
}
const r1 = (v: number) => Math.round(v * 10) / 10;
const KEEP_FILES = 90;

export class Load {
  readonly history: Sample[] = [];
  private ended: Ended[] = [];
  private readonly seen = new Map<string, { at: number; firm: string }>();
  private cpu = { at: process.hrtime.bigint(), busy: 0 };
  constructor(private readonly dir: string, private readonly totalMB: number, private readonly workDir: string) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.cpuPct();
  }
  active(user: string, firm: string): void {
    this.seen.set(`${firm}|${user}`, { at: Date.now(), firm });
  }
  end(e: Omit<Ended, "at">): void {
    this.ended.push({ at: Date.now(), ...e });
  }
  /** vytížení všech jader od minulého měření; v kontejneru jen vlastní skupina */
  private cpuPct(): number {
    const at = process.hrtime.bigint();
    let busy: number;
    let cores = os.availableParallelism();
    try {
      busy = Number(/^usage_usec (\d+)/m.exec(fs.readFileSync("/sys/fs/cgroup/cpu.stat", "utf8"))![1]) / 1e6;
      const [q, p] = fs.readFileSync("/sys/fs/cgroup/cpu.max", "utf8").split(" ");
      if (q !== "max") cores = Number(q) / Number(p);
    } catch {
      busy = os.cpus().reduce((n, c) => n + (c.times.user + c.times.nice + c.times.sys + c.times.irq) / 1000, 0);
    }
    const dt = Number(at - this.cpu.at) / 1e9;
    const v = dt > 0.05 ? (100 * (busy - this.cpu.busy)) / dt / cores : 0;
    this.cpu = { at, busy };
    return Math.max(0, Math.min(100, v));
  }
  sample(n: Now, keep: boolean): Sample {
    const now = Date.now();
    this.ended = this.ended.filter((x) => now - x.at < 3_600_000);
    for (const [k, v] of this.seen) if (now - v.at > 900_000) this.seen.delete(k);
    const min = this.ended.filter((x) => now - x.at < 60_000);
    const d = fs.statfsSync(this.dir);
    const w = fs.statfsSync(this.workDir);
    const disk = Math.max(1 - d.bavail / d.blocks, 1 - w.bavail / w.blocks) * 100;
    const s: Sample = {
      at: new Date(now).toISOString(),
      running: n.running,
      waiting: n.waiting,
      wait_s: n.oldest === null ? 0 : Math.round((now - n.oldest) / 1000),
      people: this.seen.size,
      firms: new Set([...this.seen.values()].map((x) => x.firm)).size,
      cpu_pct: keep ? r1(this.cpuPct()) : (this.history.at(-1)?.cpu_pct ?? 0),
      mem_mb: Math.round(usedMemory() / 1048576),
      mem_total_mb: this.totalMB,
      disk_used_pct: r1(disk),
      done: min.filter((x) => x.status === "done").length,
      failed: min.filter((x) => x.status === "failed").length,
      crashed: min.filter((x) => x.crashed).length,
      run_p50_s: r1(pct(this.ended.map((x) => x.sec), 0.5)),
      run_p95_s: r1(pct(this.ended.map((x) => x.sec), 0.95)),
      wait_p95_s: r1(pct(this.ended.map((x) => x.wait), 0.95)),
      job_mem_p95_mb: Math.round(pct(this.ended.map((x) => x.memMB), 0.95)),
      alert: [],
    };
    s.alert = [...(s.cpu_pct > 70 ? ["cpu" as const] : []), ...(s.mem_mb > 0.7 * s.mem_total_mb ? ["memory" as const] : []), ...(s.disk_used_pct > 80 ? ["disk" as const] : []), ...(s.wait_s > 30 ? ["wait" as const] : []), ...(s.crashed ? ["crash" as const] : [])];
    if (keep) {
      this.history.push(s);
      if (this.history.length > 1440) this.history.shift();
      fs.appendFileSync(path.join(this.dir, `${s.at.slice(0, 10)}.jsonl`), `${JSON.stringify(s)}\n`, { mode: 0o600 });
      for (const f of fs.readdirSync(this.dir).sort().slice(0, -KEEP_FILES)) fs.rmSync(path.join(this.dir, f), { force: true });
    }
    return s;
  }
}
