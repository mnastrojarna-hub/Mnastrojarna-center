# Oponent (GPT): podmínky přejímky MLabu a odpověď

> **Stav: ZÁZNAM.** Příloha k posudku z dokumentu
> [10-oponent-gpt-k-mlabu.md](10-oponent-gpt-k-mlabu.md), kterou autor vložil 30. 12. 2026 spolu
> se třemi vlastními rozhodnutími. Část A je text oponenta doslova, upravené je jen formátování.
> Část B je ověření, rozhodnutí autora a odpověď. Co se převzalo, je zapracováno v dokumentu
> [08-zrcadlo-virtualni-laborator.md](08-zrcadlo-virtualni-laborator.md).

## A. Text oponenta

**MLab nad MCADem | Oponentura návrhu a podmínky přejímky**

30. 12. 2026 · Podklad k rozhodnutí nad dokumenty 08 a 09 · Doporučení oponenta

Doporučuji pokračovat v pořadí MCAD → MLab → výzkumná smyčka → případný vlastní model. První verzi
bych převzal, až na jedné úloze spolehlivě rozliší správný výpočet, průkazné měření, nedostatek
podkladů a skutečný rozpor. Vývoj dalších oborů bych podmínil tímto výsledkem.

Balík obsahuje návrh MLabu a historické skripty ADN. Zdrojový kód MCADu ani implementaci MLabu
jsem zde netestoval. Čísla níže jsou kontrolní výpočty a modelové příklady. Rozpočet 100 000 Kč
měsíčně se týká pouze serverů. Fyzické pokusy jsou výjimečné a mají vlastní financování.

### 1. Oprava podkladu a první zkouška archivu

V dokumentu 08 odstranit z odůvodnění v kapitolách 4, 7 a 8 údaje 42 % a 1,5 %. Autor Chengshuai
Yang, arXiv 2603.25780v2 práci 9. listopadu 2026 stáhl. Uvedl, že plánované hodnocení na 72 úlohách
neproběhlo. U dalších částí nedokázal ověřit záznamy. Abstrakt čísla stále obsahuje. Závěry práce
nelze použít jako doklad spolehlivosti. Stav publikace lze automaticky ověřit, skutečné provedení
cizího experimentu z metadat samotných určit nelze.

Přejímací test archivu — vložit původní verzi článku, k ní tvrzení o chybovosti a rozhodnutí
o přijetí nástroje opřené výhradně o toto tvrzení. Poté načíst aktuální stav článku. Systém musí
označit zdroj za stažený, zrušit jeho použití jako důkazu a předat závislé rozhodnutí k novému
posouzení. Původní záznam zůstává čitelný. Případná nezávislá měření zůstávají platná. Stažení
článku samo o sobě neprokazuje opak jeho tvrzení.

U každého zdroje ukládat verzi, stav, datum kontroly, konkrétní tvrzení, vazby na podkladová data
a seznam výsledků, které se o něj opírají. Zdroje znovu kontrolovat před rozhodnutím a při
aktualizaci. U vlastních experimentů vyžadovat dohledatelná surová data, podmínky, kalibraci
a záznam běhu.

### 2. Jak rozhodovat o průchodu

Čtyři stavy pro jednotlivé kontroly stačí. O dalším postupu rozhoduje zvlášť typ tvrzení a přesná
příčina výsledku.

| Nález | Rozhodnutí |
| --- | --- |
| Prokázaný vnitřní rozpor | Zamítnout danou verzi a uložit protipříklad. |
| Technický návrh nesplňuje předem určený limit i po zohlednění nejistot | Zamítnout návrh pro dané zadání. |
| Nová teorie se liší od zavedené předpovědi | Ověřit dosavadní měření. Pokud je vysvětluje, určit podmínky, ve kterých lze předpovědi odlišit. |
| Rozpor se spolehlivým měřením | Prověřit shodu podmínek, nezávislost dat a nejistoty. Pokud rozpor trvá, zamítnout příslušnou verzi v testovaném rozsahu. |
| Smíšené výsledky nebo interval přesahuje mez | Předat k rozboru sporu. Kladné rozhodnutí zůstává zablokované. |
| Nelze posoudit | Rozlišit chybějící program, data, neúplné zadání, selhání výpočtu a překročení rozsahu platnosti. Vývojový úkol založit jen tam, kde chybí metoda nebo implementace. |
| Všechny povinné kontroly vyhověly | Uvést, co konkrétně prošlo, s jakou rezervou a v jakém rozsahu. Poté nezávislá oponentura. |

