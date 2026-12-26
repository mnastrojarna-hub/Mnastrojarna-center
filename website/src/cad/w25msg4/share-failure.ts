/**
 * Vlna 25 kolo 13 (stopa msg4, ověření kola 12 bod 8 – N2): sdílení v jednom běhu zakázky selhalo (✗ share.*), další běh
 * `předat pdf step` (bez odkazu) dal HOTOVO s řádkem „Odkaz: žádný“ – pravdivé, ale dřívější selhání zpráva zapomněla.
 * Deník zakázky selhání nese (řádek s výsledkem `error` a kódem `share.*`); není-li po něm úspěšné sdílení, zpráva bez
 * odkazu to řekne: „Odkaz: žádný – sdílení v zakázce selhalo (kód, příkaz) a znovu neproběhlo“. Stav předání se nemění
 * (odkaz předání nežádá); hlášení selhání odešlo už v běhu, kde nastalo. Napojení: w25msg/msg-data.ts, w25h/handover-message.ts.
 */
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { jobOf } from "../job";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const SHARE_HEAD = /^(?:sdilet|share|teilen)\b/;

/** text pro řádek „Odkaz:“, když poslední pokus o sdílení v deníku zakázky selhal a po něm žádný neuspěl; jinak null */
export function shareFailureNote(doc: CadDoc | null | undefined): string | null {
  const rows = jobOf(doc)?.journal ?? [];
  let fail: { cmd: string; code: string } | null = null;
  for (const r of rows) {
    const code = (r.codes ?? []).find((c) => c.startsWith("share."));
    const isShare = SHARE_HEAD.test(fold(r.cmd.trim()));
    if ((r.result === "error" || r.result === "stop") && code) fail = { cmd: r.cmd.trim().split(/\s+/).slice(0, 2).join(" "), code };
    else if (isShare && (r.result === "ok" || r.result === "note")) fail = null;
  }
  return fail ? tr("sdílení v zakázce selhalo ({0}, příkaz „{1}“) a znovu neproběhlo – odkaz nevznikl", fail.code, fail.cmd) : null;
}
