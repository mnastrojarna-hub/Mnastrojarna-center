/** Kolo 18 (gui, VERZE): verze MNCADu v GUI = verze CLI; nasazeno × tato stránka; hlášení nesou verzi. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CAD_VERSION } from "../diagnostics";
import { MNCAD_VERSION, parseLatestVersion, versionLines, versionState } from "./app-version";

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
  it("next.config předá stránce verzi CLI z public/cad/cli/latest.json (NEXT_PUBLIC_MNCAD_VERSION)", () => {
    const cfg = fs.readFileSync(path.resolve(__dirname, "../../../next.config.mjs"), "utf8");
    expect(cfg).toMatch(/NEXT_PUBLIC_MNCAD_VERSION/);
    expect(cfg).toMatch(/public\/cad\/cli\/latest\.json/);
  });
});
