/**
 * `mncad overit <výstup> <deník> [--out DIR] [--json]` (vlna 25, A10 – kap. 4a.3 plánu): doklad původu hotového výstupu
 * u příjemce. Spustí běh se skriptem `zakázka ověřit "výstup" "deník"` (engine/provenance-op.ts) – deník zakázky se
 * přehraje v čisté relaci jádra a výstup (STEP, PDF, DXF, .mncad) se s ním porovná. Kód ukončení 0 jen pro
 * NATIVNÍ – ověřeno přehráním; S IMPORTEM, NEOVĚŘENO i nesoulad = 1 (chyba použití / souboru = 3 jako u `run`).
 * Ověření nic neodesílá (bez automatického hlášení – výsledek je verdikt, ne zádrhel agenta).
 */
import fs from "node:fs";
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
  const r = parseArgs(["run", "-", "--out", a.out, "--formats", "none", "--lang", a.lang, "--no-report", ...(a.json ? ["--json"] : [])]) as RunArgs;
  const roots = [...new Set(files.map((f) => path.dirname(f)))];
  let out = "";
  const code = await run({ ...r, extraRoots: roots }, {
    ...io,
    readStdin: async () => script,
    stdout: (s: string) => {
      out += `${s}\n`;
      io.stdout(s);
    },
  });
  if (code >= 3) return code;
  return /verdict["=:]+\s*"?native\b/.test(out) && !/origin\.mismatch/.test(out) ? 0 : 1;
}
