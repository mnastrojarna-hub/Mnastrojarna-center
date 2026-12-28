/**
 * `mncad vyrobitelnost <díl.mncad|step> [technologie] [mez=hodnota …] [--json]` (vlna 26, AU26-11) – kontrola vyrobitelnosti
 * souboru bez skriptu. Tentýž příkaz `vyrobitelnost …` jako v běhu a v aplikaci; jen čte: běží v dočasné složce, relaci ani
 * soubory nezapisuje. Nálezy jsou upozornění, kód ukončení je 0 i s nálezy; ≠ 0 jen když kontrola neproběhla.
 */
import { limitWords } from "../w27limity/auto-limits";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { tr } from "../i18n";
import { parseArgs, type DfmArgs, type RunArgs } from "./args";
import type { Io } from "./main";

export async function cmdDfm(a: DfmArgs, io: Io, run: (r: RunArgs, io: Io) => Promise<number>): Promise<number> {
  const file = path.resolve(io.cwd, a.file);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    io.stderr(tr("mncad: soubor „{0}“ neexistuje", a.file));
    return 3;
  }
  const word = (s: string) => (/\s/.test(s) ? `"${s.replace(/["\r\n]/g, " ")}"` : s);
  const script = `otevřít "${path.basename(file).replace(/"/g, "")}"\nvyrobitelnost${a.words.map((w) => ` ${word(w)}`).join("")}\n`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-dfm-"));
  const r = parseArgs(["run", "-", "--out", tmp, "--formats", "none", "--lang", a.lang, ...limitWords(a), ...(a.json ? ["--json"] : [])]) as RunArgs;
  // člověku stačí lokalizovaný výpis kontroly; strojový protokol je v --json
  const io2: Io = { ...io, readStdin: async () => script };
  try {
    return await run({ ...r, extraRoots: [path.dirname(file)], noSession: true, verifyOnly: true }, io2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
