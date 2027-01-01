<!-- Posudek nezávislého oponenta, doslova tak, jak ho majitel 1. 1. 2027 předal (oslovení jménem vynecháno,
tabulky převedené do tvaru tabulky, nadpisy označené). Odpověď: 2027-01-01-odpoved-na-posudek-cast-1.md -->

# Nezávislá oponentura ADN-R – první série na GPU

Stav k 1. 1. 2027

Přečetl jsem všechny požadované dokumenty, zdrojové kódy a výsledkové tabulky z GitHubu, včetně výsledků jednotlivých běhů. Kontroloval jsem revizi f8bb6437. Výpočty jsem přepočítal z uložených dat. Samotné trénování na GPU jsem neopakoval. V repozitáři jsem nic nezměnil.

## 1. Celkový verdikt

Výzkum se skutečně posunul. Máte první přesvědčivý experimentální důkaz, že oddělení faktických znalostí od výpočetního jádra může dramaticky zvýšit schopnosti malé sítě v konkrétním typu úlohy.

Současně jsem našel tři zásadní problémy.

* Ve světě pravidel existuje jednodušší vysvětlení výsledků, které oslabuje hypotézu o uvolnění kapacity pro inteligenci.
* U pyramidy jsem našel chybu při vyhodnocování předem stanovené podmínky úspěchu.
* U samoopravné paměti se současně změnily dvě experimentální podmínky, takže nelze přesně určit příčinu zlepšení.

Největší potenciál nyní vidím v kombinaci společně trénované paměti, hrubých vah a naučeného rozhodování o potřebném výpočtu.

Obecná desetinásobná komprese při zachování inteligence zatím prokázaná není.

---

## 2. Oponentura jednotlivých tvrzení

### A. Svět faktů – G1b

| Tvrzení | Verdikt | Důvod | Co doměřit |
|---|---|---|---|
| Učení s nespolehlivou pamětí zlepšuje odhad jistoty | Drží | Odchylka jistoty i četnost chybných sebejistých odpovědí klesají. | Porovnat při stejném podílu zodpovězených otázek. |
| Síť ví, kdy neví | Drží s výhradou | Část zlepšení vzniká odmítnutím většího množství odpovědí. | Křivku přesnosti podle míry odmítání. |
| Výsledky mají rozptyl pod jeden procentní bod | Nedrží obecně | Některé sledované ukazatele mají větší rozpětí. | Oddělit jednotlivé metriky a uvést jejich variabilitu. |
| Síť nedokáže odolat mylné domněnce | Drží | Zachová správnou odpověď pouze v 0–0,1 % testovaných konfliktů. | Rozlišit převzetí chybné hodnoty od jiné chyby. |
| Samoopravná paměť zlepšuje výsledky | Drží | Zlepšení se opakuje v jednotlivých bězích. | Vyzkoušet hodnotitele se společnými chybami. |
| Paměť roste díky opravám, samotné verdikty nestačí | Drží s výhradou | Samotné verdikty také výrazně pomáhají a současně se změnila další podmínka. | Oddělit vliv oprav a omezení jistoty. |
| Přesná tabulka překonává neuronovou síť | Drží | Na tomto umělém světě má vyšší přesnost a menší teoretickou velikost uložených dat. | Započítat skutečný index a provozní paměť. |


### Co jsem přepočítal

Z výsledků tří pořadí trénování vychází následující průměry.

| Metrika | Učení s čistou pamětí | Učení s rušenou pamětí |
|---|---|---|
| Správnost bez odmítání odpovědí | 80,53 % | 80,07 % |
| Podíl otázek, na které síť odpoví s vysokou jistotou | 82,23 % | 77,20 % |
| Chybné sebejisté odpovědi ze všech otázek | 3,80 % | 1,93 % |
| Chybovost mezi skutečně zodpovězenými otázkami | 4,62 % | 2,50 % |
| Správné sebejisté odpovědi ze všech otázek | 78,43 % | 75,27 % |


Tohle je skutečně zajímavý výsledek.

Chybovost mezi přijatými odpověďmi klesla přibližně o 46 % relativně. Současně však systém odpovídá na menší podíl otázek.

