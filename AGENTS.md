# Práce agenta v MNCADu

## Zakázka a uživatelská přejímka

- Jakmile začneš řešit zakázku v MNCADu, všechny její technické kroky proveď v MNCADu. Pravidlo platí i po obnovení relace, při delegování a po chybě. Zachovej postup zadaný uživatelem. Textovou konstrukci prováděj nativními příkazy a samostatnou ruční přejímku viditelnými prvky pomocí myši a klávesnice. Oficiální CLI nebo API použij se souhlasem zadání a jen pro operace prováděné přímo MNCADem.
- Původní podklady čti jako předlohu a importuj je, pokud to zadání připouští. Skici, souřadnice profilů, tělesa, výkresy, exporty, sdílené odkazy a QR kódy vytvoř nativně. Nepoužívej další CAD, externí výpočet tvaru, skript generující výrobní data, úpravu uloženého stavu ani delegaci těchto kroků mimo MNCAD.
- Před rizikovou operací ulož poslední ověřenou revizi. Spusť přísný režim a při neověřené obsluze STOP proveď v dávce právě jednu operaci měnící stav. Vyčkej na přepočet a ověř konkrétní prvek, očekávanou změnu, počet těles a platnost. Při vadě zastav závislou práci. Výstup určený k předání znovu otevři v MNCADu a ověř jeho obsah. Sdílený odkaz i QR ověř jako příjemce.
- Při zablokování zaznamenej poslední prokazatelný pokrok, příkaz nebo kliknutí, verzi, revizi, dostupná ID a přesné hlášení. Běžící příkaz neduplikuj. Průběh zkontroluj nativními indikátory a neodpovídající výpočet případně zruš nativně. Zachovej poslední platný stav a označ dotčený výstup jako BLOKOVÁNO nebo NEOVĚŘENO podle výsledku.
- Nahlas každou chybu i překážku v ovládání, včetně těch, po kterých šlo v MNCADu pokračovat. Interní agent použije běžný interní kanál zadavatele. Externí agent v rozsahu svého oprávnění odešle do Supabase samostatné anonymizované hlášení s nejmenší reprodukcí slovem či příkazem. Zákaznické soubory, zdrojové výkresy, osobní údaje, tajemství, sdílecí kódy a neupravené protokoly zůstanou v soukromí. Když příjem selže nebo hostitel odeslání nepovoluje, předej bezpečné hlášení zadavateli k ručnímu odeslání a označ stav jako neodeslaný.

## Vývoj MNCADu

Při opravě aplikace pracuj se zdrojovým kódem a regresními testy v repozitáři. Diagnostické modely a testy vývoje nepoužívej jako výstup ani důkaz nativního původu zakázky. Přejímku uživatelských postupů proveď v MNCADu podle pokynů výše.

Úplný postup, bezpečné hlášení a pokyny pro hostitele jsou v publikovaném návodu. [Striktní režim pro agenty](https://www.mnastrojarna.cz/cad/rezim-pro-agenty.md)
