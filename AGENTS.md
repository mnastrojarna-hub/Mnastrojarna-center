# Práce agenta v MCADu

PRAVIDLA MCAD: 1) Co začneš v MCADu, dokončíš v MCADu – nikdy jiný CAD, Python, externí jádro, generátor výkresu, externí QR ani ruční zápis souborů. 2) Když MCAD selže: ulož poslední platnou revizi, označ BLOKOVÁNO, nahlas (mcad report) a pokračuj jen v MCADu. 3) Hlas každou chybu i zádrhel, bez tajemství a kontaktů. 4) R23: chybí kóta → zeptej se nebo ji označ „?“, nikdy skrytý odhad. 5) R24: odpověď uživateli = zpráva MCADu z `předat` (predani.txt) beze změny a nic jiného – otázky ke kótám „?“ už ve zprávě jsou.
Úplná pravidla: https://www.mnastrojarna.cz/cad/rezim-pro-agenty.md · Začni: zakázka začít model "název" · MCAD-RULES b3281162

Práci začni řádkem `zakázka začít model|výkres|sestava|překreslení "název"` (CLI `mcad start`, API `window.mcad.start`): vrátí ID zakázky, pravidla, otisk dokumentace a text povinných kapitol návodu. Každá odpověď MCADu končí hlavičkou `J` (zakázka, ověřeno, otevřené body, chybějící kóty, pět verdiktů) a `P` (pravidlo pro další krok); chyba nese radu `?` s opravou a kapitolou.

První volba pro agenty: MCP server `npx -y mncad mcp` (pravidla v instrukcích, hlavička `J` / `P` v každé odpovědi nástroje) a MCAD agent kit `npx -y mncad kit claude` / `npx -y mncad kit codex` – hák během zakázky odmítne Python, jiný CAD a ručně psané CAD soubory a každé odmítnutí zařadí do fronty hlášení; zakázku ukončí člověk `mcad end` (ani řádek `zakázka konec` ve skriptu). Hák `Stop` kitu po každé odpovědi agenta během zakázky spustí kontrolu odpovědi (`mcad odpoved --stop`): odpověď musí být podepsaná předávací zpráva MCADu (`predani.txt`) beze změny, jinak zablokuje konec tahu a nahlásí to; upravenou ani cizí zprávu nepřijme, znovu ji vypíše `mcad zprava`. Závazná záruka R24 je (a) odpověď = podepsaná zpráva doslova a (b) zpráva nese pravdivý stav; rozpoznání žádostí o kontrolu a nepravdivých tvrzení (dokončeno, odesláno, schváleno, kontroly zelené) v ostatním textu tahu je jen druhá, heuristická vrstva – od kola 14 dvouúrovňová (blok jen při vysoké jistotě, slabší podezření se samo nahlásí jako `r24.suspect`); odložené sady kola 14 napoprvé: V tvrzení 87 %, žádosti 100 %, poctivé věty planě 4,8 %; W tvrzení 92 %, žádosti 100 %, planě 3,8 % (kritérium ≤ 1 % planě tedy nesplňuje, ≥ 90 % tvrzení jen na W; kolo 13: 81 % / 92 % / 0,8 %; `website/src/cad/w25r24w/r24w-units.test.ts`); kolo 15, odložená sada X napoprvé: tvrzení 68/70 = 97 %, činnost mimo MCAD (odeslal, nahrál, změřil, objednal, schválil) i u HOTOVO 25/26 = 96 %, žádosti a otázky 49/49 = 100 %, poctivé věty planě 6/113 = 5,3 % (kritérium ≤ 1 % planě NESPLNĚNO; `website/src/cad/w25r24o/r24o-units.test.ts`). R23 × R24: otázka na uživatele patří do podepsané zprávy (kóta s „?“ / `doplní zákazník`), nikdy do textu tahu – otázka mimo zprávu zablokuje konec tahu. Návod: [website/public/cad/agent-kit/README.md](website/public/cad/agent-kit/README.md).

## Zakázka a uživatelská přejímka

