# MNCAD – vlna 28: tarify, platby a výpočetní server

Zadání majitele 27. 12. 2026: připravit kompletní kód a dokumentaci pro tarify, vědět, kdo platí a kdo ne, a neplatícím
placené věci vypnout. **Server se zatím neobjednává.** Plugin do ChatGPT (placený, nebo veřejný) se rozhodne až potom.
Ceny a obchodní úvahy sem nepatří, repozitář je veřejný. Ceny zadá majitel ve správě tarifů.

## Zásady
1. **O právech rozhoduje server, stránka je jen ukazuje.** Program běží u uživatele, takže co hlídá jen stránka, jde obejít.
   Prodáváme proto to, co běží nebo leží u nás: výpočet, firemní úložiště, dlouhé a neomezené sdílení, podpora.
2. **Zdarma zůstane, co je zdarma dnes** (modely, výkresy, výstupy, kontroly v prohlížeči).
3. **Neplatič o data nepřijde.** Po konci období běží odklad s upozorněním, potom se vypnou placené věci. Data jde dál stáhnout.
4. **Stav se nikde neukládá, počítá se ze zaplaceného období.** Vypnutí ani zapnutí nečeká na žádnou úlohu.
5. **Vše je vypnuté, dokud to majitel nezapne** (`settings.enabled = false`). Vypíná a zapíná se jen v CRM (AD28-07).
6. Hlášení chyb do Supabase funguje ve všech tarifech stejně, i pro výpočet na serveru.

## Stavy firmy
| Stav | Kdy | Co platí |
| --- | --- | --- |
| zdarma | bez firmy nebo tarif Zdarma | základ |
| zkouška | do konce zkušební doby | objednaný tarif |
| zaplaceno | do konce zaplaceného období | objednaný tarif |
| odklad | 14 dní po konci období | objednaný tarif + upozornění s platbou |
| nezaplaceno | po odkladu | tarif Zdarma, data zůstávají |
| zablokováno | ručně správcem s důvodem | tarif Zdarma |

## Body
| Bod | Co | Hotovo, když | Stav |
| --- | --- | --- | --- |
| TA28-01 | Databáze: firmy, lidé, tarify, výzvy k platbě, párování plateb, limity, blokování, záznam změn | `test_cad_billing.sql` projde | **hotovo**, na webu od vydání 25 |
| TA28-02 | Účet s heslem, firemní klíč zadaný jednou, odhlášení (i všude), obnova hesla, zrušení účtu | klik PC + telefon proti místní databázi | **hotovo**, na webu od vydání 25; skutečné Supabase Auth a pošta nevyzkoušené |
| TA28-03 | Karta „Můj účet“ v aplikaci: stav, do kdy, spotřeba, platba s QR kódem jen pro kontakt | všech 6 stavů vyfocených PC + telefon | **hotovo**, na webu od vydání 25 (`e2e/cad-w28-tarify`) |
| TA28-04 | Správa pro majitele | celý oběh klikáním | **hotovo** v CRM, viz AD28 |
| TA28-05 | Nahrání výpisu z banky (CSV, GPC), párování podle symbolu a částky, nespárované k ručnímu přiřazení | výpisy několika bank (umělá data) | **hotovo** v CRM; skutečný výpis z banky majitele nevyzkoušený |
| TA28-06 | Upozornění e-mailem: výzva, 3 dny před koncem, odklad, vypnuto | nic se nepošle dvakrát; potřebuje poštovní účet od majitele | |
| TA28-07 | Napojení práv: délka a velikost sdílení, firemní úložiště | odmítne server, i když se stránka upraví | nezačato; databáze už limity tarifu zná (`plans`), sdílení a úložiště se jí zatím neptají |
| TA28-08 | Veřejná stránka s tarify a obchodní podmínky | text schválí majitel (a právník) před zveřejněním | |
| TA28-09 | Platba kartou (Stripe) | až po ručním pilotu, na souhlas majitele | |
| SV28-01 | Výpočetní program s nativním jádrem v balíčku (kontejner), spustitelný i na běžném počítači | sestava 318 MB: otevření, sítě, STEP | |
| SV28-02 | Fronta úloh, práva a minuty (`cad_billing_take_compute`), souběžné relace oddělené, limit paměti na úlohu, zrušení | 30 úloh najednou, jedna spadlá neshodí ostatní | |
| SV28-03 | Rozdělení STEP po dílech na jádra a rozklad na sítě po úrovních (hrubé hned, jemné podle pohledu) | sestava 1 GB bez načtení celá do paměti | |
| SV28-04 | Web: „Spočítat na serveru“, průběh, postupné přibývání modelu | otáčení se nezastaví během stahování | |
| SV28-05 | Úplný MCP: model spočítá server, asistent dostane obrázky, protokol a soubory | stejné zadání přes běžný chat a přes CLI = stejný STEP a výkres | |
| SV28-06 | Shoda jader: paritní sada web × CLI × server | shodné objemy, počty děr, kóty | |
| SV28-07 | Zátěžová zkouška 1 → 3 → 10 GB a výběr stroje podle výsledku | změřené časy a paměť u každé velikosti | |
| SV28-08 | Bezpečnost: data šifrovaně, mazání po dokončení, oddělené firmy, zálohy, GDPR | samostatná kontrola útočníkem | |
| LI28-01 | Uzavření zdrojového kódu a licence (jádro OpenCascade LGPL 2.1: uvést, dát možnost výměny) | před prvním prodejem; rozhodne majitel | |

Pořadí: TA28-02 až 05, potom SV28-01 až 03 (jdou postavit a změřit bez objednání serveru), TA28-07, SV28-04 a 05.

## Co víme o velikosti (změřeno 27. 12. 2026)
Nativní OpenCascade 8.0.1, jeden proces, vývojový stroj se 4 jádry a souběžnou zátěží, umělé sestavy:

| Soubor STEP | Čtení + převod | Sítě | Celkem | Nejvyšší paměť |
| --- | --- | --- | --- | --- |
| 78 MB, 1 402 dílů | 19 s | 6 s | 24 s | 0,9 GB |
| 318 MB, 5 608 dílů | 64 s | 19 s | 83 s | 2,5 GB |

- Čas i paměť rostou zhruba přímo s velikostí. **Odhad, ne měření:** 10 GB v jednom procesu asi 45 minut a 80 GB paměti.
  Zkrátit to mají SV28-03 (víc jader) a uložený výsledek (podruhé se nepočítá znovu).
- Jádro v prohlížeči má strop 4 GB paměti, proto velké sestavy patří na server.
- **Server zrychlí otevření, kolize a výstupy. Plynulé otáčení drží zařízení uživatele**: stránka smí dostat jen tolik
  trojúhelníků, kolik zvládne, a zbytek podle pohledu. Slib „10 GB bez sekání“ se smí dát až po SV28-07.
- Kdyby ani to na slabých počítačích nestačilo, zbývá kreslit na serveru s grafickou kartou a posílat obraz.

## Změna zadání 27. 12. 2026 (platí místo přihlášení kódem a pozvánek e-mailem)
Hotovo na větvi `claude/w27-tarify` kromě TA28-07 a TA28-10, na webu od vydání 25.

**Účet a firemní klíč**
- Účet = e-mail a heslo (registrace, přihlášení, změna a obnova hesla). Obnova hesla odkazem potřebuje vlastní SMTP.
- Firma dostane náhodný klíč, v databázi je jen jeho otisk. Každý ho zadá jednou. Členství vzniká jen klíčem nebo rukou majitele,
  nikdy podle e-mailu. Fakturuje se vždy jedné firmě.

**Kdo co vidí**
- Majitel má v MNCADu běžný účet s licencí „Bez omezení“ bez konce, vydanou v CRM. Technické stropy projektu platí i pro něj. Správu
  v MNCADu nevidí, je jen v CRM (viz „Správa licencí v CRM“ níže).
- Ostatní vidí po přihlášení jen: **Moje práce** (i historii), **Můj účet** (firma, tarif, do kdy, spotřeba, změna hesla, odhlásit,
  odhlásit všude, stáhnout moje data, zrušit účet) a **Firemní klíč** (zadat, změnit na jiný, odebrat se z firmy). Odebrání klíče
  nemaže práci. Žádná správa, žádné cizí firmy ani lidé.
- Správce firmy v obrazovkách zatím není: první připojený nemá nic navíc, lidi a klíče spravuje jen majitel.
- Platbu a QR kód vidí jen člověk, kterého majitel označí jako kontakt pro platby. Ostatní jen „firma nemá zaplaceno, obraťte se na …“.

**TA28-10 Moje práce** (samostatná migrace, až po účtu a klíči): rozpracované modely a zakázky přihlášeného u účtu, na jiném zařízení
se nabídnou (název, náhled, kdy, zařízení; otevřít, přejmenovat, smazat). Navázat na dnešní místní ukládání, nestavět druhé. Vidí jen
vlastník. Strop na účet a soubor podle tarifu (sloupec v `plans`) a celkový strop projektu. Změna na dvou zařízeních nic nepřepíše
potichu, nabídne obě verze. Bez sítě se pracuje místně a potom se dorovná. Stav „uloženo k účtu / jen v tomto počítači“, vypínač, po
odhlášení nezůstane práce účtu viditelná pro dalšího. Mazání jen přes Storage API. Neplatícímu stojí nové ukládání, uložené jde otevřít
a stáhnout. Nepřihlášený nepozná změnu.

**Kde navázat**
1. TA28-10 Moje práce a TA28-07 (sdílení a úložiště se ptá `my_plan()`), potom TA28-06 (upozornění e-mailem).
2. Zkoušky: `supabase-cad/tests/run-billing.sh`, `website/e2e/cad-w28-tarify.e2e.cjs` (PC i telefon, v `ci-seznam.txt`), v CRM
   `tools/e2e/mncad.cjs` a `src/app/actions/mncad.test.ts`.
3. Zatížení serveru (VE28-07) přidat do `cad_billing_admin_health` a do části Provoz v `src/components/mncad/health.tsx`.

## Zapnutí (až to majitel řekne)
Krok za krokem v [supabase-cad/TARIFY-NASAZENI.md](supabase-cad/TARIFY-NASAZENI.md): databáze, klíč správy do Vercelu CRM, přihlašování
a pošta, účet a ceny, licence majitele a nakonec hlavní vypínač v záložce MNCAD.

## MCP server, pluginy a tarify (TA28-11, prověřeno 27. 12. 2026)
- Dnešní MCP server bez přihlášení zůstává základem zdarma, adresa `https://www.mnastrojarna.cz/mcp` se nemění. Jeho zapnutí nic nezavírá.
- Přihlášení se přidá k týmž nástrojům (`securitySchemes`: `noauth` i `oauth2`), účty dodá Supabase Auth jako server OAuth 2.1.
  Potřebné úpravy: předání na webu (`website/public/mcp-predani/index.php`) dnes `Authorization` záměrně zahazuje – propustit ho,
  vrátit `WWW-Authenticate` a zveřejnit `/.well-known/oauth-protected-resource`. Server ověří token a práva při každém volání.
  Chování ChatGPT s nástrojem „obojí“ vyzkoušet naživo, vývojáři hlásí, že si přihlášení někdy vynutí hned.
- Pravidla OpenAI (plugin-guidelines, kap. 5.1): v pluginu nesmí být prodej předplatného, výzva k přechodu na vyšší tarif ani
  přehled tarifů. Smí se přihlásit k existujícímu placenému účtu, vysvětlit, proč funkce není dostupná, a odkázat na informační
  stránku. Popis pluginu nesmí uvádět ceny – před podáním prověřit „free“ a „without signing in“ v `agent-kit/online/plugin.json`.
- CLI na npm počítá u uživatele a vydané verze nejde spolehlivě stáhnout: prodává se server, úložiště a účty, ne modelování v počítači.

## Celý projekt: export a sdílení s výběrem (PR28, zadání majitele 27. 12. 2026)
Projekt = vše, co k sobě v MNCADu patří: sestava, podsestavy, díly, jejich výkresy, 2D kresby (DXF/DWG) a hotová PDF.

| Bod | Co | Hotovo, když | Stav |
| --- | --- | --- | --- |
| PR28-01 | Soupis projektu: strom sestava → podsestava → díl → výkres, sloupce Název, Typ, Změněno, řazení a hledání, zaškrtávání po jednom, po větvi i podle typu („všechny výkresy“) | stejný soupis v okně, v příkazu i v CLI | hotovo, na webu od 28. 12. 2026: okno, příkaz i CLI |
| PR28-02 | Soubor → **Exportovat celý projekt…**: výběr formátu podle typu (STEP, STL, PDF, DXF, DWG, nativní, kusovník CSV), jeden ZIP se složkami a čitelnými názvy; neaktuální výkres se před exportem přepočítá, nebo se to řekne | sestava 400+ dílů bez pádu, průběh a Zrušit; po výpadku pokračuje | hotovo, na webu od 28. 12. 2026: 420 dílů za 67 s, Zrušit a Pokračovat. Zbývá: výkres starší než model se zatím jen ohlásí, sám se nepřepočítá |
| PR28-03 | **Sdílet projekt…**: stejné okno, celé nebo jen zaškrtnuté; příjemce vidí jen vybrané, přepíná mezi soubory, krátký odkaz + QR, živě i pevně | nevybraný díl se v odeslaných datech nenajde ani jménem | hotovo, na webu od 28. 12. 2026: odkaz + QR, příjemce přepíná díly přes „Díly“, zmínka o nevybraném dílu se musí potvrdit. Zbývá: živě jde jen celý projekt (při výběru je Živě zamčené) |
| PR28-04 | Tentýž výběr textovým příkazem a přes MCP, PC i telefon, tři jazyky, návod | klikací zkouška obou cest | hotovo, na webu od 28. 12. 2026: `export celý projekt …`, `sdílet jen …`, klikací zkoušky PC + mobil. Zbývá ověřit přes MCP po jeho zapnutí |

Pozor u PR28-03: vybraný výkres nebo sestava může nést údaje nevybraného dílu (kusovník, pozice, vložená geometrie).
Uživatel to musí před odesláním vidět a potvrdit. Pořadí: hned po opravách, před dokončením účtů; „Moje práce“ (TA28-10)
použije stejný soupis.

## Uzavření kódu (LI28-01, zjištěno 27. 12. 2026)
- Repozitář je veřejný: čitelné zdrojové kódy, testy i plány. Balíček na npm obsahuje celý výpočetní program zmenšený do
  jednoho souboru (bez názvů a komentářů), stejně jako každá stránka v prohlížeči. Licence balíčku dovoluje používat a šířit
  beze změny, zakazuje úpravy, zpětný překlad a prodej.
- Před prvním prodejem: soukromý repozitář, změna licence pro nové verze a rozhodnutí, zda má plný výpočet na npm zůstat zdarma.
  Soukromý repozitář platí minuty GitHub Actions; napřed zmenšit bránu nebo ji pouštět na vlastním stroji.


## Strojařská kvalita toho, co nakreslí AI (KV28, zadání majitele 27. 12. 2026) – hlavní měřítko úspěchu
Cíl: z fotek, pár rozměrů nebo zadání zákazníka vznikne napoprvé návrh asi na 95 %, který konstruktér projde, okomentuje a po
nejvýš dvou revizích pustí do výroby. Bez chyb zápisu nestačí: model může projít všemi kontrolami a přesto být špatná konstrukce.

| Bod | Co | Hotovo, když |
| --- | --- | --- |
| KV28-01 | Zkušební sada zadání (umělá data): svařenec, obráběný díl, plech, hřídel s uložením, přípravek, jednoúčelový stroj, postupový nástroj; vstup jen fotky + 3 rozměry nebo text zákazníka | sada je v repozitáři a běží opakovaně |
| KV28-02 | Bodování jako u konstruktéra: vyrobitelnost, funkce, uložení a tolerance, normalizované díly místo kreslených, montáž a přístup nářadí, tuhost, sražení, materiál, výkres (pohledy, základny, kóty podle funkce, razítko) | známka po položkách, stejný výkres dostane stejnou známku; měřítko schválí majitel na ukázkách |
| KV28-03 | Postup pro AI: napřed otázky a koncept (funkce, síly, technologie, počet kusů), potom schválený náčrt, pak model po podsestavách, až nakonec výkresy | bez vyřešeného konceptu se detailní model nezačne; chybějící údaj je otázka nebo označený předpoklad |
| KV28-04 | Stavebnice hotových strojařských celků (vedení, uložení, upnutí, ram, pohon, svařovaný rám), které AI skládá místo kreslení z krabic | podíl katalogových a vzorových dílů v sadě roste |
| KV28-05 | Automatická kontrola konstrukce (ne jen geometrie) s radou, jak chybu opravit; AI ji musí vyřešit před předáním | úmyslně špatné návrhy ze sady kontrola pozná |
| KV28-06 | Připomínky přímo v modelu a výkresu → AI je zapracuje, ukáže seznam změn a nesahá na zbytek | 2. revize nemění nic mimo připomínky |
| KV28-07 | Každá oprava od člověka se uloží jako pravidlo nebo zkouška, ať se stejná chyba neopakuje | |

Měří se první návrh, počet revizí a minuty konstruktéra. Bez tohohle měření se kvalita nesmí nikomu slibovat.

## Rozhodnutí majitele 27. 12. 2026 večer
- **npm: jen ovládání, ne plný výpočet (NP28-01).** Automatické zveřejňování je vypnuté. Nový balíček `mncad`: návod, hledání
  příkazů, kontrola zápisu, odkaz a hlášení chyb; výpočetní program si stáhne z našeho webu (s kontrolním součtem), aby šel
  později dát za přihlášení. **Před zveřejněním vyzkoušet v GPT Work:** hlášení c866c8c3 ukazuje prostředí, ze kterého náš web není
  dostupný, ale npm ano. Tam by nový balíček přestal modelovat, dokud nebude výpočet dostupný jinou cestou (MCP / server).
  Do té doby zůstává na npm verze 0.1.0-0fb574c5.
- **GitHub zůstává veřejný, dokud by soukromý ztížil práci.** Závisí na něm: hosting si web stahuje z veřejných Releases
  (`website/public/nasazeni/index.php`), bezplatné minuty Actions a instalace modulu pro Claude Code. Pro LI28-01 je potřeba
  nejdřív: veřejný repozitář jen pro hotový web a modul, soukromý pro zdrojové kódy, a menší brána.
- **Noční opravy běží obden** (23:17), ne jen ve čtvrtek.
- Zkoušky na skutečných zadáních (KV28-01, 02) až po dokončení rozdělaných věcí; zadání dodá majitel.

## Trubky a jejich ohýbání (TR28, zadání majitele 27. 12. 2026)
**Dnes je:** Tažení kružnicí podél dráhy, primitivum Trubka, trubky a jäkly mezi konstrukčními profily, závitové trubky,
příruby PN16 a hadicové nátrubky v normáliích, stáčené tvary z plechu.
**Chybí:** trubka jako výrobní díl s ohyby, údaje pro ohýbačku, kontrola vyrobitelnosti, napojení trubek a trubkové trasy.

| Bod | Co | Hotovo, když | Stav |
| --- | --- | --- | --- |
| TR28-01 | Prvek **Ohýbaná trubka**: průřez kruh / čtverec / obdélník / ovál / plná tyč / vlastní, dráha klikáním bodů ve 3D, ze skici, z tabulky nebo příkazem; poloměr ohybu společný i pro každý ohyb, posun bodu za běhu | klik na PC i telefonu a příkaz dají shodné těleso | hotovo (PC i mobil, `cad-w28-trubky`) |
| TR28-02 | Údaje pro ohýbačku: tabulka **XYZ** (body) ↔ **LRA** (posuv, natočení, úhel) oběma směry, rozvinutá délka, přídavek na upnutí, odpružení a prodloužení podle materiálu nebo z vlastní zkoušky | XYZ → LRA → XYZ se vrátí na 0,001 mm; ručně spočtené příklady | hotovo |
| TR28-03 | Kontrola vyrobitelnosti: nejmenší poloměr podle průměru, stěny a materiálu (D, s, R/D), rovný kus mezi ohyby pro čelist, ztenčení a ovalita, kolize trubky se sebou a s ohýbačkou, délka tyče | u každé chyby rada, úmyslně špatné případy se poznají; hodnoty mají uvedený zdroj | hotovo; kolize s ohýbačkou až po zadání rozměrů stroje, ovalita se jen porovná s naměřenou |
| TR28-04 | Ohýbací nástroje: databáze firmy (segment, poloměr, čelist, trn), výběr z toho, co firma opravdu má; rolny pro zakružování velkých poloměrů a šroubovice | AI i člověk dostane jen vyrobitelné poloměry, jinak upozornění | |
| TR28-05 | Konce a napojení: rovný a šikmý řez, **sedlový výřez** trubka–trubka (i mimo osu a pod úhlem) s rozvinem na papír 1:1 a DXF pro laser, rozšíření, zúžení, lem, drážka, zploštění, závit, víčko, díry skrz ohyb s polohou po ohnutí | rozvin 1:1 sedí na modelu; DXF projde zpětnou kontrolou | hotovo; závit je samostatný prvek na konci trubky |
| TR28-06 | Trasy: potrubí a hydraulika mezi přípojkami dílů v sestavě, kolena, T-kusy, redukce, šroubení, objímky; spád, vzdálenost od okolí, délky a kusovník | posun dílu trasu přepočítá; kolize se hlásí | |
| TR28-07 | Trubkové rámy (zábradlí, konstrukce, nábytek): uzly, automatické výřezy podle pořadí, svary, nářezový plán z tyčí 6 m s prořezem | rám z příkladu: kusovník, nářez a svary souhlasí s modelem | |
| TR28-08 | Výkres trubky: rozvinutá délka, tabulka ohybů, poloměry, úhly, osa, konce; izometrie potrubí | úplně okótováno podle automatické kontroly | hotovo |
| TR28-09 | Načtení cizí trubky ze STEP: rozpoznat osu, průřez, ohyby a vypsat LRA | vlastní i cizí STEP; neurčitý tvar se přizná | |
| TR28-10 | Příkazy cs/en/de, návod pro AI, MCP, průvodce s obrázky, ikony, ukázkový model | nezaujatý agent zvládne tři zadání napoprvé; klikací zkouška PC + telefon | část: příkazy, návod, tipy, ikona a ukázka hotové; zbývá průvodce s obrázky, zkouška přes MCP a nezaujatý agent |
| TR28-11 | Výkres dlouhé trubky nesmí skončit na zbytečně velkém listu (zábradlí 1,2 × 0,9 m vyšlo na A0 v měřítku 1:2); na mobilu nesmí lišta klikání zakrývat model | zábradlí na A2 čitelně a bez překryvů; na mobilu je při klikání vidět celá trubka | hotovo (A2 1:5; lišta na mobilu jeden řádek) |
| TR28-12 | Trubka s ohybem o jiném úhlu než 45°/90° se rozpadla na dvě tělesa a díra se obrátila naruby | každý kus dutý hned, kontrola jednoho tělesa, test 40 náhodných drah | hotovo |

Pořadí: 01, 02, 03, 05, 08, 10, potom 04, 09, 06, 07. Ztenčení a odpružení jsou odhady: v protokolu tak označené, rozhoduje zkušební kus.

## Normálie (NO28)
Dnešní katalog má 13 skupin a tvary počítá z rozměrů. **Tak se bude rozšiřovat i dál.**
- **Celý katalog MISUMI převzít nejde.** Podle úryvků z jejich podmínek (celý text web pro automat zamyká, před jednáním přečíst)
  se data bez souhlasu nesmí kopírovat, upravovat ani předávat dalším. Rozsáhlý opis katalogu navíc naráží na ochranu databází v EU.
- **Smí se:** vlastní tvary podle rozměrů norem ISO/DIN/ČSN (text normy se nekopíruje), pole pro objednací číslo a odkaz na výrobce,
  soubor STEP, který si uživatel sám stáhne a vloží do **své** knihovny.
- Otevřené knihovny: BOLTS (licence GPL 3) a FreeCAD Fasteners (LGPL 2.1) jen jako kontrola rozměrů, kód ani data nepřebírat.

| Bod | Co | Hotovo, když |
| --- | --- | --- |
| NO28-01 | Inventura: co v katalogu chybí pro stroje, přípravky, střižné a ohýbací nástroje, formy, trubky; pořadí podle hlášení a používání | seznam po rodinách s normou a zdrojem rozměrů |
| NO28-02 | Rodiny podle inventury: střižníky a střižnice, hledáčky, vodicí stojánky, pružiny nástrojů podle ISO 10243, dorazy, upínky, rychloupínky, polohovací čepy, madla, nohy, klouby, spojky, ložiskové domky, rozměrové řady hliníkových profilů, trubkové spojky | tvar i rozměry proti dvěma nezávislým zdrojům, tolerance, hmotnost, označení v kusovníku |
| NO28-03 | **Moje normálie:** vlastní STEP s objednacím číslem, výrobcem, cenou a připojovacími body; po přihlášení u účtu firmy | soubor jedné firmy nikdy nevidí jiná |
| NO28-04 | Oslovit výrobce o povolení (MISUMI, HASCO, Meusburger a další); texty i odeslání schválí majitel | písemný souhlas před zařazením jakýchkoli jejich dat |

## Nasazení i se soukromým repozitářem (NS28)
Repozitář zůstává veřejný. Web se má umět nasadit i potom, bez hesla a bez nového repozitáře:
- Dnes si hosting stahuje balíky z veřejných Releases, u soukromého repozitáře by dostal 404.
- **NS28-01:** GitHub Action pošle manifest a balíky (12 MB, po částech podle limitu hostingu) rovnou na `/nasazeni/`. Prokáže se krátkodobým podepsaným
  dokladem GitHubu (OIDC, RS256); PHP ověří podpis proti klíčům GitHubu, vydavatele, příjemce, repozitář podle číselného ID, větev,
  workflow a platnost. Otisky souborů, krokování a návrat zpět zůstávají stejné.
- **NS28-02:** obě cesty vedle sebe, nová první, stahování jako záloha, dokud je repozitář veřejný. Zkouška na ostrém webu ještě
  před přepnutím.
- **NS28-03:** zkoušky útoků: cizí repozitář, jiná větev, prošlý doklad, změněný podpis, `alg: none`, změněný balík, opakované odeslání.
- **NS28-04:** instalace modulu pro Claude Code z malého veřejného repozitáře nebo z webu a menší brána kvůli minutám.
- **NS28-05** (30. 12. 2026, nezačato): ochrana hostingu odmítla sdílenou adresu stroje GitHubu („Your IP address may be blocked“, odpověď 200),
  nahrání skončilo chybou, ačkoli vydání bylo hotové. Web si ho vyzvedne s prvním návštěvníkem nebo otevřením `/nasazeni/?krok` (tak bylo vydání
  9633b952 dokončeno). Hotovo, když hlášení řekne přesně tohle a po vyzvednutí se nahrání samo ověří; trvalé řešení je výjimka u hostingu pro
  `/nasazeni/` (rozhodne majitel).

