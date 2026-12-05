/**
 * Poptat výrobu (horní lišta CADu): předvyplněný e-mail k souboru STEP aktuálního dílu – adresát, předmět a text.
 * Vyčleněno z cad-app.tsx (vlna 24 r3, QA-3 SITE-UI-001), aby šel obsah návrhu ověřit bez poštovního programu.
 */
import { tr } from "./i18n";

export type RfqMail = { to: string; subject: string; body: string; href: string };

/** návrh e-mailu poptávky: `to` = adresa obchodu, `file` = název staženého STEP, `name` = název dílu */
export function rfqMail(to: string, name: string, file: string): RfqMail {
  const subject = tr("Poptávka z webu – {0}", name);
  const body = tr("Dobrý den,\n\nposílám model z Mnástrojárna CAD – soubor {0} jsem si stáhl do počítače a přikládám ho.\n\nMnožství:\nMateriál:\nTermín:\n\nS pozdravem\n", file);
  return { to, subject, body, href: `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` };
}
