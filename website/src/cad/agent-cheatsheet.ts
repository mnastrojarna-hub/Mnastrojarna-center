/**
 * Tahák pro AI agenty (≤ 5 kB na jazyk): nejčastější příkazy jako hotové řádky, které jdou rovnou do skriptu. Bez importů –
 * čte ho i Node skript scripts/cad-docs-text.mjs (public/cad/tahak.md, tahak.en.md, tahak.de.md a začátek
 * public/cad/schema-pro-ai.md). V konzoli `nápověda tahák` (EN `help cheatsheet`, DE `hilfe spickzettel`), v CLI `mncad help cheat`.
 *
 * Tahák je jeden souvislý příklad: příkazy v `…` jdou za sebou jako jeden skript (deska s dírami → čep → sestava
 * s pružinou a pohybem → výkres → výstupy → kontrola) a každý oddíl říká, ve které záložce pracuje. Mimo pořadí jsou jen
 * ukázky za slovem „Jinde:“ (EN „Elsewhere:“, DE „Sonst:“) – samostatné zápisy, které do tohoto příkladu nepatří –
 * a řádky se zástupným „…“. Testy: každý příkaz se přečte (agent-cheatsheet.test.ts) a celé pořadí proběhne ve skutečném
 * jádře bez ✗ a ⚠ v cs / en / de (agent-cheatsheet-kernel.test.ts).
 */

export type CheatLang = "cs" | "en" | "de";

