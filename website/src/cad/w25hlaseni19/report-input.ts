/**
 * Vlna 25 kolo 19 (stopa hlaseni, N19-01): `mncad report --input` dřív posílal VŽDY na výchozí příjem – i ve zkoušce
 * s `MNCAD_REPORT_URL`. Teď platí stejné pravidlo jako u automatického hlášení: vlastní adresa jen loopback; jinak výchozí
 * příjem, z vývojové kopie žádný (submitCadIssue odmítne s důvodem „vývojová kopie …“, vstup zůstane k opakování).
 */
import { isLoopbackUrl } from "../auto-report";
import type { CadIssueTransport } from "../issue-report";

export function inputTransport(env: Record<string, string | undefined>): CadIssueTransport {
  const own = env.MNCAD_REPORT_URL?.trim();
  return own && isLoopbackUrl(own) ? { endpoint: own } : {};
}