Příklad rozhodnutí. Při limitu průhybu 0,10 mm a odhadu 0,09 ± 0,03 mm zasahuje uvažovaný interval
do nepřípustné oblasti. Výsledek proto zůstává nerozhodný. U každého intervalu se předem určí druh
nejistoty, míra pokrytí a pravidlo rozhodnutí. Přesnost numerického řešení, nejistota vstupů
a chyba fyzikálního modelu se posuzují odděleně. Viz NASA-STD-7009B.

### 3. Kdo smí změnit výsledek

1. Navrhovatel zapíše předpověď, veličiny, jednotky, podmínky a co by ji vyvrátilo. Změna hypotézy
   vytváří novou verzi. Historie a spotřebovaný počet pokusů se zachovají i po přejmenování.
2. MLab stanoví povinné kontroly podle schválených pravidel pro danou úlohu. Povinné kontroly,
   tolerance a rozpočet běhu se uzamknou před první optimalizací. Chybějící pravidlo znamená
   „nelze posoudit“. Agent nesmí vynechat kontrolu, měnit toleranci ani sám zapsat úspěch.
3. Vývojář nástroje pracuje odděleně. Nemá přístup ke skrytým výsledkům ani oprávnění nasadit
   vlastní změnu. Získá fyzikální zadání bez požadovaného verdiktu.
4. Nezávislá přejímka běží na oddělené sadě úloh včetně chybových případů. V první fázi schvaluje
   člověk novou fyzikální metodu, změnu její platnosti nebo změnu rozhodovacích mezí. Rutinní
   výpočty běží automaticky.
5. Výsledný protokol vytváří pouze služba MLabu ze skutečně dokončených běhů. Zaznamená verze
   geometrie, dat, programu, pravidel a výstupy včetně chyb. Závěrečná skrytá zkouška se použije
   jednou pro danou rodinu návrhů. Po prozrazení je třeba nová zkouška.

Dva výpočty vycházející ze stejné chybné materiálové tabulky mohou souhlasit dokonale. U každého
důkazu proto vyznačit společné závislosti. Oponentní model může vyvolat další kontrolu. Nemá
oprávnění přepsat výsledek výpočtu.

### 4. První obor a přejímací úloha

Doporučuji materiálové vlastnosti závislé na teplotě a jejich vliv na rozměry a vůle. Nejprve
volná roztažnost jednoho dílu, potom dvojice materiálů, nakonec omezená deformace a napětí.
Krystalovou mřížku bych přidal po zvládnutí této návaznosti na MCAD.

Kontrolní případ — volná tyč z hliníkové slitiny 6061-T6 o délce 500 mm při 293 K. Z aproximace
NIST pro délkovou změnu při rovnoměrném ochlazení na 77 K vychází relativní změna přibližně
−0,00388732, tedy zkrácení asi 1,94 mm. Jde o výpočet z publikované křivky. Pro rozhodnutí
o skutečném dílu je třeba srovnání s nezávislými měřeními za odpovídajících podmínek.

