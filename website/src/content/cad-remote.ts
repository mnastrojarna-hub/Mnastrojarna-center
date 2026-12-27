/**
 * Vzdálený MCP server MNCADu (vlna 27, PL26-08): část stránky „MNCAD pro AI asistenty“ a podmínky použití.
 * `{url}` v postupu = adresa serveru. Co nikdo nezkusil v samotné aplikaci, říká text `untested`.
 */
import type { Locale } from "@/i18n/config";

export const REMOTE_URL = "https://www.mnastrojarna.cz/mcp";
export const REMOTE_STATUS = "/mcp?stav";

export type RemoteHost = { id: "claude" | "chatgpt" | "claude-code" | "codex" | "gemini"; name: string; icon: string; steps: { text: string; cmd?: string }[] };
type Remote = {
  title: string;
  text: string;
  addressLabel: string;
  up: string;
  down: string;
  checking: string;
  unknown: string;
  untested: string;
  hosts: RemoteHost[];
  compareTitle: string;
  compareHead: [string, string, string];
  compare: [string, string, string][];
  termsLink: string;
  terms: { title: string; description: string; intro: string; sections: { h: string; p: string }[] };
};

export const CAD_REMOTE: Record<Locale, Remote> = {
  cs: {
    title: "Bez instalace: vzdálený server",
    text: "Asistent napíše skript, server ho zkontroluje a vydá odkaz s QR kódem. Po otevření odkazu model spočítá váš prohlížeč, na počítači i v telefonu. Účet v MNCADu není potřeba.",
    addressLabel: "Adresa serveru",
    up: "Server běží",
    down: "Server zatím neběží. Použijte místní instalaci níže.",
    checking: "zjišťuji, zda server běží…",
    unknown: "Stav serveru se nepodařilo zjistit",
    untested: "Připojení ke zkušebnímu serveru jsme ověřili v Claude Code, Codexu a Gemini CLI. V Claude na webu a v ChatGPT jsme postup ještě nezkusili.",
    hosts: [
      { id: "claude", name: "Claude (web, počítač, telefon)", icon: "web", steps: [{ text: "Otevřete Nastavení → Connectors, klikněte na + Add a zvolte Add custom connector." }, { text: "Vložte adresu serveru, do jména napište MNCAD, nechte „No sign-in“ a potvrďte Add." }, { text: "V rozhovoru zapněte MNCAD pod tlačítkem + → Connectors." }] },
      { id: "chatgpt", name: "ChatGPT", icon: "web", steps: [{ text: "Otevřete chatgpt.com/plugins, klikněte na + a zvolte Add custom MCP server." }, { text: "Jméno MNCAD, Connection: veřejná adresa, vložte adresu serveru, bez přihlášení. Potvrďte Create as a plugin." }, { text: "V novém rozhovoru napište @ a vyberte MNCAD. Možnost přidat vlastní server závisí na vašem účtu." }] },
      { id: "claude-code", name: "Claude Code", icon: "terminal", steps: [{ text: "Přidejte zdroj a modul,", cmd: "claude plugin marketplace add mnastrojarna-hub/Mnastrojarna-center" }, { text: "potom nainstalujte online verzi.", cmd: "claude plugin install mncad-online@mnastrojarna" }] },
      { id: "codex", name: "Codex", icon: "configs", steps: [{ text: "Jeden příkaz v terminálu.", cmd: "codex mcp add mncad-online --url {url}" }] },
      { id: "gemini", name: "Gemini CLI", icon: "options", steps: [{ text: "Jeden příkaz v terminálu.", cmd: "gemini mcp add -s user --transport http mncad-online {url}" }] },
    ],
    compareTitle: "Co umí která cesta",
    compareHead: ["", "Vzdálený server", "Místní instalace"],
    compare: [
      ["Potřebuje", "jen asistenta", "Node.js 22 nebo novější"],
      ["Kontrola zápisu skriptu", "ano", "ano"],
      ["Výpočet 3D modelu", "ve vašem prohlížeči po otevření odkazu", "hned na počítači asistenta"],
      ["STEP, PDF, DXF", "uložíte v MNCADu", "asistent je uloží do složky"],
      ["Kontrola a předání zakázky", "v MNCADu", "ano"],
      ["Živé sledování práce", "ne", "ano"],
      ["Telefon", "ano", "ne"],
    ],
    termsLink: "Podmínky použití a co server ukládá",
    terms: {
      title: "Podmínky použití serveru MNCAD pro AI asistenty",
      description: "Podmínky bezplatného vzdáleného MCP serveru MNCADu: co server dělá, co ukládá, jaké má limity a kdo odpovídá za výsledek.",
      intro: "Server na adrese https://www.mnastrojarna.cz/mcp provozuje Mnástrojárna s.r.o. bezplatně a bez registrace. Používáním serveru souhlasíte s těmito podmínkami.",
      sections: [
        { h: "Co server dělá", p: "Dává asistentovi návod, kontroluje zápis skriptu a vydává odkaz, který skript otevře v MNCADu. Model nepočítá. Počítá ho prohlížeč toho, kdo odkaz otevře." },
        { h: "Kdo odpovídá za výsledek", p: "Skript píše umělá inteligence a může se mýlit. Rozměry, tolerance, materiál a bezpečnost dílu musí před výrobou zkontrolovat člověk. Server výsledek nepotvrzuje a neposkytuje záruku vhodnosti pro konkrétní účel." },
        { h: "Vaše modely", p: "Skripty, modely a výkresy zůstávají vaše. Odkaz přestane platit po 10 dnech; do té doby obsah vidí každý, kdo ho má. Důvěrné údaje a údaje jiných lidí do skriptu nepatří." },
        { h: "Co se děje se skriptem", p: "Skript dostane náš server v čitelné podobě. Zkontroluje ho v paměti, sám vytvoří klíč i odkaz a uloží jen zašifrovanou kopii. Čitelný skript, klíč ani odkaz neukládáme a nepíšeme je do provozních záznamů. Delší skript si hosting po dobu vyřízení odloží do dočasného souboru a hned ho smaže. Protokol výpočtu zašifruje váš prohlížeč; server ho přečte, jen když se na něj asistent zeptá. Když úložiště neběží, je celý skript nezašifrovaný přímo v odkazu a neukládáme ho." },
        { h: "Kdy se kopie smaže", p: "Po 10 dnech od vytvoření odkaz přestane platit. Zašifrované soubory potom smaže automatický úklid při nejbližším použití úložiště." },
        { h: "Hlášení chyb", p: "Chybu zápisu hlásí server kódem a tvarem příkazu: rozměry a názvy vynechá, zůstane první slovo řádku. Když nápověda nic nenajde, uloží se hledaná slova. Chybu při výpočtu hlásí MNCAD ve vašem prohlížeči s celým řádkem příkazu, tedy i s názvy a rozměry. Text, který asistent napíše nástrojem nahlasit, ukládáme celý. Rozpoznaná hesla, klíče a kontakty z hlášení odstraňujeme." },
        { h: "Omezení provozu", p: "Počet a velikost požadavků jsou omezené, aby server zůstal dostupný všem. Není dovoleno server přetěžovat, obcházet jeho omezení ani přes něj šířit škodlivý obsah. Server můžeme kdykoli změnit, omezit nebo vypnout." },
        { h: "Podpora", p: "Dotazy a chyby pošlete na e-mail v kontaktech nebo formulářem pro hlášení chyb MNCADu." },
      ],
    },
  },
  en: {
    title: "Nothing to install: the remote server",
    text: "The assistant writes a script, the server checks it and issues a link with a QR code. When you open the link, your browser computes the model, on a computer or a phone. No MNCAD account needed.",
    addressLabel: "Server address",
    up: "The server is running",
    down: "The server is not running yet. Use the local installation below.",
    checking: "checking whether the server is running…",
    unknown: "The server status could not be read",
    untested: "We tested the connection to a trial server in Claude Code, Codex and Gemini CLI. We have not tried the steps in Claude on the web or in ChatGPT yet.",
    hosts: [
      { id: "claude", name: "Claude (web, desktop, mobile)", icon: "web", steps: [{ text: "Open Settings → Connectors, click + Add and choose Add custom connector." }, { text: "Paste the server address, name it MNCAD, keep “No sign-in” and confirm with Add." }, { text: "In a chat, switch MNCAD on under + → Connectors." }] },
      { id: "chatgpt", name: "ChatGPT", icon: "web", steps: [{ text: "Open chatgpt.com/plugins, click + and choose Add custom MCP server." }, { text: "Name it MNCAD, Connection: public endpoint, paste the server address, no authentication. Confirm with Create as a plugin." }, { text: "In a new chat type @ and pick MNCAD. Whether you can add your own server depends on your account." }] },
      { id: "claude-code", name: "Claude Code", icon: "terminal", steps: [{ text: "Add the source,", cmd: "claude plugin marketplace add mnastrojarna-hub/Mnastrojarna-center" }, { text: "then install the online version.", cmd: "claude plugin install mncad-online@mnastrojarna" }] },
      { id: "codex", name: "Codex", icon: "configs", steps: [{ text: "One command in the terminal.", cmd: "codex mcp add mncad-online --url {url}" }] },
      { id: "gemini", name: "Gemini CLI", icon: "options", steps: [{ text: "One command in the terminal.", cmd: "gemini mcp add -s user --transport http mncad-online {url}" }] },
    ],
    compareTitle: "What each way can do",
    compareHead: ["", "Remote server", "Local installation"],
    compare: [
      ["Needs", "only the assistant", "Node.js 22 or newer"],
      ["Script syntax check", "yes", "yes"],
      ["Computing the 3D model", "in your browser after opening the link", "right away on the assistant's computer"],
      ["STEP, PDF, DXF", "you save them in MNCAD", "the assistant saves them to a folder"],
      ["Checks and handover", "in MNCAD", "yes"],
      ["Following the work live", "no", "yes"],
      ["Phone", "yes", "no"],
    ],
    termsLink: "Terms of use and what the server stores",
    terms: {
      title: "Terms of use of the MNCAD server for AI assistants",
      description: "Terms of the free remote MCP server of MNCAD: what it does, what it stores, its limits and who is responsible for the result.",
      intro: "The server at https://www.mnastrojarna.cz/mcp is operated by Mnástrojárna s.r.o. free of charge and without registration. By using it you accept these terms.",
      sections: [
        { h: "What the server does", p: "It gives the assistant the guide, checks the script syntax and issues a link that opens the script in MNCAD. It does not compute the model. The browser of the person who opens the link does." },
        { h: "Who is responsible for the result", p: "The script is written by an AI, which can be wrong. A person must check dimensions, tolerances, material and safety of the part before manufacturing. The server does not confirm the result and gives no warranty of fitness for a particular purpose." },
        { h: "Your models", p: "Scripts, models and drawings remain yours. A link stops working after 10 days; until then anyone who has it can see the content. Do not put confidential data or data about other people into the script." },
        { h: "What happens to the script", p: "Our server receives the script in readable form. It checks the script in memory, creates the key and the link itself and stores only an encrypted copy. We do not store the readable script, the key or the link and do not write them to operating logs. For a longer script, the hosting keeps a temporary file while it handles the request and deletes it immediately afterwards. Your browser encrypts the computation log; the server reads it only when the assistant asks for it. When the storage is unavailable, the whole script is placed in the link unencrypted and we do not store it." },
        { h: "When the copy is deleted", p: "The link stops working 10 days after it was created. An automatic clean-up then deletes the encrypted files the next time the storage is used." },
        { h: "Error reports", p: "The server reports a syntax error with its code and the shape of the command: it leaves out dimensions and names and keeps the first word of the line. When the help finds nothing, the words searched for are stored. MNCAD in your browser reports a computation error with the whole command line, including names and dimensions. Text that the assistant writes with the tool nahlasit is stored in full. We remove recognised passwords, keys and contacts from the reports." },
        { h: "Limits", p: "The number and size of requests are limited so that the server stays available to everyone. Do not overload the server, bypass its limits or use it to spread harmful content. We may change, limit or switch off the server at any time." },
        { h: "Support", p: "Send questions and errors to the e-mail address on the contact page or use the MNCAD error report form." },
      ],
    },
  },
  de: {
    title: "Ohne Installation: der entfernte Server",
    text: "Der Assistent schreibt ein Skript, der Server prüft es und gibt einen Link mit QR-Code aus. Beim Öffnen berechnet Ihr Browser das Modell, am Computer oder Telefon. Ein MNCAD-Konto ist nicht nötig.",
    addressLabel: "Serveradresse",
    up: "Der Server läuft",
    down: "Der Server läuft noch nicht. Nutzen Sie die lokale Installation unten.",
    checking: "es wird geprüft, ob der Server läuft…",
    unknown: "Der Serverstatus konnte nicht gelesen werden",
    untested: "Die Verbindung zu einem Testserver haben wir in Claude Code, Codex und Gemini CLI geprüft. In Claude im Web und in ChatGPT haben wir den Ablauf noch nicht ausprobiert.",
    hosts: [
      { id: "claude", name: "Claude (Web, Desktop, Mobil)", icon: "web", steps: [{ text: "Einstellungen → Connectors öffnen, auf + Add klicken und Add custom connector wählen." }, { text: "Serveradresse einfügen, als Namen MNCAD eingeben, „No sign-in“ lassen und mit Add bestätigen." }, { text: "Im Chat MNCAD unter + → Connectors einschalten." }] },
      { id: "chatgpt", name: "ChatGPT", icon: "web", steps: [{ text: "chatgpt.com/plugins öffnen, auf + klicken und Add custom MCP server wählen." }, { text: "Name MNCAD, Connection: öffentliche Adresse, Serveradresse einfügen, ohne Anmeldung. Mit Create as a plugin bestätigen." }, { text: "In einem neuen Chat @ eingeben und MNCAD wählen. Ob Sie einen eigenen Server hinzufügen können, hängt von Ihrem Konto ab." }] },
      { id: "claude-code", name: "Claude Code", icon: "terminal", steps: [{ text: "Quelle hinzufügen,", cmd: "claude plugin marketplace add mnastrojarna-hub/Mnastrojarna-center" }, { text: "dann die Online-Version installieren.", cmd: "claude plugin install mncad-online@mnastrojarna" }] },
      { id: "codex", name: "Codex", icon: "configs", steps: [{ text: "Ein Befehl im Terminal.", cmd: "codex mcp add mncad-online --url {url}" }] },
      { id: "gemini", name: "Gemini CLI", icon: "options", steps: [{ text: "Ein Befehl im Terminal.", cmd: "gemini mcp add -s user --transport http mncad-online {url}" }] },
    ],
    compareTitle: "Was welcher Weg kann",
    compareHead: ["", "Entfernter Server", "Lokale Installation"],
    compare: [
      ["Benötigt", "nur den Assistenten", "Node.js 22 oder neuer"],
      ["Prüfung der Schreibweise", "ja", "ja"],
      ["Berechnung des 3D-Modells", "in Ihrem Browser nach dem Öffnen des Links", "sofort auf dem Computer des Assistenten"],
      ["STEP, PDF, DXF", "speichern Sie in MNCAD", "speichert der Assistent in einen Ordner"],
      ["Prüfung und Übergabe", "in MNCAD", "ja"],
      ["Arbeit live verfolgen", "nein", "ja"],
      ["Telefon", "ja", "nein"],
    ],
    termsLink: "Nutzungsbedingungen und was der Server speichert",
    terms: {
      title: "Nutzungsbedingungen des MNCAD-Servers für KI-Assistenten",
      description: "Bedingungen des kostenlosen entfernten MCP-Servers von MNCAD: was er tut, was er speichert, seine Grenzen und wer für das Ergebnis verantwortlich ist.",
      intro: "Den Server unter https://www.mnastrojarna.cz/mcp betreibt die Mnástrojárna s.r.o. kostenlos und ohne Registrierung. Mit der Nutzung akzeptieren Sie diese Bedingungen.",
      sections: [
        { h: "Was der Server tut", p: "Er liefert dem Assistenten die Anleitung, prüft die Schreibweise des Skripts und gibt einen Link aus, der das Skript in MNCAD öffnet. Das Modell berechnet er nicht. Das macht der Browser der Person, die den Link öffnet." },
        { h: "Wer für das Ergebnis verantwortlich ist", p: "Das Skript schreibt eine KI, die sich irren kann. Maße, Toleranzen, Werkstoff und Sicherheit des Teils muss vor der Fertigung ein Mensch prüfen. Der Server bestätigt das Ergebnis nicht und übernimmt keine Gewähr für die Eignung zu einem bestimmten Zweck." },
        { h: "Ihre Modelle", p: "Skripte, Modelle und Zeichnungen bleiben Ihr Eigentum. Ein Link gilt nach 10 Tagen nicht mehr; bis dahin sieht jeder den Inhalt, der ihn hat. Vertrauliche Angaben und Daten anderer Personen gehören nicht in das Skript." },
        { h: "Was mit dem Skript geschieht", p: "Unser Server erhält das Skript in lesbarer Form. Er prüft es im Arbeitsspeicher, erzeugt Schlüssel und Link selbst und speichert nur eine verschlüsselte Kopie. Das lesbare Skript, den Schlüssel und den Link speichern wir nicht und schreiben sie nicht in Betriebsprotokolle. Bei einem längeren Skript legt das Hosting während der Bearbeitung eine temporäre Datei an und löscht sie sofort danach. Das Berechnungsprotokoll verschlüsselt Ihr Browser; der Server liest es nur, wenn der Assistent danach fragt. Ist der Speicher nicht verfügbar, steht das ganze Skript unverschlüsselt im Link und wir speichern es nicht." },
        { h: "Wann die Kopie gelöscht wird", p: "10 Tage nach der Erstellung gilt der Link nicht mehr. Die verschlüsselten Dateien löscht danach eine automatische Bereinigung, sobald der Speicher das nächste Mal genutzt wird." },
        { h: "Fehlermeldungen", p: "Einen Schreibfehler meldet der Server mit Code und Form des Befehls: Maße und Namen lässt er weg, das erste Wort der Zeile bleibt. Findet die Hilfe nichts, werden die gesuchten Wörter gespeichert. Einen Berechnungsfehler meldet MNCAD in Ihrem Browser mit der ganzen Befehlszeile, also auch mit Namen und Maßen. Text, den der Assistent mit dem Werkzeug nahlasit schreibt, speichern wir vollständig. Erkannte Passwörter, Schlüssel und Kontakte entfernen wir aus den Meldungen." },
        { h: "Grenzen", p: "Anzahl und Größe der Anfragen sind begrenzt, damit der Server für alle erreichbar bleibt. Es ist nicht erlaubt, den Server zu überlasten, seine Grenzen zu umgehen oder schädliche Inhalte darüber zu verbreiten. Wir können den Server jederzeit ändern, einschränken oder abschalten." },
        { h: "Support", p: "Fragen und Fehler senden Sie an die E-Mail-Adresse auf der Kontaktseite oder über das MNCAD-Fehlerformular." },
      ],
    },
  },
};