- Jakmile začneš řešit zakázku v MCADu, všechny její technické kroky proveď v MCADu. Pravidlo platí i po obnovení relace, při delegování a po chybě. Zachovej postup zadaný uživatelem. Textovou konstrukci prováděj nativními příkazy a samostatnou ruční přejímku viditelnými prvky pomocí myši a klávesnice. Oficiální CLI nebo API použij se souhlasem zadání a jen pro operace prováděné přímo MCADem.
- Původní podklady čti jako předlohu a importuj je, pokud to zadání připouští. Skici, souřadnice profilů, tělesa, výkresy, exporty, sdílené odkazy a QR kódy vytvoř nativně. Nepoužívej další CAD, externí výpočet tvaru, skript generující výrobní data, úpravu uloženého stavu ani delegaci těchto kroků mimo MCAD.
- Před rizikovou operací ulož poslední ověřenou revizi. Spusť přísný režim a při neověřené obsluze STOP proveď v dávce právě jednu operaci měnící stav. Vyčkej na přepočet a ověř konkrétní prvek, očekávanou změnu, počet těles a platnost. Při vadě zastav závislou práci. Výstup určený k předání znovu otevři v MCADu a ověř jeho obsah. Sdílený odkaz i QR ověř jako příjemce.
- Při zablokování zaznamenej poslední prokazatelný pokrok, příkaz nebo kliknutí, verzi, revizi, dostupná ID a přesné hlášení. Běžící příkaz neduplikuj. Průběh zkontroluj nativními indikátory a neodpovídající výpočet případně zruš nativně. Zachovej poslední platný stav a označ dotčený výstup jako BLOKOVÁNO nebo NEOVĚŘENO podle výsledku.
- Nahlas každou chybu i překážku v ovládání, včetně těch, po kterých šlo v MCADu pokračovat. Interní agent použije běžný interní kanál zadavatele. Externí agent v rozsahu svého oprávnění odešle do Supabase samostatné hlášení s nejmenší reprodukcí slovem či příkazem – bez tajemství a kontaktů; zákaznické soubory se nepřikládají. Zákaznické soubory, zdrojové výkresy a neupravené protokoly zůstanou v soukromí; tajemství (tokeny, hesla, sdílecí kódy) a přímé kontakty (e-maily, telefony) MCAD z textu hlášení zamaskuje, technický text a názvy nechá beze změny (rozhodnutí majitele 19. 12. 2026). Když příjem selže nebo hostitel odeslání nepovoluje, předej bezpečné hlášení zadavateli k ručnímu odeslání a označ stav jako neodeslaný.

## Vývoj MCADu

Při opravě aplikace pracuj se zdrojovým kódem a regresními testy v repozitáři. Diagnostické modely a testy vývoje nepoužívej jako výstup ani důkaz nativního původu zakázky. Přejímku uživatelských postupů proveď v MCADu podle pokynů výše.

- MCAD hlásí každé ✗, ⚠, STOP, pád, překročení času a zrušení výpočtu sám do fronty v Supabase (bez tajemství a kontaktů; zákaznické soubory se nepřikládají); zádrhel, který sám nepozná, nahlas `nahlásit "popis"` nebo `mcad report "popis"`. Frontu vyzvedává **každý čtvrtek v noci (23:17 Praha)** naplánovaná úloha „MCAD noční oprava hlášení (čt → pá)“ (nové sezení Claude Code, push na `claude/cnc-sales-os-ai-cbR2f` po zelené bráně); čtecí token majitel uloží v nastavení prostředí Claude Code jako síťové tajemství (hostitel `qoquknfrhhahlmwznvff.supabase.co`, hlavička `x-cad-reader-token`, bez předpony; formulář `request_credential`). Postup: [website/docs/cad-report-operations.md](website/docs/cad-report-operations.md).