Pro tvoji budoucí výzkumnou AI, která má pracovat například s fyzikálními hypotézami, je to užitečná vlastnost. Musíme ovšem zjistit, jak velká část přínosu zůstane při stejném požadavku na množství odpovědí.

### Závažný problém samoopravné paměti

Zkontroloval jsem také implementaci v world.py.

| Varianta | Správně na začátku | Správně po čtyřech kolech | Zlepšení |
|---|---|---|---|
| Čistá paměť při učení, následně hodnocení | 52,1 % | 58,1 % | +6,0 bodu |
| Rušená paměť při učení, následně hodnocení | 48,2 % | 65,3 % | +17,1 bodu |
| Rušená paměť a dodávání oprav | 48,2 % | 93,6 % | +45,4 bodu |


Poslední varianta vypadá výborně. Jenže současně se změnilo následující.

* U poloviny odmítnutých chybných odpovědí byla dodána správná odpověď.
* Maximální dosažitelná jistota záznamu byla snížena ze 100 % na 97 %.

Druhá změna může pomáhat tím, že zabraňuje prakticky nevratnému upevnění chybných znalostí.

Požaduji proto doplnit experiment se všemi čtyřmi kombinacemi.

| Dodávání správných odpovědí | Maximální jistota |
|---|---|
| Bez oprav | 100 % |
| Bez oprav | 97 % |
| Oprava poloviny odmítnutých chyb | 100 % |
| Oprava poloviny odmítnutých chyb | 97 % |


Teprve potom bude možné přisoudit jednotlivým mechanismům jejich skutečný přínos.

---

## 3. Svět pravidel – nejzajímavější výsledek celého výzkumu

Tady bych byl současně nejoptimističtější i nejpřísnější.

### Kontrola výsledků

| Šířka sítě | S přesnou pamětí | Bez paměti | S nespolehlivou pamětí |
|---|---|---|---|
| 24 | 33,7–35,5 % | 5,5–7,3 % | 29,1–29,7 % |
| 32 | 44,0–48,7 % | 6,1–7,6 % | 28,2–31,8 % |
| 48 | 71,0–84,8 % | 7,2–8,0 % | 51,6–59,1 % |
| 64 | 94,1–96,5 % | 5,8–8,6 % | 30,5–58,0 % |
| 96 | 99,6–99,9 % | 9,0–17,2 % | 55,2–69,2 % |
| 128 | 99,9–100 % | 6,8–19,0 % | 31,7–55,8 % |


Procenta vyjadřují úspěšnost odvození výsledku na dvojicích věci a pravidla vynechaných z tréninku.

### Přepočet předem stanovených mezí

| Mez | Můj verdikt | Kontrola |
|---|---|---|
| N1 – paměť přidá alespoň 15 bodů přesnosti | Drží | Ve všech 18 párových srovnáních vychází přínos mezi 27,8 a 93,1 bodu. |
| N2 – bez paměti je potřeba alespoň dvojnásobná síť | Drží s výhradou | Platí v rozsahu testovaných velikostí a při daném množství tréninku. |
| N3 – dvě pravidla po sobě zvládne alespoň z 50 % | Nedrží | Podmínku splnila jediná z 18 sítí s přesnou pamětí. |
| N4 – nespolehlivá paměť zachová polovinu přínosu | Drží jen částečně | Podmínku splnilo 13 z 18 kombinací velikosti a světa. |
| N7 – bez paměti potřebuje dvojnásobný trénink | Nerozhodnuto jako celek | U jedné kombinace dosavadní délka tréninku nestačí k rozhodnutí. |


Zdrojová data jednotlivých světů W0, W1 a W2.

### Zásadní námitka č. 1 – Síť už viděla všechny části pravidel

Po přečtení world2.py bych upravil interpretaci experimentu.

Svět obsahuje:

* 60 000 věcí.
* Dvě vlastnosti každé věci.
* 16 možných hodnot každé vlastnosti.
* 200 různých pravidel.

Celkový počet různých položek v tabulkách pravidel proto činí:

`200 \times 16 \times 16 = 51\,200`

