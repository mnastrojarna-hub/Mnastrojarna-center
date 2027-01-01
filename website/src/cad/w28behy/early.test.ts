/** AU28-11: hotový soubor a odkaz se ohlásí, než běh skončí; přerušený běh nese poslední uložený soubor a odkaz */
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
