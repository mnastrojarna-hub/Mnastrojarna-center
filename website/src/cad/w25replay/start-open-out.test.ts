/**
 * Vlna 25 kolo 6 (stopa replay, nález ver5): `mcad start --open dir/X.mcad --out mcad-out` – výstupní složka je --out,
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
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mcad-replay-out-")));
  dirs.push(d);
  return d;
};
function io(cwd: string): Io & { out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, stdout: (s: string) => void out.push(s), stderr: (s: string) => void err.push(s), cwd, env: { MCAD_REPORT_URL: DEAD }, entry: path.join(cwd, "mcad.mjs"), readStdin: async () => "" } as unknown as Io & { out: string[]; err: string[] };
}
const readJ = (f: string) => JSON.parse(fs.readFileSync(f, "utf8")) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe("start --open respektuje --out (značka i fronta hlášení)", () => {
  it("pokračování běžící zakázky z dir/ do --out mcad-out: značka out = mcad-out, druhý start → fronta v mcad-out", async () => {
    const cwd = tmp();
    expect(await main(["start", "model", "Deska", "--out", "dir"], io(cwd))).toBe(0);
    const id = readJ(path.join(cwd, "dir", "Deska.mcad")).job.id as string;
    // nové pracovní místo: značka zůstala jinde (jiný checkout / člověk ji odstranil), dokument zakázky je v dir/
    fs.rmSync(path.join(cwd, JOB_MARKER));
    const r = io(cwd);
    expect(await main(["start", "--open", "dir/Deska.mcad", "--out", "mcad-out", "--json"], r)).toBe(0);
    expect(JSON.parse(r.out.join(""))).toMatchObject({ mode: "continue", job: id });
    const m = readJ(path.join(cwd, JOB_MARKER));
    expect(m.out).toBe(path.join(cwd, "mcad-out"));
    expect(m.file).toBe(path.join(cwd, "dir", "Deska.mcad"));
    // další start za běžící zakázky se odmítne a hlášení jde do fronty ve výstupní složce --out, ne do dir/
    const e = io(cwd);
    expect(await main(["start", "model", "Jiný", "--out", "mcad-out"], e)).toBe(3);
    expect(fs.existsSync(path.join(cwd, "mcad-out", "mcad-reports.json"))).toBe(true);
    expect(fs.existsSync(path.join(cwd, "dir", "mcad-reports.json"))).toBe(false);
    // pokračování téže zakázky do téže --out zůstává pokračováním (žádné hlášení navíc)
    expect(await main(["start", "--open", "dir/Deska.mcad", "--out", "mcad-out"], io(cwd))).toBe(0);
    expect(await main(["end"], io(cwd))).toBe(0);
  });
});