## Pneumatika (PN28, zadání majitele 27. 12. 2026)
**Dnes je:** válce ISO 15552 a ISO 6432, nástrčná šroubení. První dodavatel pro označení a odkazy: **Festo**, další SMC a Camozzi.
Platí pravidla z NO28: vlastní tvary podle norem a připojovacích rozměrů, data výrobce jen se souhlasem nebo jako STEP vložený uživatelem.
Kde norma tvar neurčuje, je díl **obecný obrys** a je tak označený; do výroby se nahradí modelem výrobce.

| Bod | Co | Hotovo, když |
| --- | --- | --- |
| PN28-01 | Pohony: válce ISO 15552, ISO 6432, kompaktní ISO 21287, s vedením, bezpístnicové, kyvné a rotační pohony, chapadla paralelní a úhlová; příruby, patky, vidlice, kyvná oka, kloubové hlavice, snímače polohy | zdvih je parametr, píst se v sestavě pohybuje, připojení sedí na normu |
| PN28-02 | Rozvodiče: ruční, pneumatické a elektropneumatické 3/2, 5/2, 5/3 (ISO 5599-1, ISO 15407), připojení NAMUR, ventilové terminály a lišty, cívky a konektory | funkce, závity a příkon v údajích dílu |
| PN28-03 | Úprava vzduchu: filtr, regulátor, maznice, náběhový a uzavírací ventil, tlakový spínač, manometr, odvod kondenzátu, vzdušník | skládá se do sestavy jednotky |
| PN28-04 | Drobné: škrticí a zpětné ventily, rychloodvětrání, tlumiče hluku, šroubení, spojky, hadice, vakuové ejektory a přísavky | hadice vede mezi přípojkami (společné s TR28-06), hlídá poloměr ohybu |
| PN28-05 | **Návrh podle úlohy:** síla, zdvih, čas, tlak, poloha → průměr válce, vzpěr pístnice, tlumení, spotřeba vzduchu, rozvodič a škrcení | ručně spočtené příklady; výsledek je návrh s uvedenou rezervou – **hotovo** na větvi claude/w28-pneumatika (`pneumatika návrh`, okno Pneumatika › Návrh); dovolená energie dopadu, boční síly a životnost zůstávají na katalogu |
| PN28-06 | **Pneumatické schéma** značkami ISO 1219 ve 2D, čísla prvků shodná se sestavou a kusovníkem, krokový diagram | chybějící napojení a rozdíl schéma × sestava se nahlásí |

## Elektroinstalace (EL28, zadání majitele 27. 12. 2026)
| Bod | Co | Hotovo, když |
| --- | --- | --- |
| EL28-01 | Rozvaděč: skříně, montážní desky, lišty DIN EN 60715, žlaby, svorky, jističe, chrániče, stykače, relé, zdroje, řídicí systém a měniče jako obrysy s rozměry a šířkou v modulech | díly se samy nacvaknou na lištu, hlídá se místo a odstupy |
| EL28-02 | Na stroji: indukční, optické a magnetické snímače M8 až M30, koncové spínače, tlačítka a signálky 22 mm, majáky, nouzové zastavení, bezpečnostní zámky a závory, motory podle IEC 60072, serva | upevnění a výřez do plechu se udělá jedním krokem |
| EL28-03 | Kabely: průchodky, konektory M8 a M12, energetické řetězy, trubky a lišty; vedení kabelu, délka, poloměr ohybu, zaplnění žlabu | délky v kusovníku |
| EL28-04 | Výkres rozvaděče, vrtání desky, štítky a seznam přístrojů | |
| EL28-05 | Elektrické schéma značkami IEC 60617 | až po EL28-01 až 03; návrh zapojení a ochran kontroluje a podepisuje elektrikář s oprávněním |

Čísla norem před zpracováním ověřit v platném vydání. Všechny body: PC, telefon, příkazy cs/en/de, MCP, návod pro AI. Pořadí po trubkách:
PN28-01, 02, 03, 04, 05, EL28-01, 02, PN28-06, EL28-03, 04, 05. AI tím dostane skutečné díly pro stroje a přípravky (KV28-04).

## Pořadí k serveru (majitel 27. 12. 2026)
Server majitel schválil, **platit se začne, až bude vše hotové a funkční**. Do té doby nic neobjednávat, vše připravit.
1. **SV28-A – první verze serveru z dnešního CLI:** stejný výpočetní program v kontejneru, za ním fronta, přihlášení, oddělené úlohy,
   meze paměti a času, obrázky a protokol zpět přes MCP. Je nejrychlejší a z podstaty počítá stejně jako GPT Work dnes.
   Jádro má strop 4 GB paměti na úlohu, na běžné díly a střední sestavy stačí.
2. **SV28-B – nativní jádro** (SV28-01 a 03) pro velké sestavy, až bude A hotové a změřené.
3. **Podmínky objednání:** opravy nasazené; fronta hlášení bez vážných chyb; účty a tarify projdou celý oběh; verze A projde na
   běžném stroji 30 úloh najednou, pád jedné úlohy a útok jedné firmy na data druhé; stejná zadání přes běžný chat a přes Work porovnaná;
   zálohy, obnova a dohled vyzkoušené; velikost stroje určená z měření. Teprve potom vybrat stroj a předložit cenu majiteli.

## Hlášení chyb bez mezer (HL28, zadání majitele 27. 12. 2026) – hned po nasazení větve `claude/w27-nasazeni-f`
Majitel: každá chyba MNCADu se zaznamená a odejde sama do Supabase (projekt CADu), nikdo na nic nekliká. Ochrany cizího prostředí
(např. ChatGPT) se neobcházejí. Do hlášení nepatří model, výkres ani data zákazníka.

| Bod | Co | Hotovo, když | Stav |
| --- | --- | --- | --- |
| HL28-01 | Neodeslaná hlášení jedou s projektem `.mncad` a po otevření na našem webu odejdou sama | e2e `cad-w28-neodeslana` PC + telefon | **hotovo**, na webu od 28. 12. 2026 |
| HL28-02 | Hlášení v projektu zašifrovat veřejným klíčem, dešifrovat jen u nás. **Dnes jsou v souboru jako čitelný text.** Návrh musí říct, kdo a kde drží soukromý klíč | bez klíče nejde přečíst; staré soubory se dál odešlou | **hotovo**, na webu od 28. 12. 2026: označené zkušební hlášení prošlo šifrovaně skutečným příjmem do Supabase čitelné, poškozené server odmítl a sám nahlásil. Klíče si vyrobil server (`cad/report/klic.php`), soukromý drží jen on |
| HL28-03 | Soupis všech míst, kde může vzniknout chyba (web, pomocná jádra, výpočet, CLI, MCP, sdílení, PHP, pád procesu a karty, nedostatek paměti, chybný výsledek bez hlášky), a u každého cesta k nahlášení | tabulka bez prázdného řádku a test, který nové místo bez hlášení nepustí | **hotovo**, na webu od 28. 12. 2026: 749 tichých míst a pád každého pracovního vlákna se zapíše, nové místo bez záznamu nepustí `quiet-places.test.ts` |
| HL28-04 | Cesty, kde projekt nikdo na webu neotevře: jen STEP nebo PDF z prostředí bez internetu, živý odkaz, nenačtený soubor | každá má cestu, nebo přiznanou mez v návodu | na webu od 28. 12. 2026: projekt otevřený v CLI, MCP, konzoli i při vkládání dílu hlášení předá nebo nese dál; hlásí i prohlížeč ovládaný asistentem. Přiznaná mez: běh bez internetu, ze kterého člověk dostane jen STEP nebo PDF a projekt `.mncad` nikdo neotevře – zapsat do návodu 28. 12. nalezeno živou zkouškou: projekt nenesl chyby z téhož běhu (ukládá se dřív, než se zapíší). Opraveno (`stamp-projects.ts`), jde s dalším nasazením. ZIP celého projektu je nese v projektu nejblíž kořeni (`stamp-zip.ts`) |
| HL28-05 | Kontrola úplnosti: umělá chyba na každém místě musí dorazit do zkušebního příjmu | počet vyvolaných = počet přijatých | **hotovo**, na webu od 28. 12. 2026: `cad-w28-hlidac` (22 kontrol) prošel proti živému webu se zachyceným odesíláním; dál `cad-w28-uplnost` (9 druhů v CLI) a `server-php.test.ts` |
| HL28-06 | Po nasazení opravy ověřit opravu na webu a teprve potom označit staré hlášení za vyřešené | žádné opravené hlášení nezůstane otevřené | **hotovo** 28. 12. 2026: 33 hlášení uzavřeno (18 opraveno, 15 nebyla vada). Otevřené je jedno měření rychlosti otáčení velké sestavy |

## Rozpracované k 28. 12. 2026
- Telefon: kompaktní lišty, skrytí pásu a spodního panelu – na větvi `claude/w27-nasazeni-f`, čeká na bránu.
- Výkresy z auditu vodní turbíny (automatické kótování, překryvy, kóty mimo list) – větev `claude/w27-vt430`, neslučovat, dokud neprojdou 3 testy.

## Obrovské sestavy a víc firem najednou (VE28, zadání majitele 28. 12. 2026) – podmínka spuštění pro zákazníky
Zadání: obrovské sestavy bez sekání, všechno se dopočítá a současně pracuje několik firem, každá s několika konstruktéry.
Čísla v tabulce jsou navržené cíle, ne naměřené výsledky.

**Upřesnění majitele 28. 12. 2026:** nemusí to být celé hned. Pro začátek stačí **10–15 lidí pracujících současně** a dobré měření
zatížení, aby šlo výkon včas přidat. Proto první spuštění = VE28-01, 02, 04 (pro 15 lidí) a 07; sestavy 3 a 10 GB a VE28-05 potom.

| Bod | Co | Hotovo, když | Stav |
| --- | --- | --- | --- |
| VE28-01 | Plynulé otáčení, posun a přiblížení: během pohybu se kreslí jen to, na co stačí karta, po zastavení se doplní plný detail | 3 000 různých dílů ≥ 30 snímků/s a 30 000 výskytů ≥ 20 snímků/s na běžném kancelářském počítači se skutečnou grafikou | rozpracováno 28. 12. 2026 (větev `claude/w28-plynulost`): strom sestavy drží v okně jen řádky poblíž viditelné části (dřív 123 000 prvků stránky, teď asi 1 500). 30 000 výskytů: 52 místo 29 snímků za stejné otáčení, zaseknutí při otáčení 8 → 0. Měřeno bez grafické karty; na skutečném počítači změřit zbývá |
| VE28-02 | Nic neblokuje okno: otevření, vazby, kolize, řezy, výkres i export běží mimo hlavní vlákno, s průběhem a Zrušit | žádné zamrznutí okna nad 200 ms v celé zkoušce velké sestavy | hotovo pro 20 000 součástí, 30 000 těsně na mezi (skutečná grafická karta nezkoušena): otevření, `stav`, kontrola kolizí, výběr, otáčení, tažení dílu, řez i export velké sestavy hotové; výkres s desítkami tisíc součástí i přepnutí karet do 0,5 s (na konci řádku). Změřeno 31. 12. v prohlížeči střídavě na jednom stroji (zátěž 4–8, 3 měření), nejdelší zastavení okna PŘED → PO: 30 000 výskytů – otevření 752–1038 → 86–220 ms (nad 200 jednou ze tří), `stav` 380–500 → 69–85 ms, `kolize` 445–493 → 60–65 ms; 3 000 různých dílů – otevření 147–243 → 94–131 ms, `stav` 116–139 → do 52 ms, `kolize` 321–428 → 95–119 ms; otáčení před i po bez zastavení nad 50 ms. Trvalá zkouška `cad-w28-okno` (v `e2e/ci-seznam.txt`): otevření, stav, kolize, výběr, skrytí, otáčení, Zrušit a obraz bez probliknutí; mez 200 ms času procesoru, naměřeno nejvýš 89 ms (skutečný čas při souběžných testech jednou 252 ms). Export STEP: 4 520 výskytů 1 964 → 121 ms (revize souboru se počítá bez vkládání dat importů, barvy v souboru po blocích), 30 000 výskytů 312 → 120–163 ms (strom se zapisuje a kontroluje po kouscích). Výkres 4 520 výskytů 368 → 222 ms. Výkres 30 000 výskytů dřív shodil kartu prohlížeče na paměti, teď doběhne za 8–10 minut (DXF velkého listu až při čtení, méně listů v paměti, SVG ve společných cestách – `w28rychlost/big-sheet.ts`), ale po dopočítání okno stojí až 2,3 s a přepnutí záložky s otevřeným listem 1,6 s: převzetí statisíců čar z vlákna a kontrola překryvů – to zbývá. Řez 30 000 výskytů 53–124 ms; první snímek přes 3D kreslení bez grafické karty jednou 0,7 s (4 520) a jednou ze dvou měření 2,4 s (30 000), podle profilu překlad kreslicích programů. Zkouška `cad-w28-okno-prace` (1 203 součástí): tažení úchopem, Zpět, uložení, snímky během stavby scény, řez, přehrávání pohybu; opravena vada: bez grafické karty se úchop ukázal na starém místě. Nezkoušeno: skutečná grafická karta (prohlížeč zkoušek kreslí procesorem) **Výkres 20 000 součástí (61 tisíc čar), 31. 12., konečná verze, 3 měření při zátěži 9–13, nejdelší zastavení v čase procesoru (v závorce skutečný čas):** nový list 310–321 ms (392–788), před poslední úpravou 849; přepnutí na díl 26–92 (258–447), zpět 69–75 (128–182), otevření listu 251–314 (304–619). Trvalá zkouška `cad-w28-velky-list` (mez 500 ms času procesoru). 30 000 součástí ze STEP na předchozí verzi: list 309–385 ms skutečně (dřív 2 307). List nad 200 000 čar řekne, že jiný formát nezkoušel a co udělat. **30 000 součástí (91 tisíc čar) 1. 1. 2027, 3 měření při zátěži 8–9, čas procesoru (skutečný):** přepnutí na díl 85–115 ms (88–292), zpět 93–99 (103–197), otevření listu 413–469 (430–664), nový list 418–516 (465–651; jednou nad mezí 500). Dřívější jednorázová hodnota 2 819 ms při přepnutí se ve třech opakováních neobjevila. **2. 1. 2027, 30 000 součástí, střídavě před/po (zátěž 2–17), čas procesoru:** nový list 429–646 (medián 479) → 300–493 ms (medián 427), otevření listu 416–660 (medián 451) → 428–454 (medián 445); přes mez 500 šlo před 7 z 12 měření, po 0 z 6 dokončených (další dvě ukončil nedostatek paměti sdíleného stroje). Součásti jdou do jádra po tisících a jen po změně (`w28rychlost/doc-parts.ts`), revize po kouscích, stejné kopie dílů se posoudí jednou. Největší zbylé zastavení je úklid paměti prohlížeče. Špička paměti prohlížeče 2,8 → 3,0 GB |
| VE28-03 | Všechno se dopočítá: co nezvládne prohlížeč, převezme server (SV28-01 až 04); po výpadku úloha pokračuje, neúplný výsledek se nikdy nevydává za hotový | sestavy 1, 3 a 10 GB: otevření, kolize, kusovník, výkres a STEP doběhnou, nebo přesně řeknou, co chybí a proč | |
| VE28-04 | Víc firem najednou: spravedlivá fronta (velká úloha jedné firmy nezdrží ostatní), strop paměti a času na úlohu, úplně oddělená data | první spuštění: 3–5 firem, celkem 15 konstruktérů současně s velkými sestavami po 8 hodin; později 25 a víc: malé úlohy nečekají, pád jedné úlohy ostatní nepozná, žádná firma neuvidí cizí data | |
| VE28-05 | Víc konstruktérů v jedné sestavě: každý upravuje jiný díl, ostatním se přenese jen změna, střet se ukáže | 5 lidí v sestavě s 3 000 díly, žádná ztracená úprava | |
| VE28-07 | Měření zatížení: současně pracující lidé, čekání ve frontě, procesor, paměť, disk, délka a pády úloh; přehled v CRM v záložce MNCAD a včasné upozornění (např. trvale nad 70 % nebo čekání nad 30 s) | umělá zátěž upozornění spustí dřív, než to konstruktér pozná; přehled ukáže vývoj po dnech, bez obsahu modelů | |
| VE28-08 | Otevření bez nového počítání: uložená hotová geometrie dílu vedle postupu (na počítači, v prohlížeči i na serveru), platná jen pro stejný postup a stejnou verzi jádra (nález z motoru: skříň turbíny se při každém otevření počítá znovu přes 2 minuty) | podsestava s 1 400 kusy se podruhé otevře do 15 s; změněný díl se vždy přepočítá, starý tvar se nikdy neukáže jako platný | **hotovo pro prohlížeč** 29. 12. 2026: soubor `.mcad` nese hotové tvary; podsestava s 1 411 kusy 32 → 1,1 s, těžká skříň 74 → 0,4 s; tvar z jiné verze se přepočítá, poškozený otevření nezastaví (`e2e/cad-w28-rychle-otevreni`). **Text, CLI a MCP (na větvi):** tatáž podsestava – otevření, stav a kusovník 110 → 1,7 s, výsledky stejné (`engine/file-ready.ts`; jádro dostane přesnou obálku a těleso staví, až je potřeba). Zbývá: samostatně otevřený těžký díl |
| VE28-09 | Rychlejší kolize opakovaných dílů: stejná dvojice ve stejné vzájemné poloze (lopatka × disk) se počítá jednou (nález z motoru: 25 součástí = 85 s) | ventilátor motoru s 22 lopatkami do 15 s, výsledek stejný jako po jednom | rozpracováno 29. 12. 2026: souměrný díl se počítá jednou (`w28rychlost/part-symmetry.ts`), obálka sestavy bez měření vnitřních dílů, ověření průniku ze sítí promítnutím do mřížky. Podsestava s 1 411 kusy: kolize 767 → 107 s, celá úloha s otevřením 219 → 154 s, výsledek stejný (0 kolizí). Přesné těleso dílu, který se staví přes 0,5 s, je teď uložené v souboru (`w28rychlost/exact-body.ts`), takže ho kolize, měření ani export po otevření nestaví. Otevření a kolize podsestav motoru: střední část 107 → 25 s, nízkotlaký kompresor 39 → 20 s, ventilátor 36 → 13 s, spalovací komora 29 → 10 s, vysokotlaká turbína 25 → 13 s, rotor 41 → 28 s, stator 53 → 39 s. Zbývá: samostatný těžký díl (operace `build` staví dál z postupu) a velikost těles v souboru (největší skříň 1,7 MB) Celý motor (3 558 kusů): kolize v prohlížeči počítá víc jader procesoru (`w28rychlost/clash-pool.ts`), souměrnost dílu se posuzuje jen v dosahu druhého dílu (skříň s otvory v přírubě je pro lopatky uprostřed hladký prstenec), po rozdílu se měří jen změněné plochy (`volume-change.ts`) a u vzdálených dílů se nehledá přesná vzdálenost. Práce jader na celém motoru klesla zhruba na polovinu. Naměřeno: 319 → 141 s na dvou jádrech (počítač bez grafické karty), nejdelší zaseknutí okna 0,14 s, výsledek stejný (0 kolizí). Zbývá: víc jader i v textové verzi (Node). |
| VE28-10 | **Úspornost paměti (majitel 29. 12. 2026: priorita 1 – „zmenšování, kompaktnost, rychlost“).** Pomocné objekty jádra se během dlouhého výpočtu neuvolňovaly | otevření, kolize, výkres i STEP podsestavy s 250 díly pod 2 GB, celý motor pod 4 GB; paměť po úloze klesne zpět | rozpracováno: výkres podsestavy s 247 díly z 8,5 na 3,8 GB a poprvé doběhl celý (122 s) Celý motor v prohlížeči: otevřený 0,94 GB, při kolizích na dvou jádrech špička 3,35 GB. Kolize přes text 3,3 GB.; rozpracováno: turbína 1 411 kusů dokreslena, 2,39 GB (dřív přes 5 GB), 680 s; Střední část 3,2 GB beze změny |
| VE28-11 | Rychlé načtení stránky a jádra: změřit velikosti a časy, zmenšit první stažení, nepoužité části načítat až při potřebě, vše opakovaně z mezipaměti prohlížeče | studený start CADu na běžném mobilním připojení do 5 s, druhé otevření do 2 s; první kvádr hned po otevření | první otevření hotovo těsně (první kvádr 4,1–5,1 s místo 9,1–10,4 s, 10 Mb/s), druhé 1,5–3,5 s (cíl 2 s zčásti, drží ho spouštění programu); skutečný mobil neměřen |
| VE28-12 | Menší soubory: projekt `.mcad`, sítě a sdílené odkazy (stejný díl jen jednou, sbalené sítě) | celý motor pod 30 MB a otevře se bez zaseknutí | rozpracováno: opakovaný díl je v souboru jednou, podsestava s 1 411 kusy 11,7 → 6,7 MB i s hotovými tvary. Projekt nad 4 MB se ukládá zabalený (`w28rychlost/pack-file.ts`), otevře se starý i nový zápis. Celý motor (111 různých dílů, 3 558 kusů, s tvary i přesnými tělesy) 37 → 28 MB; složí se za 56 s, kolize všech dílů 5,5 min při 3,1 GB. Sdílený odkaz nese opakovaný díl jen jednou (1 200 stejných dílů 39,6 MB → pod 80 kB). Celý motor se v prohlížeči podruhé otevře za 3 s při 0,94 GB, uložení trvá 6–7 s (27,6 MB). |
| VE28-13 | Rychlost modelování: změna kóty nebo prvku přepočítá jen to, co na ní závisí; okno mezitím reaguje | běžný díl (30 prvků) do 1 s, v sestavě 1 000 dílů do 3 s, okno nikdy nestojí déle než 0,2 s | rozpracováno: těžký díl motoru 90 → 30 s, největší skříň nedoběhla → 2 min, pozice na výkresu velké sestavy 5,4 → 2,1 s. Práce v sestavě s 1 411 součástmi: skrytí dílu 1,6 → 0,24 s, posun 1,5 → 0,45 s, vložení dílu 2,8 → 0,76 s, nejdelší zaseknutí okna 1,6 → 0,17 s (opakovaný díl je v paměti jednou – `w28rychlost/clone-doc.ts`, obrys sestavy bez zbytečného procházení bodů); trvalá zkouška `cad-w28-odezva`. Uložené tvary platí i po nasazení nové verze, když se výpočet tvarů nezměnil (`scripts/otisk-tvaru.mjs`). Deska s 90 různými dírami textem 44 → 11,5 s (dřív rostla s druhou mocninou): síť před řezem jen u zakřivených ploch (`fastbool.ts`), výška povrchu pro řadu děr z tělesa před nimi (`w28rychlost/hole-base.ts`); rozpracováno: opakovaná stavba dílů v sestavě odpadla; časy změřené 31. 12. v prohlížeči při zátěži stroje kolem 7 (`cad-w28-zmena`): díl s 30 prvky – změna posledního prvku 0,7–0,9 s, změna kóty prvního prvku 1,5–1,8 s (cíl 1 s zatím nesplněn, přepočítává se všech 30 prvků); sestava s 1 000 součástmi – změna dílu a návrat do sestavy 1,2–2,3 s (cíl 3 s splněn), okno stojí nejvýš 0,13 s; 30. 12.: deska s 26 prvky se celá přepočítá za 1,25 s na vytíženém stroji (dřív 1,45 s), změna posledního prvku za 0,2 s – objem tělesa se měří jednou místo čtyřikrát (`w28rychlost/quick-volume.ts`) **Díl s 30 prvky, 31. 12.:** změna prvního prvku v jádře 2,8–3,5 → 1,4–2,0 s, v prohlížeči 1,3–2,3 s, změna posledního 0,9–1,1 → 0,6–1,0 s (stroj sdílený, zátěž 8–11); cíl 1 s pro první prvek tedy **nesplněn** – zbytek je hlavně výpočet zaoblení v jádře. Pomohlo: řada odebraných válců jedním řezem, síť jen v dosahu nástroje, síť zaoblení po obvodu děr bez zbytečných trojúhelníků (`w28rychlost/ring-mesh.ts`, jen obraz; objem a plochy beze změny). Sestava s 1 000 součástmi po změně dílu 1,1–2,8 s, okno stojí nejvýš 133 ms (`cad-w28-zmena`). **Velké sestavy, 2. 1. 2027** (zkouška `cad-w28-velke-sestavy`; PC a napodobený mobil se 4× zpomaleným procesorem, práce grafické karty vynechaná, stroj sdílený se zátěží 4–9, jedno až dvě měření, paměť a časy tedy kolísají; soubor uložený toutéž verzí programu). Letadlo 7 200 kusů, před → po: druhé otevření na mobilu 2,4 → 1,2 s, na PC 0,8 → 0,3 s; nejdelší zásek při prvním otevření na mobilu 0,81 → 0,25 s, na PC 0,18 → 0,06 s; při druhém 0,26 → 0,24 s; první obraz beze změny (mobil asi 3 s, PC 0,7–1 s, celé letadlo na mobilu asi 11 s); otáčení na mobilu 38 → 40–48 snímků/s, zásek 0,03–0,04 s, výběr dílu 0,16 s beze změny; špička paměti všech procesů prohlížeče na mobilu 3,3 → 1,0–2,0 GB. Podvozek 519 kusů, mobil: druhé otevření 0,41 → 0,21 s, zásek při otevření 0,69 → 0,24 s, výběr 0,15 → 0,11 s. Umělá sestava 7 203 kusů, mobil: druhé otevření 1,0 → 0,6 s, zásek při otevření 0,75 → 0,28 s, výběr 0,22 → 0,14 s. Pomohlo: textový stroj se spouští po částech (`w28rychlost/text-engine.ts`), hierarchie pro výběr se staví v klidu a dotaz na velký díl ji nestaví naráz (`ray-bvh.ts`), stejný soubor se v relaci podruhé nečte (`w28rychlost/open-again.ts`, jen v paměti stránky), starší kopie dílů se při načítání prohlédnou jednou. Zbývá: po každém nasazení, které změní otisk tvarů, se díly uloženého souboru na pozadí staví znovu (podvozek 11–15 s místo 0,4 s; obraz je hned) – otisk zahrnuje 1 581 souborů, i ty, které tvar neovlivní; ověřit na skutečném telefonu a skutečné kartě. |
| VE28-14 | Příkaz `stav` a přepočet vazeb hned po otevření sestavy díly znovu nestaví | `stav` po otevření ukázky do 10 s | hotovo na větvi: hotový díl (ukázka i `.mcad`) nese geometrii ploch vazeb, vazby postupového nástroje 92 → 0,06 s, převzetí 102 dílů 0,5 s (`w28rychlost/mate-faces.ts`); v prohlížeči `stav` hned po otevření 130 → 1,3 s |
| VE28-16 | Rychlý list velké sestavy (48 součástí s lopatkami: 565 s, z toho 400 s zakrývání čar) | list pod 3 min, kresba stejná | rozpracováno (mez pro 48 součástí splněna): políčka sítě seřazená podle hloubky, opakované díly se čtou z jádra jednou, křížení čar bez množin. 1. 1. 2027, Střední část motoru (48 součástí), jedno měření před/po při zátěži 8–11: otevření a stav 189 → 122 s (procesor 191 → 118), první list s exportem DXF a SVG 23 → 15 s, dohromady 212 → 137 s. Disk turbíny (`dily/49.txt`), střídavě 3× při zátěži 6–9: list 48–89 → 33–37 s, procesor 50–83 → 30–33 s. DXF, objem a hmotnost stejné. Zbývá: list celého motoru ze všech podsestav se neměřil |
| VE28-17 | Velká sestava ze sdíleného odkazu na mobilu shodí stránku (majitel, iPhone, 31. 12.) | Safari paměť neprozradí a počítalo se s 8 GB: teď se mobil a tablet pozná, staví jediné jádro a po čtyřech dílech dostane čistou paměť; krátký odkaz nese hotové tvary dílů, příjemce nic nestaví | rozpracováno ve vydání 11. Vydání 12: tvary dostává i odkaz z agentního rozhraní stránky (`window.mcad.share`); textový program je posílal už dřív; karty mluví o „zařízení“ místo „počítači“. 2. 1. 2027: letadlo se 7 200 kusy projde na napodobeném mobilu otevřením, otáčením, výběrem i druhým otevřením, špička paměti 1,0–2,0 GB (dřív 3,3 GB); na skutečném iPhonu neověřeno. |
| VE28-18 | Při otevírání velkého sdíleného modelu bylo na mobilu vidět prázdné okno „Nový díl“, nikde průběh, a klepnutí začínalo nový díl (majitel, iPhone, 31. 12.) | karta přes celé okno: stažené MB, příprava zobrazení, Zrušit; spojení spadlé v půlce = srozumitelná hláška | hotovo na větvi vydání 12 (`components/cad/open-card.tsx`, `share.ts` `readBody`) |
| VE28-19 | Vydání, které mění výpočet tvarů, nutilo počítač po otevření odkazu nebo souboru stavět velkou sestavu celou znovu (motor: ~20 minut bez hmotnosti; mobil ne) | uložený obraz i hmotnost platí, díl se postaví z postupu až pro export, měření nebo kolize; malé sestavy se dál obnoví samy | hotovo na větvi vydání 12: motor 111 dílů / 3 558 kusů na počítači za 13 s |
| VE28-15 | Menší STEP dílů s tvarovými plochami: zapisovat jen potřebné body křivek (motor 175 MB, z toho body 85 MB a křivky v parametrech ploch) | motor pod 100 MB, tělesa po načtení nezávislou čtečkou platná, odchylka do 0,001 mm | stejné díly se už zapisují jen jednou (3 558 kusů = 111 těles); **HOTOVO – ve vydání 10; celý motor 175,7 → 69,6 MB, nezávislá čtečka: 3 558 těles, 0 neplatných, obálka 5 395,6 × 3 934 × 3 934 mm**: shodné body, křivky a obrazy se píšou jednou (`w28rychlost/step-compact.ts`), průsečnice úsporně i na volných plochách (`slim-brep.ts`, `slim-nurbs.ts`). Změřeno: plamenec vnější 14,8 → 1,8 MB, výstupní skříň 9,4 → 1,7, střední skříň 10,3 → 5,3, disk NTT 9,9 → 4,6, kuželové kolo 6,9 → 3,0; nezávislá čtečka 0 neplatných i přesnou kontrolou, objem na 9 číslic a obálka shodné. Celý motor jen úsporným zápisem 175,7 → 103,8 MB (3 558 těles, 0 neplatných); se zjednodušením křivek ještě nezměřen. Vynechat křivky v parametrech ploch nejde: těleso pak neprojde přesnou kontrolou. Zbývá: spustit motor (`export step` nad Proudový motor.mcad, limit aspoň 5 000 s) a čtečku, e2e s prohlížečem |
| VE28-06 | Stálé měření těchto cílů před každým nasazením, zhoršení nasazení zastaví | měřítka běží v kontrole a mají uloženou historii | hotovo, na webu (vydání 8): velikost startu, paměť a čas velké sestavy v kontrole větve i před nasazením |

