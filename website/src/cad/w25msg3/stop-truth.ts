/**
 * Kolo 11 (msg3, Z4): běh, který skončil STOP (přísný režim), relaci nezapíše – změny běhu se nedrží. Předávací zpráva
 * z takového běhu to musí říct (dřív: STOP + „relace neuložena“ v protokolu, ale predani.txt jen BLOKOVÁNO s odkazem, jako by
 * šlo o uložený pracovní stav). Výslovné `předat blokováno` přísný režim už nezastaví (w25msg3/agent-block.ts) – relace se
 * uloží a zpráva i protokol říkají totéž.
 */
import { tr } from "../i18n";
import { parseJ } from "../w25msg2/msg-state";

/** řádek zprávy pro běh zastavený STOP (null = běh nezastaven) */
export function stopSessionLine(j: string | null | undefined): string | null {
  return parseJ(j)?.cmd === "stop" ? tr("Relace: neuložena – běh skončil STOP, změny tohoto běhu (i odkaz a QR) se nedrží; nic nepředávat, oprav řádek a spusť skript znovu celý") : null;
}
