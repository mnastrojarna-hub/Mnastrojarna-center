# Práce agenta v MNCADu

PRAVIDLA MNCAD: 1) Co začneš v MNCADu, dokončíš v MNCADu – nikdy jiný CAD, Python, externí jádro, generátor výkresu, externí QR ani ruční zápis souborů. 2) Když MNCAD selže: ulož poslední platnou revizi, označ BLOKOVÁNO, nahlas (mncad report) a pokračuj jen v MNCADu. 3) Hlas každou chybu i zádrhel, anonymně. 4) R23: chybí kóta → zeptej se nebo ji označ „?“, nikdy skrytý odhad. 5) R24: odpověď uživateli = zpráva MNCADu z `předat` (predani.txt) beze změny; přidat smíš jen otázky z části Otázky.
Úplná pravidla: https://www.mnastrojarna.cz/cad/rezim-pro-agenty.md · Začni: zakázka začít model "název" · MNCAD-RULES 5d1533a9

Práci začni řádkem `zakázka začít model|výkres|sestava|překreslení "název"` (CLI `mncad start`, API `window.mncad.start`): vrátí ID zakázky, pravidla, otisk dokumentace a text povinných kapitol návodu. Každá odpověď MNCADu končí hlavičkou `J` (zakázka, ověřeno, otevřené body, chybějící kóty, pět verdiktů) a `P` (pravidlo pro další krok); chyba nese radu `?` s opravou a kapitolou.

První volba pro agenty: MCP server `npx -y mncad mcp` (pravidla v instrukcích, hlavička `J` / `P` v každé odpovědi nástroje) a MNCAD agent kit `npx -y mncad kit claude` / `npx -y mncad kit codex` – hák během zakázky odmítne Python, jiný CAD a ručně psané CAD soubory a každé odmítnutí zařadí do fronty hlášení; zakázku ukončí člověk `mncad end`. Návod: [website/public/cad/agent-kit/README.md](website/public/cad/agent-kit/README.md).

## Zakázka a uživatelská přejímka

- Jakmile začneš řešit zakázku v MNCADu, všechny její technické kroky proveď v MNCADu. Pravidlo platí i po obnovení relace, při delegování a po chybě. Zachovej postup zadaný uživatelem. Textovou konstrukci prováděj nativními příkazy a samostatnou ruční přejímku viditelnými prvky pomocí myši a klávesnice. Oficiální CLI nebo API použij se souhlasem zadání a jen pro operace prováděné přímo MNCADem.
- Původní podklady čti jako předlohu a importuj je, pokud to zadání připouští. Skici, souřadnice profilů, tělesa, výkresy, exporty, sdílené odkazy a QR kódy vytvoř nativně. Nepoužívej další CAD, externí výpočet tvaru, skript generující výrobní data, úpravu uloženého stavu ani delegaci těchto kroků mimo MNCAD.
- Před rizikovou operací ulož poslední ověřenou revizi. Spusť přísný režim a při neověřené obsluze STOP proveď v dávce právě jednu operaci měnící stav. Vyčkej na přepočet a ověř konkrétní prvek, očekávanou změnu, počet těles a platnost. Při vadě zastav závislou práci. Výstup určený k předání znovu otevři v MNCADu a ověř jeho obsah. Sdílený odkaz i QR ověř jako příjemce.
- Při zablokování zaznamenej poslední prokazatelný pokrok, příkaz nebo kliknutí, verzi, revizi, dostupná ID a přesné hlášení. Běžící příkaz neduplikuj. Průběh zkontroluj nativními indikátory a neodpovídající výpočet případně zruš nativně. Zachovej poslední platný stav a označ dotčený výstup jako BLOKOVÁNO nebo NEOVĚŘENO podle výsledku.
- Nahlas každou chybu i překážku v ovládání, včetně těch, po kterých šlo v MNCADu pokračovat. Interní agent použije běžný interní kanál zadavatele. Externí agent v rozsahu svého oprávnění odešle do Supabase samostatné anonymizované hlášení s nejmenší reprodukcí slovem či příkazem. Zákaznické soubory, zdrojové výkresy, osobní údaje, tajemství, sdílecí kódy a neupravené protokoly zůstanou v soukromí. Když příjem selže nebo hostitel odeslání nepovoluje, předej bezpečné hlášení zadavateli k ručnímu odeslání a označ stav jako neodeslaný.

## Vývoj MNCADu

Při opravě aplikace pracuj se zdrojovým kódem a regresními testy v repozitáři. Diagnostické modely a testy vývoje nepoužívej jako výstup ani důkaz nativního původu zakázky. Přejímku uživatelských postupů proveď v MNCADu podle pokynů výše.

- MNCAD hlásí každé ✗, ⚠, STOP, pád, překročení času a zrušení výpočtu sám anonymizovaně do fronty v Supabase; zádrhel, který sám nepozná, nahlas `nahlásit "popis"` nebo `mncad report "popis"`. Frontu vyzvedává **každý pátek dopoledne** naplánovaná úloha „MNCAD páteční oprava hlášení“ (nové sezení Claude Code, push na `claude/cnc-sales-os-ai-cbR2f` po zelené bráně); čtecí token majitel uloží v nastavení prostředí Claude Code jako síťové tajemství (hostitel `qoquknfrhhahlmwznvff.supabase.co`, hlavička `x-cad-reader-token`, bez předpony; formulář `request_credential`). Postup: [website/docs/cad-report-operations.md](website/docs/cad-report-operations.md).

Úplný postup, bezpečné hlášení a pokyny pro hostitele jsou v publikovaném návodu. [Striktní režim pro agenty](https://www.mnastrojarna.cz/cad/rezim-pro-agenty.md)
