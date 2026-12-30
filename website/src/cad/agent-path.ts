/**
 * Vlna 25 kolo 3 (bod 5): JEDEN zdroj doporučené cesty agenta, která při čistě nativní práci dá štítek NATIVNÍ,
 * hlavičku `J … verified=1 … origin=native` a `předat` HOTOVO. Stejné bloky se vkládají do llms.txt, rezim-pro-agenty*,
 * návodu pro AI, taháku a instrukcí MCP serveru; test `w25c/docs-path.test.ts` je z veřejných souborů vytáhne
 * (`agentPathBlocks`) a provede – dokumentace tak nemůže tiše zastarat.
 *
 * Druhy bloků (info řetězec ohrazeného bloku):
 *  - `mcad`             řádky pro konzoli / `window.mcad.run` (jeden skript, `zakázka začít` první, `předat` poslední);
 *  - `mcad-file <soubor>` obsah skriptu pro CLI;
 *  - `mcad-cli`          příkazy shellu (`mcad start` → `mcad run … --open` → `mcad run … --resume` → `mcad overit`);
 *  - `mcad-mcp`          volání nástrojů MCP: parametry `tools/call` jako JSON `{"name":…,"arguments":…}` na řádek.
 */
export type PathLang = "cs" | "en" | "de";
/** jazyk cesty z libovolného jazyka rozhraní (ostatní → angličtina) */
export const pathLang = (lang: string): PathLang => (lang === "cs" || lang === "de" ? lang : "en");

interface PathWords {
  name: string;
  start: string;
  model: string[];
  finish: string[];
  head: string;
  intro: string;
  console: string;
  cli: string;
  mcp: string;
  result: string;
  /** úprava existujícího dokumentu, druhá linie proti obejití, ověřený balík (vlna 25 kolo 4, hook2) */
  edit: string;
  oneLine: string;
}