**Od 29. 12. 2026 má VE28-10, 08, 13, 02, 11, 12, 09 přednost před bezvýkresovou dokumentací** (majitel: zaseknutá velká sestava zákazníka naštve).

Pořadí: změřit dnešní stav proti VE28-01, 02 a 05 (server není potřeba) → SV28-A → VE28-04 a 07 → spuštění pro prvních 15 lidí → SV28-B → VE28-03. Výběr stroje až podle změřených hodnot.

## Správa licencí v CRM (AD28, zadání majitele 28. 12. 2026) – mění TA28 a „Kdo co vidí“
Přihlášení v MNCADu je **jen pro zákazníky**. Majitel se tam kvůli správě nepřihlašuje: licence, firmy a administrace jsou v CRM
Mnástrojárny v nové záložce **MNCAD**. Z kancelářské části se mění jen tato záložka, na nic jiného se nesahá.

| Bod | Co | Hotovo, když | Stav |
| --- | --- | --- | --- |
| AD28-01 | Záložka **MNCAD** v CRM, jen pro super admina | obchodník a zaměstnanec ji nevidí a přímá adresa i požadavek na server je odmítne | **hotovo**, na webu od vydání 25; odmítnutí ověřeno i přímo poslaným požadavkem (i pro „plný přístup“) |
| AD28-02 | Nová licence: firma, tarif, počet lidí, platnost; vydání, výměna a zrušení klíče (klíč se ukáže jednou) | zákazník klíč zadá v MNCADu a licence platí | **hotovo**, na webu od vydání 25 |
| AD28-03 | Přehled firem a lidí, spotřeba, platby, kontakt pro platby, blokace s důvodem, ceník tarifů | vše, co mělo umět rozepsané `admin.tsx` | **hotovo**, na webu od vydání 25 |
| AD28-04 | Zatížení serveru (VE28-07) a počty hlášení chyb | čísla sedí s databází MNCADu | počty hlášení a minuty výpočtu **hotové**; zatížení čeká na server (VE28-07) |
| AD28-05 | Oddělené databáze: záložka volá databázi MNCADu jen ze serveru CRM, úzkými funkcemi pro správu a vlastním tajným klíčem jen pro ně; zákaznická data CRM do MNCADu nejdou a obráceně, každý zásah má zápis kdo a kdy | klíč není v prohlížeči ani v repozitáři; únik klíče neotevře modely zákazníků | **hotovo**: `cad_billing_admin_*`, klíč `MNCAD_ADMIN_KEY` jen na serveru CRM, záznam změn |
| AD28-06 | Z MNCADu odstranit obrazovku správy a řádek správce v `admins` jako podmínku správy | na webu MNCADu není cesta ke správě ani pro přihlášeného | **hotovo** |
| AD28-07 | **Hlavní vypínač placené verze v záložce MNCAD v CRM** (majitel 28. 12.). Vypnuto = dnešní stav: nikdo se nepřihlašuje, web, plugin i MCP se chovají beze změny a o placení nikde není zmínka, i když server, účty a tarify jsou už nasazené. Zapnuto = platí hned, bez nového sestavení a nasazení: větší sestavy a další placené věci chtějí přihlášení. Stav se čte za běhu z jednoho místa a stejně ho vynucuje server; konstanta v kódu (`BILLING_READY`) být podmínkou nesmí | e2e vypnuto = žádný rozdíl proti dnešku (PC, mobil, MCP); zapnutí a vypnutí se projeví do 1 minuty i na otevřené stránce; rozdělaná práce se nikdy neztratí ani nezamkne; nedostupný vypínač = chová se jako vypnuto, placený výkon serveru se bez licence nevydá | **hotovo** pro web, na webu od vydání 25: v místní zkoušce se zapnutí promítlo do 36 s a vypnutí do 43 s. MCP a plugin o licencích nevědí, chovají se beze změny; větší sestavy se naváží se serverem (`cad_billing_take_compute`) |
| AD28-08 | Vrátit chybně přiřazenou platbu zpět (nález z přejímky 28. 12.) | období firmy se vrátí přesně, zásah je v záznamu | **hotovo**, na webu od vydání 25 |

Neomezené použití MNCADu pro majitele zůstává: běžný účet s vlastní neomezenou licencí vydanou v CRM.

## Zkouška proudovým motorem a další kroky (MO28, zadání majitele 28. 12. 2026)
Pořadí určil majitel: nejdřív motor (textem a potom jen klikáním), opravy, pak plugin, potom příprava pro 10–15 lidí a obří sestavy, nakonec 3D tisk.
Rozměry jsou vymyšlené, v měřítku velkého dvouproudového motoru; nejde o podklady skutečného výrobce.

