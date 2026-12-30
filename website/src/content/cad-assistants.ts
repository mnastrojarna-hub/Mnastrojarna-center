/**
 * Stránka „MCAD pro AI asistenty“ (vlna 26, PL26-08, UI26-06): instalace do jednotlivých asistentů, příkazy, tahák s ikonami.
 * Stav ověření odpovídá CAD-W26-GUI.md a CAD-W26-VZHLED.md: co nikdo nezkusil v samotné aplikaci, má `tested: "files"` / `"package"`.
 *
 * `{mcad}` v příkazu doplní stránka podle /cad/cli/latest.json na `npx -y <adresa balíku nasazené verze>`; bez načteného souboru
 * zůstane krátký zápis `npx -y mncad` (balík na npm se vydává nejvýš jednou denně, může být o verzi pozadu).
 */
import type { Locale } from "@/i18n/config";

export const NPX_FALLBACK = "npx -y mncad";
export const MCPB_URL = "/cad/cli/mcad.mcpb";
export const LATEST_URL = "/cad/cli/latest.json";
export const KIT_README = "/cad/agent-kit/README.md";
export const PLUGIN_REPO = "mnastrojarna-hub/Mnastrojarna-center";

/** install = nainstalováno skutečným asistentem; files = ověřené soubory nastavení, v aplikaci nezkoušeno; package = platný balík, v aplikaci nezkoušeno */
export type Tested = "install" | "files" | "package";
export type Assistant = { id: "claude-code" | "claude-desktop" | "codex" | "gemini"; name: string; icon: string; tested: Tested; intro: string; steps: { text: string; cmd?: string; download?: string }[]; note?: string };
type Page = {
  title: string;
  description: string;
  headline: string;
  intro: string;
  version: string;
  versionLoading: string;
  versionFailed: string;
  built: string;
  copy: string;
  copied: string;
  copyFailed: string;
  copyAria: string;
  qrTitle: string;
  qrText: string;
  needTitle: string;
  needs: string[];
  tested: Record<Tested, string>;
  assistantsTitle: string;
  assistants: Assistant[];
  otherTitle: string;
  otherText: string;
  shortTitle: string;
  shortText: string;
  firstTitle: string;
  firstText: string;
  prompt: string;
  cheatTitle: string;
  cheatText: string;
  cheat: { icon: string; name: string; cmd: string }[];
  linksTitle: string;
  links: { icon: string; label: string; href: string }[];
  app: string;
};

const cheat = (rows: [string, string, string][]) => rows.map(([icon, name, cmd]) => ({ icon, name, cmd }));

