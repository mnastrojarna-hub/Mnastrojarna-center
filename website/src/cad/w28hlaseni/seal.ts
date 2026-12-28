/**
 * Zašifrování neodeslaných hlášení do projektu `.mncad` (HL28-02) – jen Node (CLI, MCP). Obálku rozbalí jen server příjmu,
 * tvar popisuje public/cad/report/klic.php. Vedle ní je v souboru čitelně napsáno, co to je a kam to půjde.
 */
import { constants, createCipheriv, createHmac, createPublicKey, publicEncrypt, randomBytes } from "node:crypto";
import type { CadIssueRequest } from "../issue-report";
import type { SealKey } from "./seal-key";
import type { SealedReport } from "./sealed";

export function sealReport(r: CadIssueRequest, key: SealKey): SealedReport {
  const ks = randomBytes(64);
  const iv = randomBytes(16);
  const c = createCipheriv("aes-256-cbc", ks.subarray(0, 32), iv);
  const d = Buffer.concat([c.update(JSON.stringify(r), "utf8"), c.final()]);
  const pub = createPublicKey({ key: Buffer.from(key.spki, "base64"), format: "der", type: "spki" });
  return {
    v: 1,
    id: r.p_request_id,
    k: key.k,
    e: publicEncrypt({ key: pub, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha1" }, ks).toString("base64"),
    i: iv.toString("base64"),
    d: d.toString("base64"),
    m: createHmac("sha256", ks.subarray(32)).update(iv).update(d).digest("base64"),
  };
}