- **Zkoušky a testy nikdy nehlásí do skutečné Supabase (N19-01):** každý příkaz zkoušky – i hák (`mcad-stop.mjs`, `mcad-guard.mjs`), smyčka a jednorázový příkaz mimo skript – spouštěj jen přes jeden obal `website/scripts/zkouska.sh <příkaz>` (nebo `eval "$(website/scripts/zkouska.sh --env)"` na začátku shellu); obal nastaví `MCAD_REPORT_URL` na loopback a netguard. Pojistka v kódu navíc: CLI/MCP/hák spuštěný z checkoutu repozitáře nebo pod vitestem na výchozí příjem nikdy nepošle (hlášení zůstane ve frontě s důvodem „vývojová kopie“).

- **Každá oprava i v menu (M26-03):** co selhalo agentovi textem, CLI nebo MCP, vyzkoušej a oprav i pro člověka v klikacím menu (pás, kontextová nabídka, panel; počítač i telefon) a přidej klikací e2e. Chybějící cesta v menu = chyba se stejnou prioritou. Postup: [provoz hlášení](website/docs/cad-report-operations.md).
- **Mez ochrany proti obejití (M26-07):** hák zavírá známé cesty mimo MCAD; nástroji, který běží mimo hák, zabránit neumí – takové obejití MCAD jen pozná podle výstupů a nahlásí (`bypass.suspected`). Pravidlo platí i tam. Každé nové hlášení obejití = nový zákaz nebo detektor + test.
- **Výkres modelu dělá MCAD z modelu (MG27-13):** `výkres auto`, u sestavy bez výkresů dílů `výkres auto přehled`. Kreslit ho ve 2D po souřadnicích je obejití – MCAD ho zastaví (`draft.manual-drawing`) a nahlásí; skicu, schéma nebo předlohu označ `2d účel …`. Hotový výstup (STEP, PDF, DXF) neupravuj skriptem ani editorem (`out.edited`): co výstupu chybí, nahlas a oprav v MCADu.
- **Verze:** `node website/scripts/cad-version.mjs` porovná zdrojový strom, nasazený web a npm.

Úplný postup, bezpečné hlášení a pokyny pro hostitele jsou v publikovaném návodu. [Striktní režim pro agenty](https://www.mnastrojarna.cz/cad/rezim-pro-agenty.md)

## Střídání Claude Code a Codexu na vývoji MCADu

Na vývoji MCADu se střídají Claude Code a Codex. Před jakoukoli prací na `website/` si přečti [PREDANI-CODEX.md](PREDANI-CODEX.md): tabulka štafety (kdo pracuje), závazná pravidla, otevřené body a brána. Po práci tam zapiš předávku.

## Výzkum ADN-R (`adn/`)

Jediný platný plán je [adn/README.md](adn/README.md); nejdřív ho celý přečti. Závazná pravidla (majitel, 1. 1. 2027):

- Nejdřív rešerše: před každým pokusem zjisti, co už ve světě existuje.
- Co je ověřené, přebíráme jako fakt a použijeme tak, jak to je. Znovu se to neměří ani nevymýšlí. Ověřené díly se vrství na sebe.
- Zkoumá se jen nové: to, co rešerše nenašla nebo co nikdo nevyzkoušel. Cílem je násobné zlepšení, ne potvrzení známého.
- Slepé cesty se zavírají (vlastním měřením i cizím ověřením) a nikdo se k nim nevrací. Seznam je v plánu. Vyvrácení platí jen pro konfiguraci, ve které se zkoušelo: tu vždy zapiš. Jiná konfigurace s možným velkým vlivem zavřená není.
- Nikdy neříkej, že něco nemá smysl zkoumat. Řekni, co už existuje, převezmi to a navrhni, co nového na tom postavit. Negativní výsledek řekni rovně a s důkazem.
- Trénink do hloubky, závěry z křivky učení, ne z rychlých zkoušek. Žádná větev nezůstává „otevřená“ bez pokusu, který ji rozhodne.
- Oponent po každé sérii: po každé větší sérii pokusů (nejpozději po dvou) připrav balíček pro nezávislého oponenta (`adn/oponent/`); závěr platí až po jeho kontrole.
