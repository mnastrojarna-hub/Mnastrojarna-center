/**
 * Vlna 25 kolo 8 (jobfix, nález ver7 N4): podpis snímku hlášení ve značce zakázky.
 *
 * Ověření kola 7: přepsaná `report.url` (a `report.ownUrl`) ve značce `.mncad-zakazka.json` přesměrovala automatická hlášení
 * na jiný místní příjem a CLI k tomu vypsalo zavádějící „MNCAD_REPORT_URL se neuplatnil“. Snímek hlášení (`report`) proto
 * při startu podepíše HMAC-SHA256 s klíčem z domovské složky uživatele (`~/.mncad/job-key`, práva 0600 – mimo projekt
 * agenta). Snímek, jehož podpis nesedí (nebo chybí), se neuplatní: adresa hlášení se pak určí z prostředí procesu stejně
 * jako bez zakázky (jen místní 127.0.0.1 / localhost, jinak výchozí příjem) a změna se nahlásí jako `kit.report-disabled`.
 *
 * Bez zapisovatelné domovské složky se použije otisk SHA-256 (`s1:`) – ten zachytí ruční úpravu jen spolu s klíčem
 * dostupným při ověření (je-li klíč k dispozici, platí jen `h1:`).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { noteBug } from "../w28hlaseni/quiet";

export type SealedReport = { off: boolean; url: string | null; reason?: string; ownUrl: string | null };

/** soubor klíče podpisu (domovská složka uživatele – ne projekt agenta) */
// ve vitestu dočasná složka procesu – testy nesahají do skutečné domovské složky
export const sealKeyFile = (): string => (process.env.VITEST ? path.join(os.tmpdir(), `mncad-test-home-${process.pid}`, ".mncad", "job-key") : path.join(os.homedir(), ".mncad", "job-key"));

/** klíč podpisu; při prvním použití se vytvoří (null = domovská složka není k dispozici) */
export function sealKey(create = true): Buffer | null {
  const file = sealKeyFile();
  try {
    const hex = fs.readFileSync(file, "utf8").trim();
    if (/^[0-9a-f]{64}$/.test(hex)) return Buffer.from(hex, "hex");
  } catch (bug0) {
    noteBug(bug0, "job-seal.sealKey");
    /* zatím není */
  }
  if (!create) return null;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    const key = crypto.randomBytes(32);
    // „wx“: dva procesy naráz – vyhraje první, druhý si přečte jeho klíč
    try {
      fs.writeFileSync(file, key.toString("hex") + "\n", { mode: 0o600, flag: "wx" });
      return key;
    } catch {
      const hex = fs.readFileSync(file, "utf8").trim();
      return /^[0-9a-f]{64}$/.test(hex) ? Buffer.from(hex, "hex") : null;
    }
  } catch (bug0) {
    noteBug(bug0, "job-seal.sealKey.2");
    return null;
  }
}

const canon = (job: string, r: SealedReport): string => JSON.stringify(["mncad-report-seal/1", job, !!r.off, r.url ?? null, r.ownUrl ?? null, r.reason ?? null]);

/** podpis snímku hlášení zakázky `job` */
export function sealReport(job: string, r: SealedReport, key: Buffer | null = sealKey()): string {
  return key ? `h1:${crypto.createHmac("sha256", key).update(canon(job, r)).digest("hex")}` : `s1:${crypto.createHash("sha256").update(canon(job, r)).digest("hex")}`;
}

const eq = (a: string, b: string): boolean => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** podpis sedí se snímkem (bez klíče se přijme jen otisk `s1:`; s klíčem jen `h1:`) */
export function sealOk(job: string, r: SealedReport | undefined, seal: string | undefined): boolean {
  if (!r || typeof seal !== "string") return false;
  const key = sealKey(false);
  if (key) return seal.startsWith("h1:") && eq(seal, sealReport(job, r, key));
  return seal.startsWith("s1:") && eq(seal, sealReport(job, r, null));
}
