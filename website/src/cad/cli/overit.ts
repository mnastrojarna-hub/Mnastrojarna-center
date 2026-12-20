/**
 * `mncad overit <výstup> <deník> [--out DIR] [--json]` (vlna 25, A10 – kap. 4a.3 plánu): doklad původu hotového výstupu
 * u příjemce. Spustí běh se skriptem `zakázka ověřit "výstup" "deník"` (engine/provenance-op.ts) – deník zakázky se
 * přehraje v čisté relaci jádra a výstup (STEP, PDF, DXF, .mncad) se s ním porovná. Kód ukončení 0 jen pro
 * NATIVNÍ – ověřeno přehráním; S IMPORTEM, NEOVĚŘENO i nesoulad = 1 (chyba použití / souboru = 3 jako u `run`).
 * Ověření nic neodesílá (bez automatického hlášení – výsledek je verdikt, ne zádrhel agenta).
 * Vlna 25 kolo 5 (job): ověření je JEN KE ČTENÍ – bez --out běží v dočasné složce (smaže se), relaci nikdy neukládá; dřív
 * přepsalo mncad-out/session.mncad-ws prázdnou relací a další `--resume` selhal.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { tr } from "../i18n";
import { parseArgs, type RunArgs, type VerifyArgs } from "./args";
import type { Io } from "./main";

export async function cmdVerify(a: VerifyArgs, io: Io, run: (r: RunArgs, io: Io) => Promise<number>): Promise<number> {
  const files = [a.output, a.journal].map((f) => path.resolve(io.cwd, f));
  for (const f of files)
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) {
      io.stderr(tr("mncad: soubor „{0}“ neexistuje", path.relative(io.cwd, f) || f));
      return 3;
    }
  const q = (f: string) => `"${path.basename(f).replace(/"/g, "")}"`;
  const script = `zakázka ověřit ${q(files[0])} ${q(files[1])}\n`;
  const tmp = a.out ? null : fs.mkdtempSync(path.join(os.tmpdir(), "mncad-overit-"));
  const lim = ["--timeout", String(a.timeout ?? 300), "--max-mem", String(a.maxMem ?? 2048)]; // kolo 19 (N19-22): limity do běhu
  const r = parseArgs(["run", "-", "--out", tmp ?? a.out, "--formats", "none", "--lang", a.lang, ...lim, ...(a.json ? ["--json"] : [])]) as RunArgs;
  const roots = [...new Set(files.map((f) => path.dirname(f)))];
  let out = "";
  const code = await run({ ...r, extraRoots: roots, noSession: true, verifyOnly: true }, {
    ...io,
    readStdin: async () => script,
    stdout: (s: string) => {
      out += `${s}\n`;
      io.stdout(s);
    },
  }).finally(() => {
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  });
  const rec = (await import("../w25pravda19/timeout-detail")).verifyRecovery(code, r.timeout, r.maxMem, a.output, a.journal); // N19-22: postup obnovy
  if (rec) io.stderr(rec);
  if (code >= 3) return code;
  // kolo 18 (obejit, OB18-07): nesoulad původu = podezření na obejití → hlášení
  const rl = await (await import("../w25obejit18/verify-report")).reportVerify({ cwd: io.cwd, env: io.env, version: (await import("./main")).cliVersion(io.entry), output: files[0], text: out });
  if (rl) io.stderr(rl);
  return /verdict["=:]+\s*"?native\b/.test(out) && !/origin\.(mismatch|not-latest)/.test(out) ? 0 : 1; // kolo 16 (CLI16-01): stará revize = 1
}