Kontrolní program eviduje pokrytí všech těchto položek během tréninku.

Výpočet minimálního objemu dat, který kontrolní program uvádí, přesně odpovídá:

`\frac{60\,000\times8+51\,200\times4}{8}`
`=85\,600\ \text{bajtů}`

To odpovídá vykázaným 0,0856 MB uložených dat.

Síť tedy úspěšně používá známé části pravidel na nových kombinacích věcí a pravidel. To je legitimní generalizace, ale zatím poměrně omezená.

Navíc kontrolní program počítá pokrytí známé struktury s přístupem ke skutečným tabulkám generátoru světa. Jeho stoprocentní výsledek představuje teoretickou kontrolu dosažitelnosti řešení.

### Zásadní námitka č. 2 – Vysvětlení pomalým učením faktů není dostatečné

Tady jsem našel konkrétní číslo, které podle mě stojí za další výzkum.

Ve druhém losování světa, u sítě o šířce 96 bez externí paměti:

* 53,4 % testovaných případů má správně obě potřebné vlastnosti.
* 17,2 % případů má správný konečný výsledek.

I kdyby všechny správné výsledky vznikly výhradně v případech se správnými vlastnostmi, vychází:

`\frac{17,2}{53,4}=32,2\,\%`

Síť tedy správně dokončí nejvýše 32,2 % těch případů, u kterých správně uvedla obě potřebné vlastnosti.

To je zásadní. Síť má v mnoha případech správná vstupní fakta a přesto selže při následném odvození.

Tvrzení, že veškerý rozdíl způsobuje pomalé učení faktů, proto nedrží.

Zůstávají minimálně čtyři možná vysvětlení.

* Soutěž mezi ukládáním faktů a učením pravidel o kapacitu sítě.
* Obtížnější optimalizace při současném učení obou činností.
* Odlišná vnitřní reprezentace faktů získaných z paměti a z vlastních vah.
* Hromadění chyb během postupného generování mezivýsledků.

Tvoje původní hypotéza o uvolňování výpočetní kapacity tedy zůstává otevřená.

### Zásadní námitka č. 3 – Teoretická kapacita není zaručená kapacita

V deníku se pracuje s odhadem, že největší síť má přibližně 3,5krát více informační kapacity, než svět vyžaduje.

Aritmeticky výpočet sedí.

Použitých 3,6 bitu na parametr však představuje empirický odhad z konkrétních experimentů s memorováním. Takový koeficient nelze automaticky přenést na libovolnou architekturu, optimalizátor a současné učení několika úloh.

Z uvedeného čísla bych proto nevylučoval nedostatek efektivní kapacity.

---

## 4. Rozhodující experiment – rychlost učení versus kapacita inteligence

Navrhuji nový pokus G1c, který bych upřednostnil před dalším zvětšováním modelů.

### První část lze potenciálně provést bez nového trénování

Pokud jsou zachované checkpointy, vezměte již natrénované sítě a při vyhodnocování jim v pozicích generovaných mezivýsledků vynuceně dosaďte správné hodnoty obou vlastností.

Potom měřte pouze schopnost provést pravidlo.

| Varianta | Zdroj faktů při trénování | Fakta při testování |
|---|---|---|
| A | Vlastní váhy | Vlastní předpověď |
| B | Vlastní váhy | Vynuceně správné hodnoty |
| C | Externí paměť | Vlastní předpověď s pamětí |
| D | Externí paměť | Vynuceně správné hodnoty |


Rozhodující bude rozdíl mezi B a D.

Pokud rozdíl zmizí, významnou část problému vysvětluje získávání faktů.

Pokud přetrvá, trénování s externí pamětí ovlivnilo také samotnou schopnost aplikovat pravidla.

### Druhá část – skutečné ověření uvolněné kapacity

Při stejné velikosti sítě a stejných pravidlech postupně zvyšovat množství náhodných faktů, která musí síť udržet ve vahách.

Navrhuji následující počáteční experimentální rozsah.

| Počet věcí k zapamatování | Počet pravidel |
|---|---|
| 2 000 | 200 |
| 5 000 | 200 |
| 10 000 | 200 |
| 20 000 | 200 |
| 40 000 | 200 |
| 60 000 | 200 |