export const CAD_ASSISTANTS: Record<Locale, Page> = {
  cs: {
    title: "MCAD pro AI asistenty – instalace",
    description: "Jak připojit Mnástrojárna CAD k asistentům Claude Code, Claude Desktop, Codex a Gemini CLI: příkazy ke zkopírování, aktuální verze a stav ověření.",
    headline: "MCAD pro AI asistenty",
    intro: "Popíšete díl slovy a asistent ho v MCADu vymodeluje, nakreslí výkres a pošle STEP, PDF a odkaz s QR kódem. Práci můžete živě sledovat na počítači i v telefonu.",
    version: "Aktuální verze na webu",
    versionLoading: "zjišťuji…",
    versionFailed: "verzi se nepodařilo zjistit",
    built: "vydáno",
    copy: "Kopírovat",
    copied: "Zkopírováno",
    copyFailed: "Označte text a zkopírujte ho ručně",
    copyAria: "Kopírovat příkaz",
    qrTitle: "Tato stránka v telefonu",
    qrText: "Naskenujte kód a odkaz si pošlete, kam potřebujete.",
    needTitle: "Co je potřeba",
    needs: ["Node.js 22 nebo novější (nodejs.org).", "Internet při instalaci a prvním spuštění.", "Příkazy pište do terminálu ve složce, kde má asistent pracovat."],
    tested: { install: "Instalace ověřena", files: "V aplikaci zatím nevyzkoušeno", package: "V aplikaci zatím nevyzkoušeno" },
    assistantsTitle: "Vyberte asistenta",
    assistants: [
      {
        id: "claude-code", name: "Claude Code", icon: "terminal", tested: "install",
        intro: "Zásuvný modul pro všechny projekty, nebo soubory jen do jedné složky. Stačí jedna z cest.",
        steps: [
          { text: "Pro všechny projekty: přidejte zdroj", cmd: `claude plugin marketplace add ${PLUGIN_REPO}` },
          { text: "a nainstalujte modul. V Claude Code pak zadejte /mcad:mcad-start.", cmd: "claude plugin install mcad@mnastrojarna" },
          { text: "Jen do jedné složky: spusťte v ní příkaz, potom claude, potvrďte server a zadejte /mcad-start.", cmd: "{mcad} kit install claude" },
        ],
      },
      {
        id: "claude-desktop", name: "Claude Desktop", icon: "import", tested: "package",
        intro: "Jeden soubor k otevření, bez terminálu.",
        steps: [
          { text: "Stáhněte rozšíření (asi 13 MB).", download: MCPB_URL },
          { text: "V Claude Desktop otevřete Nastavení → Rozšíření a soubor nainstalujte." },
          { text: "V rozhovoru napište „použij MCAD“." },
        ],
        note: "Balík prošel oficiální kontrolou formátu a jeho server funguje. Nemá zatím podpis, Claude Desktop se proto při instalaci zeptá na souhlas.",
      },
      {
        id: "codex", name: "Codex", icon: "configs", tested: "install",
        intro: "Nastavení se zapíše do složky projektu.",
        steps: [
          { text: "Spusťte ve složce projektu.", cmd: "{mcad} kit install codex" },
          { text: "Složku označte v Codexu jako důvěryhodnou a ověřte, že je mcad v seznamu.", cmd: "codex mcp list" },
        ],
        note: "Instalaci jsme ověřili v Codexu 0.180: server je v seznamu. Celý rozhovor se zadáním jsme ještě nezkusili.",
      },
      {
        id: "gemini", name: "Gemini CLI a Antigravity", icon: "options", tested: "install",
        intro: "Jeden příkaz nastaví oba programy.",
        steps: [
          { text: "Spusťte ve složce projektu.", cmd: "{mcad} kit install gemini" },
          { text: "V programu zkontrolujte server zadáním /mcp a začněte /mcad-start." },
        ],
        note: "Připojení jsme ověřili v Gemini CLI 0.74. Celý rozhovor se zadáním ani Antigravity jsme ještě nezkusili.",
      },
    ],
    otherTitle: "Jiný asistent s podporou MCP",
    otherText: "Do nastavení serverů MCP vložte tento záznam.",
    shortTitle: "Kratší zápis",
    shortText: "Místo adresy balíku jde psát npx -y mncad. Verze na npm se ale vydává nejvýš jednou denně, takže může být pozadu za webem.",
    firstTitle: "První zadání",
    firstText: "Tohle asistentovi pošlete na zkoušku:",
    prompt: "Použij MCAD. Vymodeluj desku 100 × 60 × 12 mm z oceli, uprostřed díru Ø20 skrz a čtyři díry M8 v rozích 10 mm od krajů. Udělej výkres a pošli mi odkaz.",
    cheatTitle: "Tahák: nejčastější příkazy",
    cheatText: "Stejné příkazy píšete i sami v MCADu (Ctrl+Shift+K). Ikona odpovídá tlačítku v programu.",
    cheat: cheat([
      ["new", "Nový díl", 'nový díl "Deska"'], ["box", "Kvádr", "kvádr 100 60 12"], ["hole", "Díra", "díra 9 skrz v 50 10"],
      ["hole-tap", "Závit", "díra závit M8 hloubka 10 v 50 50"], ["fillet", "Zaoblení", "zaoblit 2 hrany svislé"], ["chamfer", "Sražení", "srazit 1 hrany horní"], ["pattern", "Pole", "pole 2 rozteč 80 směr X"],
      ["screw", "Normálie", "normálie M8x30"], ["asmInsert", "Vložit do sestavy", 'vložit "Deska" v 0 0 0 ukotvit'], ["drawing", "Výkres", "výkres auto"], ["fmt-step", "STEP", "export step"], ["share", "Odkaz a QR", "sdílet"],
    ]),
    linksTitle: "Další podklady",
    links: [
      { icon: "docs", label: "Krátce pro agenta bez pluginu", href: "/cad/agent.md" },
      { icon: "docs", label: "Úplný návod pro asistenty", href: KIT_README },
      { icon: "help", label: "Celý tahák", href: "/cad/tahak.md" },
      { icon: "info", label: "Pravidla práce v MCADu", href: "/cad/rezim-pro-agenty.md" },
      { icon: "report", label: "Nahlásit problém", href: "/cad/report/" },
    ],
    app: "Otevřít MCAD",
  },
  en: {
    title: "MCAD for AI assistants – installation",
    description: "Connect Mnástrojárna CAD to Claude Code, Claude Desktop, Codex and Gemini CLI: commands to copy, the current version and what has been tested.",
    headline: "MCAD for AI assistants",
    intro: "Describe a part in words and the assistant models it in MCAD, makes the drawing and sends STEP, PDF and a link with a QR code. You can follow the work live on a computer or a phone.",
    version: "Current version on the web",
    versionLoading: "checking…",
    versionFailed: "the version could not be read",
    built: "released",
    copy: "Copy",
    copied: "Copied",
    copyFailed: "Select the text and copy it by hand",
    copyAria: "Copy the command",
    qrTitle: "This page on your phone",
    qrText: "Scan the code and send the link wherever you need it.",
    needTitle: "What you need",
    needs: ["Node.js 22 or newer (nodejs.org).", "Internet for the installation and the first run.", "Type the commands in a terminal, in the folder where the assistant should work."],
    tested: { install: "Installation tested", files: "Not yet tried in the app", package: "Not yet tried in the app" },
    assistantsTitle: "Choose your assistant",
    assistants: [
      {
        id: "claude-code", name: "Claude Code", icon: "terminal", tested: "install",
        intro: "A plugin for all projects, or files for one folder only. One of the two is enough.",
        steps: [
          { text: "For all projects: add the source", cmd: `claude plugin marketplace add ${PLUGIN_REPO}` },
          { text: "and install the plugin. Then type /mcad:mcad-start in Claude Code.", cmd: "claude plugin install mcad@mnastrojarna" },
          { text: "For one folder: run the command in it, then claude, approve the server and type /mcad-start.", cmd: "{mcad} kit install claude" },
        ],
      },
      {
        id: "claude-desktop", name: "Claude Desktop", icon: "import", tested: "package",
        intro: "One file to open, no terminal.",
        steps: [
          { text: "Download the extension (about 13 MB).", download: MCPB_URL },
          { text: "In Claude Desktop open Settings → Extensions and install the file." },
          { text: "Write “use MCAD” in a chat." },
        ],
        note: "The package passed the official format check and its server works. It is not signed yet, so Claude Desktop asks for consent during installation.",
      },
      {
        id: "codex", name: "Codex", icon: "configs", tested: "install",
        intro: "The settings are written into the project folder.",
        steps: [
          { text: "Run in the project folder.", cmd: "{mcad} kit install codex" },
          { text: "Mark the folder as trusted in Codex and check that mcad is listed.", cmd: "codex mcp list" },
        ],
        note: "We tested the installation in Codex 0.180: the server is in the list. We have not tried a whole conversation with a task yet.",
      },
      {
        id: "gemini", name: "Gemini CLI and Antigravity", icon: "options", tested: "install",
        intro: "One command sets up both programs.",
        steps: [
          { text: "Run in the project folder.", cmd: "{mcad} kit install gemini" },
          { text: "In the program check the server with /mcp and start with /mcad-start." },
        ],
        note: "We tested the connection in Gemini CLI 0.74. We have not tried a whole conversation with a task or Antigravity yet.",
      },
    ],
    otherTitle: "Another assistant with MCP support",
    otherText: "Put this entry into its MCP server settings.",
    shortTitle: "Shorter form",
    shortText: "Instead of the package address you can write npx -y mncad. The npm version is released at most once a day, so it can be behind the web.",
    firstTitle: "First task",
    firstText: "Send this to the assistant as a test:",
    prompt: "Use MCAD. Model a steel plate 100 × 60 × 12 mm with a Ø20 through hole in the centre and four M8 holes in the corners, 10 mm from the edges. Make a drawing and send me the link.",
    cheatTitle: "Cheat sheet: the most used commands",
    cheatText: "You can type the same commands in MCAD yourself (Ctrl+Shift+K). The icon matches the button in the program.",
    cheat: cheat([
      ["new", "New part", 'new part "Plate"'], ["box", "Box", "box 100 60 12"], ["hole", "Hole", "hole 9 through at 50 10"],
      ["hole-tap", "Thread", "hole thread M8 depth 10 at 50 50"], ["fillet", "Fillet", "fillet 2 edges vertical"], ["chamfer", "Chamfer", "chamfer 1 edges top"], ["pattern", "Pattern", "pattern 2 spacing 80 direction X"],
      ["screw", "Standard part", "library M8x30"], ["asmInsert", "Insert into assembly", 'insert "Plate" at 0 0 0 fixed'], ["drawing", "Drawing", "drawing auto"], ["fmt-step", "STEP", "export step"], ["share", "Link and QR", "share"],
    ]),
    linksTitle: "More documents",
    links: [
      { icon: "docs", label: "Short page for an agent without a plugin", href: "/cad/agent.en.md" },
      { icon: "docs", label: "Full guide for assistants (Czech)", href: KIT_README },
      { icon: "help", label: "Whole cheat sheet", href: "/cad/tahak.en.md" },
      { icon: "info", label: "Rules for working in MCAD", href: "/cad/rezim-pro-agenty.en.md" },
      { icon: "report", label: "Report a problem", href: "/cad/report/?lang=en" },
    ],
    app: "Open MCAD",
  },
  de: {
    title: "MCAD für KI-Assistenten – Installation",
    description: "Mnástrojárna CAD mit Claude Code, Claude Desktop, Codex und Gemini CLI verbinden: Befehle zum Kopieren, aktuelle Version und Prüfstand.",
    headline: "MCAD für KI-Assistenten",
    intro: "Sie beschreiben ein Teil in Worten, der Assistent modelliert es in MCAD, erstellt die Zeichnung und schickt STEP, PDF und einen Link mit QR-Code. Die Arbeit können Sie live am Computer oder Handy verfolgen.",
    version: "Aktuelle Version im Web",
    versionLoading: "wird geprüft…",
    versionFailed: "Version nicht lesbar",
    built: "veröffentlicht",
    copy: "Kopieren",
    copied: "Kopiert",
    copyFailed: "Text markieren und von Hand kopieren",
    copyAria: "Befehl kopieren",
    qrTitle: "Diese Seite am Handy",
    qrText: "Code scannen und den Link dorthin schicken, wo Sie ihn brauchen.",
    needTitle: "Was Sie brauchen",
    needs: ["Node.js 22 oder neuer (nodejs.org).", "Internet für die Installation und den ersten Start.", "Befehle im Terminal in dem Ordner eingeben, in dem der Assistent arbeiten soll."],
    tested: { install: "Installation geprüft", files: "In der App noch nicht erprobt", package: "In der App noch nicht erprobt" },
    assistantsTitle: "Assistenten wählen",
    assistants: [
      {
        id: "claude-code", name: "Claude Code", icon: "terminal", tested: "install",
        intro: "Ein Plugin für alle Projekte oder Dateien nur für einen Ordner. Einer der beiden Wege genügt.",
        steps: [
          { text: "Für alle Projekte: Quelle hinzufügen", cmd: `claude plugin marketplace add ${PLUGIN_REPO}` },
          { text: "und das Plugin installieren. Danach in Claude Code /mcad:mcad-start eingeben.", cmd: "claude plugin install mcad@mnastrojarna" },
          { text: "Nur für einen Ordner: Befehl darin ausführen, dann claude starten, den Server bestätigen und /mcad-start eingeben.", cmd: "{mcad} kit install claude" },
        ],
      },
      {
        id: "claude-desktop", name: "Claude Desktop", icon: "import", tested: "package",
        intro: "Eine Datei zum Öffnen, ohne Terminal.",
        steps: [
          { text: "Erweiterung herunterladen (etwa 13 MB).", download: MCPB_URL },
          { text: "In Claude Desktop Einstellungen → Erweiterungen öffnen und die Datei installieren." },
          { text: "Im Chat „verwende MCAD“ schreiben." },
        ],
        note: "Das Paket hat die offizielle Formatprüfung bestanden und sein Server läuft. Es ist noch nicht signiert, deshalb fragt Claude Desktop bei der Installation nach.",
      },
      {
        id: "codex", name: "Codex", icon: "configs", tested: "install",
        intro: "Die Einstellungen werden in den Projektordner geschrieben.",
        steps: [
          { text: "Im Projektordner ausführen.", cmd: "{mcad} kit install codex" },
          { text: "Ordner in Codex als vertrauenswürdig markieren und prüfen, ob mcad aufgeführt ist.", cmd: "codex mcp list" },
        ],
        note: "Die Installation haben wir in Codex 0.180 geprüft: Der Server steht in der Liste. Ein ganzes Gespräch mit einer Aufgabe haben wir noch nicht erprobt.",
      },
      {
        id: "gemini", name: "Gemini CLI und Antigravity", icon: "options", tested: "install",
        intro: "Ein Befehl richtet beide Programme ein.",
        steps: [
          { text: "Im Projektordner ausführen.", cmd: "{mcad} kit install gemini" },
          { text: "Im Programm den Server mit /mcp prüfen und mit /mcad-start beginnen." },
        ],
        note: "Die Verbindung haben wir in Gemini CLI 0.74 geprüft. Ein ganzes Gespräch mit einer Aufgabe und Antigravity haben wir noch nicht erprobt.",
      },
    ],
    otherTitle: "Anderer Assistent mit MCP",
    otherText: "Diesen Eintrag in die MCP-Servereinstellungen einfügen.",
    shortTitle: "Kürzere Schreibweise",
    shortText: "Statt der Paketadresse geht auch npx -y mncad. Die npm-Version erscheint höchstens einmal am Tag und kann hinter dem Web liegen.",
    firstTitle: "Erste Aufgabe",
    firstText: "Zum Ausprobieren an den Assistenten schicken:",
    prompt: "Verwende MCAD. Modelliere eine Stahlplatte 100 × 60 × 12 mm mit einer Durchgangsbohrung Ø20 in der Mitte und vier M8-Bohrungen in den Ecken, 10 mm vom Rand. Erstelle eine Zeichnung und schick mir den Link.",
    cheatTitle: "Spickzettel: die häufigsten Befehle",
    cheatText: "Dieselben Befehle können Sie in MCAD selbst eingeben (Strg+Umschalt+K). Das Symbol entspricht der Schaltfläche im Programm.",
    cheat: cheat([
      ["new", "Neues Teil", 'neues teil "Platte"'], ["box", "Quader", "quader 100 60 12"], ["hole", "Bohrung", "bohrung 9 durch bei 50 10"],
      ["hole-tap", "Gewinde", "bohrung gewinde M8 tiefe 10 bei 50 50"], ["fillet", "Verrundung", "verrunden 2 kanten senkrecht"], ["chamfer", "Fase", "fase 1 kanten oben"], ["pattern", "Muster", "muster 2 abstand 80 richtung X"],
      ["screw", "Normteil", "normteil M8x30"], ["asmInsert", "In Baugruppe einfügen", 'einfügen "Platte" bei 0 0 0 fixieren'], ["drawing", "Zeichnung", "zeichnung auto"], ["fmt-step", "STEP", "exportieren step"], ["share", "Link und QR", "freigeben"],
    ]),
    linksTitle: "Weitere Unterlagen",
    links: [
      { icon: "docs", label: "Kurzseite für Agenten ohne Plugin", href: "/cad/agent.de.md" },
      { icon: "docs", label: "Vollständige Anleitung für Assistenten (Tschechisch)", href: KIT_README },
      { icon: "help", label: "Ganzer Spickzettel", href: "/cad/tahak.de.md" },
      { icon: "info", label: "Regeln für die Arbeit in MCAD", href: "/cad/rezim-pro-agenty.de.md" },
      { icon: "report", label: "Problem melden", href: "/cad/report/?lang=de" },
    ],
    app: "MCAD öffnen",
  },
};