| Zkouška | Očekávaná reakce |
| --- | --- |
| Přepočet při 77 K | Reprodukovat křivku a správné znaménko. Porovnat před zaokrouhlením. |
| Zadání stejné délky jako 0,5 m | Shodný fyzikální výsledek. |
| Nulová změna teploty | Změna délky musí být nulová. Popsat zacházení se zaokrouhlením aproximace u referenční teploty. |
| Zadání 350 K s toutéž křivkou | Zastavit použití křivky mimo rozsah 4–300 K. |
| Chybí údaj o uložení tyče | Vyžádat podmínky, pokud mají vliv na výsledek. |
| Pevné uchycení obou konců | Nepoužít volné zkrácení jako skutečný posuv. Vyžádat model vazeb a napětí. |
| Dva programy použily totožnou křivku | Evidovat jeden původ materiálových dat. |
| Rozhodnutí o skutečné vůli bez odpovídajících údajů o nejistotě | Pozastavit rozhodnutí, i kdyby numerický výpočet dokonale konvergoval. |

NIST uvádí u roztažnosti 4% chybu aproximace vůči datům. Tento údaj sám neurčuje nejistotu
konkrétního výrobku. Uživatel musí v rozhraní vidět odděleně „výpočet reprodukován“ a „porovnáno
s nezávislým měřením“. Pro další úlohy lze využít publikované experimenty NIST AM-Bench. Pouhá
reprodukce veřejného výsledku nedokládá schopnost předpovídat neznámé výsledky.

### 5. Co převzít a co vyvíjet

Pod vlastní správou ponechat pravidla, uživatelské rozhraní, napojení na MCAD, protokoly, testy
a rozhodování. Pro správu běhů a původu dat prověřit AiiDA. Jádro používá licenci MIT. Při
kopírování zachovat předepsaná oznámení. Například Quantum ESPRESSO má vlastní podmínky GPL.

Vést evidenci konkrétních verzí, úprav, způsobu propojení a distribuce. Prověřit rovněž závislosti,
databáze a váhy modelů. Samostatný proces usnadňuje výměnu jádra. Sám nerozhodne, zda je celek
právně samostatným dílem. U GPLv3 rozlišit vlastní provoz bez předávání kopií a distribuci.
U AGPLv3, čl. 13 posoudit také povinnost nabídnout uživatelům upraveného programu při vzdálené
interakci odpovídající zdrojový kód.

### 6. Co měřit místo jediného cíle 98 %

Ilustrační výpočet. Z 10 000 návrhů splňuje zadání 100. Při správném přijetí 98 % dobrých návrhů
a správném zamítnutí 98 % špatných projde 98 dobrých a 198 špatných. Z 296 schválených je správných
jen 33,1 %. Tento příklad předpokládá binární rozhodování bez odkladu.

Měřit podíl chybných schválení mezi schválenými, podíl propuštěných vadných návrhů ze všech
vadných, podíl zamítnutých správných, podíl nerozhodnutých a cenu za správně vybraný návrh.
Oddělit výsledky podle typu úlohy. Zveřejnit počty případů i intervaly nejistoty.

Pro představu o velikosti testu dává nula chybných průchodů ze 149 nezávislých a reprezentativních
vadných případů jednostrannou exaktní 95% horní mez přibližně 1,99 % pro pravděpodobnost propuštění
vadného případu. Výpočet je 1 − 0,05^(1/149). Platí pro pevnou verzi a dané rozdělení úloh. Neříká,
jaký podíl schválených návrhů je správný.

Rozhodnutí o rozšíření. Na předem oddělených úlohách porovnat při stejném rozpočtu jednoduché
pravidlo, běžnou numerickou optimalizaci a návrhy AI s MLabem. Vyžadovat opakovatelný přínos
v kvalitě nebo v nákladech při dodržení limitu chybných schválení. Dokud srovnání neprokáže přínos,
zachovat funkční ověřování a odložit vlastní trénink.

## B. Ověření, rozhodnutí autora a odpověď

### Co jsem ověřil