Síť bez paměti nejprve naučit fakta na předem stanovenou vysokou přesnost, například 99 % správných dvojic vlastností, pokud je dosažitelná. Následně trénovat pravidla, kontrolovat zapomínání a pokračovat až do ustálení výsledku.

Oběma variantám při rozhodujícím testu dodat správné mezivýsledky.

Pokud bude schopnost odvozování systematicky klesat s množstvím naučených náhodných faktů i po dostatečně dlouhém trénování, získáme podstatně silnější důkaz konkurence mezi faktickou pamětí a schopností odvozovat.

Tohle je podle mě momentálně nejdůležitější experiment ADN-R.

---

## 5. Pyramida G7 – nalezená chyba ve vyhodnocení

Zkontroloval jsem g7.py, výsledkovou tabulku i vyhodnocení mezí.

### Přepočítané výsledky

Všechny násobky úspory v této tabulce vyjadřují teoretický počet výpočetních operací vůči plnému modelu.

| Rozhodovací mechanismus | Otázky vyřízené malou částí | Změna přesnosti | Zbývající výpočet | Úspora |
|---|---|---|---|---|
| Náhodné rozhodnutí | 5,2 % | −0,49 bodu | přibližně 97 % | 1,03× |
| Naučená hlavička | 27,8 % | −0,35 bodu | 77,7 % | 1,29× |
| Jednoduchý práh | 38,4 % | −0,58 bodu | 68,5 % | 1,46× |
| Hlavička nad pěti ukazateli | 39,4 % | −0,64 bodu | 67,6 % | 1,48× |
| Tři úrovně pyramidy | 17,2 % nejmenší, 59,3 % prostřední | −1,0007 bodu | 55,6 % | 1,80× |
| Dokonalé rozhodování se znalostí výsledku | 87,9 % | +3,84 bodu | 25,7 % | 3,89× |


### Chyba P5

Skript nejprve zaokrouhlí rozdíl přesností na dvě desetinná místa a následně kontroluje, zda splnil limit jednoho procentního bodu.

Test obsahuje 7 195 otázek.

Vykázanému rozdílu −1,00 procentního bodu odpovídá jediný možný celočíselný rozdíl správných odpovědí, konkrétně 72 odpovědí.

`\frac{72}{7195}\times100=1,000695\,\%`

Předem stanovená mez připouští maximálně 71 ztracených správných odpovědí.

P5 formálně neprošla.

Praktický rozdíl je zanedbatelný. Z hlediska předem stanovených pravidel výzkumu se však výsledek musí opravit.

Navíc vykázaný interval nejistoty změny přesnosti sahá od −1,49 do −0,54 procentního bodu. Ani statisticky tedy není doloženo, že se skutečná ztráta bezpečně vejde do jednoho bodu.

### Opravené hodnocení pyramidy

| Mez | Původní verdikt | Oponentura |
|---|---|---|
| P1 – malá část vyřídí alespoň 40 % otázek | Nesplněno | Souhlasím |
| P2 – naučená hlavička překoná jednoduchý práh | Nesplněno | Souhlasím s výhradou k rozdílné kvalitě |
| P3 – učení ze shody se vyrovná učení ze správných odpovědí | Splněno | Drží pro dané nastavení |
| P4 – zbývá nejvýše 75 % výpočtu | Nesplněno | Souhlasím |
| P5 – tři úrovně šetří při povolené ztrátě kvality | Splněno | Nesplněno po odstranění zaokrouhlení |
| P6 – hrubé váhy zachovají schopnost předávání | Splněno | Drží vůči vlastnímu zhrubenému základu |
| P7 – přenos na neviděné testovací sady | Splněno | Drží v souhrnu |
| P8 – více provozních dat zlepší rozhodování | Splněno | Drží v měřeném rozsahu |


U P6 upozorňuji, že samotný zhrubený plný model dosahuje 54,4 % správnosti proti 56,3 % přesného modelu. Zachování schopnosti směrovat automaticky nezachovává původní kvalitu.

### Je strop 88 % poctivý?

