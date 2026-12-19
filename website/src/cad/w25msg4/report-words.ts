/**
 * Vlna 25 kolo 13 (stopa msg4, cizí agent kola 12 nález 7): maskování hlášení nahradilo neutrální slovo „CHYBÍ“ hvězdičkou
 * („ODHAD 0, * 1, BEZ ZDROJE 1“) – hlášení bylo hůř čitelné, přitom slovo nic neprozradí. Slova stavů a souhrnu protokolu
 * MNCADu (cs / en / de) jsou pevná slova aplikace, ne data zákazníka: projdou maskováním jako slova příkazů.
 * Napojení: auto-report.ts `commandVocabulary` (jeden řádek).
 */
export const PROTOCOL_WORDS: readonly string[] = [
  // cs – souhrn protokolu předání a stavy zakázky / původu
  "shoda", "neshoda", "chybí", "nečitelné", "odhad", "změna", "nezdůvodněné", "nezdůvodněná", "bez", "zdroje", "hotovo", "blokováno",
  "potvrzení", "nativní", "neověřeno", "importem", "pracovní", "doplněno", "agentem",
  // en
  "match", "mismatch", "missing", "illegible", "estimate", "change", "unjustified", "no", "source", "done", "blocked", "to", "be",
  "confirmed", "native", "unverified", "with", "import", "working", "added", "by", "agent",
  // de
  "übereinstimmung", "abweichung", "fehlt", "unlesbar", "schätzung", "änderung", "unbegründet", "ohne", "quelle", "fertig",
  "blockiert", "zu", "bestätigen", "nativ", "ungeprüft", "mit",
];
