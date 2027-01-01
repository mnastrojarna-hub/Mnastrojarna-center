import { expect, it } from "vitest";
import fs from "node:fs";
import crypto from "node:crypto";
import { Session } from "node:inspector";
import { loadavg } from "node:os";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { memoryFileSink, memoryFileSource } from "../engine/host";
import { formatFull } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setLang } from "../i18n";
import { realHost } from "../w22/real-host";
import { perfEntries as perfLog } from "../perf-log";
const F = process.env.F!;
it("motor", async () => {
  setLang("cs");
  const base = (await realHost())();
  const map = Object.fromEntries(fs.readdirSync(`${F}/in`).map((n) => [n, new Uint8Array(fs.readFileSync(`${F}/in/${n}`))]));
  const files = memoryFileSink({ replace: true });
  const host = { ...base, inputs: memoryFileSource(map), files };
  const ws = new MemoryWorkspace();
  const out = `${F}/out/${process.env.TAG}`;
  fs.mkdirSync(out, { recursive: true });
  const log: string[] = [];
  const say = (s: string) => (log.push(s), fs.writeFileSync(`${out}/log.txt`, log.join("\n") + "\n"));
  const s = process.env.PROF ? new Session() : null;
  const post = (m: string, p?: object) => new Promise<any>((r, j) => s!.post(m as any, p as any, (e: any, v: any) => (e ? j(e) : r(v))));
  if (s) { s.connect(); await post("Profiler.enable"); await post("Profiler.setSamplingInterval", { interval: 2000 }); }
  const steps = fs.readFileSync(process.env.JOB!, "utf8").split(/^---\n/m);
  let i = 0;
  for (const t of steps) {
    if (s && process.env.PROF === "heap") await post("HeapProfiler.startSampling", { samplingInterval: 262144, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    else if (s) await post("Profiler.start");
    const [c, t0] = [process.cpuUsage(), performance.now()];
    const res = formatFull(await runScript(ws, t, host));
    const u = process.cpuUsage(c);
    if (s && process.env.PROF === "heap") fs.writeFileSync(`${out}/h${i}.json`, JSON.stringify((await post("HeapProfiler.stopSampling")).profile));
    else if (s) fs.writeFileSync(`${out}/p${i}.cpuprofile`, JSON.stringify((await post("Profiler.stop")).profile));
    say(`#${i} ${t.trim().split("\n").at(-1)}: ${((performance.now() - t0) / 1000).toFixed(1)} s, cpu ${((u.user + u.system) / 1e6).toFixed(1)}, load ${loadavg()[0].toFixed(1)}`);
    fs.writeFileSync(`${out}/z${i}.txt`, ((globalThis as any).__z ?? []).map((x: any) => x.join(" ")).join("\n")); (globalThis as any).__z = [];
    say("   " + res.split("\n").filter((l) => /^✗|^Rozměry|^Geometrie|^Obálka|^Sestava|hmotnost/i.test(l)).map((l) => l.slice(0, 220)).join("\n   "));
    fs.writeFileSync(`${out}/r${i}.txt`, res);
    i++;
  }
  for (const [n, f] of files.files) { fs.writeFileSync(`${out}/${n}`, f.data); say(`${n} ${f.data.length} ${crypto.createHash("sha1").update(f.data).digest("hex").slice(0, 10)}`); }
  say(JSON.stringify((perfLog as any)?.().filter((e: any) => e.ms > 300).map((e: any) => [e.stage, Math.round(e.ms)])));
  expect(1).toBe(1);
}, 3600000);