const CS = `# Tahák pro AI agenty – Mnástrojárna CAD

Pravidla (NATIVNÍ+HOTOVO: zakázka začít model "název" → příkazy → předat): https://www.mnastrojarna.cz/cad/rezim-pro-agenty.md · návod: https://www.mnastrojarna.cz/cad/schema-pro-ai.md · \`nápověda hledat záložky\` · \`prvek nápověda díra\`
CLI: \`mncad start model "Deska" --out o\` → \`mncad run a.txt --open o/Deska.mncad --out o\` → \`mncad run b.txt --resume o/session.mncad-ws --out o\` (\`--timeout\`, \`--max-mem 2048\`) · \`await window.mncad.run(text)\`
Protokol: ✗ chyba · ⚠ varování · = výpis · F soubor. mm a °, Z nahoru, \`#\` komentář, řádky a JSON lze míchat.
„Jinde:“ = příklady zvlášť.

## Dokumenty a záložky
\`nový díl "Deska"\` · \`nová sestava "Nástroj"\` · \`záložky\` · \`záložka "Deska"\` (další řádky patří jí) – každý díl = záložka; sestava vkládá jen otevřené záložky (další vložení = další instance). Jinde: \`zavřít záložku\`
Velká sestava: bloky \`nový díl "…"\`, pak \`vložit "…" v 100 0 0\` za instanci.

## Díl (záložka „Deska“)
\`kvádr 100 60 12\` · \`skica XY: obdélník 30 18 roh 60 36\` · \`vazba pevně e1.c0\` · \`kóta délka e1.s0 30\` → \`vysunout 4 odebrat\`
\`zaoblit 2 hrany svislé\` · \`srazit 1 hrany horní\` · \`materiál 1.2379\` · \`proměnná t = 12\` · úpravy: \`upravit "Zaoblení 1" radius=3\` · \`potlačit "Sražení 1"\` · \`smazat poslední\`
Jinde: \`nhranol 6 18 7,5\` · \`skica XZ: obdélník 10 30 roh 0 0\` → \`rotovat 360 osa Z\` · \`pole kruhové 6 osa Z v 50 30 0\` · \`zrcadlit YZ\` · \`normálie M8x30\` · \`pružina tlačná d 2 De 20 L0 50 n 8\` · \`rozvin tvary\` · těleso otočit o 90, odečíst 1 2 · \`strom na konec\`

## Díry a závity
\`díra 21 hloubka 8 dno ploché v 25 30\` · \`díra 9 skrz v 50 10\` · \`díra závit M8 hloubka 10 v 50 50\` · \`díra 6,8 skrz v 10 10 zahloubení 11 6,5\` · \`pole 2 rozteč 80 směr X\` · \`díra 16,5 skrz v 75 20\` · \`závit M18×1,5 délka 12 v 75 20 12 vnitřní\`
Kontrola: \`stav\` · \`skica stav\` · \`měřit těleso\` · \`měřit díry\` · \`kontrola step\`

## Sestava (záložka „Nástroj“)
\`nový díl "Čep"\` · \`válec 20 30\` · \`materiál 1.0503\` · \`záložka "Nástroj"\` · \`vložit "Deska" v 0 0 0 ukotvit jako "D1"\` · \`vložit "Čep" v 25 30 40\` · \`sestava komponenta #2 přezdívka "K48" číslo "MN-2"\` · \`sestava komponenta "D1" číslo "MN-1"\` · \`sestava\` · \`sestava plochy "K48"\`
\`sestava vazba souosost "K48" Ø20 "D1" Ø21\` · \`sestava vazba vzdálenost "K48" -Z "D1" horní hodnota 20\` · \`sestava vazby\` · \`kolize\` · \`kusovník\` · \`kontrola sestava\`. Jinde: \`sestava vazba kontakt "K48" -Z "D1" horní\` · \`sestava svar "K48" "D1" a3\`

## Pružiny a pohyb
\`sestava pružina nová d 2 De 20 L0 35 n 6 mezi "D1" Ø21 "K48" spodní\` („do děr vzoru“ = do všech děr) · \`sestava pružiny\`
\`pohyb motor lineární vazba 2 20..12 krok 4 kolize\` (vazba 2 = Vzdálenost; ne Kontakt) · \`pohyb stav\` · \`pohyb dynamika čas 0,1 gravitace -Z\` · \`pohyb hmotnost "K48" 2,5\` · \`pohyb kinematika\`
Šroub do díry až po dynamice (volný díl spadne): \`sestava šroub "D1" Ø9\`. Jinde: \`pohyb motor rotační "K48" 0..360 krok 5\`

## Výkres (záložka dílu)
\`záložka "Deska"\` · \`výkres auto\` (celý list) · \`výkres hodnocení\` · \`výkres řez XZ odsazení -30\` (Y=30) · \`kótovat chytře funkční 100\` · \`výkres tolerance 100 ±0,05\` · \`výkres tolerance Ø21 H7\`
\`výkres dokótovat\` (jinak export ✗) · \`výkres razítko šablona=iso7200\` · \`výkres nepředepsané ISO 2768-mK\` (+ Ra 3,2, hrany ISO 13715 = výchozí z Nastavení, potvrď) · \`výkres razítko tvrdost="58 HRC" drsnost="Ra 3,2"\` (do razítka; nad ním ≤ 5 řádků, plochy odkazem) · \`výkres list nový "Detail"\` · \`kótovat nic\` · \`výkres detail přední v 25 8 poloměr 6\` · \`výkres kóta svisle pohled detail A 25 4 25 12\` · \`výkres stav vše\` · \`výkres přepočítat\` (po změně modelu) · \`výkres export pdf vše\` · \`výkres ověřit výstup\` (HOTOVO/PRACOVNÍ + otevřené body). Jinde (výkres sestavy): \`výkres kusovník ano\`

## Výstupy a odkazy
\`uložit\` · \`export step\` · \`export skript\` · \`sdílet\` · \`odkaz\` (⚠ share.stale → znovu) · CLI \`--formats step,pdf,dxf\`, \`--share\`, \`--live\`. Jinde (úložiště): \`sdílet dní 30\` · \`export step odkaz\`

## 2D výkres
\`2d nový "P"\` · \`2d čára 0,0 100,0\` · \`2d opravit-měřítko poměr 2\` · \`2d export dwg\`

## Kontrola proti předloze
Jinde (--files): \`otevřít "z.dwg"\` · \`porovnat "ref.step"\` · R12 \`překreslit "z.dxf"\` · \`předloha položka P3 kóta a5\` · \`předloha protokol\` · R24 \`kóta a2 doplní zákazník\` · \`kóta a2 doplní zákazník poloha\` · \`zadání doplnit "…"\` · \`předat\` (= predani.txt) · \`předat blokováno "…"\` · \`výkres výkresy 1\`

## Přísný režim a nápověda
\`přísně\` (⚠ = STOP) · \`přísně vyp\` · \`nápověda hledat pružina mezi díly\` · \`nápověda hledat pravidla výkresu\` (R8–R22) · \`nápověda tahák\` · \`nápověda hledat oříznout\` · \`nastavení výpis\` · \`analýza skrýt\` · \`nahlásit "…"\` (✗ ⚠ hlásí MNCAD)
`;

