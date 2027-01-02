/**
 * Registr kódů hlášek protokolu (CAD-HEADLESS-NAVRH.md kap. 4.3 a 5.2).
 *
 * Kód je stabilní ASCII identifikátor `[a-z0-9]+([.-][a-z0-9]+)*`, stejný v cs/en/de – agent podle něj třídí, přísný
 * režim podle něj vynechává (`přísně kromě kód,…`). `level` je výchozí úroveň (✗ error, ⚠ warn, ℹ note); `key` je český
 * zdroj volného textu pro `tr()` (překlady v `scripts/i18n/{en,de}/21-protocol-ports.tsv` za řádkem `#!dynamic`, protože
 * se překládají přes `tr(def.key)`, ne literálem).
 *
 * Nový kód = nový řádek zde + řádky EN/DE v TSV; test `codes.test.ts` hlídá tvar, jedinečnost a překlady.
 */
import { tr } from "../i18n";
import type { Entry } from "./protocol-types";

export type CodeLevel = "error" | "warn" | "note";
/** `short` = ℹ, které stručný protokol vypíše i bez volby `notes` (převzetí záložky opakovaným během – protocol.ts) */
export type CodeDef = { code: string; level: CodeLevel; key: string; short?: true };

/** tvar kódu – shodně s gramatikou protokolu (kap. 4.2) */
export const CODE_RE = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;

