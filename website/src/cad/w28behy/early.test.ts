/** AU28-11: hotový soubor a odkaz se ohlásí, než běh skončí; přerušený běh nese poslední uložený soubor a odkaz */
import { checkResult } from "../w27mcp/link";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { progressTokenOf, runProgress } from "./mcp-progress";
import { RunTracker } from "../engine/run-queue";
import { testKit } from "../w26vykres/testkit";
import { beforeEach, describe, expect, it } from "vitest";
import { JobThread } from "../cli/watchdog";
import { setLang } from "../i18n";
import { runningJson, runningText } from "../w28uloha/run";
import { EarlyResults, linkOf, readyItems, savedBefore } from "./early";

const sha = "0123456789abcdef".repeat(4);
const mcad = { name: "Celek.mcad", format: "mcad", modelRev: "r·aaaaaa", sha256: sha };
const step = { name: "Celek.step", format: "step", modelRev: "r·aaaaaa", sha256: sha, check: { ok: true, text: "" } };
const bad = { name: "Vadny.step", format: "step", sha256: sha, check: { ok: false, text: "" } };
const link = { level: "measure", text: "url=https://x.test/s/abc mode=self exp=none chars=20", data: { url: "https://x.test/s/abc", mode: "self" } };
const verified = { level: "measure", text: "url=https://x.test/s/abc ok=1 mode=self exp=none chars=20", data: { url: "https://x.test/s/abc", ok: true } };
const broken = { level: "measure", text: "url=https://x.test/s/zzz ok=0 reason=expired chars=20", data: { url: "https://x.test/s/zzz", ok: false } };
beforeEach(() => setLang("cs"));

describe("hotové věci běhu", () => {
  it("soubory bez selhané kontroly a odkazy", () => {
    expect(readyItems([step, bad], [link, verified, broken])).toEqual(["soubor Celek.step · r·aaaaaa · check=ok · sha256 0123456789ab", "odkaz https://x.test/s/abc", "odkaz ověřen https://x.test/s/abc"]);
    expect(linkOf({ level: "measure", text: "V=12", data: 12 })).toBeNull();
  });
  it("krátký běh nehlásí nic navíc, dlouhý po 3 s a jen jednou", () => {
    const e = new EarlyResults();
    e.event({ t: "op-end", files: [mcad], entries: [link] }, 1000);
    expect(e.due(2000)).toEqual([]);
    expect(e.due(4000)).toHaveLength(2);
    expect(e.due(9000)).toEqual([]);
  });
  it("úloha MCP ukáže hotové výsledky, i když ještě běží", () => {
    const s = { id: "U-test1", tool: "run", status: "running", created: new Date().toISOString(), moved: new Date().toISOString(), attempt: 1, stuck: 0, reached: 0, pid: 1, space: "", at: "", steps: 1, dir: null, ready: ["odkaz https://x.test/s/abc"] } as never;
    expect(runningText(s, "zeptej se")).toMatch(/NENÍ HOTOVO[\s\S]*Hotovo už teď[\s\S]*https:\/\/x\.test\/s\/abc/);
    expect(runningJson(s)).toMatchObject({ finished: false, ready: ["odkaz https://x.test/s/abc"] });
  });
});

describe("přerušený běh", () => {
  it("projekt má přednost před exportem, vadný soubor se nenabízí", () => {
    expect(savedBefore([mcad, step, bad], [link])!.data).toEqual({ file: { name: "Celek.mcad", rev: "r·aaaaaa", sha256: sha }, link: "https://x.test/s/abc" });
    expect(savedBefore([bad], [])).toBeNull();
  });
  it("✗ run.memory po uložení: běh zůstane neúspěšný a řekne, co platí", () => {
    const cur = { id: 1, req: { script: "uložit", lang: "cs", out: { kind: "dir", dir: "out" } }, call: { lang: "cs", timeoutSec: 0, deadline: null }, entries: [link], files: [mcad], ops: [], inFlight: { line: null, op: "build", at: Date.now() }, peak: 2909, t0: Date.now() };
    const r = JobThread.prototype.compose.call({ cur, o: { maxMemMB: 2900 }, starved: null } as never, "memory", "2909 MB")!;
    const e = r.entries.find((x) => x.code === "run.memory")!;
    expect(e.line).toBeNull();
    expect(e.text).toMatch(/poslední uložený soubor Celek\.mcad · r·aaaaaa · sha256 0123456789ab platí a jde otevřít; odkaz je hotový: https:\/\/x\.test\/s\/abc/);
    expect((e.data as { saved: unknown }).saved).toEqual({ file: { name: "Celek.mcad", rev: "r·aaaaaa", sha256: sha }, link: "https://x.test/s/abc" });
    expect(r.counts.errors).toBe(1);
    expect(r.files?.[0]?.run).toBe("fail");
  });
});

