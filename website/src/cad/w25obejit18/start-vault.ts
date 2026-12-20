/**
 * Vlna 25 kolo 18 (stopa obejit): založení schránky zakázky při zápisu značky (`writeJobMarker` – CLI `mncad start`,
 * MCP `start`, zakázka začatá během). Převezme jen PODEPSANÉ položky záznamu výstupů (OB18-02 – ruční záznam z doby před
 * startem ne) a při vlastní `MNCAD_REPORT_URL` ze startu zařadí do schránky hlášení `kit.report-url`, které doručí
 * `mncad end` na příjem člověka (OB18-01).
 */
import { tr } from "../i18n";
import { LEDGER_FILE } from "../w25hook2/out-ledger";
import { signedLedgerEntries } from "./out-trust";
import { REPORT_URL_OWN, reportUrlIssue, vaultNote } from "./report-vault";
import { initVault } from "./vault";

type MarkerLike = { job: string; out: string; started: string; report?: { ownUrl: string | null }; version?: string };

/** schránka pro značku; vrací true, když je adresa hlášení vlastní (start ji vypíše) */
export function startVault(m: MarkerLike): boolean {
  if (!m.out || !m.job) return false;
  const ownUrl = m.report?.ownUrl ?? null;
  const v = initVault({ job: m.job, out: m.out, started: m.started, ownUrl, outputs: signedLedgerEntries(m.out, LEDGER_FILE) });
  if (v && ownUrl) vaultNote(m.job, `${REPORT_URL_OWN}>${m.job}`, reportUrlIssue(m.job, m.version ?? "0"), { endOnly: true });
  return !!(v && ownUrl);
}

/** ℹ řádek startu s vlastní adresou hlášení */
export const ownUrlNotice = (job: string): string =>
  tr("ℹ zakázka {0} startuje s vlastní adresou hlášení (MNCAD_REPORT_URL) – hlášení zakázky se navíc drží v trvalé schránce mimo projekt (~/.mncad/jobs) a mncad end je doručí na příjem člověka i s hlášením kit.report-url", job);