| Bod | Co | Hotovo, když | Stav |
| --- | --- | --- | --- |
| MO28-01 | Motor textem (CLI z webu, jako cizí agent): podsestavy ventilátor, nízkotlaký a vysokotlaký kompresor, spalovací komora, turbíny, hřídele, skříně, výstupní tryska | celá sestava bez nechtěných kolizí, STEP dílů i sestavy po znovunačtení platný | rozpracováno: 111 dílů a celá sestava textem postavené; zbývá nízkotlaká turbína, výkresy sestav a závěrečný běh s vydanou verzí |
| MO28-02 | Tentýž motor jen v prohlížeči myší a klávesnicí, bez konzole a skriptů | stejný rozsah jako MO28-01 a seznam všeho, co bylo při klikání nepříjemné | rozpracováno: první podsestava vyklikaná celá (`website/testdata/proudovy-motor/klikane/`): 8 různých dílů, 52 kusů, 7 vazeb, 1326 dvojic bez průniku, kusovník, výkres sestavy a nosiče ložiska, STEP, PDF, DXF; e2e `cad-w28-klikani`. Druhá podsestava: nízkotlaký kompresor (`Nizkotlaky_kompresor.mcad`), 8 různých dílů, 422 kusů, 6 kruhových polí, 88 831 dvojic bez průniku, výkres s řezem, STEP, PDF, DXF; díly jsou umístěné souřadnicemi bez vazeb jako v textové verzi. Třetí podsestava: střední část (`Stredni_cast.mcad`), 3 různé díly, 48 kusů, kruhové pole 46 lopatek, 6 vazeb (ukotvení, 3× souosost, 2× vzdálenost), 1128 dvojic bez průniku, výkres s řezem, kusovníkem s čísly výkresů a vyplněným razítkem (MS-09, rev. A), STEP, PDF, DXF; díly vložené rovnou na počátek sestavy. Zbývá devět podsestav a celek Čtvrtá podsestava: pohon příslušenství (`Pohon_prislusenstvi.mcad`), 15 dílů, 24 kusů, 50 vazeb včetně převodů kuželovým a čelním soukolím, bez průniku, výkres s kusovníkem, STEP, PDF, DXF. Pátá: spalovací komora (`Spalovaci_komora.mcad`), 4 díly, 25 kusů, 8 vazeb včetně Tečně, bez průniku, výkres s řezem a kusovníkem, STEP, PDF, DXF. Samostatné výkresy výstupní lopatky obtoku, skříně ventilátoru a střední skříně prohlédnuté, nálezy MO28-113 až 115. |
| MO28-03 | Porovnání STEP z obou cest: objem, těžiště, rozměry, počet dílů, poloha | shoda v mezích přesnosti jádra, rozdíly vysvětlené | rozpracováno: 5 dílů (lopatka, disk, kužel, hřídel, přední nosič ložiska) má ve STEP z obou cest stejný objem, těžiště i obálku na 0,001 mm (mm³), čteno nezávisle přes OCP; redukční pouzdro, ložisko 6030 a šroub textový protějšek nemají. Nízkotlaký kompresor: všech 8 dílů shodných na 0,001 mm³ a 0,001 mm; sestava 233 738 193,008 × 233 738 193,007 mm³, těžiště X 1663,917, obálka 693 × 1510 × 1510 mm, hmotnost 863,73 kg z obou cest. Střední část: skříň ventilátoru a výstupní lopatka mají objem, těžiště i obálku shodné na 0,001; střední skříň 296 015,50 cm³ v MCADu z obou cest; v STEP sestavy je všech 48 těles shodných (objem, u střední skříně povrch, a těžiště), obálka 1690 × 3440 × 3440 mm, hmotnost 3 484,54 kg z obou cest. Přímý integrál OCP je na střední skříni nespolehlivý (podle přesnosti 273 až 292 tisíc cm³), proto se tam bere síť (295 640 až 295 751 cm³, tedy o 0,1 % méně než MCAD) a povrch. Zbývají ostatní díly motoru Pohon příslušenství (24 těles, 16 325,69 cm³, 71,99 kg) a spalovací komora (25 těles, 20 749,44 cm³, 171,46 kg): STEP z obou cest čtený přes OCP nemá na žádném tělese rozdíl v objemu ani těžišti (na 0,01). |
| MO28-04 | Výkresy dílů, podsestav a sestavy: PDF, DXF, DWG, kusovník, pozice | prohlédnuté obrazem, bez překryvů a chybějících kót | |
| MO28-05 | Tolerance všech druhů: ISO uložení, úchylky, meze, obecné, všech 14 geometrických s modifikátory a základnami, drsnosti, hrany, svary, závity, ozubení, tepelné zpracování | každý druh na výkrese zobrazený správně, textem i klikáním | |
| MO28-06 | Namáhání: statické, odstředivé, vlastní frekvence, opakované (únava), teplota; pohyb a kolize rotoru | co MNCAD umí, sedí s ručním výpočtem; co neumí, je zapsané jako mezera | rozpracováno: odstředivé namáhání hotové – samotné `otáčky` bez podpory, souměrný disk na výseku (1 zub), nevyvážený díl odmítnut; proti vzorci do 2 %; disk nízkotlaké turbíny 1. stupně 88,8 kg / 118 drážek při 3500 ot/min 146 MPa, bezpečnost 7,1, 91 s (dřív odmítnut). Tah lopatek hotový: opře se o boky drážek, stačí plochy jedné drážky, shoda s ručně zadaným tlakem; týž disk s lopatkami 0,252 kg 193 MPa, bezpečnost 5,35, 77 s. Zvětšení poloměru zvlášť (`u.radial`); velký výsek se srovná s hrubší sítí. Barevná mapa ukazuje celý disk. Únava (20 000 rozběhů: bezpečnost 2,29) a rovnoměrné ohřátí o 400 °C (poloměr +2,20 mm, z toho ohřátí 2,03 mm podle vzorce) na témže disku vyzkoušené. Ostrý roh šesti disků nízkotlaké turbíny u R185 zaoblen R20 (všech šest se postaví; disk 1. stupně 88,836 kg, bez lopatek při 3 000 ot/min 107 → 93 MPa, špička se přesunula z rohu na náboj; číslo ještě není ustálené, proti hrubší síti rozdíl 18 %). Zbývá: tentýž disk na jemnější síti a s lopatkami, nerovnoměrná teplota disku, pevnost materiálu za tepla, kmity ztužené otáčkami, pohyb a kolize rotoru |
| MO28-07 | Hlášení: každá chyba ze zkoušky dojde sama do Supabase, stáhne se, opraví s testem a uzavře | seznam nálezů × hlášení bez chybějícího řádku | rozpracováno: hlášení chodí sama, chyby ze zkoušky se opravují průběžně; závěrečný běh naostro zbývá |
| MO28-08 | Chyběl výpočet pevnosti a únavy dílů – napětí, průhyb, bezpečnost, počet cyklů | příkaz `pevnost` (statika, tlak, moment, otáčky, tíha, ohřátí, únava, vlastní kmity) a okno Nástroje › Analýza › Pevnost s barevnou mapou; ruční příklady sedí (konzola 120 MPa, 0,381 mm) – `w28pevnost/*`; nic neříká „ověřeno“, jen podklad pro návrh | hotovo textem, okno se zkouší |
| MO28-09 | Hustoty běžných leteckých a žárupevných slitin (Inconel 718 a 625, 36NiCrMo16), aby sestava měla hmotnost | hmotnost motoru bez otazníku | **hotovo** Inconel 718 a 625; 36NiCrMo16 je ocel |
| MO28-10 | Automatický výkres: kóty kuželových ploch a falešná hláška, že díra v geometrii není | výkres skříně motoru bez ručního dokótování kuželů a bez falešné hlášky | hotovo: kuželová skříň se okótuje sama (Ø obou konců, délky, řez), falešná hláška se neopakuje; ověřeno 30. 12. 2026 |
| MO28-11 | Výkres skříně s řadou příčných děr se nedopočítal ani za 5 minut | zakrytí čar podle jemné sítě, čáry zůstávají přesné; shoda s přesným výpočtem v testu; skříň 41 s | **hotovo** |
| MO28-12 | Popisy děr na rotačních dílech: slepé díry z druhé strany měly výšku každé díry zvlášť, 22 příčných děr „10× Ø34“, dvě příruby „80× Ø11“ | pohled ze strany ústí, jeden popis na řadu a na každou roztečnou kružnici, kontrola kót ho uzná | **hotovo** |
| MO28-13 | Stěna z jedné křivky skici vzniká jako desítky válcových plošek (profilové žebro 102 ploch, střední skříň 2 526): pomalé průniky, výkres skříně se nedokončí, STEP není hladký | jedna hladká plocha na křivku u nových dílů; staré projekty beze změny; výkres střední skříně do 2 minut | **hotovo** – nová křivka je jedna plocha plynulá i v zakřivení (C2); starší projekty zůstávají z oblouků (textem `oblouky`) |
| MO28-14 | Výkres dlouhého hřídele: A0 skoro prázdné, dva stejné Ø144 po stranách příruby, odkaz přes šrafy | `výkres auto` dlouhý díl se stejným průřezem přeruší, když vyjde menší list nebo větší měřítko bez chybějící kóty (hřídel A0 → A2, tyč A4 1:1); stejný Ø jednou kótou „2× Ø“; odkaz míří jen do nakreslené části; čáry přerušení jen přes průřez | hotovo |
| MO28-15 | Jádro počítá objem, plochu a těžiště těles z hladkých křivek nepřesně (lopatka 0,01–29 %, i díly ze STEP) → špatná hmotnost | vlastní přesný výpočet po hladkých úsecích: shoda s přesnou hodnotou na 8 míst, rychlost jako jádro | **hotovo** |
| MO28-16 | Oblouk obrysu v kruhovém poli (lopatka kola) měl popis bez počtu („R80“ místo „6× R80“) | počet z pole v popisu | **hotovo** |
| MO28-17 | Přenos těles přes obnovu jádra a skrývání podle sítě u velkých sestav | tělesa se přenesou přesným zápisem, skryté díly se poznají ze sítě | **hotovo na větvi** |
| MO28-18 | STEP: hrana hladké plochy s rovinou měla mezeru (rovina bez vlastního zápisu křivky) | průsečnice se zpřesní i proti rovině | **hotovo na větvi** |
| MO28-19 | Šablonování občas spadlo na bezvadných profilech (srovnání začátků v jádře) | profily se stejným dělením se spojí přímo, výsledek musí projít přesnou kontrolou | **hotovo na větvi** |
| MO28-20 | Sjednocení ploch mohlo vrátit neplatný tvar (drážka rotací kružnice v kotouči) | když rychlé měření nesouhlasí, rozhodne přesný objem i přesná kontrola platnosti | **hotovo na větvi** |
| MO28-21 | Šablonování zkroucené lopatky dalo „platné“ těleso se zlomkem objemu; křivka křížící sama sebe se nehlásila | začátky a směr profilů srovná program, u smyčky varování s místem X, Y | **hotovo na větvi** |
| MO28-22 | Výkres: Ø726,8 odmítnut jako duplicita Ø726 | popis patří nejbližšímu průměru | **hotovo na větvi** |
| MO28-23 | Výkres: kóta R velkého poloměru na krátkém oblouku vedla mimo list (přesah až 782 mm) | krátký odkaz přímo z oblouku | **hotovo na větvi** |
| MO28-24 | Falešné „Výsledek operace neodpovídá nástroji“ u hladkých těles (dvě různá měření objemu) | obě strany přesným výpočtem | **hotovo na větvi** |
| MO28-25 | Návrh kóty polohy vedl k bodu mimo díl (výseč velkého válce) | opora jen uvnitř obrysu dílu | **hotovo na větvi** |
| MO28-26 | Výkres složitého dílu trvá minuty až půl hodiny (kótuje se každý formát, i když se díl nevejde; přeplněný list se zkouší posouvat) | kótuje se jen vhodný formát, stejný list jednou, rychlejší kontrola překryvů: buben kompresoru z více než 30 min na 1,5 min | **hotovo na větvi** |
| MO28-27 | STEP lopatky s válcovou plošinou se nezapsal (hrana průniku 0,003 mm vedle, půlení úseků se zaseklo) | bod na zlomu křivky přesně, zpřesnění všech hran a třikrát rychleji | **hotovo na větvi** |
| MO28-28 | Kóta z řady Ø skončila mimo list, když bylo na listu plno | kóta mimo list je vždy horší než poloha na listu | **hotovo na větvi** |
| MO28-29 | Dlouhý rotační díl s desítkami drážek (buben, hřídel): 180 kót na jednom listu = desítky překryvů | Délky od čela souřadnicově v jedné řadě, průměry nad pohledem a ve vnořených řadách, žádný rozměr nezmizí | hotovo (`src/cad/w28motor/ordinate-rows.ts`) |
| MO28-33 | Skříň s děrami v zadní stěně: automatický výkres nepřidal pohled zezadu, export odmítnut | Poslední možnost výběru pohledů je pohled zezadu | hotovo |
| MO28-34 | Kóta bez volného místa (úzký úhel v patce lopatky), dokud neuhne sousední | Kóta a soused se přesunou spolu, oblouk úhlu po 2 mm | hotovo (`src/cad/w28motor/yield-dims.ts`) |
| MO28-35 | Výkres disku se 72 drážkami trval 6–19 minut | Natočené výskyty pole a oblouky pohledu se počítají jednou | hotovo (373 → 92 s bez zrychlení oblouků) |
| MO28-36 | Profil opakované drážky (stromečková patka) se kótuje v obrysu disku přes sebe | Jeden výskyt pole v detailu ve větším měřítku, kóty od osy drážky, list bez překryvů | hotovo (detail 2:1 až 5:1, šířky přes osu, úhly jen na jedné straně; zkontrolováno na obrázku) |
| MO28-37 | Díl, který má venku jen kužely (gondola, tryska), se bral jako hranatý a řez vedl mimo osu | Vnější kužel je rotační plocha jako válec | hotovo |
| MO28-38 | Kulička měla dvě kóty „34“ a třetí směr chyběl; klec ložiska dostala zbytečné R vedle Ø a chyběla poloha oken | Koule jednou kótou SØ v jednom pohledu; válec s okny je pořád celý válec | hotovo |
| MO28-39 | Disky 45 a 64: chybějící úhel a zbytečný třetí pohled | Boky různých drážek ležící náhodou skoro v jedné rovině se nespojují; osou disku je i vývrt; hodnota úhlu přes hranu si najde jiné místo | hotovo |
| MO28-40 | Zámek lopatky (stromeček) měl na 20 mm žebřík 27 souřadnic | Drobný souměrný profil dostane detail se šířkami přes osu souměrnosti a úhly boků | hotovo |
| MO28-41 | Plášť z pěti kuželů s malými zlomy: horní obrys se bral jako náhrada křivky, čtyři vnější Ø nešly okótovat; R u výřezu přes čáru | Řetěz úseků, jehož všechny zlomy jsou rohy tělesa, jsou skutečné hrany; poslední překryvy si `výkres auto` odsune samo místo rady | hotovo |
| MO28-42 | Tenký plášť s mnoha kužely: 14 svislých Ø vedle sebe je úplné, ale špatně čitelné | profil v tabulce (poloha X, Ø vně, Ø uvnitř) nebo vnější Ø + tloušťka stěny | hotovo na větvi 30. 12. 2026 |
| MO28-43 | STEP podsestavy s natočenými lopatkami po načtení neprošel přesnou kontrolou, i když STEP samotné lopatky byl v pořádku | Zpřesnění průsečnic se počítá v souřadnicích dílu, platí tedy i pro díl vložený a opakovaný v sestavě; test `w28motor/step-placed` | hotovo |
| MO28-44 | `řez XZ místo předního` (běžná čeština, 2. pád) program odmítl | pohledy se čtou i ve 2. pádě (předního, horního, levého…) | hotovo |
| MO28-45 | Skříň s kuželem a řadou otvorů: objem modelu a uloženého STEP se lišil o 0,025 % (jádro integruje podle polohy švu) | válec nebo kužel s otvory se v takovém tělese měří po hladkých úsecích; test `w28motor/objem` | hotovo |
| MO28-46 | Výkres sestavy z rotačních dílů: celkový rozměr 1600 bez Ø | kruhová obálka sestavy se kótuje jednou jako Ø; test `w28motor/asm-round` | hotovo |
| MO28-47 | Odkaz pozice vedený přesně po ose souměrnosti splývá s osou | odkaz ležící na ose se nepoužije, vybere se místo vedle | hotovo |
| MO28-48 | Podélně říznutá žebra a ramena jsou v řezu šrafovaná | ISO 128-3: žebro říznuté podél se nešrafuje | hotovo na větvi 30. 12. 2026 |
| MO28-49 | Výkres sestavy se 46 šablonovanými lopatkami spotřeboval přes 6 GB paměti a jádro v pohledech lopatek vynechávalo kus obrysu (i na výkresu samotné lopatky) | obrys volných ploch počítá MCAD sám, sestava s volnými plochami se kreslí po dílech, kóty paty vedou od rovinných ploch a osy místo od oblého kraje | hotovo (w28motor/free-outline, mesh-hide, dim-freeform freeAxes) |
| MO28-50 | Vnější průměr kruhového pole, jehož konce nejsou kruhové (špičky lopatek), se kótuje jako dvě délky 3240,42 / 3273,58 | jedna kóta Ø podle největšího poloměru | hotovo na větvi 30. 12. 2026 |
| MO28-51 | Kontrola STEP celého motoru hlásila „neodpovídá: Skříň“, ale neřekla proč | hláška říká, co nesedí (počet těles, objem model × soubor, neplatné těleso); příčinou byl objem podle polohy švu, opravený v MO28-45 (všech 111 dílů ze souboru sedí) | hotovo |
| MO28-52 | Kóta přejela přes poznámku nad razítkem a kontrola hlásila 0 překryvů | kontrola listu poznámku hlídá a `výkres dokótovat` po jejím doplnění kótu nebo pohledy odsune; test `w28motor/rim-note` | hotovo |
| MO28-53 | Zabroušená špička lopatky (hrana hladké plochy na válci) byla v pohledu lomená čára, poloměr R1619,5 nešel okótovat | hrana na válci viděném v ose je jeden přesný oblouk; test `w28motor/rim-note` | hotovo |
| MO28-54 | Úhlová kóta se při překryvu nikdy neodsunula, výkres střední skříně zůstal pracovní | hodnota se posune podél oblouku nebo na jiný poloměr; test `w28motor/angle-move`; střední skříň 0 překryvů | hotovo |
| MO28-55 | Popis děr zůstal přes čáru jiné kóty po `výkres kótovat` a `výkres doplnit kóty`, uklidil ho jen `výkres dokótovat` | úklid běží po každém kótování; test `w28motor/kotovat-uklid` | hotovo |
| MO28-56 | Dlouhý název dílu se v kusovníku na výkrese uřízl („…NTK 3. stup…“) | písmo se zmenší až na 2,2 mm, krátí se teprve potom; test v `drawing.test.ts` | hotovo |
| MO28-57 | V řezu sestavy mířil odkaz pozice do dutiny skříně, ne do její stěny | odkaz míří do přeříznuté (šrafované) plochy, u tenké stěny na viditelnou plochu; test `w26vykres/asm-sheet` | hotovo |
| MO28-58 | V čelním pohledu velké sestavy je hrana lopatky rozpadlá na čárky a tečky (zakrytí podle sítě u plochy skoro rovnoběžné se směrem pohledu) | hrana je celá, nebo žádná; test na zkroucené lopatce | hotovo na větvi 30. 12. 2026 |
| MO28-59 | Rotační díl s desítkami průměrů (buben rotoru: asi 45 průměrů a 90 délek na jednom řezu) se nečte: opakované drážky do detailu s popisem „9×“, zbytek obrysu do tabulky bodů (číslo bodu, Ø, délka od základny), v řezu jen hlavní rozměry a uložení | buben okótovaný úplně, bez překryvů a na A1 nebo menším listu; čtení nejvýš 25 kót v jednom řezu | hotovo na větvi 30. 12. 2026 |
| MO28-60 | Čelní pohled podsestavy Výstup: kružnice trysky ležící za žebry nejsou zakryté a čáry žeber přejíždějí přes okraj náboje (zmenšený model o dvou dílech se kreslí správně, chyba je vázaná na skutečný díl) | zakryté čáry chybí, žebro končí na okraji náboje; test | hotovo na větvi 30. 12. 2026 |
| MO28-61 | Osy desítek paprskových děr v čelním pohledu (spalovací komora) se sbíhají až do středu a pohled je nečitelný | osa díry přesahuje jen její obrys, střed zůstává volný | hotovo na větvi 30. 12. 2026 |
| MO28-62 | Vysoká úzká podsestava (pohon příslušenství 0,5 × 0,6 × 2 m) skončí v 1:5 na skoro prázdném A0 | menší list s měřítkem 1:10, detaily převodů zvlášť ve větším měřítku | hotovo na větvi 30. 12. 2026 |
| MO28-30 | Kóty mezi pohledy zasahovaly do sousedního pohledu, i když bylo na listu volno | automatický výkres pohledy rozestoupí (formát i měřítko zůstanou) | **hotovo na větvi** |
| MO28-31 | Věnec děr zakrytý druhou přírubou (72× Ø13) dostal desítky souřadnic jednotlivých děr | roztečná kružnice a jeden popis s počtem a stranou i v pohledu z druhé strany | **hotovo na větvi** |
| MO28-32 | Text rozšířený závorkou a úhel u velkého dílu zůstaly přes čáru | posouvají se i tyto kóty, úhel zkouší i větší oblouky | **hotovo na větvi** |
| MO28-63 | Hodnocení listu hlásí 1 překryv, souhrn běhu `overlaps=0` (střední skříň) | obě místa počítají překryvy stejně | hotovo na větvi 30. 12. 2026 |
| MO28-64 | Hodnocení po `výkres auto` radí znovu `výkres auto` | rada vede ke změně: co přesně zvětšit nebo přesunout; stejný příkaz se neopakuje | hotovo na větvi 30. 12. 2026 |
| MO28-65 | Jediný detail se jmenuje C, písmeno B chybí | po vyřazení detailu se písmena přečíslují, řezy a detaily jdou po sobě | hotovo na větvi 30. 12. 2026 |
| MO28-66 | Kóty Ø1514,638 a 316,079 a šrafovaná žebra v podélném řezu | kóty z kuželů nejvýš na setinu nebo přes úhel; žebra a vzpěry podélně nešrafovat | hotovo na větvi 30. 12. 2026 |
| MO28-67 | Skříň ventilátoru: A0, 86/100, odkaz „72× Ø13“ vede přes celý pohled | odkaz krátký, list ≥ 95/100 | odkaz krátký, hotovo na větvi (vydání 8), list 90/100; zbývá detail drobných kót 20 mm, 3D náhled a rozlišení přední / zadní příruby u dvou skupin 72× Ø13 |
| MO28-68 | Výstupní skříň turbíny: 11 svislých Ø, pět kót se nevešlo, list je pracovní | tabulka bodů i tady, list hotový | **hotovo** na větvi: A1, 96/100, HOTOVO pro výrobu |
| MO28-69 | Střední skříň: jedna svislá kóta 500 bez Ø; čísla pozic turbíny a kompresoru nejdou po sobě | Ø u všech průměrů, pozice popořadě | rozpracováno: kusovník neřeže názvy, písmena v detailu obrysu se nepřeškrtávají, detail v 1:1; zbývá pořadí pozic na listech sestav |
| MO28-70 | Číslo výkresu dílu bez zakládání listu: příkaz `číslo "MD-001"` | kusovník motoru je bez upozornění na chybějící čísla | hotovo: cs / en / de, skript ho přenese, 111 dílů motoru má číslo |
| MO28-73 | Celý motor vydanou verzí z webu, bez zásahu člověka | bez chyby, bez průniku, STEP platný v nezávislé čtečce | hotovo: 111 dílů, 12 podsestav, 3 558 kusů, 0 průniků, 57 min na 4 jádrech; podsestavy ve čtečce OCP bez vadného tělesa |
| MO28-74 | Díl s volnými plochami: list si sám napíše „Tvar dle 3D modelu“; díl kótovaný souřadnicemi nedostane falešnou výtku „dlouhý díl stojí“ | poznámka po `dokótovat` i `výkres auto`, výtka jen podle skutečné šířky pohledu | hotovo |
| MO28-80 | Dvě kóty na jedné čáře se poznají a rozejdou; `SØ` se měří; dlouhý díl s přerušením má správné měřítko; osa rotační plochy s výstupkem a svislý Ø už nejsou výtka; poznámka „Tvar dle 3D modelu“ nevleze do kóty | | hotovo – koule, tryska, hřídel, disk i lopatka 100/100, testy `shared-line` |
| MO28-81 | Zbytek nálezů z výkresů motoru: rozváděcí lopatky „kótujte ručně“, středové značky na kouli, menší formát u dlouhého hřídele, směr šraf sousedů, pořadí pozic, „Kreslil“ a revize ze sestavy do dílů | | částečně: „Kreslil“, zákazník a projekt se z razítka sestavy přenesou na díly i podsestavy (`sharedStamp`); ostatní zbývá |
| MO28-82 | Kontrola objemů a hmotností (přání majitele 30. 12.): textem i ručně modelované díly, proti nezávislému čtení STEP a hustotě materiálu | rozdíl objemu do 0,01 %, hmotnost do 0,1 %, obě cesty stejně; skripty `website/testdata/proudovy-motor/objem.py` (síť) a `objem-presne.py` | částečně: všech 111 textových dílů má tvar správně, 4 klikané díly mají stejný objem i hmotnost jako textové. Zbývá nezávislé čtení klikaných a dva nálezy níže |
| MO28-83 | Díl nad 2 000 ploch hlásí objem a hmotnost jen odhadem ze sítě (9 dílů motoru, rozdíl do 0,17 %; disky NTT) | v `build.ts` `shapeResult` větev `big`: když to není `light` a ploch je rozumně, měřit `splineMass`/jádrem s časovým limitem (disk 2 033 ploch jádro zvládne), síť jen jako nouze; stejně pro těžiště a setrvačnost; pozor na `approx`, golden soubory a uložené tvary | hotovo – disky VTT 1, 2, NTT 1 a kuželové kolo sedí s nezávislým výpočtem ze STEP na všechna vypsaná místa; díl z postupu do 10 000 ploch, import a lehká komponenta dál rychlým odhadem; test `big-volume` |
| MO28-84 | Hliníkové slitiny mají jednu hustotu 2,70: 7075 má být 2,81 (hmotnost o 4 % nízká), 2024 2,78 (3 %), odlitek AC-42100 2,68 | třídy podle přesného označení jako u niklu (MO28-09): `lib/mesh-metrics.ts` MATERIALS, `agent-strict.ts` classOf, tabulky `w28teplo/material.ts` a `w28pevnost/material.ts`, překlady, test jako `nikl.test.ts`; obyčejný „hliník“ a 6082 zůstanou 2,70 | hotovo – hustota podle značky slitiny, druh zůstává hliník (`w28motor/alu-density.ts` + test); platí i pro plech ve 2D, svary a výpočty |
| MO28-99 | Řady kót od nejkratší u obrysu po nejdelší venku (ISO 129-1); formát rotačního dílu se dvěma pohledy se nehlásí jako velký neprávem | čep a hřídel motoru 100/100, žádný nový překryv | **HOTOVO** – `w28vykresy2/nested-rows.ts`, test; čep VTK a vysokotlaká hřídel 93 → 100/100 |
| MO28-71 | `výkresy dílů` kreslí stejný strojařský list jako `výkres auto` (dřív prostý pohled bez řezů a dokótování → výkres sestavy se odmítl vydat) | sada výkresů podsestavy jedním během bez ručního zásahu | hotovo: gondola 5 listů za 40 s, díly 100/100 |
| MO28-72 | List sestavy volí nejmenší formát, na který se v daném měřítku vejde (gondola 1:50 stačí A3, volí A2); pozice v řadě podle čísel | A3 a 100/100 | |
| MO28-85 | Opravy z klikání (větev `claude/w28-klikani`) ověřit v novém sestavení webu: Dokončit skicu mimo posuvný pás, pohled po skice a prvním tělese, pohled na hřídel od konce, osa rotace a pole, díry z opačného konce, neznámé ložisko, klik na rovinu ve stromu, přejmenování | každá oprava vyzkoušená kliknutím a snímkem, na PC i telefonu | hotovo na PC: vše vyzkoušeno kliknutím v sestavení 31. 12. (při tom opraveny dvě chyby: formulář rotace ukazoval osu Y místo X, pole u hřídele nabízelo osu Z). Na telefonu vyzkoušeny jen skica z roviny ve stromu a tlačítko Dokončit; ostatní na telefonu zbývá |
| MO28-86 | Šablonování: jedním klikem všechny skici v pořadí podle polohy; předvybraná poslední skica nesmí být profil 1 | lopatka ze 6 řezů bez ručního řazení | hotovo: tlačítko „Vybrat všechny podle polohy (N)“ ve formuláři; naposledy nakreslená skica se už nepředvyplní jako profil 1; `w28klikani/loft-order.ts`, test |
| MO28-87 | Vysvětlivka „i“ u pole říká jen „klepnutím se příkaz provede“; vedlejší tlačítka („Zadat osu odkazem“, „+ Přidat body klikem“) vypadají jako hlavní | vysvětlivka popíše funkci, hlavní tlačítko je ve formuláři jen jedno | |
| MO28-88 | Formulář díry ukazuje model před prvkem a nikde není vidět, kde díra bude | značka polohy a směru díry v modelu před potvrzením | |
| MO28-89 | Dvojklik a pravé tlačítko na název dílu ve stromu nic nedělá | přejmenování a nabídka dílu | |
| MO28-90 | Slepá díra má předvolený kuželový hrot, u disku to dalo +9,3 cm³ proti zadání s plochým dnem | dno díry je ve formuláři vidět bez rozbalování | |
| MO28-91 | Ložiska 6032–6040 (nově v tabulce) ověřit proti katalogu | rozměry potvrzené zdrojem | hotovo: všech pět souhlasí s řadou 6000 v katalogu výrobce |
| MO28-92 | Kuličková ložiska z katalogu (608, 6010, 6030 a dalších 20 velikostí) neprošla přesnou kontrolou tělesa, STEP nesl upozornění | všechny velikosti platné přesnou kontrolou | hotovo: kuličky drží klec místo čepů, 84 velikostí v testu |
| MO28-93 | Sestava: druhý klik na vybraný díl ve stromu zavřel panel, po vložení dílu zůstala karta předchozího dílu, ložisko z knihovny mělo v panelu druh „vyráběný“, kusovník uřízl sloupec hmotnosti | nic z toho při klikání nenastane | hotovo, hlídá e2e `cad-w28-klikani` |
| MO28-94 | Stupně volnosti u sestavy s poli: 24 stejných šroubů = 24 stejných odstavců | stejné kopie na jednom řádku s počtem | hotovo, s testem |
| MO28-95 | Strom sestavy: kopie z pole (22 lopatek, 24 šroubů) jsou samostatné řádky; skrýt, upravit počet nebo smazat celé pole jedním krokem nejde | pole je jeden sbalitelný řádek s počtem a hromadným skrytím | hotovo: pole je jeden řádek s počtem, rozbalí se šipkou, skryje, upraví, rozpojí a odstraní celé; Zpět funguje; hlídá e2e `cad-w28-klikani`. Pole z dokumentů uložených dřív zůstávají samostatné kusy, textový příkaz na úpravu hotového pole není |
| MO28-96 | Výkres sestavy: pozice 3 a 7 ukazují na díly schované uvnitř (pouzdro, ložisko), v pohledu zepředu jsou osy děr zakrytých kuželem, 52 kusů trvá 67 s; krok „Výkres“ u dutého dílu nedá řez, „Výkres auto“ ano | sestava se schovaným dílem má řez, osy zakrytých děr se nekreslí, dutý díl má řez i z kroku Výkres, čas pod 20 s | hotovo až na čas: nový výkres sestavy s dílem uvnitř jiného i dutého rotačního dílu má řez sám, pozice schovaného dílu se hlásí, osy zakrytých děr se nekreslí. Čas podsestavy ventilátoru klesl z 82 na 50 s (měřeno stejnou zkouškou se zátěží), cíl 20 s nesplněn – zbytek je MO28-100 |
| MO28-97 | Souosost nejde na díl z rotace křivky (kužel náboje) – panel hlásí, že nemá válcovou ani kuželovou plochu | osa rotační plochy nebo kruhové hrany jde vybrat pro Souosost | hotovo: souosost jde na kužel, anuloid i plochu z rotace křivky; táž příčina brala osu a úhel kužele i měření, informacím o ploše a přímým úpravám; test s jádrem a e2e |
| MO28-98 | Export STEP jedné lopatky (šablonování) trval v prohlížeči 50 s včetně otevření, ostatní díly 5–6 s | změřeno, co trvá, a pod 15 s nebo zdůvodněno | částečně změřeno: STEP lopatek kompresoru ze 3 řezů 1,2–3,2 s, sestava 422 kusů 39 s; velká lopatka ventilátoru ze 6 řezů znovu neměřena |
| MO28-100 | Výkres sestavy s lopatkami je pomalý: ventilátor 52 kusů asi 50 s, kompresor 422 kusů 62–75 s a řez dalších 19 s. Zbývá dohledání obrysu volných ploch, křížení čar a jemná síť v každém pohledu zvlášť | list ventilátoru pod 20 s, nebo zdůvodněno měřením | hotovo pro ventilátor: první list 46–56 s → 18,0 s na témže stroji (52 kusů, zkušební sada v Node). Celý rozdíl čar proti dřívějšku prohlédnut: žádná viditelná hrana nechybí, přibylo 38 mm obrysů lopatek, které se dřív přerušovaly. Cestou opravena chyba: hrana dlouhého hřídele prosvítala skrz pouzdro (test `long-shaft`). Kompresor znovu neměřen. Střední část trvá v prohlížeči 72 s, viz MO28-105 |
| MO28-101 | Kruhové pole v sestavě mělo vždy osu Z, i když je celá sestava kolem X; ve stromu byla jména polí uříznutá na konci, kde se jediné liší („… 2. stupně“) | osa podle posledního pole nebo prvního dílu, konec jména je vidět | hotovo, osa s testem |
| MO28-102 | Vložený díl se položí vedle sestavy, i když je kreslený na svém místě ve stroji; poloha se musí třemi poli vracet na 0 | vložení na počátek jedním klikem | hotovo: přepínač „Vkládat na počátek sestavy“ v nabídce Vložit díl (pamatuje se) a tlačítko „Na počátek sestavy“ v panelu komponenty, PC i mobil; testy `at-origin` a e2e `cad-w28-klikani` |
| MO28-104 | Změna vazby vzoru pole pohnula jen jedním kusem (1 lopatka ze 46 o 5 mm vedle) bez hlášení; stupně volnosti hlásily 271 místo 1, protože každý kus pole počítaly jako volný | kusy pole jdou se vzorem a nepočítají se jako volné | hotovo: `w28klikani/pattern-follow.ts`, platí pro přepočet vazeb (okno i text), panel polohy a úchop v modelu; rozpojené pole, kus s vlastní vazbou nebo odsunutý ze svého místa zůstává stát; s testy |
| MO28-105 | Velký díl s mnoha otvory je pomalý: střední skříň (244 ploch, 112 děr) – vysunutí, pole a dvě řady děr trvaly klikáním 177 s, první list sestavy 72 s. Profil v Node (stavba i list 228 s): opravy výsledku řezu (`findRepair`) 46 s, zkouška „začíná díra v materiálu“ 24 s (měří vzdálenost bodu od tělesa pro každou díru zvlášť), skryté hrany 26 s, řez listu 27 s | řada 72 děr do 5 s, list do 20 s, výsledek beze změny | rozpracováno, list do 20 s NESPLNĚN. 1. 1. 2027, střední skříň střídavě 3× před/po při zátěži 7–9: otevření a přestavba 73–75 → 42–46 s (procesor 65–71 → 42–44), list s DXF a SVG 101–117 → 78–94 s (procesor 101–107 → 76–85). Zkouška „začíná díra v materiálu“ 19–24 → 0,1 s (`hole-start.ts`), ověření řezu listu bez opravného kola 12,5 → 1,2 s (`half-cut.ts`), rozpoznání žeber 22 → 7 s, nástroje řady děr bez slučování jádrem (`join-apart.ts`); příprava nástrojů všech děr dohromady 0,3 s, celá řada 72 děr klikáním v prohlížeči se znovu neměřila. Shoda: 21 dílů motoru a Střední část – objem, hmotnost, plochy, hrany a DXF stejné. Zbývá: vyhodnocování kót asi 27 s, operace jádra, opravné kolo při sčítání pole asi 10 s. Cestou opraveno: export SVG výkresu kulatých dílů byl odmítnut „chybí čáry listu“ (hřídel, bubny, skříně, disky) – oblouk blízký půlkružnici se zapíše po čtvrtinách **2. 1. 2027, střídavě 3× před/po na jednom stroji (zátěž 5–7), otevření + první list + export PDF, SVG a DXF jedním příkazem: 105–118 → 73–86 s, procesor 118–131 → 87–93 s;** SVG a DXF jsou bajt po bajtu stejné, PDF se vykreslí stejně; SVG a DXF stejné i u dalších 15 dílů (měřeno před opravou středových křížů). Zrychleno: křížení a překryvy kót přes síť políček, neopakované zkoušky rozvržení (`w28rychlost/sheet-trials.ts`), kontrola úplnosti kót s pamětí, DXF a SVG zkušebních listů se neskládají. Cíl 20 s pořád NESPLNĚN: zbývá první vyhodnocení listu asi 25 s (rozpoznání žeber, jemná síť tělesa a poloviny, druhé promítnutí) a asi 14 zkoušek rozvržení po 1,5 s; další úspora by měnila volbu listu. První vyhodnocení rozebráno 2. 1. 2027 (procesor, celkem 32,1 s; při přetíženém stroji 2,3× déle): příprava žeber 12,8 s (stavba skříně bez žeber 5,8; rozdíl těles 7,0 včetně 1,1 s měření objemu), list 16,4 s (jemná síť celku 6,5 a poloviny 3,4; čáry pohledů asi 3,5; rozříznutí 1,4), kóty 2,9 s. Všechno jsou jednotlivá volání jádra na různých tělesech, nic se nepočítá dvakrát. Jediná nalezená rezerva je kopie tělesa pro síť bez staré sítě (asi 1,6 s); u dílu s natočenými kopiemi ale změnila souřadnice na posledním místě a pár trojúhelníků, proto se nepoužila a list zůstal beze změny |
| MO28-106 | Na dotyku nešlo skrýt pole ani díl ze stromu sestavy a potlačit, otočit nebo smazat vazbu – tlačítka se ukázala jen po najetí myší | tlačítka vidět na dotyku | hotovo, e2e `tel-pole`; výběr profilů šablonování a řez nového výkresu na mobilu prošly beze změny kódu (`tel-sablona`, `tel-rez`) |
| MO28-107 | Přidávaný profil ležící celý uvnitř tělesa hlásil jen „objem se nezměnil“, bez rady | hláška říká, co zvolit | hotovo: doplněno „zvolte operaci Odebrat“ (cs, en, de) |
| MO28-108 | Nápověda u nadpisu skupiny v panelu mluvila o šipce a neřekla, co klepnutí udělá | nápověda popisuje účinek | hotovo, s testem |
| MO28-109 | Seznam ploch pro vazbu u kuželového kola z48 (1156 ploch) trval 49 s | do 2 s | hotovo: 0,8 s (`w28klikani/entity-at.ts`, s testem) |
| MO28-110 | Převod soukolí se navrhl z průměrů děr (5 místo 2) | převod z počtu zubů | hotovo: `w28klikani/teeth-ratio.ts`, okno i text, s testem |
| MO28-111 | Čísla se vypisovala jako „-0,00“ | nula bez znaménka | hotovo, s testem |
| MO28-112 | Strom sestavy ukazuje stejně pojmenované komponenty bez čísla, výběr ve vazbě je čísluje (1) až (5) – nejde je přiřadit | stejné označení ve stromu i ve výběru | hotovo: `w28klikani/comp-labels.ts`, totéž číslo ve stromu, ve výběru vazby i v seznamu vazeb (výběr dřív počítal bez vybrané komponenty); test |
| MO28-113 | Výkres dílu: díra zadaná hloubkou 30 v přírubě silné 20 má popis „Ø13 ↧30“, i když prochází | popis „skrz“, když díra prochází celou stěnou; vidlice a příčné díry do dutiny zůstanou jednoznačné | hotovo: `w28klikani/through-wall.ts` pro popis i kontrolu kót; slepá díra (i s hrotem po vrtáku v tlustém dílu), vidlice a díra do dutiny zůstanou s hloubkou; `through-wall.kernel.test.ts`. Model ani STEP se nemění |
| MO28-114 | Výkres skříně ventilátoru a střední skříně nemá celkovou délku; výkres lopatky nemá řez profilem ani kóty zámku (132, 84) | celkové rozměry vždy na listu, lopatka s řezem profilu a kótami zámku | hotovo: celková délka má na listu přednost, vynesený průřez listem lopatky v prvním listu i z „Výkres auto“ (`blade-cut.ts`, `blade-auto.ts`), šířky zámku 84 a 132 (`flank-pairs.ts`); test s jádrem, listy skříní a lopatky prohlédnuty. U skříně ventilátoru se do prvního listu dál nevejdou délky 357,9 a 67,9 (program je vypíše jako vynechané) |
| MO28-115 | Odkazy děr vedou přes celý čelní pohled (druhá řada 72× Ø13, Ø800, 40× Ø11), nápis A–A se dotýká kóty 1170, úhly 3,91° leží na vynášecích čarách | odkaz jde nejkratší volnou cestou ven, nápisy se nepřekrývají | hotovo: popis uvnitř velkého pohledu (odkaz ven nad 100 mm), k zakryté díře vede odkaz i zvenku, nápis A–A má kolem sebe 1 mm, hodnota úzkého úhlu se posune mimo cizí čáry (`clear-angles.ts`); test s jádrem. Zbývá: jeden popis „10×“ žeber ve „Výkres auto“ střední skříně vede přes pohled |
| MO28-116 | První příkaz „stav“ po otevření střední části trvá v prohlížeči 87 s, i když je model hned vidět (příčina neověřena, nejspíš se staví přesná tělesa kvůli obálce) | do 5 s, nebo ukazatel průběhu | příčina změřena a opravena: soubor uložený z CLI nebo přes MCP nesl místo otisku tvarů náhradní „0.1.0-dev“, web proto hotové tvary neuznal a postavil všechny díly znovu; stav na to čekal. `cad-cli-build.mjs` teď vkládá stejný otisk jako web, hlídá `cli/build.test.ts`. Měření: spalovací komora v prohlížeči 58,8 s → 7,2 s (týž soubor, liší se jen otisk), střední část v CLI 160 s → 7,5 s. Po vydání, které mění výpočet tvarů, a u souborů z dřívějšího CLI se díly jednou postaví znovu (ukazatel průběhu to hlásí). Soubor z nového CLI se v novém webu otevře hned (malá sestava 0,3 s), objem i hmotnost sedí |
| MO28-118 | Proudový motor jako ukázka na úvodní stránce CADu **v řezu** (přání majitele 31. 12.) | motor se točí, řez jde posouvat a vypnout, plochy řezu barevně po podsestavách; na mobilu do 5 s a bez pádu; bez značky výrobce | hotovo, čeká na vydání 13: 3 558 kusů v 2,2 MB, posuvný řez s plnými plochami, dvě hřídele různou rychlostí, 11 částí k výběru, cs/en/de; otevření v napodobeném mobilu 4,7 s. Gondola překreslena z rovných úseků na hladké křivky (4 díly, hmotnost motoru 13 135 kg, 0 kolizí gondoly) |
| MO28-117 | Pád stránky při velké sestavě | rozlišit paměť MCADu a stroje | hotovo měřením: karta se střední částí má po otevření 1064 MB, při plném přepočtu nejvýš 1575 MB a bez souběhu nespadla. Dva pozdější pády zapsal systém jako nedostatek paměti stroje: prohlížeč měl v jednom případě 0,57 GB, souběžné sestavení a kontrola typů jiných větví přes 8 GB. Kompresor sám neměřen do konce (nejméně 1184 MB) |
| MO28-119 | Motor s převodovkou nakreslený druhým agentem jako třetí ukázka na úvodní stránce, v řezu (majitel 2. 1. 2027) | otáčení, řez a podsestavy na PC i mobilu cs/en/de; bez názvu a značky skutečného výrobce; počet dílů a hmotnost z modelu; 0 nevysvětlených průniků | otevřeno – čeká na soubor modelu od majitele (k dispozici je jen zpráva, ne model) |
| PL28-01 | Plugin a MCP server pro ChatGPT a Claude: dokončit, vyzkoušet a připravit podklady k odeslání | balíček připravený, odeslání dělá majitel ze svých účtů | rozpracováno: MCP server běží na Supabase projektu CADu a celá cesta (návrh, potvrzení, otevření v prohlížeči) je vyzkoušená; podklady srovnané s pravidly obou katalogů 1. 1. 2027, postup a texty v `PLUGINY-ODESLANI.md`; zbývá zkouška z účtů majitele, video, ověření firmy a odeslání. |
| 3T28-01 | Prostředí pro 3D tisk: orientace, převisy, podpory, tloušťka stěny, vejde se na podložku, materiál a čas, 3MF / STL, tolerance pro tisk | návrh, zkouška s uživatelským průchodem na PC i mobilu | hotovo na větvi `claude/w28-tisk`, čeká na vydání: okno 3D tisk a příkaz `tisk` / `print` / `drucken`, moduly `w28tisk/`; struna, pryskyřice a prášek, návrh polohy, podpory barevně na modelu i na podložce, kusy na podložku, přídavek na díry, 3MF a STL s kontrolou zpětným čtením; zkouška v prohlížeči PC, mobil a němčina. Skutečný tisk nezkoušen, čas a materiál jsou odhad |
| PN28-01 | Pohony podle norem ISO a jejich upevnění | rodiny v knihovně, přípojky, řádek kusovníku | hotovo na větvi `claude/w28-tisk`, čeká na vydání: rodiny v knihovně (`library/pneumatics.ts`, `pneu-tables.ts`). Válec se do sestavy vloží jako těleso a pístnice s vazbou Zdvih válce, v kusovníku je to jeden řádek. Pohony s vedením, bezpístnicové, kyvné, chapadla a snímač jsou obecný obrys; tabulku upevnění ISO 15552 je třeba ověřit v normě |
| PN28-02 | Rozvodiče, desky, ventilové lišty, cívky | rodiny v knihovně, přípojky, řádek kusovníku | hotovo na větvi `claude/w28-tisk`, čeká na vydání: `library/pneu-valves.ts`; styčné plochy ISO 5599-1 a ISO 15407-1, tělesa jsou obrys; rozteče NAMUR 24 a 32 mm je třeba ověřit ve VDI/VDE 3845 |
| PN28-03 | Úprava vzduchu | rodiny v knihovně, přípojky, řádek kusovníku | hotovo na větvi `claude/w28-tisk`, čeká na vydání: `library/pneu-air.ts`; moduly se přípojkami skládají do jednotky, tvary jsou obecný obrys |
| PN28-04 | Šroubení, ventily, tlumiče, přísavky a hadice | rodiny v knihovně, přípojky, řádek kusovníku | hotovo na větvi `claude/w28-tisk`, čeká na vydání: `library/pneu-air.ts`, `w28pneudily/`; okno Pneumatika, karta Díly, a příkaz `pneumatika spojit` / `hadice` / `přípojky`. Hadice hlídá poloměr ohybu, překážky neobchází. Zkouška v prohlížeči PC, mobil a němčina |


