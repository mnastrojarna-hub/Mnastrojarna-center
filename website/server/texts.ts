/** Věty, které server říká člověku nebo agentovi (cs, en, de). Chyby říkají, co udělat. */
import type { Reason } from "./store";
import type { Fault } from "./service";

export type Lang = "cs" | "en" | "de";
type T = Record<Lang, string>;
export const FAULT: Record<Fault, T & { status: number }> = {
  login: { status: 401, cs: "Přihlas se do MCADu a pošli platný klíč (Authorization: Bearer …).", en: "Sign in to MCAD and send a valid key (Authorization: Bearer …).", de: "In MCAD anmelden und einen gültigen Schlüssel senden (Authorization: Bearer …)." },
  firm: { status: 403, cs: "Účet není připojený k žádné firmě. Připoj ho firemním klíčem v MCADu.", en: "This account is not linked to a company. Link it with the company key in MCAD.", de: "Das Konto gehört zu keiner Firma. In MCAD mit dem Firmenschlüssel verbinden." },
  off: { status: 403, cs: "Výpočet na serveru není v tarifu firmy zapnutý.", en: "Server computing is not enabled for your company plan.", de: "Die Serverberechnung ist im Firmentarif nicht aktiv." },
  minutes: { status: 402, cs: "Firma už nemá tento měsíc minuty výpočtu. Počítej v prohlížeči, nebo změň tarif.", en: "Your company has no computing minutes left this month. Compute in the browser or change the plan.", de: "Die Firma hat diesen Monat keine Rechenminuten mehr. Im Browser rechnen oder den Tarif ändern." },
  input: { status: 400, cs: "Zadání nejde přečíst – oprav pole", en: "The request is not valid – fix the field", de: "Die Anfrage ist ungültig – Feld korrigieren" },
  name: { status: 400, cs: "Název souboru musí být jedinečný, do 120 znaků, bez cesty a bez tečky na začátku.", en: "File names must be unique, up to 120 characters, without a path or a leading dot.", de: "Dateinamen müssen eindeutig sein, höchstens 120 Zeichen, ohne Pfad und ohne Punkt am Anfang." },
  size: { status: 413, cs: "Soubor nebo zadání je větší, než dovoluje tarif nebo server.", en: "The file or request is larger than your plan or the server allows.", de: "Datei oder Anfrage ist größer als vom Tarif oder Server erlaubt." },
  queue: { status: 429, cs: "Firma má ve frontě příliš mnoho úloh. Počkej, až některá doběhne.", en: "Your company has too many jobs waiting. Wait for one to finish.", de: "Die Firma hat zu viele wartende Aufträge. Warten, bis einer fertig ist." },
  gone: { status: 404, cs: "Úloha nebo soubor tu není. Hotové úlohy se po lhůtě mažou.", en: "The job or file is not here. Finished jobs are deleted after the retention time.", de: "Auftrag oder Datei ist nicht vorhanden. Fertige Aufträge werden nach der Frist gelöscht." },
  state: { status: 409, cs: "Úloha ještě neskončila.", en: "The job has not finished yet.", de: "Der Auftrag ist noch nicht fertig." },
  busy: { status: 429, cs: "Příliš mnoho požadavků. Zkus to za chvíli.", en: "Too many requests. Try again shortly.", de: "Zu viele Anfragen. Gleich noch einmal versuchen." },
  db: { status: 503, cs: "Přihlášení teď nejde ověřit. Zkus to za chvíli.", en: "Sign-in cannot be verified right now. Try again shortly.", de: "Die Anmeldung kann gerade nicht geprüft werden. Gleich noch einmal versuchen." },
  closing: { status: 503, cs: "Server se restartuje. Zkus to za minutu.", en: "The server is restarting. Try again in a minute.", de: "Der Server startet neu. In einer Minute noch einmal versuchen." },
};
export const REASON: Record<Reason, T> = {
  script: { cs: "Výpočet skončil s chybou nebo nevyřešeným bodem; co a kde, je v protokolu.", en: "The computation ended with an error or an open point; what and where is in the log.", de: "Die Berechnung endete mit einem Fehler oder offenen Punkt; was und wo, steht im Protokoll." },
  strict: { cs: "Přísný režim zastavil výpočet, řádek a důvod jsou v protokolu.", en: "Strict mode stopped the computation; line and reason are in the log.", de: "Der strenge Modus hat die Berechnung gestoppt; Zeile und Grund stehen im Protokoll." },
  input: { cs: "Zadání nebo soubor nešly přečíst, důvod je v protokolu.", en: "The request or a file could not be read; the reason is in the log.", de: "Auftrag oder Datei konnte nicht gelesen werden; der Grund steht im Protokoll." },
  crash: { cs: "Výpočet opakovaně spadl. Chyba je nahlášená a minuty se nepočítají.", en: "The computation crashed repeatedly. The error was reported and no minutes were charged.", de: "Die Berechnung ist wiederholt abgestürzt. Der Fehler wurde gemeldet, Minuten werden nicht berechnet." },
  time: { cs: "Výpočet nestihl vyhrazený čas. Zadej větší limit (minutes), nebo úlohu rozděl.", en: "The computation ran out of time. Ask for more minutes or split the job.", de: "Die Rechenzeit reichte nicht. Mehr Minuten anfordern oder den Auftrag teilen." },
  memory: { cs: "Výpočet se nevešel do paměti. Zjednoduš model, nebo ho rozděl.", en: "The computation did not fit in memory. Simplify or split the model.", de: "Die Berechnung passte nicht in den Speicher. Modell vereinfachen oder teilen." },
  disk: { cs: "Výstupy jsou větší, než server dovoluje. Vyber méně formátů.", en: "The output is larger than the server allows. Choose fewer formats.", de: "Die Ausgabe ist größer als erlaubt. Weniger Formate wählen." },
  server: { cs: "Chyba serveru. Je nahlášená, minuty se nepočítají; pošli úlohu znovu.", en: "Server error. It was reported and no minutes were charged; submit the job again.", de: "Serverfehler. Er wurde gemeldet, Minuten werden nicht berechnet; Auftrag erneut senden." },
};
export const SAY = {
  running: { cs: "Ještě se počítá – není hotovo.", en: "Still computing – not finished.", de: "Wird noch berechnet – nicht fertig." },
  queued: { cs: "Čeká ve frontě – není hotovo.", en: "Waiting in the queue – not finished.", de: "Wartet in der Schlange – nicht fertig." },
  ask: { cs: "Zavolej nástroj stav s job=\"{0}\". Zadání znovu neposílej.", en: "Call the tool stav with job=\"{0}\". Do not send the request again.", de: "Werkzeug stav mit job=\"{0}\" aufrufen. Die Anfrage nicht erneut senden." },
  cancelled: { cs: "Úloha je zrušená.", en: "The job was cancelled.", de: "Der Auftrag wurde abgebrochen." },
  files: { cs: "Soubory (odkazy platí 15 minut, nové dá nástroj stav):", en: "Files (links are valid for 15 minutes; the tool stav gives new ones):", de: "Dateien (Links gelten 15 Minuten; neue liefert das Werkzeug stav):" },
  after: { cs: "Na výsledek navážeš polem after=\"{0}\".", en: "To continue from this result, pass after=\"{0}\".", de: "Zum Fortsetzen after=\"{0}\" angeben." },
  link: { cs: "Odkaz vypršel nebo neplatí.", en: "The link has expired or is not valid.", de: "Der Link ist abgelaufen oder ungültig." },
  internal: { cs: "Chyba serveru, je nahlášená. Zkus to znovu.", en: "Server error, it was reported. Try again.", de: "Serverfehler, er wurde gemeldet. Bitte erneut versuchen." },
  instructions: {
    cs: "MCAD na tomto serveru model opravdu spočítá: nástroje vrátí stav, protokol, obrázek a odkazy na soubory STEP, PDF a DXF. Výsledek předávej jen podle stavu a protokolu; co hlásí needs_confirmation, blocked nebo chybu, není hotové. Delší výpočet vrátí číslo úlohy a doptá se na něj nástroj stav.",
    en: "MCAD on this server really computes the model: the tools return a status, a log, a picture and links to STEP, PDF and DXF files. Report the result only as the status and log state it; needs_confirmation, blocked or an error is not finished. A longer computation returns a job number; ask for it with the tool stav.",
    de: "MCAD berechnet das Modell auf diesem Server wirklich: Die Werkzeuge liefern Status, Protokoll, Bild und Links zu STEP, PDF und DXF. Das Ergebnis nur gemäß Status und Protokoll weitergeben; needs_confirmation, blocked oder ein Fehler ist nicht fertig. Längere Berechnungen liefern eine Auftragsnummer, die das Werkzeug stav abfragt.",
  },
} satisfies Record<string, T>;

export const langOf = (accept: string | null | undefined, def: Lang = "cs"): Lang => {
  const m = /\b(cs|sk|en|de)\b/.exec((accept ?? "").toLowerCase())?.[1];
  return m === "sk" ? "cs" : ((m as Lang | undefined) ?? def);
};
