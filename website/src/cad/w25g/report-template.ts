/**
 * Vlna 25 kolo 7 (qr, ver5 bod 10, cizí agent T02): pole `actual` automatického hlášení neslo šablonu kódu se zástupci
 * „{0}“ (handover.pending, op.failed …) – hlášení tak ztrácelo obsah. Zástupce se vyplní argumentem vytaženým z textu záznamu
 * (engine/codes.ts `codeArgs`), maskovaným jako příkaz (`maskCommand`: názvy, uvozovky, soubory, cesty a dlouhá čísla → *);
 * argument, který z textu vytáhnout nejde, je „*“. Žádná zákaznická data, žádný nevyplněný zástupce.
 */
import { codeArgs } from "../engine/codes";

export function filledTemplate(key: string, code: string, text: string, mask: (s: string) => string): string {
  if (!/\{\d+\}/.test(key)) return key;
  const args = codeArgs(code, text);
  return key.replace(/\{(\d+)\}/g, (_m, i: string) => {
    const a = args?.[Number(i)];
    const masked = a == null || !a.trim() ? "" : mask(a).slice(0, 80);
    return masked || "*";
  });
}