Ano, ale musí být správně pojmenovaný.

Současný ideální rozhodčí pošle otázku nahoru pouze tehdy, když menší model odpoví špatně a velký správně.

Jde o rozhodování s přístupem ke správným odpovědím.

Z tabulek lze odvodit tři rozdílné hranice.

| Druh ideálního rozhodování | Podíl ponechaný malé části |
|---|---|
| Zachovat přesně totožné odpovědi s velkým modelem při dokonalé znalosti shody | přibližně 76,6 % |
| Maximalizovat společnou přesnost obou modelů | 87,9 % |
| Pouze dosáhnout stejné souhrnné přesnosti jako velký model při znalosti správnosti | přibližně 91,7 % |


Poslední hranice vychází z rozdílu 8,3 procentního bodu mezi přesností malého a velkého modelu. Ideální rozhodčí by musel opravit pouze tento rozdíl.

Všechny tři představují teoretické kontroly. Reálný levný rozhodčí tyto informace předem nemá.

Důležitější závěr pro ADN-R je, že ani dosavadní ideální rozhodčí při maximalizaci přesnosti nepřináší desetinásobnou úsporu. V této konkrétní sestavě dosahuje přibližně 3,89násobné úspory výpočtu.

Pro řádový posun bude potřeba současně zlevnit samotnou nejmenší část.

### Je srovnání hlavičky s prahem poctivé?

Pro splnění předem uvedených mezí ano. Pro tvrzení, že jeden mechanismus je obecně lepší, zatím nestačí.

Naučená hlavička obětuje 0,35 procentního bodu přesnosti, jednoduchý práh obětuje 0,58 bodu.

Požaduji porovnat všechny mechanismy při několika společných povolených ztrátách přesnosti, například 0,25, 0,50 a 1,00 procentního bodu.

Prahy nastavit na validačních datech a následně je zmrazit před testem.

Další důležitá kontrola již v CSV existuje. Samotná prostřední část s jednoduchým prahem a případným předáním plnému modelu potřebuje 58,4 % výpočtu při ztrátě 0,86 bodu přesnosti.

Tříúrovňová pyramida potřebuje 55,6 %.

Rozdíl činí pouze 2,8 procentního bodu výpočtu plného modelu. Přidaná hodnota nejmenšího patra je tedy v tomto porovnání poměrně malá.

---

## 6. Co bych změnil před spuštěním šachovnice G3a

Podle posledního zápisu v deníku již první losování začalo na kartě A40. Následující doporučení bych proto evidoval jako dodatek před dalšími běhy. Původní meze bych zpětně neměnil.

### Hlavní problém srovnání

Současná šachovnice soutěží především s přesnou sítí se 16 bity na váhu.

To je vhodné pro pochopení mechanismu. Pro ekonomickou konkurenceschopnost potřebujeme silnější soupeře.

| Kontrolní model | Proč ho potřebujeme |
|---|---|
| Přesná síť FP16 | Změří ztrátu způsobenou kompresí. |
| Běžná 4bitová kvantizace | Změří přínos proti dostupnému praktickému řešení. |
| Síť se třemi hodnotami vah učená od začátku | Oddělí přínos tabulky od samotné nízké přesnosti. |
| Vlastní tabulka každé vrstvy | Změří cenu globálního sdílení. |
| Jedna společná tabulka pro celou síť | Ověří původní myšlenku ADN-R. |


### Hodnocení jednotlivých mezí

| Mez | Posouzení |
|---|---|
| K1 – šachovnice se naučí alespoň 95 % správných odvození | Dobře vyvratitelná mechanická kontrola. |
| K2 – lepší přesnost při srovnatelné velikosti | Dobrá, doplnit běžnou 4bitovou kontrolu. |
| K3 – poloviční velikost při 80% správnosti | Dobrá, ale citlivá na zvolené velikosti sítí. |
| K4 – srovnání se třemi hodnotami vah | Důležitá, předem určit hlavní variantu šachovnice. |
| K5 – globální tabulka proti lokálním | Jedna z nejhodnotnějších otázek celého návrhu. |
| K6 – součet dvou položek | Současně se mění velikost skupiny vah, což zkresluje interpretaci. |
| K7 – větší škoda bez externí paměti | Velmi zajímavá, ale příliš volná volba úspěšné šířky a metriky. |


