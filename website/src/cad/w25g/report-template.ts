/**
 * Vlna 25 kolo 7 (qr, ver5 bod 10, cizí agent T02): pole `actual` automatického hlášení neslo šablonu kódu se zástupci
 * „{0}“ (handover.pending, op.failed …) – hlášení tak ztrácelo obsah. Zástupce se vyplní argumentem vytaženým z textu záznamu
 * (engine/codes.ts `codeArgs`), očištěným jako příkaz (`maskCommand` → `redactSecrets`: jen tajemství a kontakty, kolo 17c).
 *
 * Vlna 26 (Q26-05): asi polovina hlášení měla místo obsahu „*“. Vlastní text záznamu šabloně kódu neodpovídá (konzolové
 * „✗ …“ = `msg.error` bez předpony „chyba: “, `scopedError`, `coded(…, { text })`, text v jiném jazyce) a `codeArgs` vrátí
 * null – dřív „*“ za každý zástupce. Teď:
 *  - `msg.*` (obecný kód konzole): `{0}` = vždy celý text záznamu;
 *  - text neodpovídá šabloně: celý text záznamu místo šablony (je to úplná hláška, jak ji viděl uživatel);
 *  - kód bez zástupce s vlastním textem: šablona · text;
 *  - „*“ zůstane jen za argument, který je v textu opravdu prázdný.
 * Vše prochází `mask` (tajemství a kontakty); žádný nevyplněný zástupce.
 */
import { codeArgs, codeText, type Code } from "../engine/codes";
import { noteBug } from "../w28hlaseni/quiet";

/** nejdelší jeden argument / celý vlastní text v hlášení (pole `actual` má 2000 znaků a nese i stav modelu) */
const ARG_MAX = 300;
const TEXT_MAX = 900;
const cut = (s: string, n: number) => (Array.from(s).length > n ? `${Array.from(s).slice(0, n - 1).join("")}…` : s);

export function filledTemplate(key: string, code: string, text: string, mask: (s: string) => string): string {
  const whole = text.trim() ? cut(mask(text), TEXT_MAX) : "";
  if (!/\{\d+\}/.test(key)) {
    let same = text.trim() === key || text.trim() === code; // místo chyby v GUI nese jako text jen kód (w25gui/gui-error-sites.ts)
    try {
      same ||= text.trim() === codeText(code as Code);
    } catch (bug0) {
      noteBug(bug0, "report-template.filledTemplate");
      /* kód mimo registr – šablona se jen porovná s textem */
    }
    return same || !whole ? key : `${key} · ${whole}`;
  }
  const args = /^msg\./.test(code) ? [text] : codeArgs(code, text);
  if (!args) return whole || key.replace(/\{\d+\}/g, "*");
  return key.replace(/\{(\d+)\}/g, (_m, i: string) => {
    const a = args[Number(i)];
    const masked = a == null || !a.trim() ? "" : cut(mask(a), ARG_MAX);
    return masked || "*";
  });
}
