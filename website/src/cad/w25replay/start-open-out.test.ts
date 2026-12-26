/**
 * Vlna 25 kolo 6 (stopa replay, nález ver5): `mncad start --open dir/X.mncad --out mncad-out` – výstupní složka je --out,
 * ne složka dokumentu. Dřív značka zakázky nesla `out` = složka dokumentu (pokračování běžící zakázky nechá dokument na
 * místě), takže fronta hlášení (kit.marker-overwrite) i výstupy háku šly do dir/. Hlášení jen na mrtvou místní adresu.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { main, type Io } from "../cli/main";
import { JOB_MARKER } from "../cli/job-marker";

const DEAD = "http://127.0.0.1:9/";
const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});
const tmp = () => {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-replay-out-")));
  dirs.push(d);
  return d;
};
function io(cwd: string): Io & { out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, stdout: (s: string) => void out.push(s), stderr: (s: string) => void err.push(s), cwd, env: { MNCAD_REPORT_URL: DEAD }, entry: path.join(cwd, "mncad.mjs"), readStdin: async () => "" } as unknown as Io & { out: string[]; err: string[] };
}
const readJ = (f: string) => JSON.parse(fs.readFileSync(f, "utf8")) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe("start --open respektuje --out (značka i fronta hlášení)", () => {
  it("pokračování běžící zakázky z dir/ do --out mncad-out: značka out = mncad-out, druhý start → fronta v mncad-out", async () => {
    const cwd = tmp();
    expect(await main(["start", "model", "Deska", "--out", "dir"], io(cwd))).toBe(0);
    const id = readJ(path.join(cwd, "dir", "Deska.mncad")).job.id as string;
    // nové pracovní místo: značka zůstala jinde (jiný checkout / člověk ji odstranil), dokument zakázky je v dir/
    fs.rmSync(path.join(cwd, JOB_MARKER));
    const r = io(cwd);
    expect(await main(["start", "--open", "dir/Deska.mncad", "--out", "mncad-out", "--json"], r)).toBe(0);
    expect(JSON.parse(r.out.join(""))).toMatchObject({ mode: "continue", job: id });
    const m = readJ(path.join(cwd, JOB_MARKER));
    expect(m.out).toBe(path.join(cwd, "mncad-out"));
    expect(m.file).toBe(path.join(cwd, "dir", "Deska.mncad"));
    // další start za běžící zakázky se odmítne a hlášení jde do fronty ve výstupní složce --out, ne do dir/
    const e = io(cwd);
    expect(await main(["start", "model", "Jiný", "--out", "mncad-out"], e)).toBe(3);
    expect(fs.existsSync(path.join(cwd, "mncad-out", "mncad-reports.json"))).toBe(true);
    expect(fs.existsSync(path.join(cwd, "dir", "mncad-reports.json"))).toBe(false);
    // pokračování téže zakázky do téže --out zůstává pokračováním (žádné hlášení navíc)
    expect(await main(["start", "--open", "dir/Deska.mncad", "--out", "mncad-out"], io(cwd))).toBe(0);
    expect(await main(["end"], io(cwd))).toBe(0);
  });
});