U K6 porovnáváte skupiny čtyř vah se skupinami osmi vah. Přínos může vzniknout samotnou změnou seskupování. Doplnil bych varianty se stejnou velikostí skupiny a stejným celkovým počtem bitů.

U K7 bych předem určil jedinou hlavní metriku odvození společnou oběma sítím. Výsledky znalosti samotných faktů bych vykazoval samostatně.

### Pozor na skutečnou spotřebu šachovnice

Podle net.py se při trénování drží také přesná kopie vah.

To je legitimní způsob učení, ale musíme rozlišovat:

* Velikost zabaleného modelu na disku.
* Skutečnou paměť při inferenci.
* Špičkovou paměť při trénování.
* Spotřebu energie na zpracovaný token.
* Čas potřebný k dosažení požadované kvality.

Za skutečný důkaz provozní úspory bych považoval až běh ze zabalených adres a tabulek bez nutnosti držet celý obnovený model v plné přesnosti.

### Stačí umělý svět?

Ano. Je vhodný pro první kontrolu mechanismu.

Jakmile šachovnice projde, následoval by malý skutečný jazykový model trénovaný od začátku. Navrhuji postupné velikosti 10, 30 a 100 milionů parametrů jako vývojové stupně, nikoli odhad dosažitelné inteligence.

U každé velikosti sledovat, zda se výhoda zvětšuje, stagnuje nebo mizí.

---

## 7. Provoz do paměti versus provoz do vah – G4t

Tento experiment považuji za mimořádně důležitý pro budoucí praktické využití ADN-R.

Má ale jednu velkou komplikaci.

Použitý učitel dosahuje na příslušných testovacích otázkách správnosti 27,3 % a 54,6 %. Přesnou chybovost jeho trénovacích odpovědí zatím neznáme.

Existuje proto riziko, že měříme především rozdílnou odolnost proti chybným znalostem.

Paměť dovoluje jednotlivé chybné záznamy ignorovat nebo vyměnit. Učení do vah může chybu rozšířit i na příbuzné otázky.

### Povinné experimentální kombinace

| Varianta | Doučení studenta | Paměť při odpovědi |
|---|---|---|
| A | Žádné | Ne |
| B | Žádné | Ano |
| C | Učení odpovědí do vah | Ne |
| D | Učení odpovědí do vah | Ano |
| E | Učení čtení paměti | Ne |
| F | Učení čtení paměti | Ano |


Velká část těchto možností je v současném skriptu již připravena. Doporučuji je povýšit na hlavní výsledkovou tabulku.

Navíc bych přidal menší proud, u kterého budou správné odpovědi ověřené již během trénování.

### Co upravit v mezích

* T1 je dobře formulovaná kontrola přínosu naučeného čtení.
* T2 je vhodná pro rozhodnutí, kterou sestavu provozovat. Sama neoddělí výhodu paměti od výhody odlišného trénování.
* T3 současně mění objem paměti a množství trénovacích dat. Přidal bych měření se zmrazeným čtenářem a rostoucí pamětí.
* T4 je příliš tolerantní. Pokud student převezme pouze 15 % otázek a dovolíme celkovou ztrátu 2,5 procentního bodu, může být na vlastním převzatém podílu přibližně o 16,7 bodu horší než učitel.
* T5 je užitečná. Doplnil bych také velmi podobné záznamy obsahující věrohodnou chybnou odpověď.

U T2 bych rovněž opravil interpretaci případného neúspěchu. Nesplnění požadavku na zlepšení o tři procentní body ještě nedokazuje rovnocennost obou metod. K tomu je potřeba samostatně vyhodnotit interval rozdílu.

---

## 8. Co už existuje ve světě

Dohledal jsem práce přímo související s jednotlivými částmi výzkumu.

