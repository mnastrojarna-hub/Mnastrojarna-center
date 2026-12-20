/**
 * Vlna 25 kolo 19 (stopa hlaseni, N19-01/12/13/24): krátký oddíl o hlášení pro rezim-pro-agenty{,.en,.de}.md.
 * Vkládá ho scripts/cad-docs-text.mjs za oddíl cesty – mimo AGENT_STRICT_POLICY_BODY, takže otisk MNCAD-RULES se nemění.
 */
export const REPORT_DOCS_SECTION: Record<"cs" | "en" | "de", string> = {
  cs: [
    "## Stavy a vazby hlášení",
    "",
    "- Stavy: ve frontě (odejde při dalším běhu nebo `mncad report --flush`) → přijato (příjem potvrdil ID; opakování se stejným ID nic nezdvojí) → převzato / opraveno (vidí jen správce). `mncad report --status` ukáže počty a počet událostí vedle počtu různých závad.",
    "- Navazující ✗ se stejnou položkou jdou do hlášení první příčiny (`cause=L… follow-ups=…`), 3 a víc ✗ jednoho kódu a typu prvku jsou jedno hlášení (`group count=…`), první pozdější úspěšný řádek téhož typu je náhradní cesta (`retry-ok=L…`). Každé hlášení nese `phase=`, `scope=`, `change=`. Opakované ⚠ `material.density-assumed` a `handover.unsourced` = jeden řádek `×N` a jedno hlášení na zakázku.",
    "- Vývojová kopie: MNCAD spuštěný z checkoutu zdrojového repozitáře nebo pod vitestem na skutečný příjem nikdy nepošle (fronta s důvodem „vývojová kopie“); zkoušky přes `website/scripts/zkouska.sh`.",
    "",
  ].join("\n"),
  en: [
    "## Report states and links",
    "",
    "- States: queued (sent on the next run or with `mncad report --flush`) → accepted (the intake confirmed the ID; a retry with the same ID never duplicates) → triaged / resolved (maintainer only). `mncad report --status` shows the counts and events versus distinct defects.",
    "- Follow-up ✗ naming the same item go into the report of the first cause (`cause=L… follow-ups=…`), 3+ ✗ of one code and feature type are one report (`group count=…`), the first later successful line of the same feature type is the workaround (`retry-ok=L…`). Every report carries `phase=`, `scope=`, `change=`. Repeated ⚠ `material.density-assumed` and `handover.unsourced` = one `×N` line and one report per job.",
    "- Development copy: MNCAD started from a checkout of the source repository or under vitest never sends to the real intake (queue with the reason “development copy”); trial runs via `website/scripts/zkouska.sh`.",
    "",
  ].join("\n"),
  de: [
    "## Status und Verknüpfung von Meldungen",
    "",
    "- Status: in der Warteschlange (geht beim nächsten Lauf oder mit `mncad report --flush`) → angenommen (der Empfang hat die ID bestätigt; eine Wiederholung mit derselben ID erzeugt kein Duplikat) → übernommen / behoben (nur für den Betreuer sichtbar). `mncad report --status` zeigt die Zahlen und Ereignisse neben verschiedenen Fehlern.",
    "- Folgefehler ✗ mit demselben Element gehen in die Meldung der ersten Ursache (`cause=L… follow-ups=…`), 3+ ✗ eines Codes und Elementtyps sind eine Meldung (`group count=…`), die erste spätere erfolgreiche Zeile desselben Typs ist der Ausweichweg (`retry-ok=L…`). Jede Meldung trägt `phase=`, `scope=`, `change=`. Wiederholte ⚠ `material.density-assumed` und `handover.unsourced` = eine Zeile `×N` und eine Meldung pro Auftrag.",
    "- Entwicklungskopie: MNCAD aus einem Checkout des Quell-Repositorys oder unter vitest sendet nie an den echten Empfang (Warteschlange mit dem Grund „Entwicklungskopie“); Testläufe über `website/scripts/zkouska.sh`.",
    "",
  ].join("\n"),
};
