/** Vlna 26: N20-07 (žádné falešné run.killed z jiné relace) a N22-13 (hlídač pádu odešle hlášení sám). Skutečné procesy. */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { killedTailLines, RUN_FILE, runBegin, takeKilledRuns } from "../w25obejit18/run-record";
import { runAlive, STALE_MS } from "./run-alive";
import { KILLED_CMD, startWatchdog } from "./run-watchdog";

const dirs: string[] = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-beh-"));
  dirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});
const deadPid = () => spawnSync(process.execPath, ["-e", ""]).pid;
const edit = (out: string, f: (r: Record<string, unknown>) => Record<string, unknown>) => {
  const file = path.join(out, RUN_FILE);
  const all = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, Record<string, unknown>>;
  fs.writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, r]) => [k, f(r)]))));
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("N20-07 dotaz na stav z jiné relace", () => {
  it("běh z jiného prostoru procesů s čerstvou značkou běží dál; bez zápisu je ukončený", () => {
    const now = Date.now();
    const r = { pid: deadPid(), space: "jiny|pid:[1]", at: new Date(now - 4000).toISOString() };
    expect(runAlive(r, now)).toBe(true);
    expect(runAlive({ ...r, at: new Date(now - STALE_MS - 1000).toISOString() }, now)).toBe(false);
  });
  it("záznam běžícího běhu se jiné relaci neodebere ani nenahlásí", () => {
    const out = tmp();
    const rec = runBegin(out);
    edit(out, (r) => ({ ...r, pid: deadPid(), space: "sandbox|pid:[2]" }));
    expect(takeKilledRuns([out])).toEqual([]);
    expect(fs.existsSync(path.join(out, RUN_FILE))).toBe(true);
    edit(out, (r) => ({ ...r, at: new Date(Date.now() - STALE_MS - 5000).toISOString() }));
    expect(takeKilledRuns([out]).length).toBe(1);
    rec.end();
  });
  it("stejný prostor procesů: mrtvé PID se pozná hned", () => {
    const out = tmp();
    runBegin(out);
    edit(out, (r) => ({ ...r, pid: deadPid() }));
    expect(takeKilledRuns([out]).length).toBe(1);
  });
});

describe("N22-13 hlídač pádu", () => {
  /** náhrada CLI: zapíše argumenty, se kterými ji hlídač spustil */
  const fakeCli = (dir: string) => {
    const f = path.join(dir, "mncad.mjs");
    fs.writeFileSync(f, `import fs from "node:fs"; fs.writeFileSync(${JSON.stringify(path.join(dir, "zavolano.json"))}, JSON.stringify(process.argv.slice(2)));`);
    return f;
  };
  const parent = (dir: string, end: string) => {
    // proces běhu: spustí hlídače stejným kódem a pak skončí podle `end`
    const code = startWatchdogSource(dir);
    return spawn(process.execPath, ["-e", `${code}; ${end}`], { stdio: "ignore" });
  };
  const startWatchdogSource = (dir: string) => {
    // kód hlídače ze zdroje modulu, sledovaný proces = proces běhu
    const src = fs.readFileSync(path.join(__dirname, "run-watchdog.ts"), "utf8");
    const body = /const CODE = `([\s\S]*?)`;/.exec(src)![1].replace("${JSON.stringify(KILLED_CMD)}", JSON.stringify(KILLED_CMD));
    return `const c=require("node:child_process").spawn(process.execPath,["-e",${JSON.stringify(body)},String(process.pid),${JSON.stringify(fakeCli(dir))},${JSON.stringify(dir)},"100"],{detached:true,stdio:"ignore"});c.unref()`;
  };
  it("zabitý běh (SIGKILL): hlídač sám spustí zařazení hlášení pro jeho výstupní složku", async () => {
    const d = tmp();
    const p = parent(d, "setInterval(()=>{},1000)");
    await wait(400);
    expect(fs.existsSync(path.join(d, "zavolano.json"))).toBe(false);
    p.kill("SIGKILL");
    for (let i = 0; i < 60 && !fs.existsSync(path.join(d, "zavolano.json")); i++) await wait(100);
    expect(JSON.parse(fs.readFileSync(path.join(d, "zavolano.json"), "utf8"))).toEqual([KILLED_CMD, "--out", d]);
  });
  it("řádný konec běhu hlídače ukončí", async () => {
    const d = tmp();
    const stop = startWatchdog({ entry: fakeCli(d), out: d, env: { ...process.env }, everyMs: 50 });
    await wait(200);
    stop();
    await wait(300);
    expect(fs.existsSync(path.join(d, "zavolano.json"))).toBe(false);
  });
  it("po hlídači další volání výsledky vypíše, ale podruhé nehlásí", () => {
    setLang("cs");
    const out = tmp();
    const rec = runBegin(out);
    rec.event({ t: "op-end", line: 1, op: "feature", entries: [{ level: "ok", line: 1, text: "Kvádr 1 přidán" }, { level: "error", code: "msg.error", line: 1, text: "x" }] });
    edit(out, (r) => ({ ...r, pid: deadPid() }));
    expect(takeKilledRuns([out], true).map((r) => !!r.reported)).toEqual([false]);
    expect(takeKilledRuns([out], true)).toEqual([]);
    const [again] = takeKilledRuns([out]);
    expect(again.reported).toBe(true);
    expect(killedTailLines(again).join("\n")).toMatch(/Kvádr 1 přidán/);
    expect(takeKilledRuns([out])).toEqual([]);
  });
});