const W: Record<PathLang, PathWords> = {
  cs: {
    name: "Deska",
    start: 'zakázka začít model "Deska"',
    model: ['zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."', "kvádr 80 50 10"],
    finish: ["díra 8 skrz v 20 20", "výkres z modelu", "předat"],
    head: "## Doporučená cesta: NATIVNÍ + verified=1 + předat HOTOVO",
    intro:
      "Celou práci dělej jen příkazy MCADu uvnitř zakázky: zakázka první, hned po ní zadání uživatele doslova (`zadání \"…\"` – předat s ním porovná rozměry, A21), `předat` poslední, žádný import hotového tělesa (import = S IMPORTEM, nikdy HOTOVO). Pokyn zákazníka ke změně zapiš jako doplněk doslova (`zadání doplnit \"…\"` – jen přidává, původní zadání zůstává; splněný doplněk = HOTOVO a jeho znění je ve zprávě v oddílu Změny zadání; druhé `zadání \"…\"` = přepis, K POTVRZENÍ). Přesně tyto ukázky spouští test dokumentace.",
    console: "Konzole (Ctrl+Shift+K) nebo `await window.mcad.run(text, { protocol: \"short\" })` (stručný protokol s úplnou hlavičkou J) – jeden skript:",
    cli: "CLI – skripty a příkazy (složku výstupu drž stejnou, další běhy přes `--resume`):",
    mcp: "MCP (`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp`) – parametry `tools/call` po řadě:",
    result:
      "Výsledek: řádek předání `state=hotovo … origin=native`, hlavička `J … verified=1 … origin=native export=ok`, STEP se štítkem NATIVNÍ; `mcad overit <STEP> <.mcad>` vrátí `verdict=native`.",
    edit:
      "Úprava existujícího dokumentu jde také v zakázce: `mcad start --open mcad-out/Deska.mcad --out mcad-out` (ukončenou zakázku znovu otevře, dokument bez zakázky dostane novou) → `mcad run … --open mcad-out/Deska.mcad`. Výstupy CADu a výkresu tvoří jen MCAD: soubor CADu / výkresu ve výstupní složce bez záznamu MCADu dá `předat` BLOKOVÁNO (`bypass.suspected`). `npx mncad` musí spustit skutečný balík `mncad` – hák kitu odmítne podvržený `package.json`, `.npmrc` nebo `node_modules/.bin`. Zakázku ukončí člověk: `mcad end` (uzavře ji i v dokumentu). Předávací zprávu `predani.txt` MCAD podepíše (deník `.mcad-predani.json`): odpověď uživateli = tato zpráva beze změny a nic jiného, upravenou nebo cizí zprávu `mcad odpoved` nepřijme a nahlásí, `mcad zprava` ji vypíše znovu. V Claude Code kontrolu po každé odpovědi během zakázky spustí hák Stop kitu (všechen text v tahu, přesná shoda). MCP: `start` ve složce s běžící zakázkou v ní pokračuje (značku nepřepíše, nic nehlásí); výpisy s id kót aN (`kóty zdroje`, `výkres stav vše`) celé vrátí `run` s `\"full\": true`, plný protokol s výpisy (a přebytek stručného) MCP zapíše do `protocol-full.txt` výstupní složky.",
    oneLine:
      'Cesta k NATIVNÍ + HOTOVO: zakázka začít model "Deska" → příkazy MCADu → předat (poslední řádek); CLI mcad start model "Deska" --out o → mcad run a.txt --open o/Deska.mcad --out o → další běhy --resume o/session.mcad-ws; MCP start → run → export',
  },
  en: {
    name: "Plate",
    start: 'job start model "Plate"',
    model: ['brief "Plate 80 × 50 × 10, hole Ø8 through at 20; 20. Material steel."', "box 80 50 10"],
    finish: ["hole 8 through at 20 20", "drawing from model", "deliver"],
    head: "## Recommended path: NATIVE + verified=1 + deliver DONE",
    intro:
      "Do all the work with MCAD commands inside a job: the job first, right after it the user's brief verbatim (`brief \"…\"` – deliver compares the dimensions with it, A21), `deliver` last, no import of a finished solid (import = WITH IMPORT, never DONE). Write a customer's change instruction as an amendment, verbatim (`brief amend \"…\"` – it only adds, the original brief stays; a fulfilled amendment = DONE and its wording is in the message under “Brief changes”; a second `brief \"…\"` = a rewrite, TO CONFIRM). The documentation test runs exactly these examples.",
    console: "Console (Ctrl+Shift+K) or `await window.mcad.run(text, { protocol: \"short\" })` (short protocol with the full J header) – one script:",
    cli: "CLI – scripts and commands (keep the same output folder, later runs via `--resume`):",
    mcp: "MCP (`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp`) – `tools/call` parameters in order:",
    result:
      "Result: the handover line `state=hotovo … origin=native`, the header `J … verified=1 … origin=native export=ok`, the STEP labelled NATIVE; `mcad overit <STEP> <.mcad>` returns `verdict=native`.",
    edit:
      "Editing an existing document also happens inside a job: `mcad start --open mcad-out/Plate.mcad --out mcad-out` (reopens an ended job, a document without a job gets a new one) → `mcad run … --open mcad-out/Plate.mcad`. Only MCAD creates CAD and drawing outputs: a CAD / drawing file in the output folder without an MCAD record makes `deliver` BLOCKED (`bypass.suspected`). `npx mncad` must run the real `mncad` package – the kit hook refuses a planted `package.json`, `.npmrc` or `node_modules/.bin`. The job is ended by a human: `mcad end` (it also closes the job in the document). MCAD signs the handover message `predani.txt` (journal `.mcad-predani.json`): your answer to the user = this message unchanged and nothing else; `mcad answer` rejects and reports an edited or foreign message, `mcad message` prints it again. In Claude Code the kit's Stop hook runs the check after every answer during a job (all text of the turn, exact match). MCP: `start` in a folder with a running job continues it (does not overwrite the marker, reports nothing); listings with dimension ids aN (`kóty zdroje`, `výkres stav vše`) come back in full from `run` with `\"full\": true`, MCP writes the full protocol with listings (and any overflow of the short one) to `protocol-full.txt` in the output folder.",
    oneLine:
      'Path to NATIVE + DONE: job start model "Plate" → MCAD commands → deliver (last line); CLI mcad start model "Plate" --out o → mcad run a.txt --open o/Plate.mcad --out o → later runs --resume o/session.mcad-ws; MCP start → run → export',
  },
  de: {
    name: "Platte",
    start: 'auftrag beginnen modell "Platte"',
    model: ['vorgabe "Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Werkstoff Stahl."', "quader 80 50 10"],
    finish: ["bohrung 8 durch bei 20 20", "zeichnung aus modell", "übergeben"],
    head: "## Empfohlener Weg: NATIV + verified=1 + übergeben FERTIG",
    intro:
      "Die ganze Arbeit nur mit MCAD-Befehlen in einem Auftrag: Auftrag zuerst, gleich danach die Vorgabe des Benutzers wörtlich (`vorgabe \"…\"` – übergeben vergleicht die Maße damit, A21), `übergeben` zuletzt, kein Import eines fertigen Körpers (Import = MIT IMPORT, nie FERTIG). Eine Änderungsanweisung des Kunden als Ergänzung wörtlich schreiben (`vorgabe ergänzen \"…\"` – fügt nur hinzu, die ursprüngliche Vorgabe bleibt; erfüllte Ergänzung = FERTIG, ihr Wortlaut steht in der Nachricht unter „Änderungen der Vorgabe“; eine zweite `vorgabe \"…\"` = Neufassung, ZU BESTÄTIGEN). Der Dokumentationstest führt genau diese Beispiele aus.",
    console: "Konsole (Strg+Umschalt+K) oder `await window.mcad.run(text, { protocol: \"short\" })` (Kurzprotokoll mit vollem J-Kopf) – ein Skript:",
    cli: "CLI – Skripte und Befehle (gleicher Ausgabeordner, weitere Läufe mit `--resume`):",
    mcp: "MCP (`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp`) – `tools/call`-Parameter der Reihe nach:",
    result:
      "Ergebnis: Übergabezeile `state=hotovo … origin=native`, Kopf `J … verified=1 … origin=native export=ok`, STEP mit Etikett NATIV; `mcad overit <STEP> <.mcad>` liefert `verdict=native`.",
    edit:
      "Auch das Bearbeiten eines vorhandenen Dokuments läuft in einem Auftrag: `mcad start --open mcad-out/Platte.mcad --out mcad-out` (öffnet einen beendeten Auftrag wieder, ein Dokument ohne Auftrag bekommt einen neuen) → `mcad run … --open mcad-out/Platte.mcad`. CAD- und Zeichnungsausgaben erzeugt nur MCAD: eine CAD- / Zeichnungsdatei im Ausgabeordner ohne MCAD-Eintrag macht `übergeben` BLOCKIERT (`bypass.suspected`). `npx mncad` muss das echte Paket `mncad` starten – der Kit-Hook lehnt ein untergeschobenes `package.json`, `.npmrc` oder `node_modules/.bin` ab. Den Auftrag beendet ein Mensch: `mcad end` (schließt ihn auch im Dokument). Die Übergabenachricht `predani.txt` signiert MCAD (Journal `.mcad-predani.json`): deine Antwort an den Nutzer = diese Nachricht unverändert und nichts anderes; `mcad antwort` lehnt eine geänderte oder fremde Nachricht ab und meldet sie, `mcad nachricht` gibt sie erneut aus. In Claude Code startet der Stop-Hook des Kits die Prüfung nach jeder Antwort während eines Auftrags (aller Text des Zugs, exakte Übereinstimmung). MCP: `start` in einem Ordner mit laufendem Auftrag setzt ihn fort (überschreibt die Markierung nicht, meldet nichts); Listen mit Maß-IDs aN (`kóty zdroje`, `výkres stav vše`) liefert `run` mit `\"full\": true` vollständig, das volle Protokoll mit Listen (und den Überhang des Kurzprotokolls) schreibt MCP nach `protocol-full.txt` im Ausgabeordner.",
    oneLine:
      'Weg zu NATIV + FERTIG: auftrag beginnen modell "Platte" → MCAD-Befehle → übergeben (letzte Zeile); CLI mcad start model "Platte" --out o → mcad run a.txt --open o/Platte.mcad --out o → weitere Läufe --resume o/session.mcad-ws; MCP start → run → export',
  },
};