describe("AU28-11 okno a vzdálený plugin: hotové hned po operaci", () => {
  it("runReport ohlásí soubor dřív, než běh pokračuje dalším řádkem", async () => {
    const kit = await testKit();
    const log: string[] = [];
    const host: EngineHost = { kernel: kit.kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    const r = await runReport(new MemoryWorkspace(), 'nový díl "A"\nkvádr 10 10 10\nexport step "a.step"\nnový díl "B"\nkvádr 20 10 10\nblbost', host, {
      hooks: { opStart: (line) => void log.push(`řádek ${line}`) },
      onReady: (items, files) => void log.push(`hotovo ${files.map((f) => f.name).join()} ${items.join()}`),
    });
    const at = log.findIndex((x) => x.startsWith("hotovo a.step"));
    expect(log[at]).toMatch(/check=ok/);
    expect(at).toBeLessThan(log.indexOf("řádek 4"));
    expect(log.filter((x) => x.startsWith("hotovo"))).toHaveLength(1);
    expect(r.counts.errors).toBe(1); // běh sám zůstává neúspěšný
  }, 120_000);
  it("fronta běhů okna drží hotové položky jen u běžícího běhu", () => {
    const t = new RunTracker();
    const e = t.begin({ kind: "script", source: "console", label: "x" });
    t.start(e.id);
    t.ready(e.id, ["soubor a"]);
    t.ready(e.id, ["soubor a", "soubor b"]);
    expect(t.snapshot(t.get(e.id)!).ready).toEqual(["soubor a", "soubor b"]);
    t.end(e.id, "done");
    t.ready(e.id, ["pozdě"]);
    expect(t.get(e.id)!.ready).toHaveLength(2);
  });
  it("slot výsledku: cizí obsah se ořízne, hotové jen u běžícího běhu", () => {
    const x = checkResult({ v: 1, state: "running", at: 1, ready: ["a\nb", 5, "c".repeat(900)] });
    expect(x!.ready).toEqual(["a b", "c".repeat(300)]);
    expect(checkResult({ v: 1, state: "done", at: 1, ready: ["a"] })!.ready).toBeUndefined();
  });
  it("místní MCP: hotový soubor hned, řádek nejvýš jednou za vteřinu, pořadí roste", () => {
    const sent: { params: { progressToken: unknown; progress: number; message: string } }[] = [];
    let t = 0;
    const p = runProgress("tok", (m) => void sent.push(m as never), () => t);
    p.script("kvádr 1 1 1\nexport step\nkoule 5");
    const start = (line: number) => p.event({ t: "op-start", line, op: "x", at: 0 });
    start(1);
    start(2);
    p.event({ t: "op-end", line: 2, op: "x", ms: 1, entries: [], files: [step] } as never);
    t = 1500;
    start(3);
    expect(sent.map((m) => m.params.message)).toEqual(["řádek 1 z 3: kvádr 1 1 1", expect.stringContaining("Celek.step · r·aaaaaa · check=ok"), "řádek 3 z 3: koule 5"]);
    expect(sent.map((m) => m.params.progress)).toEqual([1, 2, 3]);
    expect(sent[0].params.progressToken).toBe("tok");
    expect(progressTokenOf({ _meta: { progressToken: 0 } })).toBe(0);
    expect(progressTokenOf({})).toBeNull();
  });
});
