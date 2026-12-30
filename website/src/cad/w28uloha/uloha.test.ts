/** Vlna 28 (AG28-06): záznam dlouhé úlohy, deník kroků a volby příkazu. Celý průběh přes MCP a CLI: e2e/cad-w28-uloha.e2e.cjs. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseArgs, type McpArgs } from "../cli/args";
import { TaskJournal } from "./journal";
import { resultOf, runningJson } from "./run";
import { alive, claim, createTask, readState, sweep, taskDir, taskHolding, writeState } from "./store";

let out = "";
beforeEach(() => void (out = fs.mkdtempSync(path.join(os.tmpdir(), "uloha-"))));
afterEach(() => fs.rmSync(out, { recursive: true, force: true }));
const args = parseArgs(["mcp"]) as McpArgs;
const make = (text: string, holds: string | null = null) => {
  const t = createTask(out, { tool: "export_manufacturing_package", input: { text }, cwd: out, args }, holds);
  if ("busy" in t) throw new Error(t.busy);
  return t;
};

describe("záznam úlohy", () => {
  it("stejné volání se připojí, jiné založí další, do obsazené složky nikdo", () => {
    const a = make("deska", out);
    expect(make("deska", out)).toMatchObject({ joined: true, state: { id: a.state.id } });
    expect(createTask(out, { tool: "repair_drawing", input: {}, cwd: out, args }, out)).toEqual({ busy: a.state.id });
    expect(taskHolding(out, out)?.id).toBe(a.state.id);
    expect(make("hřídel").state.id).not.toBe(a.state.id);
    writeState(a.dir, { ...a.state, status: "done" });
    expect(make("deska", out).joined).toBe(false);
  });
  it("číslo úlohy nevede jinam než do složky úloh", () => {
    for (const id of ["../x", "U-../../x", "/etc", "U-", ""]) expect(taskDir(out, id)).toBeNull();
    expect(taskDir(out, "U-12301200-abcdef")).toBe(path.join(out, ".ulohy", "U-12301200-abcdef"));
  });
  it("pokus spustí jen jeden; bez tepu nebo procesu je mrtvý", () => {
    const { dir, state } = make("deska");
    expect([claim(dir, 1), claim(dir, 1), claim(dir, 2)]).toEqual([true, false, true]);
    const now = Date.now();
    const s = { ...state, pid: process.pid, at: new Date(now).toISOString() };
    expect(alive(s, now)).toBe(true);
    expect(alive({ ...s, at: new Date(now - 60_000).toISOString() }, now)).toBe(false);
    expect(alive({ ...s, pid: 2 ** 22 + 7 }, now)).toBe(false);
    sweep(dir);
    expect(fs.readdirSync(dir).sort()).toEqual(["stav.json", "zadani.json"]);
  });
  it("dokud není výsledek na disku, za hotové se nevydá", () => {
    const { dir, state } = make("deska");
    expect(runningJson(state, {})).toMatchObject({ status: "running", finished: false });
    const r = resultOf(dir, { ...readState(dir)!, status: "done" });
    expect(r.isError).toBe(true);
    expect(r.task).not.toBe("done");
  });
});

describe("deník kroků", () => {
  const open = () => new TaskJournal(out, null, true, () => undefined, () => undefined);
  const rec = (key: string) => ({ key, r: { text: key }, report: null }) as Parameters<TaskJournal["add"]>[0];
  it("nedopsaný řádek se zahodí a další zápis nepokazí", () => {
    const j = open();
    j.add(rec("a"), new Uint8Array([1]));
    fs.appendFileSync(path.join(out, "denik.jsonl"), '{"key":"b","r":');
    const k = open();
    expect(k.recs.map((x) => x.key)).toEqual(["a"]);
    k.add(rec("b"), new Uint8Array([2]));
    const l = open();
    expect(l.recs.map((x) => x.key)).toEqual(["a", "b"]);
    expect([...l.session(2)!]).toEqual([2]);
    expect(l.session(1)).toBeNull();
    expect(l.reached()).toBe(200_000);
  });
});

it("volby --wait a stav ve třech jazycích", () => {
  for (const w of ["stav", "status", "stand"]) expect(parseArgs([w, "U-12301200-abcdef", "--wait", "5", "--stop"])).toMatchObject({ cmd: "task", id: "U-12301200-abcdef", wait: 5, stop: true });
  expect(parseArgs(["balik", "deska", "--wait=9"])).toMatchObject({ cmd: "outcome", wait: 9 });
  expect(() => parseArgs(["stav", "--wait", "x"])).toThrow();
});
