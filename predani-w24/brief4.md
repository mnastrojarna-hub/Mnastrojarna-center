# Vlna 24, kolo 4 (4. 12. 2026): dotažení na 100 %

Majitel napsal: „Potřebuji opravit 100 % všeho, ne jen část.“ A zároveň chce úsporně, bez bádání navíc.

Kola 1 až 3b opravila většinu. Kolo 4 uzavírá zbytek:
- zbytky kol 2 až 3b, nálezy kontrolorů a oponentů,
- protokol TEXT/GUI z 3. 12. a jeho navázání z 4. 12. (rejstřík website/testdata/qa4/REJSTRIK_NALEZU_TEXT_GUI.csv),
- otevřené řádky rejstříku QA-3,
- audit ovládání U1–U12.

**Uzavřený je řádek jen ve stavu "opraveno", "není chyba" nebo "nereprodukováno", vždy s dokladem.** "částečně" a "odloženo" se jako uzavřené nepočítají. Kdo je použije, musí napsat, co přesně zbývá a proč to nešlo.

## Testovaná verze
Oba protokoly TEXT/GUI testovaly produkci z 29. 11. Ta je bez oprav vlny 24.

U každého řádku nejdřív zopakuj přesný scénář na aktuální verzi: CLI mncad, e2e, nebo v nouzi vitest se skutečným jádrem. Scénáře najdeš ve website/testdata/qa4:
- REPORT_TEXT_GUI.md,
- FRONTA_GUI.csv (sloupce „Důkaz příkazu“ a „Poznámka“),
- rozsah_2026-12-04/ a pokracovani_01/ (.mncad, .md, .json),
- vstupy/.

Starší data jsou v testdata/qa1–qa3.

