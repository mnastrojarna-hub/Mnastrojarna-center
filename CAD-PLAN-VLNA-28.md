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
5. **Vše je vypnuté, dokud to majitel nezapne** (`settings.enabled = false`).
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
| TA28-01 | Databáze: firmy, lidé, tarify, výzvy k platbě, párování plateb, limity, blokování, záznam změn | `test_cad_billing.sql` projde | **hotovo**, nenasazeno |
| TA28-02 | Přihlášení firem e-mailem (kód, bez hesla), odhlášení, pozvání kolegy | klik PC + telefon proti místní databázi | **předělává se** na heslo a firemní klíč, viz Změna zadání |
| TA28-03 | Karta „Tarif“ v aplikaci: stav, do kdy, spotřeba, platba s QR kódem, lidé | všech 6 stavů vyfocených PC + telefon | postaveno, dodělává se podle Změny zadání, výchozí vypnuto |
| TA28-04 | Správa pro majitele: kdo platí a kdo ne, nová firma, výzva, zaplaceno, blokovat, ceny, zapnutí | celý oběh klikáním | postaveno, dodělává se podle Změny zadání, výchozí vypnuto (`e2e/cad-w28-tarify`) |
| TA28-05 | Nahrání výpisu z banky (CSV, GPC), párování podle symbolu a částky, nespárované k ručnímu přiřazení | výpisy několika bank (umělá data) | **hotovo**, výchozí vypnuto; skutečný výpis z banky majitele zatím nevyzkoušený |
| TA28-06 | Upozornění e-mailem: výzva, 3 dny před koncem, odklad, vypnuto | nic se nepošle dvakrát; potřebuje poštovní účet od majitele | |
| TA28-07 | Napojení práv: délka a velikost sdílení, firemní úložiště | odmítne server, i když se stránka upraví | |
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
Práce je pozastavená na větvi `claude/w27-tarify`, dokud se nenasadí opravy webu.

**Účet a firemní klíč**
- Účet = e-mail a heslo (registrace, přihlášení, změna a obnova hesla). Obnova hesla odkazem potřebuje vlastní SMTP.
- Firma dostane náhodný klíč, v databázi je jen jeho otisk. Každý ho zadá jednou. Členství vzniká jen klíčem nebo rukou majitele,
  nikdy podle e-mailu. Fakturuje se vždy jedné firmě.
- Prvního správce zapíše majitel v SQL Editoru podle ID z `auth.users`, až když je sám zaregistrovaný.

**Kdo co vidí**
- Majitel (řádek v `admins`) má vše bez omezení bez ohledu na tarif, platbu i blokaci firmy; rozhoduje databáze. Technické stropy
  projektu platí i pro něj. Navíc vidí správu.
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
1. Hotovo v databázi a v SQL testu: klíč, omezení hádání (10 pokusů na účet a den), počet lidí, výměna klíče, správa lidí majitelem.
   Předělat podle „Kdo co vidí“: zrušit `cad_billing_members`, `cad_billing_new_key`, `need_firm_admin`; roli `admin` nahradit příznakem
   kontaktu pro platby (`cad_billing_admin_member`); `cad_billing_me` a `my_plan()` dát majiteli vše; `to_pay` a `account` jen kontaktu;
   přidat odchod z firmy a změnu klíče.
2. Rozepsané obrazovky (`billing-tab.tsx`, `admin.tsx`, `parts.tsx`, `api.ts`) projdou `tsc`, ale jsou bez překladů a neodzkoušené.
   Sekci `People` z karty odstranit, rozdělit na Můj účet a Firemní klíč.
3. `e2e/lib/fake-billing.cjs` a `e2e/cad-w28-tarify.e2e.cjs` ještě zkoušejí přihlášení kódem; přepsat na heslo a klíč. Se starým
   přihlášením prošlo na PC 72 ze 74 kontrol a na telefonu 64 ze 74; chyby (modelování příkazem přes `K.run`, na telefonu
   Nastavení přetéká o 4 px do šířky) nejsou opravené. Test proto není v `ci-seznam.txt`.
4. Doplnit zkoušku dvou zároveň na poslední místo (dvě spojení, nejde v jednom SQL souboru), `tarify.test.ts`, překlady
   `68-w28-tarify.tsv` a `supabase-cad/TARIFY-NASAZENI.md` (kroky 2, 3 a 5 popisují ještě kód z e-mailu).

## Zapnutí (až to majitel řekne)
Krok za krokem v [supabase-cad/TARIFY-NASAZENI.md](supabase-cad/TARIFY-NASAZENI.md): databáze, pošta s kódem, zápis správce, účet a ceny,
zkouška na sobě a teprve potom zapnutí pro všechny (`BILLING_READY`). Dřív to jde zkusit adresou `/cad?tarif=1`.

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
| PR28-01 | Soupis projektu: strom sestava → podsestava → díl → výkres, sloupce Název, Typ, Změněno, řazení a hledání, zaškrtávání po jednom, po větvi i podle typu („všechny výkresy“) | stejný soupis v okně, v příkazu i v CLI | |
| PR28-02 | Soubor → **Exportovat celý projekt…**: výběr formátu podle typu (STEP, STL, PDF, DXF, DWG, nativní, kusovník CSV), jeden ZIP se složkami a čitelnými názvy; neaktuální výkres se před exportem přepočítá, nebo se to řekne | sestava 400+ dílů bez pádu, průběh a Zrušit; po výpadku pokračuje | |
| PR28-03 | **Sdílet projekt…**: stejné okno, celé nebo jen zaškrtnuté; příjemce vidí jen vybrané, přepíná mezi soubory, krátký odkaz + QR, živě i pevně | nevybraný díl se v odeslaných datech nenajde ani jménem | |
| PR28-04 | Tentýž výběr textovým příkazem a přes MCP, PC i telefon, tři jazyky, návod | klikací zkouška obou cest | |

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