const EN = `# Cheat sheet for AI agents – Mnástrojárna CAD

Rules (NATIVE+DONE: job start model "name" → commands → deliver): https://www.mnastrojarna.cz/cad/rezim-pro-agenty.en.md · guide: https://www.mnastrojarna.cz/cad/schema-pro-ai.md · \`help search tabs\` · \`feature help hole\`
CLI: \`mncad start model "Plate" --out o\` → \`mncad run a.txt --open o/Plate.mncad --out o\` → \`mncad run b.txt --resume o/session.mncad-ws --out o\` (\`--timeout\`, \`--max-mem 2048\`) · \`await window.mncad.run(text)\`
Log: ✗ error · ⚠ warning · = listing · F file. mm and °, Z up, \`#\` comment, lines and JSON can be mixed.
Run the commands as one script. “Elsewhere:” marks independent examples.

## Documents and tabs
\`new part "Plate"\` · \`new assembly "Tool"\` · \`tabs\` · \`tab "Plate"\` (the next lines belong to it) – every part is a tab; an assembly inserts open tabs only. Elsewhere: \`close tab\`
Large assembly: blocks \`new part "…"\`, then \`insert "…" at 100 0 0\` per instance.

## Part (tab “Plate”)
\`box 100 60 12\` · \`sketch XY: rect 30 18 corner 60 36\` · \`constraint fixed e1.c0\` · \`dim length e1.s0 30\` → \`extrude 4 cut\`
\`fillet 2 edges vertical\` · \`chamfer 1 edges top\` · \`material 1.2379\` · \`variable t = 12\` · edits: \`edit "Fillet 1" radius=3\` · \`suppress "Chamfer 1"\` · \`delete last\`
Elsewhere: \`prism 6 18 7.5\` · \`sketch XZ: rect 10 30 corner 0 0\` → \`revolve 360 axis Z\` · \`pattern circular 6 axis Z at 50 30 0\` · \`mirror YZ\` · \`library M8x30\` · \`spring compression d 2 De 20 L0 50 n 8\` · \`develop shapes\` · bodies: rotate by 90 around X, subtract 1 2 · \`tree end\`

## Holes and threads
\`hole 21 depth 8 flat bottom at 25 30\` · \`hole 9 through at 50 10\` · \`hole thread M8 depth 10 at 50 50\` · \`hole 6.8 through at 10 10 counterbore 11 6.5\` · \`pattern 2 spacing 80 direction X\` · \`hole 16.5 through at 75 20\` · \`thread M18x1.5 length 12 at 75 20 12 internal\`
Part check: \`status\` · \`sketch status\` · \`measure body\` · \`measure holes\` · \`check step\`

## Assembly (tab “Tool”)
\`new part "Pin"\` · \`cylinder 20 30\` · \`material 1.0503\` · \`tab "Tool"\` · \`insert "Plate" at 0 0 0 fixed as "D1"\` · \`insert "Pin" at 25 30 40\` · \`assembly component #2 alias "K48" number "MN-2"\` · \`assembly component "D1" number "MN-1"\` · \`assembly\` · \`assembly faces "K48"\`
\`assembly mate concentric "K48" Ø20 "D1" Ø21\` · \`assembly mate distance "K48" -Z "D1" top value 20\` · \`assembly mates\` · \`clash\` · \`bom\` · \`check assembly\`. Elsewhere: \`assembly mate contact "K48" -Z "D1" top\` · \`assembly weld "K48" "D1" a3\`

## Springs and motion
\`assembly spring new d 2 De 20 L0 35 n 6 between "D1" Ø21 "K48" bottom\` (“all holes” at the end = into every hole of the pattern) · \`assembly springs\`
\`motion motor linear mate 2 20..12 step 4 collisions\` (mate 2 = Distance; no motor on a Contact mate) · \`motion status\` · \`motion dynamics time 0.1 gravity -Z\` · \`motion mass "K48" 2.5\` · \`motion kinematics\`
Bolt into a hole only after the dynamics (a free part would fall under gravity): \`assembly bolt "D1" Ø9\`. Elsewhere: \`motion motor rotary "K48" 0..360 step 5\`

## Drawing (part tab)
\`tab "Plate"\` · \`drawing auto\` (whole sheet) · \`drawing score\` · \`drawing section XZ offset -30\` (plane Y = 30; without the offset it lies on the face) · \`dimension smart functional 100\` · \`drawing tolerance 100 ±0.05\` · \`drawing tolerance Ø21 H7\`
\`drawing autodimension\` (else export ✗) · \`drawing titleblock template=iso7200\` · \`drawing general ISO 2768-mK\` (+ Ra 3.2, edges ISO 13715 = Settings defaults, confirm) · \`drawing titleblock hardness="58 HRC" roughness="Ra 3.2"\` (data in the title block, ≤ 5 short lines above it, revision = change, face notes as leaders) · \`drawing sheet new "Detail"\` · \`dimension none\` · \`drawing detail front at 25 8 radius 6\` · \`drawing dim vertical view detail A 25 4 25 12\` · \`drawing status all\` (duplicates ⚠, overlaps) · \`drawing recompute\` (after a model change) · \`drawing export pdf all\` · \`drawing verify output\` (file read back; READY only without ✗ and open points, else WORKING + list). Elsewhere (assembly drawing): \`drawing bom yes\`

## Outputs and links
\`save\` · \`export step\` · \`export script\` · \`share\` · \`link\` (address again; ⚠ share.stale → share again) · CLI \`--formats step,pdf,dxf\`, \`--share\`, \`--live\` (join a live session). Elsewhere (storage): \`share days 30\` · \`export step link\`

## 2D drawing
\`2d new "P"\` · \`2d line 0,0 100,0\` · \`2d fixscale ratio 2\` · \`2d export dwg\`

## Check against a reference
Elsewhere (CLI --files): \`open "z.dwg"\` · \`compare "ref.step"\` · R12 \`redraw "c.dxf"\` · \`reference item P3 dim a5\` · \`reference protocol\` · R24 \`dim a2 customer\` · \`dim a2 customer position\` · \`brief amend "…"\` · \`deliver\` (= predani.txt) · \`deliver blocked "…"\` · \`drawing drawings 1\`

## Strict mode and help
\`strict\` (⚠ = STOP) · \`strict off\` · \`help search spring between parts\` · \`help search drawing rules\` (R8–R22) · \`help cheatsheet\` · \`help search trim\` · \`settings list\` · \`analyze hide\` · \`issue "…"\` (friction; MNCAD reports ✗ ⚠ itself)
`;

