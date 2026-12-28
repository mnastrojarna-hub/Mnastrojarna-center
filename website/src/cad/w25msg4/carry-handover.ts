/**
 * Vlna 25 kolo 13 (stopa msg4, ověření kola 12 bod 5): nástroj MCP `stav` (i `mncad run` se `zakázka stav`) po předání
 * HOTOVO ukazoval `J … export=none link=none` – verdikty exportu a odkazu se braly jen z TOHOTO běhu, který nic
 * neexportoval ani nesdílel. Stav zakázky tak popíral vydané a ověřené výstupy.
 *
 * Teď: běh bez vlastního exportu a odkazu (export=none, link=none, cmd=ok) převezme verdikty `export` a `link` z poslední
 * PODEPSANÉ předávací zprávy deníku předání (w25r24m/handover-seal.ts), jen když popisuje TENTÝŽ stav: stejná zakázka,
 * revize modelu i stav tělesa a zpráva není zastaralá. Jinak se nic nemění (změněný model = výstupy z předání neplatí).
 * Napojení: cli/main.ts (`mncad run`) a cli/mcp.ts (nástroje MCP) jedním řádkem před výpisem protokolu.
 */
import type { RunReport } from "../engine/protocol-types";
import { tr } from "../i18n";
import { jFields, latestHandover } from "../w25r24m/handover-seal";
import { alignJobStatusWithJ, syncJobStatusValues } from "../w25drw6/status-value-sync";
import { noteBug } from "../w28hlaseni/quiet";

const field = (j: string, k: string): string | null => new RegExp(`(?:^|\\s)${k}=(\\S+)`).exec(j)?.[1] ?? null;
const put = (j: string, k: string, v: string): string => j.replace(new RegExp(`((?:^|\\s)${k}=)\\S+`), `$1${v}`);

const EXPORTS = new Set(["ok", "unchecked", "fail"]);
const LINKS = new Set(["verified", "unverified", "broken"]);

/** J předávací zprávy (řádek „J job=…“ v textu zprávy) */
const msgJ = (text: string): string | null => /^J job=.*$/m.exec(text)?.[0] ?? null;

/** převezme export / odkaz z podepsané zprávy předání téhož stavu; vrací true, když se J změnil */
export function carryHandoverVerdicts(report: RunReport, outDir: string): boolean {
  const a = report.agent;
  if (!a) return false;
  alignJobStatusWithJ(report); // kolo 15 (drw6 bod 4): původ ve výpisu stavu = J (táž zakázka a revize)
  const j = a.header[0];
  // kolo 15 (int15): odkaz smí nést poslední vlastní výsledek ověření (drw6 – MCP v témže procesu po `odkaz ověřit`);
  // export se převezme i tak, odkaz jen když běh žádný výsledek nemá
  const curLink = field(j, "link");
  if (field(j, "export") !== "none" || field(j, "cmd") !== "ok") return false;
  let last: ReturnType<typeof latestHandover>;
  try {
    last = latestHandover(outDir);
  } catch (bug0) {
    noteBug(bug0, "carry-handover.carryHandoverVerdicts");
    return false;
  }
  if (!last.ok || last.stale) return false;
  const cur = jFields(j);
  const e = last.entry;
  if (cur.job === "-" || cur.job !== e.job || cur.rev !== e.rev || cur.solid !== e.solid) return false;
  const mj = msgJ(e.text);
  if (!mj) return false;
  const ex = field(mj, "export");
  const ln = field(mj, "link");
  const exOk = !!ex && EXPORTS.has(ex);
  const lnOk = curLink === "none" && !!ln && LINKS.has(ln);
  if (!exOk && !lnOk) return false;
  let nj = j;
  if (exOk) {
    nj = put(nj, "export", ex);
    a.verdicts = { ...a.verdicts, export: ex as typeof a.verdicts.export };
  }
  if (lnOk) {
    nj = put(nj, "link", ln);
    a.verdicts = { ...a.verdicts, link: ln as typeof a.verdicts.link };
  }
  // ověřeno jen tehdy, když převzaté verdikty projdou stejnou podmínkou jako v běhu (agent-state.ts)
  const verified = a.verified && (a.verdicts.export === "ok" || a.verdicts.export === "none") && (a.verdicts.link === "verified" || a.verdicts.link === "none");
  if (verified !== a.verified) {
    a.verified = verified;
    nj = put(nj, "verified", verified ? "1" : "0");
  }
  const before = tr("před exportem a předáním: výsledek předává protokol MNCADu – tvrď jen to, co protokol dokládá (R24)");
  const beforeLink = tr("R24: předej příkazem předat – odpověď uživateli = předávací zpráva MNCADu (predani.txt) beze změny a nic jiného (otázky ke kótám „?“ už ve zprávě jsou)");
  const sameLink = curLink === "none" || curLink === ln; // kolo 15 (int15): jiný poslední výsledek ověření odkazu = zpráva už neplatí celá
  const p = sameLink && (a.header[1] === `P ${before}` || a.header[1] === `P ${beforeLink}`) ? `P ${tr("R24: předáno – odpověď uživateli = podepsaná předávací zpráva MNCADu (predani.txt, znovu ji vypíše mncad zprava) beze změny a nic jiného")}` : a.header[1];
  a.header = [nj, p];
  syncJobStatusValues(report, cur.job, { ...(exOk ? { export: ex } : {}), ...(lnOk ? { link: ln } : {}) }); // kolo 15 (drw6 bod 4): výpis stavu = J
  return true;
}