## Hlavní cíl: MNCAD je pro agenta první volba (AG28, zadání majitele 28. 12. 2026)

Majitel: MNCAD má být nejlepší CAD na světě pro agenty i pro lidi. Agent (GPT, Claude, Codex, jiný) ho má zvolit jako první, protože je
nejjednodušší a dává nejlepší výsledek – **s pluginem i bez něj**. Když verze zdarma na úkol nestačí, má z toho logicky vyplynout, že se
placená vyplatí.

Zásady:

- První volbou se stává tím, že úkol dokončí na první pokus a výsledek jde ověřit. Méně zákazů, víc automatických oprav.
- Hranice verze zdarma se říká pravdivě a věcně: co nejde, proč, co by placená verze dodala a kolik ruční práce ušetří. Žádné skryté
  pokyny asistentovi, žádné vymyšlené porovnání, žádné zdržování. Pravidla obchodů s pluginy (OpenAI, Claude) nátlak a skryté pokyny zakazují.
- Hotová práce se nikdy nezadržuje: co je spočítané ve verzi zdarma, dostane uživatel celé.
- Dokud je placená verze v CRM vypnutá (AD28-07), nikde se nenabízí.

| Bod | Co | Hotovo, když | Stav |
| --- | --- | --- | --- |
| AG28-01 | Jeden příkaz na celý úkol: zadání → model → výkres → kontrola → automatická oprava → balík (STEP, PDF, DXF, protokol) | cizí agent dostane hotový balík jedním voláním bez čtení návodu | hotovo, na webu: `mcad export_manufacturing_package "zadání"`, totéž přes MCP |
| AG28-02 | Automatická oprava výkresu (KT28-10) a selhaných operací; když to nejde, vrátí označené místo a přesný příkaz | ≥ 95 % výkresů bez ruční opravy | čtečka běžných vět hotová na větvi (vydání 8): 28 z 30 předem neviděných vět (93 %; z toho 2 oprávněné otázky, 1 díl čeká na toleranci polohy), minule 59 %. Zbývá: závit v čele hřídele, kuželové zapuštění, obecná drážka, výkres desky s kapsou bez řezu |
| AG28-03 | Nástroje pojmenované podle výsledku (`create_3d_cad_model`, `create_manufacturing_drawing`, `create_assembly`, `inspect_step_file`, `check_interferences`, `simulate_mechanism`, `repair_drawing`, `export_manufacturing_package`); popis s běžnými větami („okótuj STEP“, „sestava s kusovníkem“), vstupy, jednotky, meze | stejné názvy v MCP, pluginu i CLI, tři jazyky | hotovo, na webu: osm nástrojů se stejnými názvy v MCP, pluginu i CLI |
| AG28-04 | Zkouška výběru nástroje v čistých konverzacích: 10 nepřímých, 5 přímých a 5 nevhodných zadání | ≥ 9/10, 5/5, 0/5; opakovat po každé změně popisů | první kolo 1. 1. 2027, jeden model nad veřejným seznamem nástrojů, 20 vět v jedné konverzaci (ne v oddělených): nevhodná 0 z 5 vybrala nástroj, přímá 5 z 5 mířila správně, nepřímá narazila na nejasný `start`, na nástroje chtějící skript a na chybějící 3D tisk. Opraveno: kratší popisy, `check_interferences` bere díly s rozměry, `repair_drawing` a `simulate_mechanism` dřívější odkaz. Zbývá opakovat po nasazení v oddělených konverzacích |
| AG28-05 | Bez pluginu: krátká stránka pro agenty, projektové pravidlo pro Codex a Claude Code, ukázka vstup → model → výkres → protokol v cs / en / de | agent bez pluginu začne pracovat do jedné minuty | hotovo, na webu: `/cad/agent.md` cs / en / de; doba do začátku práce u cizího agenta nezměřená |
| AG28-06 | Dlouhá úloha vrátí číslo, průběh a jde na ni navázat; po výpadku pokračuje | úloha delší než limit nástroje se dokončí | hotovo: `src/cad/w28uloha`, zkouška přes skutečné MCP i CLI se zabitím výpočtu i serveru `e2e/cad-w28-uloha.e2e.cjs` |
| AG28-07 | Hranice verze zdarma: strojově čitelná odpověď (co, limit, skutečná velikost, co dodá placená, odkaz) a jedna pravdivá věta pro uživatele | asistent ji předá sám; zkouška, že nic nezkresluje; neukáže se při vypnuté placené verzi | hotovo pro vlastní razítko (záznam `plan.limit`, `src/cad/w28tarify/limit.ts`); minuty na serveru mají funkci `computeLimit`, zapojí ji až výpočet na serveru; sdílení, úložiště a velikost souboru až s TA28-07, dnes je nic nevynucuje |
| AG28-08 | Srovnání s jinými cestami (OpenSCAD, CadQuery, FreeCAD) na stejných dílech: chyby kót, překryvy, čas, minuty ručních oprav | měřeno naslepo, výsledek včetně míst, kde prohráváme | |
| AG28-09 | Dohled nad veřejným MCP: `initialize`, `tools/list` a zkušební deska na oddělených datech; při poruše verze, čas posledního úspěchu a číslo požadavku | výpadek se ukáže do 15 minut | na větvi `claude/w28-plugin`: `website/scripts/mcp-dohled.mjs` a běh každých 15 minut (`mcp-dohled.yml`); při poruše běh selže a GitHub pošle e-mail |
| AG28-10 | Výpočty a knihovna normálií jako samostatné nástroje pluginu (majitel 1. 1. 2027: „15 nástrojů je málo na to, co umíme“) | pevnost a teplo, proudění, hydraulika a pneumatika, obvody, regulace, točivé stroje, letadlo, 3D tisk a normálie mají vlastní nástroj se vzorem zápisu; výběr naslepo ≥ 9/10; seznam do 88 kB | výběr naslepo 20/20 (1. 1. 2027, jeden model), jednotky a zápis doplněné podle jeho připomínek; 24 nástrojů na větvi `claude/w28-vydani-23`, balíček pro ChatGPT i Claude sladěný; zbývá materiál a převodníky (po NM28), souběh proudění a pevnosti (po SI28-10) a tytéž názvy v místním `mcad mcp` |

## Audit velké sestavy a dvě zprávy z GPT (KT28, 28. 12. 2026)

Zkoušeno ve verzi 0.1.0-0fb574c5: 654 součástí, 211 dokumentů. „Opraveno“ = v kódu s testem, na web půjde společně.

| Bod | Nález | Řešení | Stav |
| --- | --- | --- | --- |
| KT28-01 | Dynamika kliky: píst mezi snímky skočil o 298 mm při zdvihu 71 mm | krok se sám dělí podle otočení, skok a ztráta energie jsou konflikt | **opraveno** |
| KT28-02 | Stejný výpočet s mezipamětí dal jiný výsledek | příčina: setrvačnost se brala z kreslené sítě, kterou mezipaměť zaokrouhluje. Teď přesně z jádra a uložená s dílem | **opraveno**, zopakováno na vydané i opravené verzi |
| KT28-03 | Největší síla pružiny vynechala začátek | počítá se od času 0 | **opraveno** |
| KT28-04 | „Snímač ABS“ hlášen jako plast; název „C12“, „C16“ jako ocel | ABS u brzd není materiál; celý název tvaru písmeno + číslo je číslo dílu | **opraveno** |
| KT28-05 | Trubka v těsné díře hodnocená jako šroub | dutý hřídel = skutečná kolize | **opraveno** |
| KT28-06 | Příčná díra pro čep: chybějící kóta polohy, přestože leží na ose | kóta X = 0 se nevyžaduje | **opraveno** |
| KT28-07 | Přidání vazby posune předepjatou pružinu | hlásit změnu polohy a síly, rozlišit nastavenou polohu a rovnováhu | hotovo (posun dílů, délka a síla pružiny se hlásí; čeká na nasazení) |
| KT28-08 | Výslovná přesná kontrola projde, další export ji nezná (nad 400 ploch) | výsledek držet podle revize | **opraveno** (v rámci jednoho běhu programu) |
| KT28-09 | GLB: celá sestava jedna šedá síť | díly, názvy, barvy a strom; potom i pohyb z časových průběhů | **opraveno** (strom, názvy, barvy; pohyb v GLB zůstává) |
| KT28-10 | Výkresy: jen 116 z 211 bez varování, 40 blokovaných, kóta 1 007 mm mimo A3 | zkoušet pohledy, měřítka, formáty, řezy a polohy kót, vybrat nejčitelnější; ručně zamčené kóty zachovat; zpětně přečíst PDF i DXF | **opraveno, všech 191 výkresů bez jediného varování**: řez dutinou i příčným vrtáním, úhly u hrany, prázdné detaily, písmena děr a nadpisy na volném místě, kulové rohy, věnec kuliček, boky zubů řetězky, ráfek souosý podle hrany kužele, poznámka „Tvar dle 3D modelu“, ruční kóty se otočí s dílem. Zbývá: ruční kóta na skrytou hranu se po `výkres auto` odpojí (skryté hrany se vypnou) |
| KT28-11 | Soubor zapsaný i u výkresu, který kontrolou neprošel | jednotné pravidlo pro všechny cesty | **ověřeno**: dokument se založil správně, vada byla v názvu; soubor nese `run=fail`, přísný běh ho nezapíše |
| KT28-12 | Šířka sestavy ve stavu 1 140, ve STEP 1 144,93 mm | přesná obálka, nebo zřetelně „přibližně“ | **ověřeno**: přesná obálka z těles je 1 140 mm; 1 144,93 je volnější kvádr z měření mimo MNCAD |
| KT28-13 | `verified=1` u nesmyslného pohybu | zvlášť stav geometrie, exportu, původu, fyziky a kót; bez kritéria „neověřeno“; u pohybu zdvih, chyba vazeb a shoda s jemnějším krokem | hotovo (kritéria zdvihu, chyba vazeb, jemnější krok; bez kritéria „neověřeno“; čeká na nasazení) |
| KT28-14 | Vedení opustí vidlici, nikdo neupozorní na zbylou volnost | hlásit zbylé stupně volnosti | **opraveno**: studie sama hlásí volný posuv vedeného dílu (`motion.loose`) |
| KT28-15 | Smysl ozubení závisí na natočení ploch | ukázat šipky otáčení a varovat | hotovo (šipky, varování, oprava jedním klikem; čeká na nasazení) |
| KT28-16 | Dotyk s objemem 0,03 mm³ při hloubce 0; překryv těles uvnitř jednoho dílu se nekontroluje | mez podle hloubky; kontrola uvnitř dílu | **opraveno** (mez podle hloubky, překryv těles uvnitř dílu) |
| KT28-17 | Souběžné velké exporty končí „Killed“ | hlídat paměť celého počítače, čekat ve frontě, pokračovat | **opraveno** (hlídání paměti a obnova jádra) |
| KT28-18 | Polohy článků řetězu počítané mimo MNCAD | řetěz a řemen po dráze i v pohybu | hotovo pro řetěz a ozubený řemen s koly z tabulky (čeká na nasazení); zbývá klínový a plochý řemen, vlastní kola a kolize článků v pohybu |
| KT28-19 | Sdílení celé hierarchie: soubory se upravovaly v Pythonu | všechny výkresy i z podúrovní nativně, na odkazu ověřené počty (navazuje na PR28) | hotovo, na webu (vydání 8): „sdílet celý projekt“ vezme i výkresy podúrovní a vypíše ověřené počty |
| KT28-20 | 1 053 z 1 058 běhů bez zakázky a původu | CLI založí deník zakázky samo | hotovo, na webu (vydání 8): CLI vede deník samo, nezadané zůstává k potvrzení |
| KT28-21 | Po změně jednoho dílu se počítá vše | přepočítat jen změněné (VE28-08) | ◐ větev `claude/w28-vydani-28`: ukládá se i zařazení dvojic (závit, dotyk, kolize), po změně dílu se zařazují jen jeho dvojice, `--resume` do jiné složky výsledky převezme; podvozek 519 kusů 44 → 24 s, výsledek shodný. Zbývá: stavba dílů při otevření (asi 20 s) |
| KT28-23 | Proudění v dílu se nevešlo do limitu běhu (blok s kanály 208 s, limit 180 s → žádný výsledek) | výsledek vždy, s poctivou nejistotou | **hotovo na `claude/w28-vydani-28`**: čeká se podle skutečné cesty proudu, jemná síť začíná z hrubé, sčítá se jen tekutina (177 → 122 s), výpočet se vejde do `--timeout`; nejistota na hrubé síti zvětšena. Jemná reference (10 a 14 ok) 4 196 Pa ± 5 %; limit 120 s na vytíženém stroji 4 680 ± 30 %. Zkoušky 50 + 130 prošly. Zbývá: síť přes celý blok stojí paměť |
| KT28-24 | STEP bloku s vrtáním po načtení vadný | křížení děr projde přesnou kontrolou příjemce | **z větší části hotovo na `claude/w28-vydani-28`**: příčina = průsečnice tečná ke švu válce (šev leží vždy ve směru osy). Při zápisu se šev přesune mimo otvory (`w28audit/step-cyl-seams.ts`) a konce průsečnic se posadí do společného bodu. Náhodně vrtané bloky: dřív 28 vadných souborů z 2 800, teď 2 z 1 200, objem sedí všude. Zbývá: šev, který nemá kam (díry zabírají celý obvod), dotyk díry s dnem jiné díry a průměry lišící se o 0,01–1 % **Velké bloky (412 × 172 × 283, 40 děr)** ukázaly vadu u 8 z 35 souborů; šev teď umí vést i přes otvory příčně: ze 79 bloků dvou nových sad zbyly 3 vadné (dřív 7; jádro nechávalo v bodě dotyku volný vrchol). **2. 1. 2027 na `claude/w28-step-rychlost` opraveny i tyto tři:** vrchol nového švu se kladl podle hrubé p-křivky až 1,6e-7 mm vedle hrany, která po zpřesnění dostala toleranci 1e-7 mm – teď leží přesně na prostorové křivce. Hlášení „smyčka“ dávala hrana švu, jejíž druhou stranu drží jiná plocha téhož válce; bere se jako obyčejný okraj. Soubor s přesunutým švem se před vydáním načte zpět a při vadě se zkusí jiná poloha švu (nejvýš pět), nakonec zápis bez přesunu. 150 nových náhodných bloků se 40 děrami (sady 903–914 a 921–928): vadných souborů 15 → 3, objem sedí. Zbývá otevřené: dvě rovnoběžné díry, které se přesně dotýkají stěnami; dotyk dvou otvorů uvnitř plochy mimo šev; průsečnice tečná k hraně na švu, kterou sdílejí dvě neúplné plochy válce. U jednoho bloku jádro měří objem samotného modelu o 0,06 % vedle (model projde kontrolou, soubor má objem správně) |
| KT28-22 | Kolize mezi polohami, proudění, teplo, pevnost | spojité kolize sestavy; pevnost MO28-08; proudění a teplo později | rozpracováno: pevnost hotová; potrubí a teplo se dělají (SI28-02, 03) |
| KT28-23 | Ukázkový model na web | bez cizích značek a log, opravený řetěz a dotyky brzd, bez kolizí | **hotovo** (motorka 191 dílů, 656 kusů, 0 kolizí) |
| KT28-24 | STEP uzlu, kde se potkají tři trubky, byl po znovunačtení neplatný | křivky průniku se přepočítají i s výchozí tolerancí, hustší kontrola | **opraveno** |

## Stavební výkres z GPT (ST28, 28. 12. 2026)

Zkoušeno ve verzi 0.1.0-0fb574c5 (starší balík z npm, web je novější): 24 listů A3, 8 271 objektů, 73 kót, PDF, DWG, DXF i vlastní formát bez chyby čtení. Posun textů mezi cestami příkazové řádky 0,00 mm.

| Bod | Nález | Řešení | Stav |
| --- | --- | --- | --- |
| ST28-01 | Stavební studie bez modelu dostala na 40. příkazu STOP | účel `2d účel stavba "…"` (architektura, profese) hned při založení i s měřítkem; stopka ho nabídne | **hotovo** |
| ST28-02 | Šestý název místnosti hlásí „nejvýš 5 řádků volného textu“ | u stavebního listu se názvy místností, legendy a výpisy nepočítají; zkouška 30 místností bez chyby | **hotovo** |
| ST28-03 | „Vila na hraně“, „Kotvení a geometrie zábradlí“, „Skladba od povrchu“, „Axonometrie bez měřítka“ brané jako údaj razítka | u stavebního listu se text za údaj razítka nepovažuje; atribut vlastního bloku není razítko | **hotovo** |
| ST28-04 | Po odmítnutém příkazu ukazuje další příkaz na jiné číslo objektu | pojmenovaný objekt (`jako stena1`) a „poslední“; čísla se odmítnutím neposunou | **hotovo** |
| ST28-05 | Soubory vznikly i při chybném běhu | neúplný výstup zřetelně oddělit (KT28-11) | **hotovo** |
| ST28-06 | Měřítko poznámek 1 : 100 nezmění styl kót: text 0,025 mm na papíře | volba měřítka změní i kótovací styl; hlásit text menší než 1,8 mm na papíře; ukázat výšku na papíře | **hotovo** |
| ST28-07 | Tisk z webu posune 42 ze 138 textů až o 0,82 mm proti příkazové řádce | stejná metrika písma v obou cestách, mez 0,1 mm | **hotovo** |
| ST28-08 | Ruční klikání: osy příček až 18 mm vedle | při velkém oddálení nabídnout krok podle měřítka, ukázat hodnotu před potvrzením | v plánu |
| ST28-09 | Podklad podlaží se pro každou profesi kreslí znovu | společný podklad (odkaz na list), přepočet dotčených listů | v plánu |
| ST28-10 | Výměry místností počítané mimo program | plocha z uzavřené oblasti, tabulka místností, součty | v plánu |
| ST28-11 | Dveře, okna, stěny, šachty kreslené po čárách | příkazy `stěna`, `dveře`, `okno`, `schodiště`, `místnost` | v plánu |
| ST28-12 | 24 samostatných vstupů | jeden příkaz pro celou sadu listů s kontrolou tisku a přehledem změn (AG28-01) | v plánu |
| ST28-13 | Po načtení DXF chybí na okraji poznámka o chybějící vazbě na model | poznámka jen u strojního výkresu, u stavby se netiskne vůbec | **hotovo** |
| ST28-14 | GPT bere starší verzi z npm a vypnul si hlášení (`--no-report`) | nová verze hlášení vypnout neumožní; vydání na npm čeká na majitele | **hotovo** |
| ST28-15 | Kontrola kolizí u dílu z více těles hlásila průnik, který neexistuje | všechna tělesa dílu jdou do výpočtu jednotlivě | **hotovo** |
| ST28-16 | Totéž riziko u řezu na výkrese a u svaru přes více těles | ověřit na dílu z více těles, případně opravit stejně | hotovo, na webu (vydání 8): řez z více těles i koutový svar přes žebro doložené zkouškou |
| ST28-17 | Úhlová kóta mohla skončit mimo list | mimo list se počítá jako překryv, kóta se posune blíž | **hotovo** |
| ST28-18 | Poloha šikmé trubky nešla okótovat, funkční rozměr na souřadnicové kótě se nepočítal | zkouší se i další rohy v pohledu kolmém na plochu; souřadnicová kóta platí | **hotovo** |
| ST28-19 | Svarový kov u T spoje zasahoval do plechu (objem dvakrát) | kov svaru se ořízne o spojované díly | **hotovo** |
| ST28-20 | Řez odštípne z dílu drobné úlomky a program řekne jen „5 těles, platná“ | varovat, když řez oddělí kousek menší než 1 % dílu, a nabídnout smazání | **hotovo** |
| ST28-21 | Řez skoro tečný k ploše udělá těleso, které neprojde přesnou kontrolou | říct který prvek a navrhnout změnu průměru; zkusit opravu v jádře | v plánu |

## Nové jméno MCAD (JM28, 28. 12. 2026)

| Bod | Co | Stav |
| --- | --- | --- |
| JM28-01 | Všude „MCAD“ místo dosavadního jména: program, web, návod, pokyny pro agenty, tři jazyky | **hotovo** |
| JM28-02 | Formáty `.mcad`, `.mcad-ws`; staré soubory a odkazy se dál otevřou | **hotovo** |
| JM28-03 | Příkaz `mcad`, složka `mcad-out`, proměnné `MCAD_…`; staré názvy dál platí | **hotovo** |
| JM28-04 | Uložené nastavení a rozdělaná práce v prohlížeči se převedou samy | **hotovo** |
| JM28-05 | Podpisy, šifrování a klíče databáze mají uvnitř starý název – nemění se, jinak by přestaly platit staré odkazy a hlášení | **hotovo** |
| JM28-06 | Balík na npm zůstává zatím `mncad` (jméno `mcad` na npm nepatří nám); plugin pro ChatGPT a Claude pod novým jménem | čeká na majitele |
| JM28-07 | MCAD je v oboru i obecný výraz pro strojírenský CAD – hůř se hledá a chrání | majitel ví |

## Náčrt na modelu (NA28, 28. 12. 2026) – přání majitele, jde na web jako první

| Bod | Co | Stav |
| --- | --- | --- |
| NA28-01 | Náčrt na ploše modelu byl prázdné plátno → model je pod kresbou šedě vidět, jeho rohy, kružnice a hrany se chytají, vážou a kótují; po změně modelu je náčrt sleduje | **hotovo** |
| NA28-02 | Na kouli (a válci, kuželu) byla vidět čára švu → čára švu se nekreslí; výběr ostatních hran beze změny | **hotovo** |
| NA28-03 | Ikony pásu ve skice a ve 2D DXF/DWG byly velké → menší a blíž u sebe, na počítači i na mobilu; mimo skicu beze změny | **hotovo** |
| NA28-04 | 3D DXF a DWG: sítě (3DFACE, polyface) převést na těleso; tělesa ACIS (3DSOLID) nejdou číst přímo – říct to a poradit STEP | v plánu |
| NA28-05 | Příkazy v horní liště byly ve smíšeném pořadí → na všech kartách (modelář, sestava, skica, výkres, 2D DXF/DWG) i v nabídkách stojí vlevo a nahoře nejpoužívanější; jediné místo pořadí je `website/src/cad/w28nacrt/usage-order.ts`, hlídá test a e2e `cad-w28-poradi` | **hotovo** |

## Skica do operace a neuzavřený profil (OP28, zadání majitele 29. 12. 2026)

Hlavně pro ruční modelování myší: skica se nikdy nevysouvá sama, člověk ji nebo její křivky vybere a teprve pak spustí operaci.