Podle výsledku:
- **Pořád selhává:** oprav to a přidej regresní test z přesného scénáře (neutrální názvy). Stav "opraveno".
- **Už nejde zopakovat:**
  - Řádek označený „duplicita QA3-Bxx“: najdi regresní test opravy Bxx (grep ID v testech a v S/w24/out*/*-claims.json) a ověř, že pokrývá scénář z 4. 12. Když ho nepokrývá, doplň ho. Stav "opraveno", poznámka „opraveno v kole N (QA3-Bxx), test …“.
  - Ostatní řádky: přidej regresní test, ať se chyba nevrátí. Stav "opraveno" s poznámkou „opraveno už v kole N“.
  - Bez testu smíš dát jen "nereprodukováno", a to s doloženým během.
- **Blokováno prostředím auditu (bez WebGL):** ověř v e2e s WebGL. Chromium spouštěj s argumenty --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist.
  - Funguje: stav "není chyba" s dokladem (e2e, snímek nebo číselný výstup).
  - Jde o čistě vizuální funkci: doplň i číselnou nebo textovou cestu, aby ji šlo ověřit bez WebGL.
- **Ruční ovladač bez textové cesty (řádky z MAPA_ROZHRANI.csv):** každý dostane textový příkaz nebo akci se stejným účinkem. K tomu zápis v návodu pro AI, taháku a nápovědě CLI a test.
  - Kde to dává smysl, udělej jeden obecný příkaz pro celou rodinu. Například `nastavení <klíč> <hodnota>` pro všechna nastavení, nebo `uchopení <režim>` ve skice.
  - Když textová cesta nedává smysl (systémový tisk, otevření pošty), stav "není chyba" s krátkým zdůvodněním. Pokud jde, i s náhradou, například export PDF místo tisku.

## Přesná kontrola (souhrnný řádek TG2-PRESNA-KONTROLA)
Auditor používá úplnou kontrolu Open CASCADE (BRepCheck_Analyzer se všemi testy) PO zpětném načtení exportovaného STEP. Naše rychlá kontrola vadné plochy propouští.

Platí:
- Výstupní brána (R19, stopa o z kola 3) i příkaz kontroly tělesa musí umět přesnou kontrolu exportu. Agent ji dostane automaticky před vydáním.
- Vadný výstup se nevydá jako ✓.
- Každý případ ze zprávy (závit M30×2, šnekové kolo, šnekové soukolí, kopule, N-stranná výplň, průnik těles, setback) se opraví v geometrii. Výsledkem je 0 vadných ploch po zpětném načtení a správný objem.
- Jen tam, kde to v jádře opravdu nejde, se aspoň nahlásí jako ✗ s důvodem. To je pak "částečně".

## Kde co je
- Repo /home/user/Mnastrojarna-center (aplikace je ve website/).
  - Tvůj worktree: /home/user/Mnastrojarna-center/.claude/worktrees/w24r4-<stopa>. Pracuj jen v něm.
  - Worktree je založený ze sloučeného stavu po kole 3 + 3b.
- PLÁN: /home/user/Mnastrojarna-center/CAD-PLAN-VLNA-24.md.
  - Kap. 1 (zadání majitele), 2 (pravidla R8–R22), 3 (co už v kódu je) a 13 (kola oprav, hlavně 13.2 a 13.3).
  - Starší ID (A*, B01–B10, C*, E*, Q-*, QA2-*, U1–U12) najdeš grepem v kap. 4, 5 a 7.
- Tvůj seznam: /tmp/claude-0/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/scratchpad/w24/r4/<stopa>.md.
- Tvrzení a poznámky minulých kol: /tmp/claude-0/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/scratchpad/w24/out*/*-claims.json a /tmp/claude-0/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/scratchpad/w24/out*/*-notes.md. Grepni ID svého řádku.
- Report QA-3 (jen grep, nikdy celý): /tmp/claude-0/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/scratchpad/w24/audit/MN_CAD_01_Protokoly_a_reprodukce/01_Aktualni_audit/REPORT_QA3_PRO_VYVOJARE.md.
- Úplná data auditu 4. 12. včetně snímků: /tmp/claude-0/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/scratchpad/w24/audit5/x/ (jen čti).
- Soubory čelistí a svařence v /tmp/claude-0/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/scratchpad/w24/audit jsou odvozené od podkladů zákazníků.
  - Smíš je číst a pouštět, ale NIKDY je nekopíruj do repa, testů, commitů ani zpráv.
  - Adresář website/.local nečti.
  - Testy staví vlastní neutrální geometrii s neutrálními názvy.
- Návod pro AI a tahák: website/src/cad/agent-guide.ts, website/public/cad/schema-pro-ai.md a nápověda CLI.

## Zásady
- Pravidla a nové příkazy platí pro každou cestu agenta: textové příkazy, CLI mncad, HTTP, řádek JSON dokumentu i window.mncad.*. Hledej společné místo, ne pět kopií.
- Žádná falešná zelená. Kontrola jde z geometrie, ne z textu.
- Každý nový příkaz zapiš do návodu pro AI, taháku a nápovědy CLI (R14), krátce.
- Ovládání podle zásad majitele:
  - Uživatel kliká, vybírá a označuje. Nepíše souřadnice ani kódy z paměti.
  - Nabídka místo psaní.
  - Žádná tichá oprava vstupu.
  - Výrazná tlačítka, dobře ovladatelné i na telefonu.
- Souběh: další stopy kola 4 běží souběžně v jiných worktree.
  - Měň jen to, co tvoje řádky potřebují. Nic nepřeformátovávej.
  - Do sdílených souborů (commands.ts, agent-guide.ts, cad-app.tsx, settings) jen přidávej své řádky.
  - Zlaté snímky korpusu měň jen při záměrné změně a vypiš to do poznámek.

## Stroj (4 jádra, 15 GB): POVINNÉ
- Těžké kroky pouštěj jen přes zámek /tmp/claude-0/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/scratchpad/bin/heavy <příkaz>. Patří sem tsc, lint, vitest přes více souborů, next build a server. Jeden soubor vitest smíš pustit bez zámku.
- Celý vitest ani build:ftp nepouštěj, ty udělá integrátor. Ty pouštíš:
  - npx tsc --noEmit -p . (přes heavy),
  - eslint na změněné soubory,
  - vitest na nové a dotčené testy (u výkresu a jádra i test parity korpusu),
  - node scripts/cad-i18n-build.mjs --check.
- CLI: ve website/ spusť "npm run mncad -- run <skript.txt> --full" (přes heavy).
- Prohlížeč: Playwright je nainstalovaný, nic neinstaluj. Pouštěj ho JEDNOU na konci, dávkou:
  1. heavy npm run build,
  2. npx next start -p <tvůj port>,
  3. JEDEN skript website/e2e/cad-w24r4-<stopa>.e2e.cjs na všechno, co je jen v GUI (vzor: website/e2e/cad-w24r3*-*.e2e.cjs),
  4. server zastav a smaž .next.

## Jak pracovat
- Řádků je hodně. Postupuj po skupinách se společnou příčinou a nejdřív hledej společnou opravu.
- Duplicity a „už opravené“ řádky odbav rychle: jeden běh, odkaz na test, a dál.
- Texty piš přes tr("…") česky. Nové klíče patří do website/scripts/i18n/en/45-w24r4-<stopa>.tsv a de/45-w24r4-<stopa>.tsv, pak spusť node scripts/cad-i18n-build.mjs.
- POZOR, práce může být přerušena restartem kontejneru.
  - Commituj často, nejpozději po každé skupině řádků.
  - Průběžně zapisuj /tmp/claude-0/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/scratchpad/w24/out4/<stopa>-claims.json. Po restartu navážeš na stav worktree a claims.

## Stavy
- "opraveno": oprava je hotová a máš test (vitest nebo e2e), který jsi viděl projít. Věc jen v GUI bez e2e NENÍ uzavřená.
- "není chyba" / "nereprodukováno": jen s dokladem.
- "částečně" / "odloženo": nejsou uzavřené. Napiš, co přesně zbývá a proč.

## Commit a výstup
- Commituj ve svém worktree průběžně (odpojená HEAD, nepushuj). Zprávy piš česky a na konec dej:
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01M3e4nZkkRBPkssXsU3jsou
- Žádné názvy modelů AI v kódu. Nesahej do cizích worktree.
- Na konci zapiš /tmp/claude-0/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/scratchpad/w24/out4/<stopa>-claims.json: pole {id, status, cause, fix, test, gui}, JEDEN záznam na KAŽDÝ řádek seznamu (id přesně jako v seznamu). Totéž vrať jako strukturovaný výsledek.
- Poznámky pro integrátora zapiš do /tmp/claude-0/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/scratchpad/w24/out4/<stopa>-notes.md: nové příkazy, záměrné změny chování, změněné zlaté snímky, rizika souhry.

## Řádky kontrolorů a oponentů kola 3 (VER-*, REG-*, OPP*)
- **VER-<id>**: kontrolor kola 3 tvrzení stopy nepotvrdil. V seznamu je jeho protipříklad (skript a výstup). Oprav tak, aby protipříklad prošel podle kritéria, a z protipříkladu udělej regresní test. Původní řádek <id> (bez VER-) uzavři spolu s ním.
- **REG-<n>-<k>**: regrese, kterou kontrolor našel navíc. Oprav a přidej test.
- **OPPn-k**: oponent pravidel našel obejití, falešnou zelenou, falešnou chybu nebo mezeru v návodu. Reprodukci zopakuj přes CLI.
  - Obejití / falešná zelená: pravidlo musí platit pro všechny cesty agenta (text, CLI, HTTP, řádek JSON dokumentu, window.mncad). Test z reprodukce.
  - Falešná chyba: odstraň ji tak, aby pravidlo dál chytalo skutečné chyby (test na obojí).
  - Mezera v návodu: doplň návod pro AI, tahák a nápovědu CLI (R14) a test taháku.
  - "není chyba" jen s konkrétním zdůvodněním proti kritériu v kap. 2 plánu.
- Skripty a logy oponentů a kontrolorů: S/w24/tmp-op1, tmp-opp2, tmp-ver*, tmp-v3b* (jen čti).

## Ještě
- `npm run mncad -- run` VŽDY s `--out <adresář ve scratchpadu>`. Bez něj CLI přepíše sledovaný soubor website/mncad-out/session.mncad-ws (REG-2-5). Když se ti to stane, vrať ho: git checkout -- website/mncad-out.
- Porty pro next start v kole 4: 3800–3815 (tvůj je v zadání). Porty 3790–3799 používá kolo 5.

## Sdílení při zkouškách (doplněno 4. 12. večer)
- Příkazy `sdílet` / `odkaz …` v CLI a testech NIKDY proti produkci mnastrojarna.cz. Vždy místní kopie: `php -S 127.0.0.1:<port> -t website/public` (store.php) a CLI `--share-store http://127.0.0.1:<port>/cad/share/store.php` (nebo jak uvádí `npm run mncad -- help`). Kontrolor 4. 12. omylem nahrál dva zkušební dokumenty na produkci (vyprší 14. 12.).