export const CODES = [
  // ── běh a hostitel (kap. 3.1, 2.1) ──
  { code: "run.timeout", level: "error", key: "časový limit {0} s vypršel" },
  { code: "run.memory", level: "error", key: "překročen limit paměti {0} MB" },
  { code: "run.crash", level: "error", key: "výpočet spadl: {0}" },
  { code: "run.interrupted", level: "error", key: "běh přerušen" },
  { code: "run.cancelled", level: "error", key: "výpočet zrušen – dokument zůstal beze změny" },
  // vlna 22, bod 12: zrušený běh, který už před zrušením zapsal jiný dokument (přechod `záložka` / `nový díl`) – nikdy „beze změny“
  { code: "run.cancelled-partial", level: "error", key: "výpočet zrušen – změny zapsané před zrušením zůstaly v {0}" },
  { code: "host.app-only", level: "error", key: "příkaz funguje jen v aplikaci v prohlížeči: {0}" },
  { code: "host.fonts", level: "error", key: "písma pro PDF a text modelu nejsou k dispozici" },
  { code: "ui.no-view", level: "note", key: "bez 3D okna nemá příkaz účinek: {0}" },
  { code: "session.history", level: "note", key: "historie zpět/znovu se v relaci neukládá" },
  { code: "history.empty", level: "error", key: "zpět / znovu: {0}" },
  { code: "file.missing", level: "error", key: "soubor „{0}“ není k dispozici – dostupné: {1}" },
  { code: "out.path", level: "error", key: "název souboru „{0}“ míří mimo výstupní složku" },
  { code: "out.renamed", level: "note", key: "soubor „{0}“ už existuje – uloženo jako „{1}“" },
  // vlna 25 kolo 4 (A13 bod 4): soubor dřívějšího běhu – táž revize se přepíše, jiná se odloží pod „(stará revize …)“
  { code: "out.replaced", level: "note", key: "soubor „{0}“ přepsán – táž revize modelu {1}" },
  { code: "out.superseded", level: "note", key: "soubor „{0}“ byl revize {1} – starý přejmenován na „{2}“; „{0}“ je teď revize {3}" },
  { code: "out.stale-doc", level: "note", short: true, key: "výstup „{0}“ (revize {1}) neodpovídá nové revizi dokumentu {3} – přejmenován na „{2}“; tento běh ho znovu nevytvořil" },
  // vlna 25 kolo 4: mezikrok zakázky – STEP / PDF vydá až `předat` nebo výslovný export (cli/interim-outputs.ts)
  { code: "out.job-interim", level: "note", short: true, key: "mezikrok zakázky: zapsán jen .mcad a relace – STEP a PDF vydá až předat (nebo výslovně export step / výkres export pdf / --formats step,pdf)" },
  // vlna 25 kolo 7 (qr): BLOKOVÁNO = žádné předávací výstupy (w25g/blocked-outputs.ts)
  { code: "out.handover-blocked", level: "note", short: true, key: "předání BLOKOVÁNO – ze závěru běhu zapsán jen .mcad a relace (poslední platná revize); STEP ani PDF se nevydávají, dokud předat nedá HOTOVO / K POTVRZENÍ" },
  // vlna 25 kolo 4: běh skončil STOP – relace zůstala ve stavu před během (cli/session-atomic.ts)
  { code: "session.kept", level: "note", short: true, key: "běh skončil STOP – relace „{0}“ zůstala ve stavu před během, změny tohoto běhu v ní nejsou; oprav řádek a spusť znovu s --resume" },
  { code: "session.not-saved", level: "note", short: true, key: "běh skončil STOP – relace se nezapsala (změny tohoto běhu se nedrží); oprav řádek a spusť skript znovu celý" },
  { code: "session.in-memory", level: "note", short: true, key: "běh skončil STOP; řádky 1 až {0} zůstaly v otevřené relaci provedené – neopakuj je, oprav chybu a pošli skript až od dalšího řádku (soubor relace na disku se nezměnil)" },
  { code: "out.empty", level: "warn", key: "prázdný dokument – nezapsáno: {0}" },
  // díl jen se skicami / pomocnou geometrií (RPL-SK_01, kolo 6): .mcad se zapíše, objemové výstupy ne
  { code: "out.no-body", level: "warn", key: "díl bez tělesa (jen skici / pomocná geometrie) – nezapsáno: {0}; těleso: vysunout / rotovat …" },
  { code: "out.not-built", level: "warn", key: "model se nepostavil (✗ prvek v protokolu) – nezapsáno: {0}" },
  // kolo 18 (rollback.ts): výstup z modelu s vráceným posuvníkem stromu nesmí tiše vyjít jako úplný
  { code: "out.rolled-back", level: "warn", key: "model je vrácen posuvníkem stromu {0} – výstup „{1}“ nese jen prvky nad posuvníkem; posuňte posuvník na konec (strom na konec)" },
  { code: "share.rejected", level: "error", key: "úložiště odkazů odmítlo zápis: {0}" },
  { code: "share.fallback-link", level: "warn", key: "krátký odkaz se nepodařil – použit dlouhý odkaz" },
  { code: "share.uncompressed", level: "note", key: "odkaz není komprimovaný (prostředí neumí deflate-raw)" },
  // vlna 22, bod 16: vypnuté úložiště je vidět (ℹ, ne tichý dlouhý odkaz) a ověření odkazu textem (`odkaz ověřit`)
  { code: "share.picked", level: "warn", key: "ve sdíleném výběru chybí část projektu, nebo zmiňuje nevybranou položku" },
  { code: "share.store-off", level: "note", short: true, key: "úložiště krátkých odkazů je vypnuté – dokument je celý v odkazu ({0} znaků)" },
  { code: "share.restricted", level: "error", key: "odkaz je jen k prohlížení – akci nepovolil odesílatel: {0}" },
  { code: "share.link-broken", level: "error", key: "odkaz se neotevře ({0}): {1}" },
  // vlna 25 kolo 14 (drw5, T03): nedostupné úložiště ≠ poškozený odkaz – obsah se neověřil, nic nesvědčí o poškození
  { code: "share.link-unverified", level: "warn", key: "odkaz nelze ověřit jako příjemce – úložiště není dostupné ({0}): {1}; obsah odkazu neověřen (není to doklad poškození)" },
  // ── výstupy textem (balík B3 outputs) ──
  { code: "share.store-unavailable", level: "error", key: "úložiště krátkých odkazů není dostupné: {0}" },
  { code: "share.long-link", level: "warn", key: "odkaz má {0} znaků – prohlížeč agenta v cloudu přijme nejvýš 4096; krátký odkaz dá „sdílet úložiště“" },
  { code: "share.days-clamped", level: "warn", key: "platnost odkazu zkrácena na {0} dní – úložiště dovolí nejvýš {0} (zadáno {1})" },
  { code: "share.days-unlimited", level: "warn", key: "úložiště trvalé uložení neumí (starší skript na webu nebo Supabase) – odkaz platí {0} dní; pro odkaz bez omezení nahrajte na web aktuální složku cad/share/" },
  { code: "out.check-failed", level: "warn", key: "kontrola souboru: {0}" },
  // vlna 22, bod 22a (fáze 2): soubor STEP / BREP po zpětném načtení neprojde přesnou kontrolou platnosti; od vlny 24 kola 4
  // (TG2-PRESNA-KONTROLA) ✗ – vadný výstup se nevydá jako ✓ ani jako ⚠ „k ověření“
  { code: "out.reload-invalid", level: "error", key: "soubor po zpětném načtení neprojde přesnou kontrolou platnosti: {0}" },
  // objemový export (STEP, BREP, STL, 3MF) bez tělesa / s plochami mimo tělesa – vlna 22, bod 22c (solid-export.ts)
  { code: "out.no-solid", level: "error", key: "objemový export bez tělesa: {0}" },
  { code: "out.free-surfaces", level: "warn", key: "objemový export s plochami mimo tělesa: {0}" },
  { code: "out.unsupported", level: "warn", key: "výstup {0} není k dispozici: {1}" },
  { code: "out.too-big", level: "error", key: "soubor „{0}“ má {1} B – jako base64 do protokolu nejvýš {2} B (soubor zapište bez „base64“)" },
  { code: "out.lost-imports", level: "warn", key: "projekt odkazuje na importované soubory bez dat: {0} – tyto prvky se nepostaví" },
  { code: "drawing.default-sheet", level: "warn", key: "dokument zatím nemá výkres – exportuje se výchozí list (vlastní list: „výkres A3 …“ a „kótovat“)" },
  // ── rozbor (5.2 č. 1–4, 6, 9, 10) ──
  { code: "parse.error", level: "error", key: "chyba zápisu: {0}" },
  { code: "parse.unknown", level: "error", key: "neznámý příkaz „{0}“" },
  { code: "parse.unused", level: "warn", key: "nevyužitá slova: {0}" },
  { code: "parse.coord-missing", level: "warn", key: "chybějící souřadnice doplněna nulou: {0}" },
  { code: "parse.axis", level: "error", key: "neznámá osa „{0}“" },
  { code: "parse.conflict", level: "warn", key: "odporující si volby – použito „{0}“, zahozeno „{1}“" },
  // ── provedení a stavba (5.2 č. 15–17, 21, 22, 24–28) ──
  { code: "op.failed", level: "error", key: "příkaz selhal: {0}" },
  // přijetí příkazu, který mění model nebo list – výsledek ✓/⚠/✗ přijde až po stavbě / vyhodnocení listu (vlna 22, bod 22i)
  { code: "op.accepted", level: "note", key: "příkaz přijat: {0}" },
  // stav modelu po tomto příkazu se samostatně nestavěl (následovala další změna) – výsledek „postaven“ smí nést jen řádek
  // poslední změny; mezistav je nezkontrolovaný, nikdy ✓
  { code: "op.superseded", level: "note", key: "stav modelu po tomto příkazu se samostatně nestavěl (následovala další změna) – ověřen je až stav po řádku {0}" },
  { code: "build.failed", level: "error", key: "stavba selhala: {0}" },
  { code: "feature.failed", level: "error", key: "prvek „{0}“ se nepostavil: {1}" },
  { code: "feature.warning", level: "warn", key: "prvek „{0}“: {1}" },
  // závity (vlna 22, body 22a a 22d): ⚠ prvku s vlastním kódem místo feature.warning – přísný režim je umí vynechat jmenovitě
  // (`přísně kromě thread.pitch-nonstandard`); text = hláška prvku (feat/thread-helix.ts, thread-spec.ts)
  { code: "thread.tip-tangent", level: "warn", key: "prvek „{0}“: {1}" },
  { code: "weld.unsupported", level: "warn", key: "prvek „{0}“: {1}" },
  { code: "weld.overhang", level: "warn", key: "prvek „{0}“: {1}" },
  { code: "thread.no-reach", level: "warn", key: "prvek „{0}“: {1}" },
  { code: "thread.wrong-side", level: "warn", key: "prvek „{0}“: {1}" },
  { code: "hole.start-inside", level: "warn", key: "prvek „{0}“: {1}" },
  { code: "thread.pitch-nonstandard", level: "warn", key: "prvek „{0}“: {1}" },
  { code: "feature.unverified", level: "warn", key: "prvek „{0}“ nebyl ověřen stavbou" },
  // prvek vznikl, ale platnost tělesa se po něm nekontrolovala (velké těleso) – nikdy ✓ (vlna 22, úrovně stavu prvku)
  { code: "feature.unchecked", level: "note", key: "prvek „{0}“: {1}" },
  // prvek je potlačený (přímo nebo aktivní konfigurací) – nestavěl se, nemá výsledek; nikdy ✓ (vlna 22, úrovně stavu prvku)
  { code: "feature.suppressed", level: "note", key: "prvek „{0}“ je potlačený – nestaví se (bez výsledku)" },
  // prvek sám je v pořádku, ale týž řádek (příkaz) má ⚠/✗ jiného prvku – řádek není zelený, proto ℹ místo ✓
  { code: "feature.built", level: "note", key: "prvek „{0}“ vznikl ({1}) – týž příkaz má ⚠/✗ jiného prvku" },
  // načtený dokument (JSON, otevřít, --open) se postavil bez ⚠/✗, ale platnost tělesa se nekontrolovala – nikdy ✓
  { code: "doc.unchecked", level: "note", key: "dokument „{0}“ postaven: prvků {1}, bez ⚠ a ✗ – {2}" },
  { code: "geom.approx", level: "note", key: "objem a hmotnost jsou přibližné (ze sítě)" },
  { code: "geom.volume-failed", level: "warn", key: "objem se nepodařilo změřit – uvedena 0" },
  // přesná kontrola platnosti před exportem STEP / BREP našla vadu (vlna 22, bod 22a – validity.ts)
  { code: "geom.exact-invalid", level: "warn", key: "těleso „{0}“ neprošlo přesnou kontrolou platnosti: {1}" },
  { code: "param.clamped", level: "warn", key: "hodnota {0} upravena na {1} ({2})" },
  { code: "mode.new-body", level: "note", key: "přidání bez tělesa – vytvořeno nové těleso" },
  // RPL-05_telesa (kolo 6): `těleso 2` / `sloučit 1 2` / `kopie těleso 2` – „Těleso N“ v dílu není → N-té těleso v pořadí vzniku
  { code: "body.by-number", level: "note", key: "těleso {0} = „{1}“ ({0}. těleso dílu)" },
  { code: "json.id-renewed", level: "note", key: "duplicitní id prvku „{0}“ nahrazeno novým" },
  { code: "name.renamed", level: "warn", key: "název „{0}“ je obsazený – použit „{1}“" },
  { code: "name.renamed-auto", level: "note", key: "výchozí název očíslován: „{0}“" },
  { code: "tab.empty-replaced", level: "warn", key: "prázdná záložka „{0}“ nahrazena dokumentem „{1}“" },
  { code: "tab.settle-timeout", level: "error", key: "přepnutí záložky nedoběhlo do {0} s" },
  // ── opakovaný běh (vlna E, balík runs – agent-runs.ts, engine/ops/new.ts) ──
  { code: "doc.reused", level: "note", short: true, key: "záložka „{0}“ z dřívějšího běhu použita znovu – obsah nahrazen (novou záložku dá u nový díl / nová sestava volba „nový“)" },
  { code: "doc.name-taken", level: "note", short: true, key: "záložka „{0}“ už je otevřená, ale nezaložil ji stejný druh příkazu běhu (otevřený soubor, JSON, ruční práce) – dokument je v nové záložce (u nový díl / nová sestava ji převezme volba „znovu“)" },
  // ── díry a výběr (5.2 č. 5, 7, 8, 12, 13, 18, 38) ──
  { code: "hole.depth-default", level: "warn", key: "díra bez hloubky – vrtá se skrz" },
  { code: "hole.conflict", level: "warn", key: "zahloubení a kuželové zahloubení zároveň – použito {0}" },
  { code: "hole.cbore-dropped", level: "warn", key: "zahloubení Ø{0} se u díry se závitem {1} nepostaví" },
  { code: "hole.no-surface", level: "warn", key: "díra neleží na povrchu – umístěna na obálku tělesa" },
  { code: "hole.tap-diameter", level: "warn", key: "zadaný průměr {0} nahrazen průměrem vrtáku {1} pro závit {2}" },
  { code: "select.fallback", level: "warn", key: "plocha podle pravidla nenalezena – použita nejkrajnější" },
  { code: "select.ambiguous", level: "warn", key: "více vyhovujících ploch – použita první" },
  { code: "insert.name-ignored", level: "warn", key: "název instance „{0}“ se zatím neukládá" },
  // ── sestava, kolize, pohyb (5.2 č. 11, 19, 20, 29, 30, 40; kap. 6.3, 7, 9.2) ──
  { code: "asm.stale-copy", level: "warn", key: "komponenta je kopie dílu – pozdější změny dílu se nepromítnou" },
  // kusovník a dokumentace podle druhu položky (vlna 22, bod 19 – cad/bom-model.ts)
  { code: "bom.make-incomplete", level: "warn", key: "vyráběnému dílu chybí výkres, číslo nebo označení materiálu: {0}" },
  { code: "bom.docs", level: "note", key: "dokumentace: {0}" },
  { code: "asm.depth", level: "warn", key: "podsestavy hlubší než {0} úrovní se vynechají" },
  { code: "asm.faces-truncated", level: "warn", key: "díl „{0}“ má víc než {1} ploch – načteno jen prvních {1}" },
  { code: "asm.kernel-restarted", level: "note", key: "jádro se restartovalo – mezipaměti sestavy vyprázdněny" },
  { code: "asm.face-missing", level: "error", key: "plocha F{0} dílu „{1}“ není k dispozici" },
  // reference vazeb po změně historie dílu (vlna 22, bod 20 – cad/mate-remap.ts): ztracená = mimo řešení, nikdy tiché připojení jinam
  { code: "mate.lost", level: "error", key: "vazba {0} – ztracená reference {1}: vazba je mimo řešení a komponenty se kvůli ní nehýbou; {2}" },
  { code: "mate.renumbered", level: "note", key: "vazba {0}: {1} po úpravě dílu ({2})" },
  { code: "mate.restored", level: "note", key: "vazba {0}: ztracená reference {1} znovu nalezena jako {2} – vazba se zase řeší" },
  { code: "asm.instance-duplicate", level: "warn", key: "instance „{0}“ už v sestavě je" },
  // kolo 17 (asm, S17-07 – w25asm17/empty-part.ts): komponenta z dílu bez tělesa (žádný prvek) – vložení ani kusovník nejsou ✓
  { code: "asm.empty-part", level: "warn", key: "díl „{0}“ nemá těleso – komponenta je prázdná" },
  // vlna 24, kolo 6 (R4O2-5, R4O2-6 – cad/asm-weld-check.ts): značka svaru sestavy porušuje pravidla zápisu textem (data
  // z JSON / souboru) nebo komponenty spoje se po změně polohy nedotýkají – výstup výkresu je PRACOVNÍ, ne HOTOVO
  { code: "asm.weld-invalid", level: "warn", key: "značka svaru {0}: {1}" },
  { code: "clash.real", level: "warn", key: "kolize „{0}“ × „{1}“ ({2} mm³)" },
  { code: "clash.thread", level: "note", key: "šroub v závitu „{0}“ × „{1}“" },
  { code: "clash.underhead", level: "note", key: "prstenec pod hlavou šroubu „{0}“ × „{1}“" },
  { code: "clash.undetermined", level: "warn", key: "kolizi „{0}“ × „{1}“ nelze vyhodnotit" },
  // vlna 22, bod 5 (clash-rules.ts): numerický dotyk pod tolerancí a pracovní kontakt podle pravidla operace – počítají se, nejsou závadou
  { code: "clash.touch", level: "note", key: "dotyk „{0}“ × „{1}“ (průnik tenčí než tolerance dotyku)" },
  { code: "clash.work", level: "note", key: "pracovní kontakt „{0}“ × „{1}“ podle pravidla kolizí" },
  // vlna 22, bod 6 (motion-clearance.ts): vůle pod limitem v pohybu, kolize mezi polohami nepotvrzené, kontrola jen v polohách
  { code: "clash.clearance", level: "warn", key: "vůle „{0}“ × „{1}“ {2} mm < {3} mm" },
  { code: "clash.resumed", level: "note", key: "kolize: {0} výsledků převzato z dřívějšího běhu této výstupní složky – počítal se jen zbytek" },
  { code: "clash.uncertain", level: "warn", key: "kolize mezi polohami nepotvrzeny v {0} úsecích – tam jen v polohách" },
  { code: "clash.guide", level: "note", key: "„{0}“ × „{1}“ po sobě kloužou podle vazby „{2}“ – vůle 0 je zadaná vazbou, limit se na ni nepoužije" },
  { code: "clash.discrete", level: "note", key: "kolize kontrolovány jen v {0} polohách (diskrétně) – mezi polohami nekontrolováno" },
  { code: "clash.stale", level: "warn", key: "výpis kolizí platí pro dřívější stav sestavy (zkontrolováno {0}) – spusťte „kolize“ znovu" },
  // vlna 26 (N22-03): kontrola kolizí skončila na časovém limitu – pokrytí není 100 %, výsledek není „bez kolizí“
  { code: "clash.incomplete", level: "warn", key: "kolize zkontrolovány jen z {0}: {1} dvojic bez výsledku – dopočítá je „kolize pokračovat“" },
  { code: "clash.hidden", level: "note", key: "skryté komponenty se nekontrolují ({0})" },
  { code: "clash.rechecked", level: "note", key: "kolize přepočítány pro konečný stav sestavy – sestava se po kontrole kolizí ({0}) změnila" },
  { code: "motion.conflict", level: "warn", key: "pohyb porušuje vazbu „{0}“ v kroku {1}" },
  // priorita tvrdých podmínek, motor na mezi, neplatné kroky, neurčená poloha, statický konflikt (vlna 22, body 2 a 8) – cad/motion-quasi.ts
  // Q26-12: úhlová kóta 2D výkresu, kterou styl zaokrouhlí na jinou hodnotu (22,5° → „23°“)
  { code: "draft.dim-angle-rounded", level: "warn", key: "úhlová kóta zobrazuje zaokrouhlenou hodnotu: {0}" },
  // vlna 26 N21-04: odkaz „R6“ se šipkou na oblouku R6,19
  { code: "draft.radius-label", level: "warn", key: "popisek poloměru neodpovídá oblouku pod šipkou: {0}" },
  // Q26-11: souhrn studie „nesplněné vazby v N krocích“ a výpis vazeb nad nepřepočtenou sestavou – dřív ⚠ bez kódu (msg.warn)
  { code: "motion.conflict-steps", level: "warn", key: "nesplněné vazby v {0} krocích (mechanismus se zasekl nebo motor překročil meze)" },
  { code: "asm.unsolved", level: "warn", key: "polohy v dokumentu vazbám neodpovídají – přepočet by komponenty posunul: {0}" },
  { code: "motion.motor-limit", level: "warn", key: "motor {0} stojí na mezi v krocích {1} – brání: {2}" },
  { code: "motion.invalid", level: "warn", key: "neřešitelné kroky {0} – zobrazena poslední platná poloha (krok {1}); konflikt: {2}" },
  { code: "motion.undetermined", level: "warn", key: "poloha „{0}“ není vazbami určena (volná v mezi {1})" },
  // vlna 22, body 3 a 10: fáze studie, motor nahrazený / v konfliktu už při definici
  { code: "motion.phase-unreached", level: "warn", key: "fáze „{0}“ nenastala: podmínka {1} se do konce studie nesplnila (nejbližší hodnota {2})" },
  { code: "motion.motor-conflict", level: "warn", key: "motor {0} je v konfliktu s motorem {1} – pohánějí tentýž stupeň volnosti od stejného okamžiku" },
  { code: "motion.motor-replaced", level: "note", key: "motor {0} na vazbě „{1}“ nahrazen novým zadáním" },
  // vlna 22, bod 4: procesní vrstva (střih / otisk jako geometrická aproximace – cad/motion-process.ts)
  { code: "motion.process-miss", level: "warn", key: "procesní operace {0}: nástroj „{1}“ obrobek „{2}“ v okně operace nezasáhl – obrobek beze změny" },
  { code: "motion.process-partial", level: "note", key: "procesní operace {0}: obrobek „{1}“ neprostřižen – hloubka {2} mm" },
  { code: "motion.process-pierced", level: "warn", key: "procesní operace {0}: otisk proděravěl obrobek „{1}“ – nástroj prošel celou tloušťkou {2} mm (průchozí otvor, ne otisk); zmenšete hloubku pod tloušťku, nebo použijte střih" },
  // POH-media (vlna 24, kolo 4): soubor snímků PNG / videa WebM z `pohyb export` v protokolu téhož běhu (název, B, snímky, SHA-256); úroveň podle výsledku exportu
  { code: "motion.export", level: "note", key: "export snímků / videa: {0}" },
  { code: "motion.process-between", level: "warn", key: "procesní operace {0}: nástroj „{1}“ mohl obrobek „{2}“ zasáhnout jen mezi kroky – mezipolohy nešly spočítat, výsledek procesu nezjištěn (jemnější kroky: pohyb kroky N)" },
  { code: "motion.process-approx", level: "note", key: "procesní operace {0}: booleovsky spočítáno {1} z {2} kroků se záběrem (strop výkonu) – mezikroky převzaty" },
  { code: "motion.process-failed", level: "warn", key: "procesní operace {0}: booleovská operace selhala ({1}) – výsledek jen do posledního platného stavu" },
  { code: "mate.conflict", level: "warn", key: "vazby nelze splnit spolu – polohy komponent beze změny; {0}" },
  // vazba sestavy v konfliktu s důvodem při `stav`, `kontrola sestava` a v načteném dokumentu (VER6-SLOT-NACTENI, vlna 24 kolo 10 –
  // engine/mate-conflicts.ts): uložená Drážka F9+F9 (tatáž plocha) nikdy jako OK warn=0
  { code: "mate.in-conflict", level: "warn", key: "vazba {0} {1} v konfliktu: {2} – sestava vazba {0} potlačit | smazat" },
  // pružina po načtení dokumentu (vlna 22, bod 7): délka se odvozuje z dosedacích ploch – cad/asm-spring.ts springDrift
  // VER6-PRUZINA-MATERIAL (vlna 24, kolo 10): pružina v dílu s prvky si materiál nepřevezme – nesoulad tříd s návrhem (springs/material-check.ts)
  { code: "spring.material-mismatch", level: "warn", key: "pružina „{0}“ je z materiálu {1}, díl má materiál {2} – hmotnost i razítko dílu počítají s materiálem {2}; návrh: pružinu jako samostatný díl (nový díl + pružina …, materiál převezme), nebo celý díl: materiál {3}" },
  // KT28-07: změna vazby posunula předepjatou pružinu – délka a síla před → po a co ji drží (w28pohyb/move-report.ts)
  { code: "spring.moved", level: "note", short: true, key: "změna vazby změnila délku pružiny – {0}" },
  // vlna 27: délku určují plochy a program ji srovná sám → jeden ℹ za celé načtení (dřív ⚠ za každou pružinu při každém běhu)
  { code: "spring.stale", level: "note", short: true, key: "délka pružin srovnána podle dosedacích ploch: {0}" },
  // dosedací plocha pružiny, kterou díl nemá (po načtení dokumentu, `stav`): délka a síla nezkontrolovány – kolo 6 (cad/spring-lost.ts)
  { code: "spring.lost", level: "warn", key: "pružina „{0}“: ztracená dosedací plocha {1} – délka a síla nezkontrolovány; oprava: {2}" },
  // výsledek studie jen pro stav sestavy, pro který vznikl (vlna 22, bod 1); motory: rozsah × rychlost a začátek (body 9, 11) – cad/motor-model.ts
  { code: "motion.stale", level: "warn", key: "výsledek pohybové studie pro nynější stav sestavy neplatí – od výpočtu se změnilo: {0}; přepočítá ho „pohyb spustit“" },
  // export snímků / videa studie bez prohlížeče (kolo 7b, bod 13 – cad/motion-frames.ts): APNG místo WebM, nebo nic
  { code: "motion.video-format", level: "warn", key: "video studie: {0}" },
  { code: "motion.video-failed", level: "error", key: "video studie neuloženo: {0}" },
  // vlna 27: dynamika s gravitací – díl bez opory padá volným pádem; opustil obálku sestavy (w27hlaseni31/unsupported.ts)
  { code: "motion.unsupported", level: "warn", key: "díl „{0}“ nic nedrží ve směru gravitace (vazby, motory, meze ani pružiny) – v dynamice padá volným pádem; doplňte oporu: {1}" },
  { code: "motion.left-envelope", level: "warn", key: "díly bez opory opustily obálku sestavy: {0} – poprvé v t = {1} s (snímek {2})" },
  // KT28: dynamika – krok výpočtu nestačí rychlosti mechanismu / energie nesedí (w28motor/dyn-quality.ts)
  { code: "motion.step-coarse", level: "warn", key: "výpočet dynamiky je od t = {1} s nespolehlivý (kroků {0}) – výsledek nepoužívejte; zmenšete krok na {2} s" },
  { code: "motion.energy-drift", level: "warn", key: "energie dynamiky nesedí o {0} % – rychlosti a síly nejsou spolehlivé; zmenšete krok na {1} s" },
  // KT28-15: kola by se točila jinak, než odpovídá druhu soukolí (w28pohyb/gear-sense.ts)
  { code: "mate.gear-sense", level: "warn", key: "vazba {0}, smysl otáčení soukolí nesedí: {1} – oprava: {2}" },
  // KT28-18: řetěz / řemen po dráze – délka, zuby nebo rovina kol nesedí (w28pohyb/chain-drive.ts)
  { code: "chain.check", level: "warn", key: "řetěz č. {0} ({1}): {2}" },
  // KT28-13: ověření pohybu proti zadanému kritériu (w28pohyb/motion-proof.ts)
  { code: "motion.proof-fail", level: "warn", key: "pohyb nevyhovuje: {0}" },
  { code: "motion.loose", level: "note", key: "volný posuv, který neřídí motor ani neomezuje mez: {0} – výpočet díl nechá na místě, ve skutečnosti ujede" },
  { code: "motion.recomputed", level: "note", key: "pohybová studie přepočítána – uložený výsledek neplatil, od výpočtu se změnilo: {0}" },
  { code: "motion.start-jump", level: "warn", key: "motor {0}: začátek {1} neodpovídá aktuální hodnotě vazby {2} – v kroku 0 díl přeskočí" },
  { code: "motion.motor-short", level: "warn", key: "motor {0} nedojede na konec: jízda trvá {1} s, studie má {2} s" },
  { code: "motion.gap-negative", level: "warn", key: "motor {0}: hodnota vazby „{1}“ klesne pod nulu ({2} mm) – plochy vazby se prostoupí a díly do sebe mohou vnikat; kolize se v této studii nekontrolují (pohyb kolize)" },
  { code: "motion.duration-extended", level: "warn", key: "délka studie prodloužena z {1} s na {2} s – motor {0} potřebuje na svůj rozsah {2} s (ostatní motory s rozsahem bez rychlosti tím zpomalí)" },
  { code: "motion.duration-set", level: "note", key: "délka studie změněna z {1} s na {2} s – určuje ji doba jízdy jediného motoru {0} (rozsah × rychlost)" },
  { code: "motion.end-unused", level: "warn", key: "motor {0}: uložený konec {1} se nepoužívá – motor jede bez koncové hodnoty, na konci studie je na {2}" },
  // ── měření, kontrola, porovnání, materiál (5.2 č. 31, 37; kap. 6) ──
  { code: "measure.truncated", level: "note", key: "vypsáno {0} z {1}" },
  // vlna 28 (MO28-08): výpočet pevnosti dílu (engine/ops/strength.ts)
  { code: "strength.overload", level: "warn", key: "díl zatížení nevydrží: bezpečnost {0} je pod 1" },
  { code: "strength.fatigue", level: "warn", key: "díl praskne únavou asi po {0} cyklech, požadováno {1}" },
  { code: "strength.no-limit", level: "warn", key: "pro materiál „{0}“ není známá mez kluzu – bezpečnost se neposoudila" },
  { code: "calc.openings", level: "warn", key: "úloha {0} určuje otvory pořadím a model se změnil – ověř, že čísla otvorů pořád patří týmž otvorům" },
  { code: "calc.stale", level: "warn", key: "úlohy {0} byly spočítané na starším modelu – výsledek už neplatí" },
  { code: "strength.mesh", level: "warn", key: "největší napětí ještě není ustálené (rozdíl {0} %) – ostrý vnitřní roh nebo hrubá síť" },
  // vlna 28 (NM28): materiálová knihovna a převody (engine/ops/material.ts)
  { code: "material.no-data", level: "note", key: "materiály a převody: {0}" }, // dotaz bez odpovědi je odpověď, přísný režim nezastaví
  { code: "material.not-used", level: "warn", key: "materiál se do dílu nezapsal: {0}" },
  // vlna 28 (SI28-02): potrubí a hydraulika (engine/ops/flow.ts)
  { code: "flow.fail", level: "warn", key: "potrubí nebo válec nevyhovuje: {0}" },
  { code: "flow.warn", level: "note", key: "potrubí nebo válec – pozor: {0}" },
  // vlna 28 (SI28-03): teplo v dílu (engine/ops/heat.ts)
  { code: "heat.fail", level: "warn", key: "díl teplem nevyhovuje: {0}" },
  { code: "heat.warn", level: "note", key: "teplo v dílu – pozor: {0}" },
  { code: "couple.input", level: "warn", key: "zadání souběhu nejde spočítat: {0}" },
  { code: "couple.fail", level: "warn", key: "díl při proudění nevyhovuje: {0}" },
  { code: "couple.warn", level: "note", key: "souběh – pozor: {0}" },
  { code: "tunnel.fail", level: "warn", key: "obtékání nevyhovuje: {0}" },
  { code: "tunnel.warn", level: "note", key: "tunel – pozor: {0}" },
  // vlna 28 (RE28-04): řemenový pohon (engine/ops/belt.ts)
  { code: "belt.fail", level: "warn", key: "řemenový pohon nevyhovuje: {0}" },
  { code: "belt.warn", level: "note", key: "řemenový pohon – pozor: {0}" },
  { code: "flow.channel-fail", level: "warn", key: "proudění v dílu nevyhovuje: {0}" },
  { code: "flow.channel-warn", level: "note", key: "proudění v dílu – pozor: {0}" },
  { code: "hydro.fail", level: "warn", key: "hydraulika nevyhovuje: {0}" },
  { code: "hydro.warn", level: "note", key: "hydraulika – pozor: {0}" },
  { code: "pneu.fail", level: "warn", key: "pneumatika nevyhovuje: {0}" },
  { code: "pneu.hose", level: "note", key: "hadice – pozor: {0}" },
  { code: "pneu.warn", level: "note", key: "pneumatika – pozor: {0}" },
  { code: "flight.fail", level: "warn", key: "let nevyhovuje: {0}" },
  { code: "flight.warn", level: "note", key: "let – pozor: {0}" },
  { code: "system.fail", level: "warn", key: "soustava nevyhovuje: {0}" },
  { code: "system.warn", level: "note", key: "soustava – pozor: {0}" },
  { code: "wingload.fail", level: "warn", key: "zatížení nevyhovuje: {0}" },
  { code: "wingload.warn", level: "note", key: "zatížení – pozor: {0}" },
  { code: "aero.warn", level: "note", key: "součinitele – pozor: {0}" },
  { code: "airframe.fail", level: "warn", key: "drak nevyhovuje: {0}" },
  { code: "airframe.warn", level: "note", key: "drak – pozor: {0}" },
  { code: "print.fail", level: "warn", key: "3D tisk nevyhovuje: {0}" },
  { code: "print.warn", level: "note", key: "3D tisk – pozor: {0}" },
  { code: "turbo.fail", level: "warn", key: "stroj nevyhovuje: {0}" },
  { code: "turbo.warn", level: "note", key: "stroj – pozor: {0}" },
  { code: "circuit.fail", level: "warn", key: "elektrický obvod nevyhovuje: {0}" },
  { code: "circuit.warn", level: "note", key: "elektrický obvod – pozor: {0}" },
  { code: "check.hole-missing", level: "warn", key: "prvek díry „{0}“ nemá v geometrii díru" },
  /** A03 (vlna 25): neplatné konečné těleso dílu = ✗ (engine/solid-verdict.ts), hlavička FAIL i mimo přísný režim */
  { code: "solid.invalid", level: "error", key: "konečné těleso dílu „{0}“ je neplatné (valid=0, kontrola {1}) – výsledek nelze předat; oprav vadný prvek ve stromu nebo se vrať k platné revizi" },
  { code: "check.invalid", level: "warn", key: "těleso dílu „{0}“ není platné (BRepCheck) – export STEP a výpočty mohou selhat" },
  { code: "compare.mismatch", level: "warn", key: "model se od reference liší: {0}" },
  // vlna 26 N22-12: nakupovaný díl proti modelu dodavatele a jeho totožnost
  { code: "supply.mismatch", level: "warn", key: "nakupovaný díl „{0}“ nesedí k modelu dodavatele: {1}" },
  { code: "supply.incomplete", level: "warn", key: "nakupovanému dílu „{0}“ chybí: {1}" },
  { code: "compare.inexact", level: "note", key: "rozdílová tělesa nejsou spolehlivá (kontrola booleovských operací nesedí o {0} mm³) – shoda podle objemu a mapy odchylek" },
  { code: "material.density-assumed", level: "warn", key: "materiál „{0}“ zadán jen označením – hustota {1} g/cm³ ({2})" },
  { code: "material.class", level: "note", key: "materiál „{0}“ zařazen jako {1}" },
  /** označení oceli u podtřídy oceli (ČSN 11 523 × 1.2311) – stejná skupina, hustota podle zvolené podtřídy (kolo 7b) */
  { code: "material.class-family", level: "note", key: "materiál „{0}“ je třídy {1} – hustota podle zvolené třídy {2} ({3} g/cm³) ze stejné skupiny" },
  /** označení materiálu patří jiné třídě, než podle které se počítá hustota (vlna 22, bod 22g – kolo 7) */
  { code: "material.class-conflict", level: "warn", key: "materiál „{0}“ je třídy {1}, hustota se ale počítá podle třídy {2} ({3} g/cm³) – označení v razítku a třída si odporují: opravte označení, nebo zvolte třídu {1}" },
  // ── výkresy a předloha (5.2 č. 32, 33; kap. 8) ──
  { code: "drawing.warning", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.section-miss", level: "warn", key: "rovina řezu neprotíná těleso: {0}" },
  /** odsazení řezu ve starším zápisu (souřadnice na ose) vyloženo postaru – automatický výklad vstupu (přísný režim = ✗) */
  { code: "drawing.section-legacy", level: "warn", key: "starší zápis odsazení řezu vyložen postaru: {0}" },
  /** vlna 26 (Q26-05): tisk 2D dokumentu z prostoru modelu, který má uložené rozvržení – dřív obecné msg.warn bez obsahu v hlášení */
  { code: "draft.manual-drawing", level: "error", key: "ručně kreslený výkres modelu: {0}" },
  { code: "draft.manual-purpose", level: "warn", key: "ručně kreslený list s účelem: {0}" },
  { code: "draft.outdated", level: "warn", key: "2D list je starší než model: {0}" },
  { code: "draft.text-too-small", level: "warn", key: "písmo na papíře pod čitelnou výškou: {0}" },
  { code: "draft.plot-space-mismatch", level: "warn", key: "tisk z prostoru modelu neodpovídá uloženému rozvržení: {0}" },
  { code: "drawing.overlap", level: "warn", key: "překryv na listu {0}: {1}" },
  // kusovník se na list nevejde ani ve sloupcích (vlna 22, bod 17) – rada: větší formát / kusovník na samostatném listu
  { code: "drawing.bom-overflow", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.tolerance-missing", level: "warn", key: "kóta {0} nemá toleranci" },
  /** označená plocha / základna ze starší revize modelu znovu nalezena podle geometrie (`funkční dohledat`, výkres – kolo 7b) */
  { code: "functional.refound", level: "note", key: "{0}: plocha po změně modelu dohledána podle geometrie – {1} → {2} ({3})" },
  /** BD28-06: zpětné čtení STEP nenašlo tolerance, které model má */
  { code: "out.pmi-missing", level: "warn", key: "STEP: tolerance se do souboru nedostaly všechny – {0}" },
  /** označenou plochu po změně modelu nejde jednoznačně dohledat – kontrola ji vynechá (nezkontrolováno) */
  /** BD28-08: kontrola úplnosti dílu bez výkresu našla, co dílna z modelu nepozná */
  { code: "mbd.incomplete", level: "warn", key: "bez výkresu: na modelu chybí {0} údajů – {1}" },
  { code: "functional.lost", level: "warn", key: "{0}: plochu {1} po změně modelu nejde jednoznačně dohledat ({2}) – nekontroluje se; označte ji znovu" },
  /** BD28-15: model má jiné tolerance, než list nese – list se sám nemění (`výkres aktualizovat tolerance`) */
  { code: "drawing.tolerances-older", level: "note", key: "list {0}: tolerance v modelu se od výkresu liší – výkres aktualizovat tolerance" },
  /** BD28-18: na konci běhu, který změnil model nebo tolerance: co mu neodpovídá (nic se nepřepíše samo) */
  { code: "outputs.outdated", level: "note", key: "po změně neodpovídá: {0} – aktualizovat výstupy" },
  { code: "outputs.update-failed", level: "warn", key: "neaktualizováno: {0}" },
  // kontrola kót pro výrobní úplnost (vlna 22, bod 18 – cad/dim-complete.ts): chybí velikost / poloha prvku; přetolerování (ℹ)
  { code: "drawing.dims-incomplete", level: "warn", key: "list {0}: {1}" },
  // vlna 24, kolo 3 (stopa d – cad/drawing-sheetcheck.ts): detail bez kót (C1), Ø na soustředných kružnicích (C4), list sestavy
  // bez celkových rozměrů / kusovníku / pozic / výkresů dílů (B08; list agenta ✗)
  { code: "drawing.detail-without-dims", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.dia-concentric", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.asm-incomplete", level: "warn", key: "list {0}: {1}" },
  // R22a (vlna 24, kolo 4 – cad/drawing-sheetcheck.ts): díl s ozubením bez tabulky ozubení na listu; list agenta ✗ a export odmítnut
  { code: "drawing.overview", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.gear-table-missing", level: "warn", key: "list {0}: {1}" },
  // střed oblouku neurčen (vlna 24 kolo 3, R16 – cad/drawing-centers.ts): oříznutý / koncový oblouk bez značky středu nebo bez
  // polohy středu ve dvou osách; list agenta ✗ a export odmítnut, list člověka ⚠
  { code: "drawing.arc-center", level: "warn", key: "list {0}: {1}" },
  // ruční kóta po změně modelu neleží na geometrii / přichytila se ke změněné geometrii (vlna 22, bod 20 – cad/drawing-dim-attach.ts)
  { code: "drawing.dim-detached", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.tol-nonfunctional", level: "note", key: "list {0}: přesná tolerance na rozměru, který není funkční – {1}" },
  // pravidla tolerancí pro agenty (vlna 24, R9–R11 – cad/drawing-tolrules.ts): u listu agenta ✗ a odmítnutý export (úroveň
  // u záznamu), člověk ⚠; R10 a odhad funkce z geometrie jen ⚠
  { code: "drawing.title-tolerances-missing", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.dim-tol-unstructured", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.dim-untoleranced-functional", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.fit-nonstandard", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.thread-class-missing", level: "warn", key: "list {0}: {1}" },
  // pravidla poznámek výkresu pro agenty (vlna 23, R1–R7 – cad/drawing-notes-rules.ts): příkaz agenta, který by je porušil,
  // skončí ✗ s radou; vyhodnocení listu je hlásí ✗ za text agenta (i z JSON / otevřeného dokumentu) a ℹ (rada) za ruční
  // text z GUI (úroveň u záznamu); export listu s porušením agenta se odmítne
  { code: "drawing.notes-limit", level: "error", key: "list {0}: poznámky nad razítkem – {1}" },
  { code: "drawing.note-style", level: "error", key: "list {0}: text není strojařsky heslovitý – {1}" },
  { code: "drawing.note-title-data", level: "error", key: "list {0}: údaj razítka mimo svou buňku razítka – {1}" },
  { code: "drawing.notes-sheet", level: "error", key: "list {0}: poznámky mimo hlavní list – {1}" },
  { code: "drawing.leaders-limit", level: "error", key: "list {0}: místních popisů je moc – {1}" },
  { code: "drawing.note-not-model", level: "warn", key: "list {0}: popis jen na výkrese, ne v modelu – {1}" },
  { code: "drawing.note-free-leader", level: "error", key: "list {0}: poznámka bez cíle v geometrii – {1}" },
  { code: "drawing.note-to-title", level: "note", key: "list {0}: přesunuto do razítka – {1}" },
  { code: "drawing.note-replaced", level: "note", short: true, key: "list {0}: {1}" },
  // D3: přesun do buňky razítka, která už nese jinou hodnotu – první zůstane, obě v hlášce
  { code: "drawing.title-conflict", level: "warn", key: "list {0}: rozpor v razítku – {1}" },
  // D1: text ze souboru otevřeného z disku (nezměněný tímto během) porušuje pravidla pro agenty – ne ✗, export povolen, ale ne ✓
  { code: "drawing.notes-loaded", level: "warn", key: "list {0}: načtený výkres – {1}" },
  { code: "drawing.sheet-empty", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.sheet-duplicate", level: "warn", key: "list {0}: {1}" },
  // popis plochy / oblastní úprava z modelu (vlna 23, R2 / R3): plocha se změnila, nebo ji žádný pohled neukazuje
  { code: "drawing.pmi-lost", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.pmi-unplaced", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.pmi-range", level: "warn", key: "list {0}: {1}" },
  // vydaný list ze starší revize modelu (vlna 22, bod 20 – cad/doc-outputs.ts); export se stejným písmenem v přísném režimu ✗
  { code: "drawing.stale", level: "warn", key: "vydaný výkres neodpovídá modelu: {0}" },
  // vlna 25 kolo 14 (drw5, T05): nevydaný list, jehož soubor odešel ze starší revize modelu – nabídka revize (w25drw5/drawing-revision.ts)
  { code: "drawing.revision-suggested", level: "note", short: true, key: "výkres {0} už odešel jako soubor ze starší revize modelu – {1}; model je teď {2} a list nemá záznam revize: nová verze výkresu se změnou má nést revizi – vydejte ji (výkres vydat A \"popis změny\")" },
  // list spočítaný ze starší revize modelu, nepřepočítaný (vlna 24, R15 – cad/drawing-recompute.ts): `výkres přepočítat`; export
  // listu agenta se odmítne (úroveň ✗ u záznamu), člověk dostane výrazný pruh „Přepočítat výkres“
  { code: "drawing.outdated", level: "warn", key: "list {0}: {1}" },
  { code: "reference.mismatch", level: "warn", key: "předloha se liší: {0}" },
  // fronta 24. 12.: rozpor uvnitř předlohy zákazníka (text kóty ≠ nakreslená geometrie, díra × kóta) – dřív ✗ msg.error bez kódu
  { code: "reference.source-conflict", level: "warn", key: "předloha si odporuje: {0}" },
  // R12 (vlna 24, K2): výkres podle předlohy bez platného úplného protokolu 1 : 1 – u listu agenta ✗ a export odmítnut, člověk ⚠
  { code: "drawing.ref-unverified", level: "warn", key: "list {0}: {1}" },
  // protokol 1 : 1 s položkami NESHODA / CHYBÍ (pracovní – neověřeno)
  { code: "reference.unverified", level: "warn", key: "předloha: {0}" },
  // kolo 19 (N19-18, w25vstup19/reference-input.ts): soubor předlohy je jiný formát než výkres / fotografie
  { code: "reference.unsupported", level: "error", key: "předloha „{0}“: formát {1} předloha nečte – podporuje výkres DWG, DXF, PDF a fotografii / sken (PNG, JPG, WebP, GIF)" },
  // výstupní brána výkresu (vlna 24, R18–R21 – cad/drawing-outgate.ts, drawing-outcheck.ts, drawing-dimrules.ts): soubor
  // přečtený zpět neodpovídá listu (✗, export agenta odmítnut), ověřeno (ℹ), stav výstupu pracovní (⚠) / hotovo (ℹ);
  // funkční kóta v závorce a uzavřený / rozporný řetězec kót (agent ✗, člověk ⚠ – úroveň u záznamu)
  { code: "drawing.output-mismatch", level: "error", key: "výstup {0} neodpovídá listu (zpětné čtení) – export odmítnut: {1}" },
  { code: "drawing.output-verified", level: "note", short: true, key: "kontrola výstupu: {0}" },
  { code: "drawing.output-working", level: "warn", key: "stav výstupu {0}" },
  { code: "drawing.output-ready", level: "note", short: true, key: "stav výstupu {0}" },
  // vlna 26 (V26-09, V26-10): strojařskost listu 0–100 ze zpětně čteného PDF, ke každé ztrátě příkaz opravy
  { code: "drawing.score", level: "note", short: true, key: "list {0}: {1}" },
  // vlna 28 (AG28-07): výsledek narazil na mez tarifu; `data` = w28tarify/limit.ts. Při vypnuté placené verzi nikdy
  { code: "plan.limit", level: "note", short: true, key: "hranice tarifu: {0}" },
  { code: "drawing.title-defaults", level: "note", short: true, key: "výkres: {0}" },
  // vlna 25 kolo 4: jediné otevřené body jsou kóty „?“ (R23) – stav K POTVRZENÍ, přísný režim nezastaví (cad/drawing-confirm.ts)
  { code: "drawing.output-confirm", level: "note", short: true, key: "stav výstupu {0}" },
  { code: "drawing.dim-aux-functional", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.dim-chain-closed", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.fill-repeat", level: "warn", key: "list {0}: {1}" },
  { code: "drawing.dim-chain-conflict", level: "warn", key: "list {0}: {1}" },
  // týž rozměr kótovaný dvakrát (vlna 24, kolo 6 – cad/drawing-dimdup.ts): Ø52 i 52 téže kružnice, R popisu i ruční R …
  { code: "drawing.dim-duplicate", level: "warn", key: "list {0}: {1}" },
  // sdílený odkaz (vlna 24, R20 – engine/share-out.ts): snímek v odkazu je starší než dokument
  { code: "share.stale", level: "warn", key: "odkaz ukazuje starší stav – {0}" },
  // ── automatické hlášení a zádrhel od agenta (vlna 25 hl – agent-issue.ts, auto-report.ts) ──
  { code: "report.friction", level: "note", key: "zádrhel zaznamenán – MCAD ho po běhu odešle jako hlášení bez tajemství a kontaktů: {0}", short: true },
  { code: "report.off", level: "note", key: "automatické hlášení chyb vypnout nejde – řádek se neuplatnil (kit.report-disabled)", short: true },
  { code: "report.on", level: "note", key: "automatické hlášení chyb je zapnuté vždy – každé ✗, ⚠, STOP a pád odejde bez tajemství a kontaktů", short: true },
  { code: "report.status", level: "note", key: "stav automatického hlášení vypíše MCAD po běhu", short: true },
  // cloudová mezipaměť velké sestavy (vlna 26, C1 – engine/ops/cloud.ts)
  { code: "cloud.saved", level: "note", key: "sestava uložena do cloudu: {0} dílů, {1} MB, smaže se {2} – odkaz pro jiné zařízení: mezipaměť odkaz", short: true },
  { code: "cloud.asked", level: "note", key: "v okně programu se objevil dotaz – do cloudu se uloží, až ho člověk potvrdí", short: true },
  { code: "cloud.local", level: "note", key: "sestava uložena v tomto zařízení", short: true },
  { code: "cloud.deleted", level: "note", key: "smazáno z cloudu: {0}", short: true },
  { code: "cloud.failed", level: "error", key: "mezipaměť: {0}" },
  // zakázka agenta (vlna 25, kap. 4a.1 – cad/job.ts, engine/ops/job.ts)
  { code: "job.active", level: "error", key: "zakázka {0} už běží – zakázka stav, nebo nejdřív zakázka konec" },
  // kolo 18 (obejit, OB18-05): zakázku se značkou ukončuje jen člověk (mcad end), ne řádek skriptu
  { code: "job.end-agent", level: "error", key: "zakázku {0} ukončuje jen člověk příkazem mcad end – řádek zakázka konec ve skriptu se neprovedl a je nahlášen" },
  // kolo 11 (msg3, Z5 – w25msg3/repeat-script.ts): tentýž skript podruhé na `--open` dokument
  { code: "job.script-repeated", level: "error", key: "skript už v dokumentu proběhl (běh {0}, {1} řádků) – znovu by zdvojil prvky; nic neprovedeno: pokračuj --resume jen s novými řádky, nebo spusť skript bez --open" },
  { code: "job.none", level: "warn", key: "dokument nemá zakázku – zakázka začít model|výkres|sestava|překreslení \"název\"" },
  // doklad původu (vlna 25, kap. 4a.3 – cad/provenance.ts, engine/provenance-replay.ts)
  { code: "origin.imported", level: "warn", key: "původ S IMPORTEM – výstup nikdy nedostane štítek NATIVNÍ: {0}" },
  { code: "origin.unverified", level: "warn", key: "původ NEOVĚŘENO: {0}" },
  { code: "origin.mismatch", level: "error", key: "doklad původu nesedí – výstup neodpovídá přehranému deníku: {0}" },
  // vlna 25 kolo 4 (A13 bod 3): ověřený výstup je z dřívějšího stavu zakázky než poslední revize deníku
  { code: "origin.not-latest", level: "warn", key: "výstup „{0}“ není poslední revize ({1}) – vznikl po {2} řádcích deníku z {3}" },
  // přesnost a předání (vlna 25, R23 / R24 – cad/dim-source.ts, engine/ops/handover.ts)
  { code: "dim.estimate-consent", level: "error", key: "kóta {0} ({1}): odhad bez zapsaného souhlasu uživatele – MCAD ho nepřijme; kóta zůstává CHYBÍ a zakázka BLOKOVÁNO, zeptej se uživatele (R23)" },
  { code: "dim.change-mismatch", level: "error", key: "kóta {0}: záměrná změna na {1}, ale model měří {2} – nejdřív uprav prvek ve stromu ({3}), pak zapiš změnu" },
  { code: "dim.unjustified", level: "warn", key: "kóta {0} je NEZDŮVODNĚNÁ: {1}" },
  { code: "drawing.link-detached", level: "warn", key: "výkres nevydán: {0}" },
  // vlna 25 kolo 10 (r24z, V9-3): text agenta, který jde do podepsané předávací zprávy (název dílu, důvod BLOKOVÁNO, poznámka)
  { code: "handover.agent-text", level: "error", key: "{0} „{1}“ žádá uživatele o kontrolu nebo přenáší odpovědnost ({2}) – do předávací zprávy se nedostane, nahlášeno (R24)" },
  { code: "handover.forbidden-phrase", level: "error", key: "předat odmítnuto – zpráva žádá uživatele o kontrolu, kterou dělá MCAD („{0}“); předávej jen protokol (R24)" },
  { code: "handover.false-claim", level: "error", key: "předat odmítnuto – zpráva tvrdí „{0}“, ale protokol předání je {1}; tvrď jen to, co protokol dokládá (R24)" },
  { code: "handover.pending", level: "warn", key: "předání K POTVRZENÍ (R23): {0} – výkres nikdy HOTOVO, dokud kóty s „?“ nepotvrdí zákazník" },
  { code: "handover.unsourced", level: "warn", key: "předání K POTVRZENÍ (A21): {0} – rozměr bez zdroje / doplněný agentem potvrdí uživatel (zadání \"…\" do deníku zakázky), nikdy HOTOVO" },
  { code: "handover.blocked", level: "warn", key: "předání BLOKOVÁNO – otevřené body ({0}): {1}" },
  { code: "handover.brief-mismatch", level: "error", key: "NESHODA se zadáním (A21): {0} – výslovně zadaný rozměr má model jinak, předání BLOKOVÁNO" },
  // vlna 25 kolo 10 (a21g, V9-7): pozdější `zadání` v téže zakázce přepsalo hodnoty dřívějšího – nikdy tiše
  { code: "kit.brief-changed", level: "warn", key: "zadání změněno proti dřívějšímu zadání zakázky: {0} – platí nové hodnoty; změna je v předávací zprávě (Změny zadání) a hlášení je ve frontě" },
  // vlna 25 kolo 7 (qr, N1): QR na listu se při předání dekóduje a ověří jako příjemce
  { code: "handover.qr-mismatch", level: "error", key: "QR na listu neodpovídá ověřenému odkazu zakázky – předání BLOKOVÁNO: {0}" },
  { code: "handover.ready", level: "note", key: "předání HOTOVO – protokol zelený: {0}" },
  // vlna 25 kolo 4 (hook2): druhá linie proti obejití – výstupní složka (w25hook2/handover-scan.ts)
  { code: "out.edited", level: "warn", key: "výstup MCADu upravený jiným nástrojem: {0} – otisk nesouhlasí, kontroly a původ pro něj neplatí" },
  { code: "bypass.suspected", level: "warn", key: "BLOKOVÁNO – ve výstupní složce je {0} soubor(ů) CAD / výkresu bez záznamu MCADu ({1}): vznikly mimo MCAD (pravděpodobné obejití) – nahlášeno" },
  // ── náhradní kódy pro hlášky bez vlastního kódu (do přiřazení v balíku B4) ──
  { code: "msg.error", level: "error", key: "chyba: {0}" },
  { code: "msg.warn", level: "warn", key: "varování: {0}" },
  { code: "msg.note", level: "note", key: "poznámka: {0}" },
] as const satisfies readonly CodeDef[];

export type Code = (typeof CODES)[number]["code"];

const BY_CODE = new Map<string, CodeDef>(CODES.map((c) => [c.code, c]));

/** definice kódu (undefined = kód není v registru) */
export const codeDef = (code: string): CodeDef | undefined => BY_CODE.get(code);
export const isCode = (code: string): code is Code => BY_CODE.has(code);
/** kód ⚠ prvku: vlastní kód stavitele (`FeatureStatus.warnCode`, např. thread.tip-tangent), jinak `feature.warning` */
export const featureWarnCode = (s: { warnCode?: string }): Code => (s.warnCode && isCode(s.warnCode) && BY_CODE.get(s.warnCode)!.level === "warn" ? s.warnCode : "feature.warning");

/** náhradní kód pro záznam úrovně bez vlastního kódu (protokol vyžaduje kód u každého ✗/⚠/ℹ) */
export const fallbackCode = (level: CodeLevel): Code => (level === "error" ? "msg.error" : level === "warn" ? "msg.warn" : "msg.note");

/**
 * Výjimka s kódem protokolu: smyčka běhu ji zapíše jako ✗ s tímto kódem (ne `op.failed`) – např. ✗ `tab.settle-timeout`
 * z hostitele aplikace, když se přepnutí záložky nepromítlo do 5 s (5.2 č. 22).
 */
export class CodedError extends Error {
  constructor(
    readonly code: Code,
    readonly args: unknown[] = [],
    /** vlastní (už lokalizovaný) text místo textu kódu – nález celého dokumentu (`scopedText`) */
    text?: string,
    /** úroveň záznamu, když se liší od výchozí úrovně kódu (vlna 24: odmítnutý export listu agenta s neúplnými kótami = ✗, kód je jinak ⚠) */
    readonly level?: CodeLevel,
  ) {
    super(text ?? tr(BY_CODE.get(code)!.key, ...args));
  }
}

/**
 * Text kódu „list {0}: … – {1}“ pro nález, který se netýká listu (vlna 23, kolo 5 – correct-F7): místo „list materiál:“ /
 * „list model:“ / „list název dílu:“ začne textem `where` („materiál: přesunuto do razítka – …“). Nezávislé na jazyce –
 * nahradí se vše před `{0}` (cs „list “, en „sheet “, de „Blatt “).
 */
export function scopedText(code: Code, where: string, ...rest: unknown[]): string {
  return tr(BY_CODE.get(code)!.key, "\u0000", ...rest).replace(/^[^\u0000]*\u0000/, where);
}
/** výjimka s kódem pro nález celého dokumentu (materiál, název dílu, popis v modelu) – text bez „list …:“ */
export const scopedError = (code: Code, where: string, msg: string): CodedError => new CodedError(code, [where, msg], scopedText(code, where, msg));

/** lokalizovaný text kódu v aktuálním jazyce (`setLang`) */
export function codeText(code: Code, ...args: unknown[]): string {
  return tr(BY_CODE.get(code)!.key, ...args);
}

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * Argumenty `{0}`, `{1}`… zpět z textu záznamu podle textu kódu v aktuálním jazyce (`prvek „{0}“: {1}` → [název, hláška]);
 * null, když text neodpovídá šabloně (vlastní text záznamu, jiný jazyk). Slouží stručnému protokolu ke sloučení hlášek,
 * které se liší jen názvem prvku (protocol.ts `mergeSimilar`).
 */
export function codeArgs(code: string, text: string): string[] | null {
  const def = BY_CODE.get(code);
  if (!def) return null;
  const tpl = tr(def.key);
  const order: number[] = [];
  const src = tpl.split(/(\{\d+\})/).map((p) => {
    const m = /^\{(\d+)\}$/.exec(p);
    if (!m) return escRe(p);
    order.push(Number(m[1]));
    return "([\\s\\S]*?)";
  });
  const m = new RegExp(`^${src.join("")}$`).exec(text);
  if (!m) return null;
  const out: string[] = [];
  order.forEach((k, i) => (out[k] = m[i + 1]));
  return out;
}

export type CodeEntryInit = {
  line?: number | null;
  doc?: string;
  /** argumenty `{0}`, `{1}`… textu kódu */
  args?: unknown[];
  /** vlastní volný text místo textu kódu (už lokalizovaný) */
  text?: string;
  /** jiná úroveň než výchozí (např. `porovnat … přísně` → ✗) */
  level?: CodeLevel;
  data?: unknown;
};

/** Záznam protokolu s kódem z registru: úroveň z registru (nebo `level`), text `tr(key, …args)` v aktuálním jazyce. */
export function codeEntry(code: Code, o: CodeEntryInit = {}): Entry {
  const def = BY_CODE.get(code)!;
  const e: Entry = { line: o.line ?? null, level: o.level ?? def.level, code, text: o.text ?? tr(def.key, ...(o.args ?? [])) };
  if (o.doc !== undefined) e.doc = o.doc;
  if (o.data !== undefined) e.data = o.data;
  return e;
}