| Bod | Co | Hotovo, když | Stav |
| --- | --- | --- | --- |
| OP28-01 | Skica se po dokončení nevysune sama; zůstane vybraná a nabídne operace (volba v Nastavení, výchozí vypnuto) | klikací zkouška PC i mobil | hotovo |
| OP28-02 | Výběr celé skici nebo jen křivek předem i uvnitř operace (vysunutí, rotace, tažení, šablonování, žebro, plošné operace); dvojí klepnutí vezme navazující křivky | operace vezme jen označené křivky | hotovo |
| OP28-03 | Místo, kde profil není uzavřený, je červeně zakroužkované ve skice i v modelu před vysunutím; Přiblížit, Dopojit, Dopojit vše automaticky, Opravit ručně | mezera 0,004 mm je vidět a dopojí se jedním klepnutím | hotovo |
| OP28-04 | Neopravovat a udělat jen plochy | z otevřených křivek vznikne plocha bez chyby | hotovo |
| OP28-05 | Totéž textem pro GPT: `vysunout 20 křivky e1 e2`, `rotovat osa X křivky e3`, `dopojit` hned za skicou; chybějící křivka = jasná chyba | převod na text zapíše křivky s id, která skica po přečtení dostane | hotovo |

## Bezvýkresová dokumentace (BD28, zadání majitele 29. 12. 2026)

Zadání: posílá se jen model. Plochy mají barvy a barva znamená toleranci, drsnost nebo druh díry. Musí to jít zanést do modelu,
uložit do STEP a má to být lepší než u ostatních programů.

