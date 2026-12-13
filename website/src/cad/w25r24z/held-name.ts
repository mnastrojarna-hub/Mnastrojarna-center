/**
 * Vlna 25 kolo 10 (stopa r24z, V9-3): zástupný text za název dílu, který detektor žádostí zachytil – v předávací zprávě se
 * zachycený název neobjeví nikde (řádek Díl, body původu „… dokument „název““, razítko, názvy souborů, ✗ navíc z běhu).
 */
import { tr } from "../i18n";

/** název dílu do předávací zprávy (zástupný text) */
export const NAME_HELD = (): string => tr("(název nepřevzat – R24)");

/** text bez zachyceného názvu */
export const heldNameOut = (text: string, name: string | null | undefined): string => (name ? text.split(name).join(NAME_HELD()) : text);