| Oblast ADN-R | Existující práce | Co převzít |
|---|---|---|
| Oddělení znalostí mezi váhy a externí paměť | Pre-training Limited Memory Language Models with Internal and External Knowledge | Společné učení interních a externích znalostí již během předtrénování. |
| Pozdní skok ve schopnosti skládat pravidla | Grokked Transformers are Implicit Reasoners | Dlouhé trénování a oddělené měření memorování a generalizace. |
| Naučené předávání mezi modely | When Does Confidence-Based Cascade Deferral Suffice? | Předpovídat přínos přechodu na silnější model a porovnávat s jednoduchým prahem. |
| Předčasné ukončení výpočtu | Confident Adaptive Language Modeling | Kontrolu ztráty kvality při adaptivním ukončování výpočtu. |
| Součet adresovaných položek tabulek | AQLM – Extreme Compression of Large Language Models via Additive Quantization | Skupinovou kvantizaci a skládání vah z více tabulek. |
| Ukládání znalostí do vah versus vyhledávání | Fine-Tuning or Retrieval? | Metodiku srovnání obou způsobů doplnění znalostí. |
| Odolnost proti chybným vyhledaným informacím | InstructRAG | Učení modelu rozpoznat užitečnou informaci mezi rušivými dokumenty. |


### Co může být skutečně nové

Zatím bych za kandidáty na vlastní výzkumný přínos označil následující kombinace.

| Hypotéza | Potenciál vlastního přínosu |
|---|---|
| Jedna globální tabulka velmi hrubých vah učená od prvního kroku společně s externí pamětí | Vysoký |
| Změření vztahu mezi množstvím externě uložených faktů a tolerancí sítě k extrémní kompresi vah | Velmi vysoký |
| Společné učení spolehlivosti paměti, výběru výpočtu a rozhodnutí o předání | Vysoký |
| Dlouhodobá konsolidace znalostí mezi domněnkami, ověřenými fakty, pamětí a vahami | Vysoký |
| Samotná pyramida menšího a většího modelu | Nízký |
| Samotná externí paměť | Nízký |
| Samotné hrubé váhy | Nízký |


Hodnocení vyjadřuje můj odhad výzkumného potenciálu. Nepředstavuje potvrzení světového prvenství.

---

## 9. Pět nejdůležitějších oprav podle priority

### 1. Oddělit získávání faktů od schopnosti odvozovat

Provést navržený experiment G1c s vynuceně správnými mezivýsledky. Tím rozhodneme, zda externí paměť pomáhá také výpočetní schopnosti samotné sítě.

### 2. Začít měřit skutečné provozní náklady

Nyní už máte přístup ke kartám. Další výsledky bych povinně doplnil o:

* Skutečně obsazenou VRAM.
* Spotřebu systémové RAM.
* Velikost uloženého modelu a indexů.
* Spotřebu energie na správnou odpověď.
* Medián a 95. percentil doby odpovědi.
* Náklady na tisíc správně vyřešených úloh.

Tohle přímo odpovídá tvému cíli provozovat velice schopný model na relativně levném hardwaru.

### 3. Opravit statistické vyhodnocování pyramidy

Rozhodovat podle nezaokrouhlených hodnot, uvádět intervaly nejistoty a všechny metody porovnávat při stejném požadavku na kvalitu.

### 4. Oddělit kvalitu informací od způsobu jejich ukládání

U G4t použít ověřené i neověřené trénovací odpovědi. U samoopravné paměti oddělit vliv oprav a omezení maximální jistoty.

### 5. Zavést silné praktické kontrolní modely

Každé tvrzení o ekonomické úspoře porovnávat také s běžně dostupným optimalizovaným řešením, zejména s 4bitově kvantizovaným modelem a jednoduchým rozhodovacím prahem.

---

## 10. Odpovědi na šest otázek oponentního balíčku

### 1. Uvolňuje paměť místo na uvažování?

Zatím nerozhodnuto. Data už ale ukazují, že samotná neschopnost vybavit si fakta nedokáže vysvětlit všechny chyby. Rozhodující bude G1c.

### 2. Je strop 88 % poctivý?

Ano jako teoretická kontrola maximalizace přesnosti se znalostí správných odpovědí. Doplnil bych strop zachování shody a strop zachování stejné souhrnné kvality.

