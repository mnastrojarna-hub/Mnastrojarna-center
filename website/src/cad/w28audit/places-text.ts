/** ZV28-02: věty o místě vady; bez jádra, čte je i stránka. */
import { tr } from "../i18n";

/** dovětek hlášky: kde je vada a proč nejspíš vznikla */
export function placesText(s: { badPlaces?: string[]; touchPlaces?: string[] }): string {
  return [
    s.badPlaces?.length ? tr("místo vady: {0}", s.badPlaces.join(", ")) : "",
    s.touchPlaces?.length ? tr("nejspíš proto, že se tu dvě plochy jen dotýkají v jednom bodě: {0} – posuň nebo zvětši jeden z tvarů aspoň o 0,01 mm, aby se protnuly, nebo oddělily", s.touchPlaces.join(", ")) : "",
  ].filter(Boolean).map((x) => ` · ${x}`).join("");
}