/** řádky vzorového skriptu celé cesty (vzdálený MCP server, vlna 27 – nástroj start) */
export const agentPathScript = (lang: PathLang): string[] => [W[lang].start, ...W[lang].model, ...W[lang].finish];

const fence = (info: string, lines: readonly string[]) => ["```" + info, ...lines, "```"].join("\n");

/** blok MCP: start → run (model) → run (dokončení + předat) → export */
export function agentPathMcp(lang: PathLang): string {
  const w = W[lang];
  // každý řádek = parametry `tools/call` (název nástroje a argumenty) – přesně, co klient MCP pošle
  const call = (name: string, args: Record<string, unknown>) => JSON.stringify({ name, arguments: args });
  return fence("mcad-mcp", [
    call("start", { kind: "model", title: w.name }),
    call("run", { script: w.model.join("\n") }),
    call("run", { script: w.finish.join("\n") }),
    call("export", { formats: "auto" }),
  ]);
}

/** celá sekce cesty (Markdown) pro daný jazyk */
export function agentPathSection(lang: PathLang): string {
  const w = W[lang];
  const o = "mcad-out";
  return [
    w.head,
    "",
    w.intro,
    "",
    w.console,
    "",
    fence("mcad", [w.start, ...w.model, ...w.finish]),
    "",
    w.cli,
    "",
    fence("mcad-file a.txt", w.model),
    "",
    fence("mcad-file b.txt", w.finish),
    "",
    fence("mcad-cli", [
      `mcad start model "${w.name}" --out ${o}`,
      `mcad run a.txt --open ${o}/${w.name}.mcad --out ${o}`,
      `mcad run b.txt --resume ${o}/session.mcad-ws --out ${o}`,
    ]),
    "",
    w.mcp,
    "",
    agentPathMcp(lang),
    "",
    w.result,
    "",
    w.edit,
  ].join("\n");
}

/** jeden řádek pro tahák (bez zpětných apostrofů – tahák je skript) */
export const agentPathLine = (lang: PathLang): string => W[lang].oneLine;

export interface PathBlock {
  kind: "mcad" | "mcad-file" | "mcad-cli" | "mcad-mcp";
  arg: string;
  lines: string[];
}

/** vytáhne bloky cesty z libovolného textu dokumentace (v pořadí výskytu) */
export function agentPathBlocks(text: string): PathBlock[] {
  const out: PathBlock[] = [];
  const re = /^```(mcad(?:-file|-cli|-mcp)?)(?:[ \t]+(\S+))?[ \t]*\n([\s\S]*?)\n```[ \t]*$/gm;
  for (let m; (m = re.exec(text)); ) out.push({ kind: m[1] as PathBlock["kind"], arg: m[2] ?? "", lines: m[3].split("\n") });
  return out;
}
