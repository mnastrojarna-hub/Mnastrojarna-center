// Vlna 25 kolo 5 (stopa job, bod 2): `mcad overit` bez --out přepsal mcad-out/session.mcad-ws prázdnou relací a další
// `mcad run --resume` selhal. Ověření je teď jen ke čtení: bez --out běží v dočasné složce (po běhu smazané) a relaci
// neukládá nikdy (ani s --out).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseArgs, type RunArgs, type VerifyArgs } from "../cli/args";
import type { Io } from "../cli/main";
import { cmdVerify } from "../cli/overit";

describe("mcad overit jen ke čtení", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "w25e-overit-"));
  const out = path.join(dir, "mcad-out");
  fs.mkdirSync(out);
  const session = path.join(out, "session.mcad-ws");
  fs.writeFileSync(session, "RELACE");
  fs.writeFileSync(path.join(out, "Deska.step"), "ISO-10303-21;");
  fs.writeFileSync(path.join(out, "Deska.mcad"), "{}");
  const io: Io = { stdout: () => undefined, stderr: () => undefined, readStdin: async () => "", cwd: dir, env: { MCAD_REPORT_URL: "http://127.0.0.1:9/", MCAD_REPORT: "0" }, entry: path.join(dir, "mcad.mjs") };

  it("bez --out: argument out prázdný, běh v dočasné složce bez relace, složka po běhu smazaná", async () => {
    const a = parseArgs(["overit", path.join(out, "Deska.step"), path.join(out, "Deska.mcad")]) as VerifyArgs;
    expect(a.out).toBe("");
    const seen: RunArgs[] = [];
    const code = await cmdVerify(a, { ...io, cwd: dir }, async (r) => {
      seen.push(r);
      expect(fs.existsSync(r.out)).toBe(true);
      return 0;
    });
    expect(code).toBe(1); // stub nevypsal verdikt native
    expect(seen).toHaveLength(1);
    expect(seen[0].noSession).toBe(true);
    expect(path.resolve(seen[0].out)).not.toBe(path.resolve(out));
    expect(path.resolve(seen[0].out).startsWith(path.resolve(os.tmpdir()))).toBe(true);
    expect(fs.existsSync(seen[0].out)).toBe(false);
    expect(fs.readFileSync(session, "utf8")).toBe("RELACE");
  });

  it("s --out: relace se neukládá (noSession), výstupní složka zůstane", async () => {
    const a = parseArgs(["overit", path.join(out, "Deska.step"), path.join(out, "Deska.mcad"), "--out", out]) as VerifyArgs;
    const seen: RunArgs[] = [];
    await cmdVerify(a, io, async (r) => {
      seen.push(r);
      return 0;
    });
    expect(seen[0].noSession).toBe(true);
    expect(path.resolve(seen[0].out)).toBe(path.resolve(out));
    expect(fs.readFileSync(session, "utf8")).toBe("RELACE");
  });
});