const DE = `# Spickzettel für KI-Agenten – Mnástrojárna CAD

Regeln (NATIV+FERTIG: auftrag beginnen modell "name" → Befehle → übergeben): https://www.mnastrojarna.cz/cad/rezim-pro-agenty.de.md · Anleitung: https://www.mnastrojarna.cz/cad/schema-pro-ai.md · \`hilfe suchen registerkarten\` · \`element hilfe bohrung\`
CLI: \`mncad start model "Platte" --out o\` → \`mncad run a.txt --open o/Platte.mncad --out o\` → \`mncad run b.txt --resume o/session.mncad-ws --out o\` (\`--timeout\`, \`--max-mem 2048\`) · \`await window.mncad.run(text)\`
Protokoll: ✗ Fehler · ⚠ Warnung · = Liste · F Datei. mm und °, Z oben, \`#\` Kommentar, Zeilen und JSON mischbar.
Ein Skript. „Sonst:“ = Einzelbeispiele.

## Dokumente und Registerkarten
\`neues teil "Platte"\` · \`neue baugruppe "Werkzeug"\` · \`registerkarten\` · \`registerkarte "Platte"\` (Folgezeilen) – Teil = Registerkarte; Baugruppe fügt nur offene ein. Sonst: \`registerkarte schließen\`
Große Baugruppe: Block \`neues teil "…"\`, dann \`einfügen "…" bei 100 0 0\` je Instanz.

## Teil (Registerkarte „Platte“)
\`quader 100 60 12\` · \`skizze XY: rechteck 30 18 ecke 60 36\` · \`bedingung fest e1.c0\` · \`bemaßung länge e1.s0 30\` → \`extrudieren 4 abziehen\`
\`verrunden 2 kanten senkrecht\` · \`fase 1 kanten oben\` · \`werkstoff 1.2379\` · \`variable t = 12\` · Änderungen: \`bearbeiten "Verrundung 1" radius=3\` · \`unterdrücken "Fase 1"\` · \`löschen letzte\`
Sonst: \`prisma 6 18 7,5\` · \`skizze XZ: rechteck 10 30 ecke 0 0\` → \`drehen 360 achse Z\` · \`muster kreisförmig 6 achse Z bei 50 30 0\` · \`spiegeln YZ\` · \`normteil M8x30\` · \`feder druck d 2 De 20 L0 50 n 8\` · \`abwickeln formen\` · Körper: verdrehen um 90, abziehen 1 2 · \`baum ans ende\`

## Bohrungen und Gewinde
\`bohrung 21 tiefe 8 flacher grund bei 25 30\` · \`bohrung 9 durch bei 50 10\` · \`bohrung gewinde M8 tiefe 10 bei 50 50\` · \`bohrung 6,8 durch bei 10 10 senkung 11 6,5\` · \`muster 2 abstand 80 richtung X\` · \`bohrung 16,5 durch bei 75 20\` · \`gewinde M18×1,5 länge 12 bei 75 20 12 innen\`
Prüfen: \`status\` · \`skizze status\` · \`messen körper\` · \`messen bohrungen\` · \`prüfen step\`

## Baugruppe (Registerkarte „Werkzeug“)
\`neues teil "Stift"\` · \`zylinder 20 30\` · \`werkstoff 1.0503\` · \`registerkarte "Werkzeug"\` · \`einfügen "Platte" bei 0 0 0 fixieren als "D1"\` · \`einfügen "Stift" bei 25 30 40\` · \`baugruppe komponente #2 alias "K48" nummer "MN-2"\` · \`baugruppe komponente "D1" nummer "MN-1"\` · \`baugruppe\` · \`baugruppe flächen "K48"\`
\`baugruppe verknüpfung konzentrisch "K48" Ø20 "D1" Ø21\` · \`baugruppe verknüpfung abstand "K48" -Z "D1" oben wert 20\` · \`baugruppe verknüpfungen\` · \`kollision\` · \`stückliste\` · \`prüfen baugruppe\`. Sonst: \`baugruppe verknüpfung kontakt "K48" -Z "D1" oben\` · \`baugruppe naht "K48" "D1" a3\`

## Federn und Bewegung
\`baugruppe feder neu d 2 De 20 L0 35 n 6 zwischen "D1" Ø21 "K48" unten\` („alle bohrungen“ = jede Bohrung) · \`baugruppe federn\`
\`bewegung antrieb linear verknüpfung 2 20..12 schritt 4 kollision\` (Verknüpfung 2 = Abstand) · \`bewegung status\` · \`bewegung dynamik zeit 0,1 schwerkraft -Z\` · \`bewegung masse "K48" 2,5\` · \`bewegung kinematik\`
Schraube erst nach der Dynamik (freies Teil fiele): \`baugruppe schraube "D1" Ø9\`. Sonst: \`bewegung antrieb dreh "K48" 0..360 schritt 5\`

## Zeichnung (Registerkarte des Teils)
\`registerkarte "Platte"\` · \`zeichnung auto\` (ganzes Blatt) · \`zeichnung bewertung\` · \`zeichnung schnitt XZ versatz -30\` (Y=30) · \`bemaßen intelligent funktional 100\` · \`zeichnung toleranz 100 ±0,05\` · \`zeichnung toleranz Ø21 H7\`
\`zeichnung vollbemaßen\` · \`zeichnung schriftfeld vorlage=iso7200\` · \`zeichnung allgemein ISO 2768-mK\` (+ Ra 3,2, Kanten ISO 13715 bestätigen) · \`zeichnung schriftfeld härte="58 HRC" rauheit="Ra 3,2"\` · \`zeichnung blatt neu "Detail"\` · \`bemaßen keine\` · \`zeichnung detail vorne bei 25 8 radius 6\` · \`zeichnung maß senkrecht detail A 25 4 25 12\` · \`zeichnung status alle\` · \`zeichnung aktualisieren\` · \`zeichnung export pdf alle\` · \`zeichnung prüfen ausgabe\` (FERTIG/ARBEITSSTAND). Sonst (Baugruppe): \`zeichnung stückliste ja\`

## Ausgaben und Links
\`speichern\` · \`exportieren step\` · \`export skript\` · \`freigeben\` · \`link\` (⚠ share.stale → neu) · CLI \`--formats step,pdf,dxf\`, \`--share\`, \`--live\`. Sonst (Speicher): \`freigeben tage 30\` · \`exportieren step link\`

## 2D-Zeichnung
\`2d neu "P"\` · \`2d linie 0,0 100,0\` · \`2d massstab-korrigieren faktor 2\` · \`2d export dwg\`

## Prüfen gegen eine Vorlage
Sonst (--files): \`öffnen "z.dwg"\` · \`vergleichen "ref.step"\` · R12 \`nachzeichnen "k.dxf"\` · \`vorlage eintrag P3 maß a5\` · \`vorlage protokoll\` · R24 \`maß a2 kunde\` · \`maß a2 kunde lage\` · \`vorgabe ergänzen "…"\` · \`übergeben\` (= predani.txt) · \`übergeben blockiert "…"\` · \`zeichnung zeichnungen 1\`

## Strenger Modus und Hilfe
\`streng\` (⚠ = STOP) · \`streng aus\` · \`hilfe suchen feder zwischen teilen\` · \`hilfe suchen zeichnungsregeln\` (R8–R22) · \`hilfe spickzettel\` · \`hilfe suchen stutzen\` · \`einstellungen liste\` · \`analyse ausblenden\` · \`melden "…"\` (✗ ⚠ meldet MNCAD)
`;

