import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseOutLine } from "../agent-out";
import { DOC_ARG_RE } from "../cli/args";
import { mergeMcp, mergeSettings } from "../cli/kit";
import { readXData } from "../draft/io/xdata";
import { stepOriginOf } from "../provenance";
import { fileOriginText } from "../w26vyroba/origin-file";
import { adoptOldHome, adoptOldOut } from "./old-files";
import { fillOldEnv, ownExt } from "./old-name";

const dirs: string[] = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "jmeno-"));
  dirs.push(d);
  return d;
};
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

describe("staré jméno programu dál funguje", () => {
  it("přípona, argument příkazové řádky a příkaz exportu", () => {
    expect([ownExt("mncad"), ownExt("mncad-ws"), ownExt("mcad"), ownExt("step")]).toEqual(["mcad", "mcad-ws", "mcad", "step"]);
    for (const f of ["Deska.mncad", "session.mncad-ws", "Deska.mcad", "session.mcad-ws"]) expect(DOC_ARG_RE.test(f)).toBe(true);
    expect(parseOutLine(["export", "mncad"])).toEqual(parseOutLine(["export", "mcad"]));
  });

  it("proměnné prostředí: staré platí, nová má přednost", () => {
    const env: Record<string, string | undefined> = { MNCAD_REPORT_URL: "http://127.0.0.1:9/", MNCAD_LANG: "de", MCAD_LANG: "en" };
    fillOldEnv(env);
    expect(env.MCAD_REPORT_URL).toBe("http://127.0.0.1:9/");
    expect(env.MCAD_LANG).toBe("en");
  });

  it("rozdělaná zakázka: soubory dostanou nové jméno, nic se nepřepíše", () => {
    const d = tmp();
    for (const n of [".mncad-zakazka.json", ".mncad-zakazka.zaloha.json", "mncad-reports.json", "mncad-sealed-reports.json", "session.mncad-ws", "Deska.mncad", ".mncad-out.json"]) fs.writeFileSync(path.join(d, n), n);
    fs.writeFileSync(path.join(d, ".mcad-out.json"), "nový");
    adoptOldOut(d);
    expect(fs.readdirSync(d).sort()).toEqual([".mcad-out.json", ".mcad-zakazka.json", ".mcad-zakazka.zaloha.json", ".mncad-out.json", "Deska.mncad", "mcad-reports.json", "mcad-sealed-reports.json", "session.mcad-ws", "session.mncad-ws"]);
    expect(fs.readFileSync(path.join(d, ".mcad-out.json"), "utf8")).toBe("nový");
  });

  it("klíč podpisu z ~/.mncad se převezme i s právy, jednou", () => {
    const h = tmp();
    fs.mkdirSync(path.join(h, ".mncad", "jobs"), { recursive: true });
    fs.writeFileSync(path.join(h, ".mncad", "job-key"), "k1", { mode: 0o600 });
    adoptOldHome(h, {});
    expect(fs.readFileSync(path.join(h, ".mcad", "job-key"), "utf8")).toBe("k1");
    expect(fs.statSync(path.join(h, ".mcad", "job-key")).mode & 0o777).toBe(0o600);
    fs.writeFileSync(path.join(h, ".mcad", "job-key"), "k2");
    adoptOldHome(h, {});
    expect(fs.readFileSync(path.join(h, ".mcad", "job-key"), "utf8")).toBe("k2");
  });

  it("štítek původu v souborech vydaných dřív", () => {
    const line = "'MNCAD origin: NATIVNI; origin=native job=Z1 journal=abc n=3 geo=def dims=- rev=- imports=-'";
    const now = stepOriginOf(new TextEncoder().encode(line.replace("MNCAD", "MCAD")));
    expect(now).not.toBeNull();
    expect(stepOriginOf(new TextEncoder().encode(line))).toEqual(now);
    expect(fileOriginText("svg", new TextEncoder().encode('<svg>\n<metadata id="mncad-origin">x</metadata></svg>'))).toBe("x");
  });

  it("údaje objektu v DXF / DWG pod aplikací MNCAD", () => {
    const o = { extendedData: new Map([[{ name: "MNCAD" }, { records: [{ code: 1000, rawValue: "e7" }, { code: 1000, rawValue: '{"a":1}' }] }]]) };
    expect(readXData(o as never)).toEqual({ mcad: { id: "e7", json: { a: 1 } } });
  });

  it("sada pro agenty: starý server i hák se nahradí, cizí zůstane", () => {
    const ours = { command: "npx", args: ["-y", "mncad", "mcp"] };
    const m = mergeMcp({ mcpServers: { mncad: ours, jiny: { command: "x" } } }, { mcpServers: { mcad: ours } }, false);
    expect(m).toEqual({ changed: true, value: { mcpServers: { mcad: ours, jiny: { command: "x" } } } });
    const hook = (f: string) => ({ hooks: [{ type: "command", command: `node .claude/hooks/${f}` }] });
    const s = mergeSettings({ hooks: { Stop: [hook("mncad-stop.mjs"), hook("cizi.mjs")] } }, { hooks: { Stop: [hook("mcad-stop.mjs")] } });
    expect(s.value).toEqual({ hooks: { Stop: [hook("cizi.mjs"), hook("mcad-stop.mjs")] } });
  });
});