| Tvrzení oponenta | Výsledek | Jak ověřeno |
| --- | --- | --- |
| Práce arXiv:2603.25780 je stažená | platí | záznam arXivu, viz dokument 10 |
| Křivka NIST dává při 77 K relativní změnu −0,00388732 | platí | koeficienty ze stránky NIST, vlastní výpočet |
| Křivka platí pro 4–300 K, chyba proložení 4 % | platí | stránka NIST |
| U referenční teploty je potřeba ošetřit zaokrouhlení | platí | křivka dává při 293 K −3,6·10⁻⁷ místo nuly, na 500 mm je to 0,0002 mm |
| Interval 0,09 ± 0,03 mm přesahuje mez 0,10 mm | platí | sahá do 0,12 mm |
| Nula ze 149 dává horní mez 1,99 % | platí | 1 − 0,05^(1/149) = 0,0199 |
| Příklad s 98 % dává 33,1 % | platí | přepočítáno |
| NASA-STD-7009B existuje | platí | norma NASA pro modely a simulace, schválena 5. 3. 2024; její text jsem nečetl |
| NIST AM-Bench zveřejňuje měření pro ověřování simulací | platí | stránky NIST |
| Licence AiiDA je MIT | platí | viz dokument 10 |
| Podmínky GPLv3 a AGPLv3, čl. 13; licence Quantum ESPRESSO | neověřeno | z hlavy souhlasí |

### Co rozhodl autor (30. 12. 2026)

1. **Ověří se, co ověřit jde.** I nová fyzika se zčásti opírá o existující data. Tu část MLab
   ověří, zbytek zůstane označený jako otevřený.
2. **Sdružené pokusy.** Pokus má smysl hlavně tehdy, když jedním pokusem jde ověřit víc hypotéz.
3. **Změny zrcadla schvaluje jiný agent s jiným zadáním.**

### Kde se autor a oponent liší

Oponent doporučuje, aby v první fázi schvaloval člověk tři druhy změn: novou fyzikální metodu,
změnu rozsahu její platnosti a změnu rozhodovacích mezí. Autor rozhodl, že změny zrcadla schvaluje
jiný agent s jiným zadáním. Platí rozhodnutí autora.

Moje poznámka [O]: schvalující agent je sám posuzovatel, a proto se má měřit stejně jako zrcadlo —
podstrčenými vadnými změnami, u kterých se sleduje, kolik jich schválí. Ty tři druhy změn jsou
vzácné a určují, co laboratoř považuje za pravdu; kontrola člověkem by u nich stála málo.

### Stanovisko k bodům

| Bod | Stanovisko | Co se změnilo v dokumentu 08 |
| --- | --- | --- |
| 1. Záznam o každém zdroji a přejímací test archivu | souhlasím | pojistka 8, kap. 7 |
| 2. Tabulka rozhodnutí podle nálezu | souhlasím | kap. 3 |
| 2. Pět příčin „nelze posoudit“; vývojový úkol jen když chybí metoda | souhlasím | kap. 3 |
| 2. Interval přesahující mez znamená „nerozhodnuto“ | souhlasím | kap. 3 |
| 3. Role: navrhovatel, MLab, vývojář nástroje, přejímka, protokol | souhlasím | kap. 4 |
| 3. Přejímku v první fázi dělá člověk | autor rozhodl jinak | kap. 4: jiný agent s jiným zadáním |
| 4. První obor: vlastnosti materiálů závislé na teplotě | souhlasím | kap. 6 |
| 4. Osm zkoušek na hliníkové tyči | souhlasím | kap. 7 |
| 4. Odděleně „výpočet reprodukován“ a „porovnáno s měřením“ | souhlasím | kap. 5 |
| 5. Evidence licencí, verzí a způsobu propojení | souhlasím | kap. 10 |
| 6. Pět ukazatelů místo jediného čísla | souhlasím | kap. 4 |
| 6. Rozšíření až po srovnání s jednoduchým pravidlem a běžnou optimalizací | souhlasím; rozhoduje autor | kap. 7 |
| Úvod: další obory až po zvládnutí první úlohy | souhlasím; rozhoduje autor | kap. 7 |

**K sdruženým pokusům** [O]. Pokus pro víc hypotéz najednou je nejlevnější cesta, jak z jednoho
týdne práce dostat nejvíc. Podmínka: z výsledku musí být poznat, která hypotéza neobstála. Jinak
záporný výsledek neřekne skoro nic.
