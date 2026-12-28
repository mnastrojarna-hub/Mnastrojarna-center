/**
 * Vlna 25 kolo 18 (stopa obejit, OB18-02): záznam výstupů `.mncad-vystupy.json` už nestačí podvrhnout dopsáním SHA-256.
 *
 * Dřív byl záznam prostý JSON `{sha256: jméno}` ve složce agenta – agent bez háku (Codex) přepsal STEP a dopsal jeho otisk,
 * nebo (Claude Code) ještě PŘED startem zakázky, kdy hák nic nehlídá, položil do výstupní složky ruční STEP se záznamem
 * a start ho převzal. Teď:
 *
 *  1. každá položka záznamu nese podpis HMAC-SHA256 klíčem z domovské složky (`~/.mncad/job-key`, job-seal.ts);
 *  2. během zakázky je autoritou SCHRÁNKA ZAKÁZKY mimo složku agenta (`vault.ts` → `outputs`): výstup patří MNCADu jen,
 *     když ho během zakázky zapsal MNCAD; start převezme jen položky záznamu s platným podpisem (dřívější výstupy MNCADu),
 *     ruční záznam bez podpisu NE. Soubor CADu / výkresu, jehož otisk ve schránce není → `předat` / `mncad end` BLOKOVÁNO
 *     a `bypass.suspected` (w25hook2/out-ledger.ts `scanForeign`).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { sealKey } from "../w25jobfix/job-seal";
import { jobForOut, readVault, updateVault } from "./vault";
import { noteBug } from "../w28hlaseni/quiet";

const canon = (sha: string, name: string) => `mncad-out/1\u0000${sha}\u0000${path.basename(name)}`;

/** podpis položky záznamu výstupů (null = klíč není k dispozici) */
export function signOutput(sha: string, name: string, key: Buffer | null = sealKey()): string | null {
  return key ? `h1:${crypto.createHmac("sha256", key).update(canon(sha, name)).digest("hex")}` : null;
}

/** platí podpis položky? */
export function outputSigOk(sha: string, name: string, sig: unknown): boolean {
  if (typeof sig !== "string" || !sig.startsWith("h1:")) return false;
  const key = sealKey(false);
  if (!key) return false;
  const want = signOutput(sha, name, key)!;
  return want.length === sig.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig));
}

/** výstup zapsaný MNCADem během zakázky → schránka zakázky (nic nedělá mimo zakázku) */
export function vaultRecordOutput(dir: string, sha: string, name: string): void {
  const job = jobForOut(dir);
  if (job) updateVault(job, (v) => void (v.outputs[sha] = path.basename(name)));
}

/** otisky výstupů MNCADu ve složce `dir` podle schránky běžící zakázky (null = složka nepatří běžící zakázce) */
export function trustedOutputs(dir: string): Set<string> | null {
  const job = jobForOut(dir);
  if (!job) return null;
  const v = readVault(job);
  return v ? new Set(Object.keys(v.outputs)) : null;
}

/** položky záznamu ve složce s platným podpisem (start je převezme do schránky) */
export function signedLedgerEntries(dir: string, ledgerFile: string): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    const l = JSON.parse(fs.readFileSync(path.join(dir, ledgerFile), "utf8")) as { files?: Record<string, string>; sig?: Record<string, string> };
    for (const [sha, name] of Object.entries(l.files ?? {})) if (outputSigOk(sha, name, l.sig?.[sha])) out[sha] = name;
  } catch (bug0) {
    noteBug(bug0, "out-trust.signedLedgerEntries");
    /* žádný záznam */
  }
  return out;
}
