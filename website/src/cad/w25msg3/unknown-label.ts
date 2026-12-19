/**
 * Kolo 11 (msg3, T02/Z8): kóta, kterou celou dodá zákazník (`kóta aN doplní zákazník` bez části), nese v modelu jen
 * zástupnou hodnotu („↧5?“ = hloubka kapsy 5 jen jako náhrada). Ve zprávě pro zákazníka, v otevřených bodech a v tabulce
 * „Kóty k potvrzení“ v PDF se ukazuje jako NEZNÁMÁ („↧?“ – dim-source.ts `askedText`). Odhad (`odhad`) i chybějící část
 * kóty (`… poloha`) hodnotu dál ukazují.
 */
import { askedText } from "../dim-source";

/** popisek otázky pro zákazníka: celá kóta od zákazníka = neznámá, jinak beze změny */
export const askLabel = (label: string, src: string | null | undefined, part: unknown): string => (src === "customer" && !part ? askedText({ src: "customer", label }) : label);