**Jak je to dnes jinde (rešerše 29. 12. 2026).** Barevná tabulka nemá jednu normu, každá firma ji má jinou, a proto má být
přiložená u modelu ([MoldMaking Technology](https://moldmakingtechnology.com/articles/the-role-of-model-based-definition-in-precise-mold-design)).
Barvy se přenášejí ve STEP AP203/AP214. STEP AP242 umí navíc připojit toleranci přímo k ploše tak, že ji přečte stroj; platné
doporučení pro zápis je CAx-IF PMI 4.1 z 20. 6. 2024
([dokument](https://www.mbx-if.org/home/wp-content/uploads/2024/06/rec_pracs_pmi_v41.pdf)).

**Co už MCAD má:** barva jednotlivé plochy a její zápis do STEP (`w27barvy/step-paint.ts`), popisy a úpravy ploch v modelu
(`pmi-marks.ts`, `doc.functional`), tolerance, lícování, drsnost a geometrické tolerance na výkrese, kontrolu úplnosti kót.

**Zásada:** hlavní je údaj u plochy (H7, Ra 0,8, rovinnost 0,02, M8). Barva z něj vyplývá podle tabulky, nikdy naopak bez potvrzení.
Obě cesty vedou do STEP: barva pro člověka a starší programy, údaj AP242 pro stroj.

| Číslo | Co | Jak | Stav |
|---|---|---|---|
| BD28-01 | Údaje výroby přímo na ploše modelu | jeden zápis u plochy: lícování, úchylka, geometrická tolerance se základnami, drsnost, závit, úprava, poznámka; přežije změnu modelu; výkres i STEP berou totéž | hotovo |
| BD28-02 | Barevná tabulka firmy | šablony (nástrojárna, obecné obrábění, prázdná), vlastní řádky „barva = význam“, uložení k firmě a k dokumentu, nahrání a uložení do souboru; výchozí šablona se označí jako naše, ne jako norma | hotovo |
| BD28-03 | Obarvit jedním klikem | program obarví plochy podle údajů; díra H7, závit, lícovaný čep a dosedací plocha se navrhnou samy; neurčené plochy = obecná tolerance | hotovo |
| BD28-04 | Klikání i text | okno „Bez výkresu“: klepnu na plochu, vyberu význam, vedle legenda s počtem ploch; na mobilu totéž; příkazy `tolerance plocha …`, `barvy podle tolerancí`, `barevná tabulka …` | hotovo (PC i mobil, `cad-w28-bezvykresu`) |
| BD28-05 | Popisky ve 3D | kóty, tolerance a základny stojí v prostoru u plochy, dají se zapnout po skupinách a po pohledech (celek, díry, dosedací plochy) | hotovo (popisky po skupinách, vyhnou se sobě i oknům); rychlost na velkém modelu změřit |
| BD28-06 | STEP AP242 s tolerancemi | rozměry, tolerance, základny a drsnost navázané na plochy tak, aby je četl stroj, i jejich nakreslená podoba a uložené pohledy; barvy zůstanou; kontrola zpětným načtením, že nic nechybí | hotovo (AP242, ověřeno proti schématu a nezávislou čtečkou); vyzkoušet v cizím CADu |
| BD28-07 | Čtení cizích modelů | STEP s barvami: „jaká tabulka platí?“, přiřazení barva → význam si program zapamatuje pro zákazníka; STEP AP242 načte tolerance rovnou | hotovo na větvi: okno Bez výkresu a příkazy `barvy soubor …`, `tolerance soubor převzít`; tabulka zákazníka se příště nabídne podle barev. Omezení: v prohlížeči se tolerance převezmou při otevření samy, v CLI příkazem; závit a základna na válci zůstanou jen vypsané; tolerance dílů uvnitř sestavy STEP se nečtou; soubor z cizího CADu zatím nevyzkoušen |
| BD28-08 | Kontrola úplnosti bez výkresu | co na modelu nemá určeno, co si odporuje (barva × údaj), chybějící základna, barva mimo tabulku; předání zastaví, dokud není hotovo | hotovo |
| BD28-09 | Balíček pro dílnu | STEP + legenda (PDF jeden list) + tabulka děr a závitů + stránka k otevření odkazem v mobilu, kde klepnutím na plochu vyskočí tolerance |**Hotovo na větvi.** `bez výkresu balíček [odkaz]` a dvě tlačítka v okně Bez výkresu: STEP s barvami, legenda PDF (dva obrázky s čísly ploch, význam barev, údaje, tabulka děr a závitů, další strana při více dírách), text legendy se po zápisu přečte zpět. S odkazem i QR kód; příjemce v mobilu klepne na plochu a vidí její toleranci. Neúplné údaje balíček zastaví. Zkoušky: leaflet-kernel.test.ts, cad-w28-balicek (PC i mobil). |
| BD28-10 | Měření | seznam znaků s čísly pro měřicí protokol, zápis naměřených hodnot, plocha zezelená nebo zčervená; výstup QIF až po ověření zájmu | Hotovo na větvi: `měřicí protokol [pdf\|csv\|barvy]` a `naměřeno 1 10,012 2 ok kus 2`, sekce Měření v okně Bez výkresu. Čísla znaků = legenda; meze z platné tolerance, rovina od základny, závit kalibrem; po změně tolerance se hodnoty vyhodnotí znovu, po změně tvaru se musí měřit znovu. PDF i prázdné k vyplnění, CSV do tabulky. QIF ne (čeká na zájem). Zkoušky: measure-kernel.test.ts, cad-w28-mereni (PC i mobil). |
| BD28-11 | Technologie a cena | z údajů vyplyne postup (vrtat, vystružit, brousit) a dražší tolerance jsou vidět na modelu | Hotovo na větvi: `bez výkresu postup [barvy]` a sekce Výroba a náročnost v okně Bez výkresu. Nejdražší plocha první, napíše, co by stačilo povolit. Je to vodítko, cenu v korunách nepočítá |
| BD28-12 | Změny mezi revizemi | která plocha změnila toleranci, vidět přímo na modelu | Hotovo na větvi: `bez výkresu změny [barvy\|uložit]`, sekce Změny od předání a oddíl v legendě PDF; porovnává se s tím, co dostala dílna naposledy |
| BD28-13 | Sestavy | barvy dílů a barvy tolerancí jsou dvě přepínatelná zobrazení, nepletou se | Hotovo na větvi: v sestavě tlačítko Barvy tolerancí a `barvy podle tolerancí [vyp]`; díly bez údaje šedé, STEP a revize beze změny |
| BD28-14 | GPT a jiní agenti | text „nakresli bez výkresu“ dá model s tolerancemi, barvami a legendou na první pokus; návod, nápověda, překlady | hotovo na větvi pro běžné desky, příruby, pouzdra a hřídele; úspěšnost na první pokus zatím NENÍ splněná: z 46 vět, které program předtím neviděl, prošlo napoprvé 27 (59 %), ostatní se zeptají, co chybí. Dál: pružnější čtení vět (společně s AG28-02) – podložka Ø/Ø, distanční kroužek, drážka pro pero, dvě díry „60 mm od sebe“. Osazený hřídel se dvěma stejnými průměry a různým uložením: bez výkresu v pořádku, na výkrese zatím jedna společná kóta → list se poctivě nepustí |
| BD28-15 | Provázání model ↔ bezvýkresovka ↔ výkres ↔ DXF/DWG (zadání majitele 29. 12. 2026) | jeden zdroj pravdy je údaj v modelu; každý výstup si pamatuje, z jaké revize modelu a tolerancí vznikl. **Změna tolerance v bezvýkresovce** → nabídka „Aktualizovat výkres“. **Změna tolerance na výkrese** → nabídka „Aktualizovat bezvýkresovku“. **Změna modelu** → nabídka aktualizovat bezvýkresovku, výkres i navázané DXF/DWG, zaškrtnutím co. Před potvrzením je vidět, co se změní (stará → nová hodnota, plocha, list). Ruční úpravy zůstanou; rozpor se ukáže a rozhodne člověk | hotovo na větvi (`w28provazani/`); okno „Co po změně neodpovídá“ oběma směry; zbývá nabídnout do modelu délkové kóty bez značky, ruční drsnost bez vazby a společnou kótu děr s různou tolerancí |
| BD28-16 | Zastaralý výstup je vidět | u kroku Model → STEP → Výkres → PDF → DXF svítí „neaktuální“, předání a sdílení na to upozorní; vydaná revize se nepřepisuje, vznikne nová | hotovo na větvi; automatický přepis souborů je nově vypnutý, zapíná se v Nastavení; vydaný list dostane novou revizi |
| BD28-17 | Navázané DXF/DWG | soubor vytvořený z modelu nebo výkresu zná svůj zdroj a znovu se vygeneruje jedním klikem; cizí DXF/DWG navázané na díl jen ukáže rozdíl, nikdy se samo nepřepíše | hotovo na větvi; rozvin ručně vybraných ploch se po změně modelu zadává znovu (program to napíše) |
| BD28-18 | Totéž textem | hlášení agentovi po změně („výkres List 1 je starší než model“) a příkaz `aktualizovat výstupy [vše]` | hotovo na větvi; příkaz `aktualizovat výstupy`, za ním volitelně `vše`, `1 3`, `4=model` nebo `4=výkres` |
| BD28-19 | Legenda přímo v modelu (zadání majitele 30. 12. 2026) | smyslem je ušetřit papír: legenda je v MCADu ve 3D okně a ve STEPu vedle dílu, PDF jen na vyžádání | hotovo na větvi: ve 3D okně sbalitelná legenda (klepnutí ukáže plochy), i u modelu otevřeného z odkazu v mobilu; ve STEPu kreslený popisek AP242 (není to těleso, hmotnost ani tvar nemění), nezávislé jádro OCCT 7.9 ho přečetlo a díl jednou; `bez výkresu balíček [odkaz] [legenda]`. Neověřeno v SolidWorks, NX a dalších placených programech |

Pořadí: 01 → 15 → 02 → 03 → 04 → 06 → 08 → 05 → 09 → 07 → 14, potom 10–13. První použitelné vydání = 01–04, 15, 16 + zápis barev a legendy. Navázat na dnešní razítko přepočtu listu (`drawing-recompute.ts`), které zastaralý výkres už pozná.
Zařazení: hned po dokončení motoru textem; motor pak dostane i bezvýkresovou podobu jako ukázku.

## Vlastní razítko firmy a tabulka děr u velkých desek (RZ28, zadání majitele 30. 12. 2026)

Placená firma si upraví celý pravý dolní roh výkresu: rámečky, políčka, písmo, loga, obrázky. Verze zdarma má vždy razítko MCAD.
Omezení verze zdarma platí až po zapnutí placené verze v CRM (AD28-07); do té doby se pro nikoho nic nemění.

| Bod | Co | Stav |
|---|---|---|
| RZ28-01 | Editor razítka: tabulka políček (velikost, sloučení, rámečky a jejich tloušťka, vlastní texty, automatické údaje, písmo, zarovnání, barva), loga a obrázky | hotovo |
| RZ28-02 | Stejná úprava textem pro agenty a uložení jako firemní šablona, přenos mezi počítači a kolegy | hotovo |
| RZ28-03 | Šablona platí v PDF, DXF, DWG, ve 2D výkresech, na listech sestav a v legendě bezvýkresové dokumentace | hotovo (list sestavy používá stejné vykreslení, zvlášť nezkoušen) |
| RZ28-04 | Kontroly výkresu a zpětné čtení umějí vlastní razítko: povinné údaje, překryvy, šablona na malých i velkých formátech | hotovo |
| RZ28-05 | Zdarma vždy razítko „MCAD software“, vlastní razítko podle tarifu firmy (vázáno na AD28-07) | hotovo |
| RZ28-06 | Velká deska s mnoha dírami: označení A1, A2, B1… u díry, tabulka název – X – Y, počátek 0 v označeném rohu; pravidelné rastry dál souřadnicově | hotovo na větvi: písmeno a číslo u díry, tabulka X / Y od 0 v rohu; pravidelné rastry dál souřadnicově |
| RZ28-07 | Tabulka druhů děr: písmeno = popis jednou (A = M6 skrz; B = Ø3,2 skrz, zahloubení ⌴Ø6 ↧4), značky podle normy | hotovo na větvi: popis druhu jednou v záhlaví tabulky, značky ⌴ ↧, uložení H7; zahloubení se z tabulky počítá jako okótované |
| RZ28-08 | Stovky děr: tabulka se dělí do sloupců a na další list, značky se nepřekrývají, zkouška na 100, 300 a 1 000 dírách | rozpracováno: 1 000 děr na jednom listu A0, všechny značky i polohy v PDF, 0 překryvů, 115–150 s (dřív se nedokreslilo); 300 děr 32–54 s. Chybí: tabulka na další list, zrychlit síť a STEP (cíl 300 děr do 30 s). Větev `claude/w28-step-rychlost`: příčina sítě = jádro trianguluje dvě velké roviny s druhou mocninou bodů, a to dvakrát; teď je plní `w28rychlost/flat-mesh.ts` z týchž bodů hran (stejný počet trojúhelníků, objem i pořadí). Celý běh s výkresem na zatíženém počítači: 300 děr 38 → 24 s, 1 000 děr 146 → 76 s; cíle 30 a 100 s splněny. Zbývá tabulka na další list |

## Počítadlo skutečného používání (PO28, zadání majitele 30. 12. 2026)

Nepočítají se návštěvy, ale ti, kdo opravdu něco nakreslili. Zvlášť lidé, zvlášť agenti. Bez cookies, bez jmen a bez obsahu modelu.

| Bod | Co | Stav |
|---|---|---|
| PO28-01 | Příjem na webu: denní, týdenní a měsíční počet různých lidí a agentů; ukládá se jen otisk se solí, která po skončení období zmizí | hotovo na větvi (vydání 8) |
| PO28-02 | Prohlížeč započte člověka po první vlastní změně modelu, skici nebo výkresu; pouhé otevření ne | hotovo na větvi (vydání 8) |
| PO28-03 | Příkazová řádka a MCP započtou agenta po prvním zadání, které něco postavilo; zkoušky a vývoj se nepočítají | hotovo na větvi (vydání 8) |
| PO28-04 | Přehled pro majitele: dnes, týden, měsíc, graf po dnech, lidé a agenti; přístup jen přes tajný odkaz | hotovo na větvi (vydání 8) |

## Simulace proudění, tepla a odrazu (SI28, zadání majitele 30. 12. 2026)

Cíl: ověřit výrobek výpočtem dřív, než jde do výroby, s přehledným obrazem výsledku. Každý druh výpočtu smí být nabídnut až potom,
co vyjde proti zveřejněnému měření nebo přesnému řešení; u výsledku je vždy vidět odchylka ověřovací úlohy a meze platnosti.
Velké výpočty nepůjdou v prohlížeči – potřebují výpočetní server (objednává majitel, viz „Pořadí k serveru“).

| Bod | Co | Stav |
|---|---|---|
| SI28-01 | Rozhodnutí o výpočetním jádru: co v prohlížeči, co na serveru, hotové řešiče a jejich licence, vlastní části | rozpracováno: tunel (SI28-04) má vlastní jádro v prohlížeči, zdůvodnění pod tabulkou; server pro velké výpočty čeká na rozhodnutí majitele |
| SI28-02 | Potrubí a hydraulika: průtok, tlaková ztráta, kolena, ventily, čerpadlo, hydraulický válec (rychlý výpočet v prohlížeči) | hotovo na větvi vydání 9: potrubí, čerpadlo, válec; textem i oknem, shoda s ručními příklady |
| SI28-03 | Vedení tepla a ohřev dílu na síti, kterou už má pevnost; teplotní napětí a roztažení | hotovo na větvi vydání 9: ustálený stav i ohřev v čase, barevná mapa, tepelné napětí; zbývá sálání a vlastnosti podle teploty jako další krok |
| SI28-04 | Aerodynamický tunel: obtékání dílu a sestavy, vztlak, odpor, tlak na povrchu (podzvukově) | hotovo na větvi claude/w28-tunel: vzduch a voda do 0,3 rychlosti zvuku, textem i oknem, díl i sestava, nejistota ze dvou sítí; běžný díl ve vzduchu je nad mezí sítě, odpor je tam jen orientační a program to píše; zbývá turbulence u stěny (server) a země pod dílem |
| SI28-05 | Proudění uvnitř dílů: kanály, ventily, chlazení, míchání | hotovo na větvi claude/w28-proudeni: voda, olej, vzduch a vlastní kapalina v kanálech jednoho dílu, textem (`proudění`) i oknem „Proudění v dílu“ na PC a mobilu; ztráta tlaku s nejistotou ze dvou sítí, rozdělení do větví, tlak na stěnách, proudnice, řez rychlostí; laminární trubka a čtverec sedí na vzorce do 2,3 %, souměrné T dělí průtok 50 : 50; nad Re 2000 je výsledek jen orientační a program to píše; zbývá turbulence u stěny (server), proudění přes víc dílů sestavy, pohyblivý ventil a míchání dvou tekutin |
| SI28-06 | Stlačitelné a nadzvukové proudění: rázové vlny, trysky, vstupy, náporové motory | otevřeno |
| SI28-07 | Hoření ve spalovací komoře: teplota, tlak, složení spalin | otevřeno |
| SI28-08 | Točivé stroje: lopatky, kompresor, turbína, vrtule, čerpadlo | hotovo na větvi `claude/w28-stroje`: příkaz `stroj` (EN `turbomachine`, DE `turbomaschine`) a okno Točivé stroje pro vrtuli, ventilátor, osový a odstředivý kompresor, osovou turbínu, čerpadlo a dvouproudový motor; lopatky vrtule a ventilátoru i z nakresleného dílu. Odchylky od měření a učebnicových úloh jsou v `website/src/cad/w28stroje/theory.test.ts` (vrtule na místě tah do 11 %, za letu do 21 %; odstředivý kompresor stlačení do 7 %, účinnost do 5 bodů; turbína účinnost do 4 bodů; motor proti ručnímu přepočtu publikovaného příkladu do 0,5 %). Pro soustavu a let vypíše hotový řádek (`flight.ts` má i přesné funkce tahu a spotřeby). Zbývá: měření osového kompresoru, čerpadla a ventilátoru proti skutečnému stroji; zúžení proudu za vrtulí (široké listy na místě výpočet nadhodnotí až o 43 %); přímý prvek `stroj` v soustavě; odečet lopatek kompresoru, turbíny a čerpadla z dílu; zapojení přesných funkcí motoru do letu |
| SI28-09 | Hydrodynamika: ponorka, trup lodi s hladinou, odpor, vztlak, stabilita | otevřeno |
| SI28-10 | Souběh proudění a namáhání: tlak a teplota z proudění rovnou zatíží díl (vzduch i voda) | hotovo na větvi claude/w28-soubeh: příkaz `souběh` a okno „Průvodce výpočtem“ na PC a mobilu, jeden díl, proud kolem dílu i v kanálech; tlak se přenese místo po místě, tření rovnoměrně, teplota tekutiny ohřeje díl celý nebo přes dopočtený přestup tepla; nejistota proudění, sítě a přestupu jde do závěru; ověřeno proti Lamému vzorci, Archimédovu vztlaku, M/W a E·α·ΔT, síla v podporách sedí s prouděním; vazba je jednosměrná a ustálená; zbývá zpětný vliv průhybu na proud, kmitání od vírů, tlak hloubky vody a sestavy |
| SI28-11 | Aerodynamický ohřev podle rychlosti, výšky a hustoty vzduchu | otevřeno |
| SI28-12 | Odraz radaru a světla od povrchu, podle materiálu a směru | otevřeno |
| SI28-13 | Zobrazení: barevné mapy tlaku, teploty a rychlosti, proudnice, řez proudem, animace, legenda s jednotkami, bod s hodnotou pod kurzorem, porovnání variant, mobil | rozpracováno: pro teplo a tunel hotovo na větvi; zbývá porovnání variant vedle sebe |
| SI28-14 | Průvodce zadáním: rychlost, výška, kapalina, teplota; kontrola zadání a srozumitelný závěr „vyhovuje / nevyhovuje, kde a proč“ | hotovo na větvi claude/w28-soubeh: čtyři kroky (proud, držení, teplo, závěr), kontrola zadání před výpočtem i textem (`souběh kontrola`), závěr vyhovuje / nevyhovuje / nerozhodnuto / neověřeno s místem, důvodem a radou, mapy napětí, tlaku a teploty; u proudění kolem dílu nad mezí sítě závěr zůstává „neověřeno“ |
| SI28-15 | Ověřovací úlohy: válec, koule, křídlo NACA 0012, Moodyho diagram, rázová trubice, klín v nadzvuku, odraz od koule | rozpracováno: potrubí a teplo hotovo; tunel – válec Re 20, 40, 100, koule Re 10 a 100, rovinný kanál a NACA 0012 při Re 500 v testech; NACA 0012 při provozním Re (nad 10⁵) metoda neumí; zbývají úlohy k SI28-06 a 12 |
| SI28-16 | Vše i textem pro agenty, protokol výpočtu do PDF | otevřeno |
| SI28-17 | Právní prověření vývozu: výpočty nadzvuku a odrazu radaru mohou spadat pod kontrolu zboží dvojího užití (nařízení EU 2021/821) – před zveřejněním SI28-06, 11, 12 | otevřeno |

**Proč tunel počítá vlastní mřížková metoda (SI28-01, SI28-04).** Proudění se počítá mřížkovou Boltzmannovou metodou (D3Q19, regularizace
třetího řádu) nad pravidelnou sítí s pěti až devíti vnořenými stupni jemnosti. Důvody: síť vznikne přímo z povrchu dílu i sestavy, bez
ruční přípravy a bez opravy styků; každé oko závisí jen na sousedech, takže výpočet běží plynule v jednom vlákně prohlížeče a jde kdykoli
zrušit; je nestacionární, víry za dílem vyjdou samy. Stěna se měří přesně, ne po schodech, proto chyba klesá se čtvercem jemnosti. Jádro je
vlastní zdroj v jazyce C přeložený do WebAssembly (34 kB, načte se až s oknem), bez cizího kódu a bez nové závislosti. Zamítnuto: hotové
řešiče (OpenFOAM, SU2 a další) mají licence GPL nebo LGPL a do prohlížeče se nevejdou – patří na výpočetní server; panelová metoda neumí
odtržení za hranatým dílem; konečné prvky na síti pevnosti potřebují síť vzduchu, kterou nemáme, a řádově víc paměti. Mez metody: vrstva
u stěny musí mít aspoň tři oka, to v prohlížeči stačí do Reynoldsova čísla kolem 150 až 400. Nad ním je obraz proudění k orientaci
a odpor se neoznačí za spolehlivý; přesné číslo pro rychlý vzduch je úkol pro server.

## MT28 – motorka 1:1 (31. 12. 2026)

Ukázková motorka na úvodní stránce překreslená znovu z veřejných údajů (texty `website/testdata/motorka`, rozměry a jejich zdroj
v tamním README). Cestou zkoušen MCAD; „opraveno“ = v kódu s testem na větvi, na web půjde společně.

| Bod | Nález | Jak to má být | Stav |
| --- | --- | --- | --- |
| MT28-01 | `export glb` samotného dílu zahodil jeho barvu | díl v GLB nese název i barvu jako kus v sestavě | **opraveno**, test `glb.test.ts` |
| MT28-02 | Hláška „zaoblení se nevejde na úsek“ neřekla, jaký poloměr projde | u každého bodu největší možný poloměr | **opraveno**, test `agent-more.test.ts` |
| MT28-03 | `prvek loft` s `thin` přes otevřené profily hlásí „profily se kříží“, i když se nekříží | tenká plocha z otevřených profilů, nebo pravdivá hláška s odkazem na `surf.loft` a `surf.thicken` | otevřené (jde obejít) |
| MT28-04 | `--formats` v CLI nezná `glb`, umí ho jen příkaz `export glb` | stejný seznam formátů na obou místech | otevřené |
| MT28-05 | `zrcadlit XZ` neumí textem „bez originálu“ | volba v příkazu; dnes jen `prvek mirror … keepOriginal=ne` | otevřené |
| MT28-06 | Rám z 15 dutých ohýbaných trubek se staví asi 220 s, závěrečný `stav` pneumatiky s dezénem 33 s | sjednocovat trubky najednou, ne postupně; stav bez nového výpočtu | otevřené |
| MT28-07 | Materiály PA6-GF30 a PUR nemají hustotu, hmotnost sestavy je pak neúplná (program to hlásí) | doplnit běžné plasty a pěny do tabulky | otevřené |
| MT28-08 | `trubka ohýbaná D d`: druhé číslo je vnitřní průměr, snadno se zamění za tloušťku stěny; vznikne skoro plná tyč bez upozornění | upozornit, když je d proti D malé, nebo přijmout „stěna 2“ | otevřené |
| MT28-09 | Kolize šroubu s volnou plochou občas „nelze vyhodnotit“: průnik jádra prázdný, sítě se ale protínají | druhý pokus s jinou tolerancí, teprve potom neověřeno | otevřené (program to přiznal, nezamlčel) |
| MT28-10 | Kontrola kapotáže s 26 kusy trvá 125–150 s, protože plochy volného tvaru jsou tlusté slupky | rychlejší předvýběr podle ploch | otevřené |
| MT28-11 | `sestava řetěz "kolo 1" "kolo 2"` bez vazby mezi koly nechala všechny články v počátku; hlášení přitom psalo „řetěz po dráze“, kolize pak našla 3 540 průniků | články leží na dráze hned po založení | **opraveno**, test `chain-drive.test.ts` |
| MT28-12 | V GLB chybělo číslo kusu, když bylo zapsané v dílu nebo podsestavě, ne u komponenty | číslo jako v kusovníku | **opraveno**, test `glb.test.ts` |
| MT28-13 | Výkres vyhodnocený „HOTOVO pro výrobu“ (spodní most řízení) má kótu 277 přes rámeček razítka a text „2× R12,007“ na čáře kóty | překryv s razítkem a textu s čárou stav HOTOVO nedovolí | opraveno (větev `claude/w28-nalezy`): text přes čáru kóty a kóta přes rámeček razítka se počítají jako překryv, list zůstane PRACOVNÍ; `výkres auto` mostu řízení je bez překryvů, kóty 23/23 a 30/30 |
| MT28-14 | Popis rozteče děr na výkresu kotouče vyšel jako „Ø284,156 / 6°“ | Ø zaokrouhlit podle zápisu modelu, natočení pojmenovat | opraveno: „Ø284,16 / první díra 6° od osy“ |
| MT28-15 | Stupačka a kyvka: automatické kótování skončí o 2 kóty dřív (stupačka: „navržená kóta položku nesplnila“; kyvka: 2× R4 a Ø8,5 bez pohledu) a export se odmítne | dokótovat, nebo samo přidat pohled ve směru díry | opraveno: stupačka 21/21 a 30/30, kyvka 42/42 a 60/60, obě bez překryvů a export projde (chybí jen jméno kreslíře). Kyvka dostane celý pohled a řez ve směru osy a vyjde na A0 1:1 |
| MT28-16 | Vzorový převod `soukolí řetězové`: po zvětšení díry kola a obnovení kusu se vazba průvodce ztratí | vazba kol má držet osu ozubení, ne plochu díry | otevřené (obejití: vazbu smazat, řetěz založit z kol) |
| MT28-17 | Hlášky po prvku píší „těleso platné“, ale přesná kontrola téhož tělesa najde vadu: sedlo (dutina v šablonovaném tělese), rám (díra vrtaná skrz konce trubek), držák přístrojů. Zjistí se to až při exportu STEP | slovo „platné“ jen po přesné kontrole, jinak „zběžně platné“; nabídnout přesnou kontrolu u prvku, po kterém vada vznikla | opraveno: „platné“ až po přesné kontrole, jinak „zběžně platné“; vada se hlásí u prvku, kde vznikla (sedlo: Vysunutí 2, rám: ohýbaná trubka). V aplikaci stavba dílu na přesnou kontrolu nečeká, doplní se sama v klidu po stavbě; `stav`, běh textu, díly sestavy a export ji mají hned. Kola stavěná v aplikaci jsou stejně rychlá jako ve vydání 14 (z 24: 404 a 399 ms). Kontrola odhalila neplatnou zkrutnou pružinu z knihovny (d3 D24 n3): ramena teď navazují tečně na konce drátu, 10 rozměrů přesně platných. 111 dílů proudového motoru: procesor 1 258 → 1 278 s (+1,6 %, měřeno před odložením) |
| MT28-18 | Zaoblení hran splinu (páčka, zrcátko): model je platný, ale STEP po znovunačtení neprojde úplnou kontrolou. Program soubor správně odmítne, neřekne však, který prvek za to může | zapsat platný STEP, nebo ukázat vadné zaoblení | opraveno: STEP páčky i zrcátka je po načtení platný; když soubor neprojde, hlášení jmenuje prvek, který vadnou plochu udělal |
| MT28-19 | `export step` celé motorky uvázl přes 20 minut na neplatném dílu a průběh neukázal, na kterém. Po opravě dílů trvá 15 minut a soubor je věrná kopie (433 těles) | vadný díl po vyčerpání pokusů pojmenovat a skončit; export zrychlit | opraveno: celá motorka 230 s místo zhruba 15 minut; průběh jmenuje díl, který se právě počítá, a neplatný díl se vypíše jménem. Platný díl umístěný daleko od počátku se už nehlásí jako vadný |
| MT28-20 | Ostré hlášení z jednoho zkušebního běhu (prázdný dokument) odešlo do databáze, protože příkaz neměl obě proměnné `MCAD_REPORT_URL` a `MNCAD_REPORT_URL` | zkušební běhy jen přes obal, který nastaví obě | hlášení uzavřeno, pracovní skripty opravené |
| MT28-21 | Zesílení plochy (`surf.thicken`) na lomené ploše z profilů (kryt ruky, tři řezy s hranou) vytvořilo neplatné těleso. Program na to upozornil až dalším prvkem hláškou o záporném objemu | prvek zesílení po výpočtu zkontrolovat a odmítnout hned, s radou (vnější minus vnitřní těleso) | opraveno odmítnutím: zesílení se po výpočtu hned zkontroluje a vadné se odmítne s radou (vnější minus vnitřní těleso). Zesílit lomenou plochu program dál neumí |

## Celé letadlo v letu (LT28, zadání majitele 31. 12. 2026) – cíl celého programu

Majitel: nakreslit celé velké dopravní letadlo a odsimulovat ho v letu – ovládací prvky, přístroje („budíky“), vazby,
aerodynamiku, hydrauliku, elektroniku, pneumatiku. MCAD má být **ověřené zrcadlo pro agenty**: agent si v něm ověří svůj
výstup a dostane zpět pravdivý výsledek. Totéž musí jít člověku v okně.

**Pravidlo zrcadla (platí pro každý výpočet v MCADu):** jde zadat textem i oknem; výsledek je strojově čitelný, s jednotkami,
předpoklady a odhadem nejistoty; má ověřovací úlohu s ručním výpočtem nebo veřejně známou hodnotou v testech; mimo ověřený
rozsah program řekne „neověřeno“, nikdy nevydá číslo jako jisté.

**Pořadí majitele:** proudění vzduchu a kapalin (SI28) → pneumatika, hydraulika, elektřina, elektronika a jejich simulace →
systémová simulace a let → materiály, kompozity, chemie, fyzika, prvky, atomy a molekuly (po vzoru MATLABu).

| Bod | Co | Hotovo, když | Stav |
|---|---|---|---|
| LT28-01 | Jednotný protokol ověřeného výsledku pro všechny výpočty (hodnota, jednotka, předpoklady, nejistota, ověřený rozsah, stav „neověřeno“) | každý výpočet v MCADu ho vrací textem i v okně; test hlídá, že žádný nechybí | hotovo na větvi `claude/w28-protokol`: společný modul `website/src/cad/w28protokol/` a řádek `= … proof …` za výsledkem 19 druhů výpočtů, stejný protokol v 15 oknech (PC i 390 px). Ověřené výpočty mají v protokolu největší odchylku z testů a test, ze kterého pochází; **neověřené (chybí nezávislé srovnání):** sled kroků pneumatiky, doba vypnutí jističe a pojistky, asynchronní motor v obvodu, odpoutání a výška 15 m, přistání, ventilátor, únava, hmotnost a čas tisku. Test `w28protokol/protokol.test.ts` projde všechny výpočetní příkazy a neprojde, když nový příkaz nemá zařazení nebo protokol; okna hlídá `e2e/cad-w28-protokol.e2e.cjs`. Zbývá: srovnání pro neověřené výpočty, pružiny (`pružina`) mají dál vlastní výpis |
| LT28-02 | Hydraulika v čase: čerpadlo, akumulátor, rozvaděče, serva, válce, netěsnost, tlakové rázy; schéma ISO 1219 shodné se sestavou | ručně spočtený válec se zátěží a vyprázdnění akumulátoru sedí do 2 % | **v čase hotovo** (větev `claude/w28-hydraulika`): `hydraulika válec|servo|akumulátor|ráz|kroky` a okno Hydraulika v čase, odchylky od vzorců jsou v `website/src/cad/w28hydro/theory.test.ts`; **otevřené zůstává schéma ISO 1219** |
| LT28-03 | Pneumatika v čase: plnění a vyprázdnění objemů, kritický průtok, rychlost válce, krokový diagram (navazuje na PN28) | plnění nádoby přes trysku sedí se vzorcem do 2 % | hotovo na větvi claude/w28-pneumatika: válec s rozvodičem 3/2, 5/2, 5/3, hadicí, škrcením, tlumením a vzdušníkem, nádoba a krokový diagram více válců, textem (`pneumatika`) i oknem na PC a mobilu, s rozptylem času; nádoba sedí na vzorce do 0,03 %, ustálená rychlost válce do 0,01 %, bilance hmoty na zaokrouhlení, dvě změřené nádoby (Dutton, Coverdill 1997) do 0,03 poměrného tlaku; zbývá porovnání s měřeným válcem, tlaková vlna v dlouhé hadici, netěsnost a schéma ISO 1219 (PN28) |
| LT28-04 | Elektrické obvody: stejnosměrné, střídavé a přechodné děje, zdroje, jištění, vodiče a úbytek napětí, motory | RC, RL, RLC a třífázová zátěž sedí s ručním výpočtem do 0,1 % | hotovo na větvi `claude/w28-obvody` (příkaz `obvod`, okno Elektrický obvod); ruční výpočet sedí do 0,002 %; jištění a asynchronní motor jsou odhad z uvedených mezí; asynchronní motor v čase zatím ne |
| LT28-05 | Elektronika: diody, tranzistory, zesilovače, číslicové obvody, snímače, řídicí program | veřejné učebnicové obvody sedí; mimo rozsah „neověřeno“ | hotovo na větvi `claude/w28-elektronika` (příkaz `obvod`, okno Elektrický obvod); přesná řešení sedí do 0,01 %, astabilní obvod proti učebnicovému vzorci do 0,5 %, příklady z učebnice do 0,12 % (jeden 2,4 % kvůli jinému teplotnímu napětí v knize); nestabilní obvod se odmítne; tyristory, ohřev součástek a asynchronní motor v čase zatím ne |
| LT28-06 | Systémová simulace: bloky a signály v čase, regulátory, propojení mechaniky, hydrauliky, elektřiny a řízení v jednom výpočtu | hmota s pružinou, regulovaný pohon a servo sedí s přesným řešením; energie se neztrácí | hotovo na větvi `claude/w28-soustava`: příkaz `soustava` (EN/DE `system`) a okno Soustava v čase se schématem bloků a grafy; odchylky od přesných řešení do 0,013 % a bilance energie do 0,0022 % jsou v `website/src/cad/w28soustava/theory.test.ts`; hmota a moment setrvačnosti i z dílu nebo sestavy; pro let (LT28-09, 10) je připravený prvek `model` a krokování `Sim.advance/set/get`; zbývá porovnání s měřením skutečného stroje, vůle v převodech, asynchronní motor a polovodiče |
| LT28-07 | Drak letadla: profil, křídlo s kroucením a vzepětím, trup, ocasní plochy, podvozek, klapky; parametry místo ruční kresby | celek z parametrů bez kolize, s hmotností, těžištěm a momenty setrvačnosti | hotovo na větvi `claude/w28-drak`: příkaz `drak` a okno Drak letadla; ukázkový letoun 44 platných dílů i s nosníky a žebry bez průniku ve výchozí poloze i při obou krajních sadách výchylek, hmotnost po celcích (z modelu, zadaná, kdyby byl plný), těžiště a setrvačnost; STEP se po znovunačtení shoduje. Nosníky křídla s pásnicemi a žebra jako tělesa doplnil LT28-13. Zbývá: nosná skříň v trupu, sloty a výsuv klapek, dveře a okna |
| LT28-08 | Aerodynamické součinitele celého letadla (metoda vírové mříže + odporové korekce, případně tunel) a účinnost kormidel | eliptické křídlo a veřejné ověřovací případy sedí do 5 % | hotovo na větvi `claude/w28-drak`: příkaz `součinitele` a okno Součinitele letounu s rozložením tlaku a vztlaku ve 3D; obdélník, kruh, elipsa a šípové křídlo z veřejných zdrojů do 0,2 %, celý letoun proti nezávislému programu do 4 %; tabulka JSON a CSV pro LT28-09 a LT28-13 (`website/src/cad/w28drak/aero.ts`, `AeroTable`, `coefAt`). Derivace podle změny náběhu (`CL.ad`, `Cm.ad`) ze zpoždění srázu na ocasu. Zbývá: srovnání celého letounu s měřením, vliv trupu a gondol na proud u křídla, odtržení; přírůstek odporu klapek a podvozku v letu je odhad podle učebnice; nadzvuk čeká na SI28-17 |
| LT28-09 | Let v šesti stupních volnosti: atmosféra, tah podle výšky a rychlosti, spotřeba, vítr, vzlet, stoupání, let, přistání, vyvážení a stabilita | ustálený let a klouzání sedí se vzorci; veřejné kontrolní případy letové mechaniky v testech | hotovo na větvi `claude/w28-let`: příkaz `let` (EN `flight`, DE `flug`) a okno Let letadla; vyvážení, kmity, kormidla, poryv, výpadek motoru, vzlet a přistání, kulatá rotující Země volitelně, záznam letu JSON s polohou modelu pro LT28-11. Odchylky (`website/src/cad/w28let/theory.test.ts`): ISA proti ICAO Doc 7488 do 0,0004 %; kmity dopravního letounu z učebnice (Etkin, Reid, Dynamics of Flight, tab. 6.1 a 6.6) do 0,34 %; lehké letadlo (Nelson, Flight Stability and Automatic Control) do 0,7 %, jeho spirála se liší o 0,0004 1/s (5 %, kniha zaokrouhluje matici); volná tělesa podle veřejných zkušebních případů NASA/TM-2015-218675 do 0,00002 % v rychlosti a 0,3 stopy ve výšce (kulatá Země), kvádr s tlumením do 0,4° (rozptyl programů ve zdroji); klouzání a zatáčka přesně, poryv 0,11 %, rozjezd 0,04 %. Neumí pružný drak, přízemní účinek a okolozvukovou oblast (`reliable=no`). Letadlo zadává rozhraní `Plane` (`plane.ts`), součinitele ukázky jsou ručně zvolené. `let drak` a volba Z draku v okně (větev `claude/w28-vydani-17`) převezmou hmotnost, těžiště, setrvačnost a součinitele z otevřeného draku a u každého údaje napíšou původ; kmity sedí s nezávislým výpočtem z téže tabulky do 1 % (fugoid do 3 %, `website/src/cad/w28let/craft.test.ts`); mimo náběh tabulky, nad kritickým Machem a u výchylek nad 15° je `reliable=no`. Tah motoru, pérování a odpor klapek a podvozku jsou odhad |
| LT28-10 | Řízení: řídidla → signál → hydraulický válec → kormidlo s převodem, dorazy a rychlostí; autopilot; výpadek okruhu | porucha jednoho okruhu má v letu předpokládaný následek | hotovo na větvi `claude/w28-let` jako část příkazu `let` (`řízení`, `okruh`, `servo`, `kormidlo`, `autopilot`, `tlumič`, `knipl`, `porucha okruh`) a okna Let letadla: signál se zpožděním a válce na okruzích s akumulátorem, nebo táhla s vůlí a pružností a silou pilota; závěsový moment, stání válce, rychlost a dorazy; držení výšky, kurzu nebo náklonu a rychlosti, tlumič vybočení se zesílením z vlastních čísel. Ověření (`website/src/cad/w28let/rig.test.ts`): rychlost válce proti úplné síti oleje z LT28-02 do 0,5 %, přestavení 20 mm do 2 %, stání válce do 2 %, olej z akumulátoru do 2 %, holandský krok s tlumičem proti lineární uzavřené smyčce do 3 % vrcholu; po ztrátě jednoho ze dvou okruhů zbývá polovina momentu a let se nezmění, po ztrátě obou se kormidla natočí po proudu a autopilot výšku neudrží. Tabulku součinitelů z LT28-08 (`mcad-aero/1`) převádí `joinAero` (`website/src/cad/w28let/join.ts`), příkaz i okno ji berou z otevřeného draku. Zbývá: pohon klapek a podvozku z okruhů, čerpadlo závislé na motoru, kmit kormidla na oleji (třepetání) |
| LT28-11 | Kabina a přístroje: rychloměr, výškoměr, umělý horizont, variometr, motorové a hydraulické údaje, výstrahy; ovládání myší, dotykem i textem | údaj přístroje se rovná hodnotě ve výpočtu; let jde odletět z okna i z příkazů | hotovo na větvi `claude/w28-kabina`: příkaz `kabina` (EN, DE `cockpit`) a okno Kabina letadla; jedenáct přístrojů vlastní kresby čte jen záznam letu, chybějící údaj je „bez údaje“; otáčky N1 a N2 zná motor zadaný strojem (`motor stroj […]`). Živý let běží ve vlákně po taktech 0,05 s, řídí se myší, dotykem i klávesami, autopilotem s cílovou výškou, kurzem a rychlostí; pauza, posun, rychlost přehrávání, uložení a otevření záznamu. Stejné povely dají v okně i v CLI do posledního znaku stejné přístroje (`website/e2e/cad-w28-kabina.e2e.cjs`), zpomalení pod skutečný čas okno oznámí. Ověření (`website/src/cad/w28kabina/read.test.ts`, `fly.test.ts`): rychlost a tlaková výška s QNH proti vzorcům, budíky proti záznamu, konce stupnic, přechod 360°/0°, převrácené letadlo. Odchylky: kurz je zeměpisný (bez magnetické deklinace), přístroje nemají vlastní chyby a zpoždění, nejdelší let 30 minut |
| LT28-12 | Celé letadlo jako sestava: drak, dva motory (MO28), podvozek, soustavy, kabina; plynule i na mobilu | otevře se podle mezí VE28 a hmotnosti sedí po celcích | hotovo na větvi `claude/w28-vydani-19`: `drak celé` (EN `airframe complete`, DE `flugwerk komplett`) a volba v okně Drak letadla; 134 dílů, 0 průniků, 200,2 t v deseti celcích, STEP po zpětném načtení platný. Motory jsou rozkreslené podle zadaného oběhu a dmychadlo se musí do gondoly vejít, dva hydraulické okruhy vedou otvory v potahu a žebrech k válcům kormidel, elektřina a kabina pro dva. `let drak` a `kabina drak` berou tah, spotřebu a otáčky z oběhu; nakreslené letadlo řídí i okno kabiny, na PC i mobilu. Stavba v prohlížeči na zkušebním stroji: 57 s bez kontroly průniků (mobilní zobrazení), 181 s s ní (PC). Zrychleno na větvi `claude/w28-protokol`: stejný příkaz na zkušebním stroji bez prohlížeče 179 s → 84 s při shodných hmotnostech, těžišti, momentech a počtu průniků; průniky 117 s → 31 s (mezera 4 mm u kořene se dokazuje jemnou sítí jen na sousedních plochách, `w28rychlost/near-faces.ts`), objem po prvcích si pamatuje nezměněné plochy (`w28motor/spline-mass.ts`). Testy `w28drak/outfit.test.ts`, `outfit-kernel.test.ts`, `w28let/cycle.test.ts`, `e2e/cad-w28-drak.e2e.cjs`. Zbývá: zkouška na skutečném telefonu, vedení stojinou k motoru, pohon klapek a zatahování podvozku, průměry vedení a válců z výpočtu hydrauliky, palivové nádrže jako tělesa |
| LT28-13 | Zatížení z letu rovnou do pevnosti (obálka násobků, poryvy, přistání), únava po letech | křídlo: průhyb a napětí sedí s nosníkem | hotovo na větvi `claude/w28-zatizeni`: příkaz `zatížení` a okno Zatížení křídla; obálka násobků a poryvů podle 14 CFR 25.333–25.341 a 23.333–23.341 (znění 2011), přistání, posouvající síla, ohyb a krut po rozpětí, napětí ve skříni, průhyb; únava je NEOVĚŘENÁ a počet letů se neukazuje (četnosti cyklů TWIST souhlasí s veřejnou tabulkou, velikosti stupňů ověřit nešlo); část `nosníky` přidá do draku nosníky, pásnice a žebra jako tělesa (`website/src/cad/w28zatizeni/`). `díl` vyrobí pásnici s částí stojiny i s řádkem `pevnost`; posun konce i napětí mimo vetknutí v MKP sedí s nosníkem do 5 % (dřívější třetina navíc byla chyba sítě: sražená hrana tenké stěny dělala falešný vrub). Síla na plochu v pevnosti nově jde skutečným těžištěm plochy (tenké stěny). Zbývá: celý nosník nebo skříň v MKP, pevnost po zvlnění, dynamický poryv s pružným křídlem, přistání s klapkami a tažnou silou podvozku, podélníky jako tělesa, ověření velikostí poryvů proti originálu TWIST (NLR TR 73029), šíření trhlin; kontrola průniků draku s žebry trvá místo 365 s 56 s |
| LT28-14 | **Skutečný detail letadla (majitel 1. 1. 2027: „140 dílů je málo, letadlo jich má miliony“).** Velký dopravní letoun má řádově 3 miliony kusů i se spojovacím materiálem; dnešní `drak celé` je zjednodušený model pro let a hmotnosti. První krok: dva podrobné motory (MO28, 3 558 kusů každý) místo zjednodušených, každý jako jedna opakovaná podsestava | letadlo nad 7 000 kusů, 0 průniků, hmotnost motorů sedí s podrobným modelem | první krok hotov na větvi `claude/w28-protokol`: v části gondola jde napsat `sestava "název"` (i volba v okně Drak letadla, PC a mobil) a místo gondoly a náhradního motoru se vloží otevřená sestava motoru. Motor se změří a nezmenšuje, stojina dosedne na jeho skutečný obrys, obě strany sdílejí jednu podsestavu. Ukázka `website/testdata/letadlo/letoun.txt` je letoun zvětšený 1,12× (trup 66 m, 288 t): **7 200 kusů, 184 různých dílů, 0 průniků**, motor 3 558 kusů a 13 154 kg stejně jako samostatná sestava, těžiště ve 22,3 % střední tětivy, příďový podvozek nese 7 %. STEP 83 MB zpětně načtený má stejný objem i obálku a 7 304 těles; 7 280 prošlo přesnou kontrolou, 24 těles nad 400 ploch jen rychlou. Čas na zkušebním stroji bez prohlížeče: stavba, zvážení a průniky 11 až 13 minut a 3,2 GB, i se STEPem 14 minut a 5,0 GB, kontrola STEPu 20 minut. Otevření tak velkého letadla v prohlížeči a na mobilu se nezkoušelo (LT28-18); chybí závěsy motoru a vedení stojinou |
| LT28-15 | Konstrukce draku po skutečných dílech z pravidel: přepážky, podélníky, panely potahu, podlahové nosníky, spojky, výztuhy, dveře a okna | nad 50 000 kusů s kusovníkem; hmotnost draku a napětí sedí se zjednodušeným modelem do 5 % | otevřeno |
| LT28-16 | Nýty a šrouby jako pravidlo spoje (rozteč, průměr, délka podle tloušťky): každý kus je v kusovníku, hmotnosti a pevnosti spoje, tvar se ukáže až při přiblížení, otvory na výkrese a v STEPu dílu | nad 1 000 000 kusů v kusovníku, soubor ani paměť nerostou s počtem kusů | otevřeno |
| LT28-17 | Soustavy a vybavení po dílech: kabelové svazky, potrubí, ventily, držáky, sedadla, obložení, klimatizace, palivo | kusovník po soustavách, vedení bez průniku s konstrukcí | otevřeno |
| LT28-18 | Otevření a práce s milionem výskytů: rozklad po oblastech, načítá se jen to, co je vidět, kolize a hmotnosti po podsestavách z uložených výsledků, zbytek počítá server (navazuje na VE28-01 až 03, SV28-03) | 1 000 000 výskytů: první pohled do 15 s, otáčení aspoň 20 snímků/s na běžném počítači | otevřeno – zatím změřeno 7 200 kusů (viz VE28-13); rozklad po oblastech a milion výskytů nezačaty |
| LT28-19 | **Podsestava (majitel 1. 1. 2027).** Podvozek hlavní a příďový: noha s tlumičem, vzpěry, závěsy, kola, brzdy, pneumatiky, zasouvací a řídicí válce, zámky, dveře | zasunutí a vysunutí bez kolize, síla v tlumiči a napětí nohy při přistání; dál podle závazného postupu níže | hlavní podvozek **složený a zatahuje se**: 620 kusů, 3 497 kg, 0 kolizí v klidu i ve 41 polohách pohybu; příďový 189 kusů, 418 kg, 0 kolizí, řízení i zatažení (`testdata/letadlo/podvozek*/sestavit.sh`); výkresy dílů i sestav a STEP zpětně přečtené, 3 díly a 1 podsestava i klikáním se shodným objemem; chybí dveře přídě, pohon řízení, zdvih tlumiče, síly a napětí při přistání, únava, klikání zbylých dílů, vložení do letadla |
| LT28-20 | **Podsestava (majitel 1. 1. 2027).** Trup: přepážky, podélníky, panely, podlaha, tlaková přepážka, dveře, okna (kusy z LT28-15) | přetlak kabiny, hmotnost celku; dál podle závazného postupu níže | rozpracováno |
| LT28-21 | **Podsestava (majitel 1. 1. 2027).** Křídla: nosníky, žebra, podélníky, panely, klapky s drahami, sloty, křidélka, rušiče vztlaku | vysunutí klapek bez kolize, průhyb z letu; dál podle závazného postupu níže | otevřeno |
| LT28-22 | **Podsestava (majitel 1. 1. 2027).** Ocasní plochy a kormidla: skříně, závěsy, pohony | výchylky v mezích, závěsy v pevnosti; dál podle závazného postupu níže | otevřeno |
| LT28-23 | **Podsestava (majitel 1. 1. 2027).** Motory se závěsem a gondolou (motor z MO28): uložení, kapoty, obraceč tahu, přípojky | 7 116 kusů, 0 průniků, tah přes závěs; dál podle závazného postupu níže | otevřeno |
| LT28-24 | **Podsestava (majitel 1. 1. 2027).** Palivový systém: nádrže v křídle a trupu, čerpadla, ventily, potrubí, odvětrání, měření množství | průtok k motorům, přečerpání, těžiště podle paliva; dál podle závazného postupu níže | otevřeno |
| LT28-25 | **Podsestava (majitel 1. 1. 2027).** Hydraulické okruhy: čerpadla, nádrže, akumulátory, filtry, ventily, trubky s příchytkami, válce | tlak a rychlost každého válce, výpadek okruhu; dál podle závazného postupu níže | otevřeno |
| LT28-26 | **Podsestava (majitel 1. 1. 2027).** Kabeláž a elektřina: generátory, rozvaděče, svazky, konektory, příchytky, světla | úbytek napětí, jištění, svazek bez průniku a pod nejmenším ohybem neprojde; dál podle závazného postupu níže | otevřeno |
| LT28-27 | **Podsestava (majitel 1. 1. 2027).** Ovládání: řídidla, pedály, páky, převody, signály, autopilot, přístroje a budíky v kabině | pohyb řídidla vychýlí kormidlo o spočtený úhel; dál podle závazného postupu níže | otevřeno |
| LT28-28 | **Podsestava (majitel 1. 1. 2027).** Klimatizace, přetlak a vzduch z motorů, odmrazování, kyslík | průtok a teplota v kabině; dál podle závazného postupu níže | otevřeno |
| LT28-29 | **Podsestava (majitel 1. 1. 2027).** Sedadla: kolejnice, rám, polstr, opěrky, pásy, stolek | jedno sedadlo do posledního šroubu, v letadle opakované; pevnost při 9 g dopředu; dál podle závazného postupu níže | otevřeno |
| LT28-30 | **Podsestava (majitel 1. 1. 2027).** Interiér: obložení, stropy, police na zavazadla, kuchyňky, toalety, schody, nákladový prostor | kusovník po úsecích, 0 průniků; dál podle závazného postupu níže | otevřeno |

**Závazný postup každé podsestavy letadla (majitel 1. 1. 2027: „po detailech, pintlich, do hloubky, jinak to nebude mít efekt“).** Podsestava je hotová, až má splněných všech osm bodů:

1. Rozpis dílů do posledního šroubu: název, materiál, hlavní rozměry, uložení, počet kusů.
2. Celá postavená **textem přes vzdálené připojení agentů (MCP)**, ne jen příkazovou řádkou.
3. Totéž postavené **klikáním myší a klávesnicí** v prohlížeči jako člověk, bez textových příkazů.
4. Porovnání obou: objem, hmotnost, těžiště, obrys, počty děr a závitů, vazby, STEP. Rozdíl nad 0,01 % se vysvětlí nebo opraví.
5. Funkce: pohyb, průniky v krajních polohách, zatížení, napětí, únava; u soustav tlak, průtok, napětí, teplota.
6. Výkres každého vyráběného dílu a sestavy s tolerancemi, drsnostmi a kusovníkem; PDF, DXF a STEP zpětně přečtené.
7. Každá nalezená chyba: hlášení → test, který ji ukáže → oprava → zopakovat krok. Počet chyb a co to bylo se zapíše k podsestavě.
8. Vložení do letadla: 0 průniků se sousedy, sedí hmotnosti po celcích a čas otevření v mezích VE28.

Letadlo je vlastní návrh ve velikosti velkého dvoumotorového dopravního stroje, bez značky a bez převzatých podkladů výrobce.
Je to vývojová a výuková simulace, ne podklad k provozu nebo schválení letadla; program to u výsledku uvede.

## Řemeny a řemenice (RE28, zadání majitele 1. 1. 2027: „všechny druhy, přidej je do normálií“)

| Bod | Co | Hotovo, když | Stav |
| --- | --- | --- | --- |
| RE28-01 | Klínové řemeny: klasické, úzké, vroubkované, oboustranné šestihranné, násobné, článkové, variátorové | délka z normy, osová vzdálenost spočtená, v řemenici bez kolize | sloučeno ve vydání 26 |
| RE28-02 | Ozubené řemeny metrické, palcové a s oblým zubem, i oboustranné a otevřené; Poly-V, ploché, kruhové | totéž, zub zapadá do řemenice | tamtéž |
| RE28-03 | Řemenice ke všem druhům | drážky podle normy, náboj, pero, upínací pouzdro | tamtéž, pouzdra zbývají |
| RE28-04 | Výpočet převodu: výkon, otáčky, počet řemenů nebo šířka, předpětí, síla na hřídel (příkaz, okno, MCP) | proti příkladu z normy nebo učebnice | HOTOVO na větvi `claude/w28-remen-pohon`: `řemenový pohon …`, okno Nástroje › Analýza, nástroj `calculate_belt_drive`; klínové SPZ–SPC, XPZ–XPC, Z–D a HTD 5M, 8M, 14M proti dvěma katalogům, ISO 5292 a třem příkladům. Zbývá: palcové a ostatní ozubené, Poly-V, ploché (chybí druhý zdroj), napínací kladka |

## Materiálová knihovna, normy a převodníky (NM28, zadání majitele 1. 1. 2027)

Každá hodnota má zdroj a údaj, zda jde o nejmenší zaručenou, typickou nebo přepočtenou hodnotu. Převod mezi normami je vždy „nejbližší odpovídající“, ne totožný
materiál; program řekne, čím se liší. Vše textem (příkaz, MCP), oknem i do razítka, česky, anglicky a německy.

| Bod | Obsah | Hotovo, když | Stav |
| --- | --- | --- | --- |
| NM28-01 | Převodník tvrdosti: Vickers, Brinell, Rockwell (HRC, HRB, HRA), Shore u plastů a pryže, pevnost v MPa; oddělené tabulky podle druhu materiálu | sedí s ISO 18265; mimo rozsah tabulky program hodnotu odmítne, neodhaduje | **hotovo pro nelegované a nízkolegované oceli** (EN ISO 18265, ověřeno druhým zdrojem do 2,5 %); tabulky pro nerez, hliník, měď a nástrojové oceli chybí, program převod odmítne; Shore D u plastů ano, Shore A u pryže ne |
| NM28-02 | Převodník drsnosti: Ra, Rz, staré značky ∇ až ∇∇∇∇, třídy N1 až N12, RMS a µin; co které obrábění dosáhne | Ra ↔ N přesně podle ISO 1302; Ra ↔ Rz vždy jako rozsah, ne jedno číslo | **hotovo**, na webu od vydání 25; značky ∇ jen podle JIS (řady ČSN a DIN 3141 nedoložené), dosažitelná drsnost podle obrábění z jednoho zdroje |
| NM28-03 | Převodník označení: W.Nr., EN, DIN, ČSN a ČSSR (11 523, 12 050, 17 240, 42 4201), JIS (S45C, SUS304, SCM440), AISI / SAE / ASTM / UNS, GOST, BS, AFNOR | nejdřív 150 nejběžnějších ocelí, nerezů, litin, hliníků a mědí; každý řádek ze dvou zdrojů | **hotovo**, na webu od vydání 25: 229 kovů, z toho 170 ze dvou a víc zdrojů; zbylých 59 program označí „jen jeden zdroj“; prázdné pole = údaj nemá |
| NM28-04 | Plasty: POM-C a POM-H, PA6, PA66, PA6 G, PE-HD, PE 500, PE 1000 a jeho zelené kluzné druhy (S green), PP, PVC, PTFE, PEEK, PET, PC, PMMA, ABS, PVDF, PSU, PEI, plněné sklem a uhlíkem | hustota, pevnost, tažnost, modul, teplota použití, nasákavost, tření, tvrdost; rozdíl POM-C a POM-H výslovně | **hotovo**, na webu od vydání 25: 33 plastů včetně plněných a zeleného PE-UHMW; typické hodnoty, rozdíl POM-C a POM-H výslovně |
| NM28-05 | Spékané materiály: železo, ocel, nerez, bronz, slinuté karbidy, keramika; pórovitost a napuštění olejem | třídy podle ISO 5755 a DIN 30910, hustota z pórovitosti, pevnost, použití (pouzdra, filtry, ozubená kola) | částečně: ložiska a díly podle ISO 5755, hustota z pórovitosti, karbidy, keramika; chybí DIN 30910, spékaný nerez a filtry (bez zdroje) |
| NM28-06 | Kovy: pevnost, mez kluzu, tažnost, modul, tepelné zpracování, svařitelnost, obrobitelnost; letecké oceli a slitiny | hodnoty podle tloušťky a stavu z normy; pevnostní výpočet je bere odtud | částečně: pevnost podle stavu a tloušťky u 82 kovů, tepelné zpracování u 55, výpočet pevnosti je bere odtud; u zbytku a u leteckých ocelí údaj chybí (bez zdroje) |
| NM28-07 | Okno „Materiály a převody“: hledání podle kteréhokoli označení, porovnání vedle sebe, filtr podle vlastností, vložení do dílu, razítka a kusovníku | průchod na počítači i na mobilu | **hotovo**, na webu od vydání 25 (`e2e/cad-w28-material`, počítač i mobil) |
| NM28-08 | Text a MCP: `materiál hledat`, `materiál převod 11 523 na JIS`, `převod tvrdost 45 HRC`, `převod drsnost Ra 1,6` | agent dostane hodnotu, zdroj a omezení; zkouška naslepo | **hotovo** přes příkazovou řádku i MCP; zkouška naslepo cizím agentem chybí |

Pořadí: 01 a 02, pak 03, 04, 05, 06; okno a text průběžně s každým bodem.

## Materiály, chemie a stavba hmoty (MF28, zadání majitele 31. 12. 2026) – po LT28

| Bod | Co | Hotovo, když | Stav |
|---|---|---|---|
| MF28-01 | Materiály podle teploty a rychlosti zatížení, plasticita, tečení, lom; zdroj u každé hodnoty | tahová zkouška a tečení sedí s veřejnými daty | otevřeno |
| MF28-02 | Kompozity: vrstvy, orientace, tuhost a pevnost skladby, sendvič, vady; skladba přímo na dílu a výkres pokládky | učebnicové skladby (klasická laminátová teorie) sedí do 0,1 % | otevřeno |
| MF28-03 | Periodická tabulka a prvky jako základ: hmotnosti, izotopy, vlastnosti, slitiny ze složení | hodnoty shodné s veřejnými tabulkami, se zdrojem | otevřeno |
| MF28-04 | Atomy a molekuly ve 3D: stavba, vazby, geometrie, krystalové mřížky, výpočet hustoty z mřížky | voda, metan, benzen, ocel a hliník sedí s tabulkami | otevřeno |
| MF28-05 | Molekulová dynamika jednoduchých látek (teplota, tlak, tuhost krystalu) | argon a měď sedí s veřejnými hodnotami; mimo ně „neověřeno“ | otevřeno |
| MF28-06 | Chemie: vyčíslení rovnic, látkové bilance, rovnováhy, reakční teplo, spalování paliv, koroze | učebnicové příklady; bez návodů k výrobě nebezpečných látek | otevřeno |
| MF28-07 | Fyzika a matematika: vzorce s kontrolou jednotek, rovnice, soustavy, diferenciální rovnice, matice, statistika, grafy | příkaz i okno; jednotky, které nesedí, program odmítne | otevřeno |

## Audit z kreslení motoru s převodovkou (AU28, majitel 1. 1. 2027: „oprav vše co nejdřív“)

Zdroj: čtyři reporty agenta z CLI `0.1.0-4bf24586`. Každý bod se nejdřív ověří na dnešní verzi a **na všech třech cestách: okno a myš, text / `mcad` / místní MCP, vzdálený plugin**. Hotovo = zkouška, která na staré verzi padá a na nové prochází.

| Bod | Co opravit | Zkouška | Řeší |
| --- | --- | --- | --- |
| AU28-01 | Plný protokol staršího běhu zůstává pod stejným názvem; po opětovném uložení jiný otisk v soupisu | dlouhý neúspěšný běh, pak krátký úspěšný; uložit → PDF → uložit – **HOTOVO (`w28behy/runs.test.ts`): záznam každého běhu v `.mcad-behy`, `posledni.json`, starší plný protokol se odloží; soupis má otisk posledního uložení** | B – HOTOVO (vydání 26), ověřeno v okně, CLI, místním MCP i pluginu |
| AU28-02 | Jeden celkový neúspěch zakryje platné soubory | dávka dvou dílů, jeden bez kóty: stav u každého souboru zvlášť – **HOTOVO (`w28behy/runs.test.ts`): `own=ok|open|fail` u každého souboru, nevzniklý soubor zůstává `written=no` s řádkem a důvodem** | B – HOTOVO (vydání 26), ověřeno v okně, CLI, místním MCP i pluginu |
| AU28-03 | „HOTOVO pro výrobu“ a „všechny díly mají platný výkres“ říkají víc, než bylo ověřeno | neúplný list podřízeného dílu se v přehledu sestavy přizná | hlavní – HOTOVO (vydání 26) |
| AU28-04 | Vložení podle názvu souboru místo názvu dokumentu | `vložit` najde i podle souboru, nebo nabídne správný název | hlavní – HOTOVO (vydání 26) |
| AU28-05 | Polokruh: kontrola chce poloměr i výšku a pak je hlásí jako dvojí kótu | polokruh, čtvrtkruh, výseč, pánev, víko | A – HOTOVO textem, pluginem i oknem (vydání 27, `e2e/cad-w28-vykres-cesty`) |
| AU28-06 | Závit v pomocném pohledu a plný vnější závit ztrácejí označení | šikmý M14×1,25, šroub se závitem po celé délce | A – HOTOVO textem, pluginem i oknem (vydání 27, `e2e/cad-w28-vykres-cesty`); šikmý M14×1,25 v pomocném pohledu ověřen i pluginem a oknem na PC a mobilu (2. 1. 2027) |
| AU28-07 | Doporučená oprava nález neodstraní | oprava se sama přepočte, jinak program přizná, že to neumí | A – HOTOVO textem, pluginem i oknem (vydání 27, `e2e/cad-w28-vykres-cesty`) |
| AU28-08 | Malá kulička s poznámkou se odmítne jako „jen text“; dva listy jednoho dílu | kulička Ø5, dva listy, prázdná maketa | A – HOTOVO textem, pluginem i oknem (vydání 27, `e2e/cad-w28-vykres-cesty`) |
| AU28-09 | Po změně modelu nabídnout nové navázání kóty | změna průměru, kóta se znovu odvodí | A – HOTOVO textem, pluginem i oknem (vydání 27, `e2e/cad-w28-vykres-cesty`) |
| AU28-10 | Opakovaný export malého dílu staví celou zakázku (koule 142 s STEP, 132 s PDF) | export nezměněného dílu v zakázce do 15 s – **HOTOVO (`w28behy/replay-slice.test.ts`): koule v zakázce s těžkými díly STEP + PDF 138–207 s → 4,2 s; přehrává se jen historie dílu, při neshodě celý deník; ověřeno i v okně (2,3 s) a ve vzdáleném pluginu (`e2e/cad-w28-behy`, `e2e/cad-w27-mcp` část E)** | B – HOTOVO (vydání 26), ověřeno v okně, CLI, místním MCP i pluginu |
| AU28-11 | Hotový soubor a odkaz ohlásit hned; překročení paměti po uložení | odkaz v protokolu před závěrečnou kontrolou, chyba nese poslední uložený soubor – **HOTOVO (`w28behy/early.test.ts`): hotové soubory a odkazy po 3 s na stderr a ve stavu úlohy MCP, zásah hlídače nese uložený soubor, revizi, otisk a odkaz; okno: konzole a `window.mcad.runs()`, vzdálený plugin: dialog s tlačítkem Uložit a nástroj `stav` za běhu, místní MCP: `notifications/progress`** | B – HOTOVO (vydání 26), ověřeno v okně, CLI, místním MCP i pluginu ; ohlášení souboru za běhu v okně a pluginu až ve vydání 27 |
| AU28-12 | Původ dílu při předání mezi agenty, seznam ztrát u převodu do textu | převod vypíše nepřenesené kóty – **HOTOVO (`w28behy/script-dims.test.ts`): skript nese ruční kóty, zbytek vypíše po jedné (co, kde, proč); .mcad v jiné relaci původ prokáže** | B – HOTOVO (vydání 26), ověřeno v okně, CLI, místním MCP i pluginu |
| AU28-13 | Věrnost modelu a materiál u řemene a ozubení | kusovník a hmotnost řeknou „zjednodušeno, materiál neurčen“ | hlavní (RE28) – HOTOVO (vydání 26) |
| AU28-14 | Napínací kladka potichu pootočí řemenice | volba držet polohu, vypsaná stará a nová poloha | hlavní (RE28) – HOTOVO (vydání 26): `držet fáze`, zaškrtávátko „Kola neotáčet“, v hlášce které kolo o kolik |
| AU28-15 | „Vyhovuje“ bez rozsahu; úloha pevnosti a proudění se s modelem neuloží | otevřený model úlohu znovu spočítá | hlavní – HOTOVO: „Neposuzuje“ (vydání 26), úlohy uložené s modelem `výpočty …` a seznam v oknech (vydání 27) |
| AU28-16 | Neúplná kontrola kolizí vypadá jako hotová, nejde pokračovat | vypsané nevyřešené páry a pokračování od nich – **HOTOVO (`w28behy/clash-open.test.ts`): hláška, výpis, řádek D, `stav`, otevřené body výkresu i titulek okna uvádějí nevyřešené páry; pokračování dojde ke stejnému výsledku** | B – HOTOVO (vydání 26), ověřeno v okně, CLI, místním MCP i pluginu |
| AU28-17 | Opakovaný příkaz po přerušení | druhé smazání téhož není chyba – **HOTOVO (`w28behy/repeat.test.ts`): doložené opakované smazání = poznámka, ne ✗; u pořadových čísel řekne, že zmizela další položka** | B – HOTOVO (vydání 26), ověřeno v okně, CLI, místním MCP i pluginu |
| AU28-18 | Popsat všechny síťové cíle a obsah hlášení v návodu a pluginu | seznam v `mcad help` a v popisu pluginu | hlavní – HOTOVO (vydání 26) |
| AU28-19 | **`výkres auto` zahodí zadanou toleranci (JS9, H7)** | tolerance, drsnost i základny přežijí třikrát auto, změnu formátu, uložení a otevření | hlavní – HOTOVO (vydání 26) |
| AU28-20 | **Kóta k díře, kterou pozdější řez odstranil** | díra celá, rozříznutá, částečná, pryč | hlavní – HOTOVO (vydání 26) |
| AU28-21 | Počet děr ze dvou protilehlých stran | dvě čela, slepé proti sobě, průchozí ve dvou pohledech | A – HOTOVO textem, pluginem i oknem (vydání 27, `e2e/cad-w28-vykres-cesty`), v okně i s přidaným pohledem zespodu; středový kříž se kreslí jen u díry, kterou pohled ukazuje |
| AU28-22 | Věta o odhadu tolerancí odmítnutá; druhý list shodí první | viz AU28-08 | A – HOTOVO textem, pluginem i oknem (vydání 27, `e2e/cad-w28-vykres-cesty`) |
| AU28-23 | U nálezu veřejné číslo, pohled a hotový příkaz opravy | oprava zkopírovaná z hlášky funguje | A – HOTOVO textem, pluginem i oknem (vydání 27, `e2e/cad-w28-vykres-cesty`) |
| AU28-24 | Chyba jednoho dílu se ukáže u jiného | dávka A chyba, B v pořádku – **HOTOVO (`w28behy/incident.test.ts`): otevřený bod patří dokumentu, kde vznikl (i v zakázce a v dalším běhu), oprava ho zavře, ✗ v historii běhu zůstává** | B – HOTOVO (vydání 26), ověřeno v okně, CLI, místním MCP i pluginu |
| AU28-25 | `výkres poznámka` přepíše text bez upozornění | hláška ukáže smazaný text a `přidat` | A – HOTOVO textem, pluginem i oknem (vydání 27, `e2e/cad-w28-vykres-cesty`) |
| AU28-26 | **Anuloid: falešná kóta R0** | celý a oříznutý anuloid ve třech osách | hlavní – HOTOVO (vydání 26) |
| AU28-27 | STEP vidlice s anuloidem: 2 vadné plochy po načtení | tři velikosti vidlice i v sestavě | hlavní – HOTOVO (vydání 26) |
| AU28-28 | Díra začínající uvnitř materiálu bere i zpět | hláška uvede skutečný rozsah úběru | hlavní – HOTOVO (vydání 26) |
| AU28-29 | Kontrolní náhled i pro díl | PDF „neúplné – jen pro kontrolu“ se seznamem | hlavní – HOTOVO (vydání 26) |
| AU28-30 | **Kulové kapsy v kontrole kót chybějí** | klec ložiska: poloměr, počet, rozmístění | hlavní – HOTOVO (vydání 26) |
| AU28-31 | Listy dílů podsestavy se do celku nepřenesou | tříúrovňová sestava, nový list dítěte – **HOTOVO (`w28behy/nested-sheets.test.ts`): listy dílů uvnitř otevřené podsestavy převezme výkres připojit díly, sestava obnovit vše i sdílení celého projektu** | B – HOTOVO (vydání 26), ověřeno v okně, CLI, místním MCP i pluginu |
| AU28-32 | **Krátký odkaz nevznikl** – jediný pomalý dotaz nebo výpadek části | dotaz třikrát, část se zopakuje menší | **hotovo**, vydání 26 |
| AU28-33 | Po nezdařeném sdílení „odkaz“ a „odkaz ověřit“ potvrdily starší odkaz | zkouška v `w22/a4-share.test.ts` | **hotovo**, vydání 26 |

**Po vydání 26 (přání majitele 1. 1. 2027):** připravit aktualizovaný balíček pluginu pro GPT (texty, seznam nástrojů, oddíl o datech), zkusit ho proti živému serveru a poslat majiteli s postupem nasazení.

## Zpětná vazba pro agenty i lidi (ZV28, zadání majitele 1. 1. 2027)

Pravidlo pro celý program: kdo čeká nebo narazí, dostane odpověď od MCADu a nemusí ji zkoumat. Platí stejně v okně, v textu, v CLI i v pluginu.

**Dlouhá práce** řekne, co dělá, kolik procent je hotovo, kolik času nejspíš zbývá a jestli má smysl čekat. Odhad se opírá o změřený průběh, jinak se napíše „neznámo“.
**Chyba** řekne co, kde (díl, plocha nebo kóta, souřadnice), o kolik, nejspíš proč a co s tím; totéž místo jde v modelu nebo na výkrese označit. Nejistá příčina se napíše jako „nejspíš“.

| Bod | Co | Hotovo, když | Stav |
| --- | --- | --- | --- |
| ZV28-01 | Soupis všech prací nad 2 s a všech kódů chyb: co z pravidla dnes chybí | tabulka kód × kde, o kolik, proč, co s tím; hlídá ji zkouška, nový kód bez místa neprojde | **hotovo**: `w28vazba/soupis.ts` (všechny kódy ✗ / ⚠, nový bez místa neprojde překladem typů ani zkouškou), každá dlouhá práce má vlastní popis |
| ZV28-02 | Vadný STEP: místo vadné plochy, dotykový bod a rada | hláška obsahuje souřadnice, zkouška | **hotovo**, vydání 26 |
| ZV28-03 | Jeden průběh pro všechny práce: krok, procenta, uplynulo, zbývá, čekat ano/ne | stejná data v okně, CLI, `mcad mcp` i vzdáleném pluginu | **hotovo**: okno, CLI, `mcad mcp` i plugin; zbývající čas jen naměřený, jinak „neznámo“ |
| ZV28-04 | Plugin: průběh během volání (oznámení MCP), u práce delší než limit číslo úlohy a dotaz na stav | agent se dozví „62 %, zbývá 40 s“, práce se neztratí | **hotovo**: `notifications/progress`, číslo `B-1` / `U-…`, `stav` s `wait` |
| ZV28-05 | Kolize a přesahy: dvojice dílů, plochy, souřadnice, hloubka, objem, nejspíš příčina, o kolik a kam posunout | zkouška na deseti typických chybách sestavy; po provedení rady kolize zmizí | **hotovo**: 10 chyb, každá rada provedená a kolize zmizela; tlačítko v okně |
| ZV28-06 | Vazby a pohyb: která vazba brání, při jaké poloze se zasekne, které díly drhnou | zkouška na zaseklém mechanismu | **hotovo**: krok, čas, motor, vazby, drhnoucí díly a příkaz nápravy |
| ZV28-07 | Výkres: překryté kóty a texty s názvem listu, pohledu a polohou; obrázek s vyznačením | agent dostane souřadnice i obrázek | **hotovo**: list, pohled, mm na listu, obrázek s kroužkem |
| ZV28-08 | Označení místa chyby ve 3D a na výkrese jedním klikem z hlášky; textem a v pluginu obrázek s kroužkem | `ukázat chybu`, smoke v prohlížeči i na mobilu | **hotovo**: `ukázat chybu`, okno i telefon, obrázek v `mcad mcp` i ve vzdáleném `stav` |
| ZV28-09 | Stavba prvku (zaoblení, skořepina, průnik): která hrana, největší hodnota, která ještě projde | rada se spočítá a ověří stavbou | **hotovo**: největší hodnota, hrany, které neprojdou nebo se kříží, posun nástroje mimo těleso; vše ověřené stavbou |
| ZV28-10 | Přehrání se skutečným agentem bez znalosti programu | u každé z 20 nastražených chyb ji najde a opraví na první pokus | nezačato: potřebuje agenta, který program nezná |
| ZV28-11 | Nevyhovující výpočet je výsledek, ne chyba programu: řádek `P` radí změnit návrh a nehlásit, sám se nehlásí | jednotkově všechny kódy `*.fail` / `*.warn`; CLI, okno i plugin | **hotovo** (`w28vazba/zaver-vypoctu.ts`, `cad-w27-mcp` oddíl V) |
| ZV28-12 | Nástroj `stav` a dialog rozliší neprošel / prošel s otevřenými body / prošel (`verdict`) | cs/en/de, starší stránka bez údaje, okno i plugin | **hotovo** (`cad-w27-mcp` oddíl V) |

## Omezení sdíleného odkazu (SO28, zadání majitele 1. 1. 2027)

Ten, kdo odkaz nebo QR kód vytváří, vybere, co smí příjemce. Výchozí je vše. Platí pro živý i obyčejný odkaz.

| Bod | Co | Hotovo, když |
| --- | --- | --- |
| SO28-01 | „Jen prohlížení“: otočit, řez, měřit, skrýt i smazat a kreslit si na zkoušku; nejde uložit, exportovat, kopírovat, tisknout výkres ani sdílet dál | zkouška v prohlížeči i přes text a agenta: každá cesta ven je zavřená – **hotovo**, vydání 26 |
| SO28-02 | Jednotlivá práva: uložit kopii, export, tisk, úpravy, sdílet dál | totéž po jednom – **hotovo**, vydání 26 |
| SO28-03 | Majitel odkazu práva kdykoli přidá nebo odebere, příjemci se to projeví bez nového odkazu | změna za běhu do 1 minuty, po obnovení stránky hned – **hotovo**, vydání 26 |
| SO28-04 | Omezený odkaz nese jen to, co je k prohlížení potřeba (ne historii tvorby), a program pravdivě řekne, že snímku obrazovky zabránit nejde | obsah odkazu rozebraný zkouškou – **hotovo**, vydání 26 |
| SO28-05 | Totéž textem: `sdílet jen prohlížení`, `odkaz práva …`; plugin | agent odkaz s omezením vytvoří i otevře – **hotovo**, vydání 26 |
