/** Kolo 18 (gui, VERZE): verze MNCADu v GUI = verze CLI; nasazeno × tato stránka; hlášení nesou verzi. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { CAD_VERSION } from "../diagnostics";
import { MNCAD_VERSION, npmLine, npmState, parseNpmPackage, parseLatestVersion, versionLines, versionState } from "./app-version";

describe("verze MNCADu v GUI", () => {
  it("tvar 0.1.0-<hash> jako CLI (bez sestavení 0.1.0-dev); diagnostika a hlášení nesou tutéž verzi", () => {
    expect(MNCAD_VERSION).toMatch(/^\d+\.\d+\.\d+-(?:[0-9a-f]{8}|dev)$/);
    expect(CAD_VERSION).toBe(MNCAD_VERSION);
  });
  it("latest.json: jen platná verze", () => {
    expect(parseLatestVersion({ version: "0.1.0-0123abcd" })).toBe("0.1.0-0123abcd");
    expect(parseLatestVersion({ version: "1.0" })).toBeNull();
    expect(parseLatestVersion(null)).toBeNull();
  });
  it("nasazeno X / tato stránka Y: shoda, rozdíl = upozornění, neznámá", () => {
    expect(versionState("0.1.0-0123abcd", "0.1.0-0123abcd")).toBe("same");
    expect(versionState("0.1.0-0123abcd", "0.1.0-89abcdef")).toBe("differs");
    expect(versionState("0.1.0-0123abcd", null)).toBe("unknown");
    expect(versionState("0.1.0-dev", "0.1.0-89abcdef")).toBe("unknown");
    const l = versionLines("0.1.0-0123abcd", "0.1.0-89abcdef").join("\n");
    expect(l).toMatch(/0\.1\.0-89abcdef/);
    expect(l).toMatch(/0\.1\.0-0123abcd/);
    expect(l).toMatch(/POZOR/);
    expect(versionLines("0.1.0-0123abcd", null, "HTTP 404").join("\n")).toMatch(/HTTP 404/);
  });
  it("vlna 26 (M26-02): npm novější / starší / stejná podle času vydání, ne podle otisku", () => {
    const n = parseNpmPackage({ "dist-tags": { latest: "0.1.0-0123abcd" }, time: { "0.1.0-0123abcd": "2026-12-25T16:00:00Z" } });
    expect(n).toEqual({ version: "0.1.0-0123abcd", at: "2026-12-25T16:00:00Z" });
    expect(parseNpmPackage({ "dist-tags": { latest: "x" } })).toBeNull();
    expect(npmState(n, "0.1.0-89abcdef", "2026-12-24T00:00:00Z")).toBe("newer");
    expect(npmState(n, "0.1.0-89abcdef", "2026-12-26T00:00:00Z")).toBe("older");
    expect(npmState(n, "0.1.0-0123abcd", null)).toBe("same");
    expect(npmState(null, "0.1.0-0123abcd", null)).toBe("unknown");
    expect(npmLine(n, "0.1.0-89abcdef", "2026-12-24T00:00:00Z")).toMatch(/novější verze 0\.1\.0-0123abcd/);
  });
  it("vlna 26 (M26-02): cad-version.mjs spočítá verzi zdrojového stromu stejně jako sestavení, bez latest.json z .gitignore", async () => {
    const { report, treeVersion } = (await import(pathToFileURL(path.resolve(__dirname, "../../../scripts/cad-version.mjs")).href)) as { treeVersion(): Promise<string>; report(o: object): { lines: string[]; code: number } };
    const { buildDist } = (await import(pathToFileURL(path.resolve(__dirname, "../../../scripts/cad-cli-build.mjs")).href)) as { buildDist(o: object): Promise<{ version: string }> };
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-ver-"));
    try {
      expect(await treeVersion()).toBe((await buildDist({ outRoot: out, tgz: false, log: () => undefined })).version);
    } finally {
      fs.rmSync(out, { recursive: true, force: true });
    }
    expect(report({ git: "a", web: "a", npm: "a" }).code).toBe(0);
    expect(report({ git: "a", web: "b", npm: "b" })).toMatchObject({ code: 1 });
    expect(report({ git: "a", web: null, npm: "a" }).lines.join("\n")).toMatch(/nezjištěno/);
  }, 120_000);
  it("next.config předá stránce verzi CLI z public/cad/cli/latest.json (NEXT_PUBLIC_MNCAD_VERSION)", () => {
    const cfg = fs.readFileSync(path.resolve(__dirname, "../../../next.config.mjs"), "utf8");
    expect(cfg).toMatch(/NEXT_PUBLIC_MNCAD_VERSION/);
    expect(cfg).toMatch(/public\/cad\/cli\/latest\.json/);
  });
});