export const AGENT_CHEATSHEET: Record<CheatLang, string> = { cs: CS, en: EN, de: DE };

/** úseky v `…`, které nejsou řádky skriptu (příkazová řádka, API, volby CLI, symboly protokolu) */
export const CHEATSHEET_NON_COMMAND = /^(mncad |node |npx |await |window\.|--|#$|https?:)/;
/** slovo, za kterým jsou na řádku samostatné ukázky mimo souvislý příklad */
export const CHEATSHEET_ELSEWHERE = /\b(?:Jinde|Elsewhere|Sonst)\b[^:`]*:/;

/** všechny řádky příkazů taháku v daném jazyce (obsah `…` mimo výjimky) */
export function cheatCommands(lang: CheatLang): string[] {
  return [...AGENT_CHEATSHEET[lang].matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((s) => !CHEATSHEET_NON_COMMAND.test(s));
}

/**
 * souvislý příklad taháku: příkazy v pořadí, jak jdou za sebou jako jeden skript – bez ukázek za „Jinde:“ a bez řádků
 * se zástupným „…“
 */
export function cheatSequence(lang: CheatLang): string[] {
  return split(lang).seq;
}

/** samostatné ukázky taháku (za „Jinde:“) v pořadí, jak jsou v taháku – stejné pořadí ve všech jazycích */
export function cheatElsewhere(lang: CheatLang): string[] {
  return split(lang).elsewhere;
}

function split(lang: CheatLang): { seq: string[]; elsewhere: string[] } {
  const seq: string[] = [];
  const elsewhere: string[] = [];
  const spans = (text: string) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((x) => !CHEATSHEET_NON_COMMAND.test(x) && !x.includes("…"));
  for (const line of AGENT_CHEATSHEET[lang].split("\n")) {
    const cut = CHEATSHEET_ELSEWHERE.exec(line);
    seq.push(...spans(cut ? line.slice(0, cut.index) : line));
    if (cut) elsewhere.push(...spans(line.slice(cut.index)));
  }
  return { seq, elsewhere };
}
