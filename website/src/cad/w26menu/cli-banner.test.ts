/** Vlna 26 AU26-05: `mcad run` se na Linuxu nahradí sám sebou s MALLOC_ARENA_MAX=1 (scripts/cad-cli-banner.mjs). */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
// @ts-expect-error – skript bez typů
import { CLI_BANNER } from "../../../scripts/cad-cli-banner.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-banner-"));
const file = path.join(dir, "mcad.mjs");
fs.writeFileSync(file, `${CLI_BANNER}\nimport fs from "node:fs";\nconsole.log(JSON.stringify({ pid: process.pid, arena: process.env.MALLOC_ARENA_MAX ?? null, prah: process.env.MALLOC_MMAP_THRESHOLD_ ?? null, argv: process.argv.slice(2), stdin: fs.readFileSync(0, "utf8") }));\n`);
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
const run = (argv: string[], env: Record<string, string> = {}) => {
  const e: NodeJS.ProcessEnv = { ...process.env, ...env };
  if (!("MALLOC_ARENA_MAX" in env)) delete e.MALLOC_ARENA_MAX;
  const r = spawnSync(process.execPath, [file, ...argv], { env: e, input: "stav\n", encoding: "utf8" });
  return { r, out: JSON.parse(r.stdout) as { pid: number; arena: string | null; prah: string | null; argv: string[]; stdin: string } };
};
const supported = process.platform === "linux" && typeof (process as { execve?: unknown }).execve === "function";

describe("začátek svazku CLI", () => {
  it.runIf(supported)("run: stejné PID, argumenty i stdin, jedna aréna malloc, nic na stderr", () => {
    const { r, out } = run(["run", "-", "--out", "x y"]);
    expect(out).toEqual({ pid: r.pid, arena: "1", prah: "262144", argv: ["run", "-", "--out", "x y"], stdin: "stav\n" });
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
  });
  it("ostatní příkazy a vlastní nastavení uživatele beze změny", () => {
    expect(run(["help"]).out.arena).toBeNull();
    expect(run(["run"], { MALLOC_ARENA_MAX: "4" }).out.arena).toBe("4");
  });
  it.runIf(supported)("vlastní práh uživatele zůstane", () => {
    expect(run(["run"], { MALLOC_MMAP_THRESHOLD_: "65536" }).out).toMatchObject({ arena: "1", prah: "65536" });
  });
});