### 3. Má se malá část naučit hlásit nejistotu a před předáním dohledávat?

Ano. Ještě důležitější je naučit ji odhadovat, zda další výpočet skutečně něco zlepší.

Rozhodovací mechanismus by měl rozlišovat čtyři situace.

| Malá část | Velká část | Požadované rozhodnutí |
|---|---|---|
| Správně | Správně | Ukončit výpočet |
| Špatně | Správně | Předat |
| Správně | Špatně | Zachovat malou odpověď |
| Špatně | Špatně | Dohledat, použít nástroj nebo přiznat nejistotu |


Tohle je podle mě významnější cíl než samotné předpovídání vlastní jistoty.

### 4. Proti čemu porovnávat šachovnici?

Proti všem třem hlavním kontrolám. FP16 pro pochopení mechanismu, běžné 4bitové kvantizaci pro ekonomický přínos a třem hodnotám vah pro identifikaci vlastního přínosu tabulky.

### 5. Stačí umělý svět?

Pro první experiment ano. Pro závěr o budoucím LLM potřebujeme skutečný jazykový model a alespoň několik různých velikostí.

### 6. Kde hrozí opakování známého výzkumu?

Především u samotného vyhledávání znalostí, kvantizace, adaptivního ukončování výpočtu a předávání mezi modely. Vlastní výzkum bych zaměřil na vzájemnou závislost těchto mechanismů.

---

## 11. Kam bych osobně nasměroval ADN-R

Po přečtení výsledků bych mírně změnil hlavní výzkumnou otázku.

Kolik numerické přesnosti a kapacity vah potřebuje síť, pokud jí zásadně snížíme povinnost pamatovat si faktické informace?

Tohle může být podstatně zajímavější než samotná komprese existujícího modelu.

Představ si následující experimentální matici.

| Přesnost vah | Bez paměti | Přesná paměť | Nespolehlivá paměť | Paměť s vrstvami jistoty |
|---|---|---|---|---|
| 16 bitů | Kontrola | Test | Test | Test |
| 8 bitů | Kontrola | Test | Test | Test |
| 4 bity | Kontrola | Test | Test | Test |
| 2 bity | Kontrola | Test | Test | Test |
| 1 bit | Kontrola | Test | Test | Test |


Všechny varianty trénovat od začátku s mechanismem, který budou skutečně používat. Nejprve na umělém světě, potom na skutečném jazyce.

Pokud zjistíme, že síť bez paměti při přechodu na dva bity dramaticky ztrácí schopnosti, zatímco síť s pamětí si je zachovává, dostáváme se k velmi zajímavému výsledku.

Pak by externí paměť měla dvojí přínos.

* Přenášela by faktické znalosti mimo drahé neuronové jádro.
* Umožňovala by agresivnější kompresi samotného jádra.

A právě možnost, že se tyto dvě úspory navzájem podporují, bych nyní zkoumal přednostně.

### Moje konečné stanovisko

| Otázka | Verdikt |
|---|---|
| Je výzkum technicky legitimní? | Ano |
| Posunul se proti předchozím experimentům? | Výrazně |
| Přináší externí paměť dramatický přínos ve světě pravidel? | Ano |
| Prokázali jsme zvýšení obecné inteligence? | Zatím ne |
| Prokázali jsme uvolnění kapacity pro uvažování? | Zatím nerozhodnuto |
| Prokázali jsme desetinásobnou provozní úsporu obecného LLM? | Ne |
| Existuje důvod pokračovat v placených GPU experimentech? | Ano, cíleně |
| Je současná architektura průlom? | Zatím ne |


Poprvé v této sérii výsledků vidím konkrétní experimentální stopu, kterou bych považoval za dostatečně silnou pro systematický výzkum na pronajatých GPU. Je jí rozdíl mezi schopností vybavit si fakta a schopností je následně správně zpracovat.

Právě tam bych teď soustředil největší část výzkumného rozpočtu. Pyramidu bych zachoval jako souběžnou optimalizační větev. Hlavní vědeckou otázkou bych udělal vztah mezi externí pamětí, schopností odvozovat a minimální potřebnou přesností vah.
