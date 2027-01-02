# Balíček pro oponenta, část 7: první hromada na skutečném modelu, konec G17 a G14, první model G19c, návrhy před výsledkem (2. 1. 2027, 11:50 UTC)

> Navazuje na [část 6](2027-01-02-balicek-cast-6.md) a na [posudek části 6](2027-01-02-posudek-cast-6.md). Posudek
> jsme nerozporovali; jeho přepočty jsme ověřili ze surových souborů (všechny sedí) a věcné výhrady zapracovali
> (deník 15, kap. 29). **Kde se tento balíček liší od části 6, platí tento.** Stav repozitáře: větev
> `claude/eloquent-cori-12bo6d`, commit `849a29ae` a novější.

## Zadání pro oponenta

Jsi nezávislý oponent výzkumu ADN-R. Cíl: řádově snížit náročnost nejvýkonnějších jazykových modelů při stejné
kvalitě. Pravidla: co je ověřené jinde, se přebírá; zkoumá se jen nové; každá myšlenka se zkouší v naučené podobě;
meze se píší před prvním během; slepá cesta se zavírá jen pro konfiguraci, ve které padla.

Prosíme o posudek v tomto pořadí: (1) oddíly 7 a 5b, návrhy **před výsledkem** (tři losování čtenáře zákonů; nová
podoba růstu G14b); (2) oddíl 2, hromada G20: je náš výklad poctivý a co ještě může zisk vysvětlit jinak;
(3) oddíly 4 a 5, dvě zavřené nebo zastavené cesty: nezavíráme moc široce nebo moc úzce?; (4) oddíly 3 a 6;
(5) oddíl 8, třídění.

## 1. Co jsme udělali s posudkem části 6

| Výhrada | Co se změnilo |
|---|---|
| „Potvrzeno“ bylo moc štědré (jedno losování, adresa od programu) | čtyři naše výsledky z jednoho losování přešly do „slibných“: čtenář zákonů (S11), jistota z oprav (S12), jistota v procentech (S8). Potvrzeno teď 17: 7 našich (5 na skutečném modelu, 2 v umělém světě), 10 převzatých |
| Přínos hledání podobných řešení není doložen (nejbližší proti náhodným) | opraveno v soupisu a v dokumentu 19; do série G19c přidán kontrolní krok `again` (podobné / náhodné / pevné ukázky / stručný pokyn / prostý druhý dotaz) a meze D7, D8, D2b **zapsané před výsledkem** (deník, kap. 27, dodatek) |
| Měření paměti karty může projít falešně (nula) | G21: měření neplatné pod 0,8násobkem souboru; jednotky sjednoceny; dodatek E7 (dvě fakta, nejvýš −2 body), E8 (týž model ve třech hodnotách proti 4 bitům), cena za správnou odpověď; každá velikost zvlášť (kap. 28, dodatek; program `g21.py`, funkce `addendum`) |
| Verdikty bez pásma nejistoty | dva stupně verdiktu: „splněno bodově“ a „potvrzeno“ (vyhoví i kraj pásma); pokyn U51 |
| Nejdřív hledání zákona (S6), potom velká mřížka G22; velkou síť od začátku zatím ne | přijato; pořadí: S4, S3, S2, S6, S11, S5 |

## 2. Nový výsledek: první hromada na skutečném modelu (G20, hrubé rameno; deník, kap. 24)

Jeden model se třemi hodnotami váhy (1,7 mld. vah, 457 MB vypočtených) + jeden přídavek nízkého řádu (35 MB),
jedno kolo doučení na směsi: otázky s odstavci nalezenými naučenou adresou, otázky na dvě fakta s dodanými
odstavci, slovní úlohy se čtyřmi nejpodobnějšími vlastními ověřenými řešeními. Laťka: přesné dvojče (neupravený
Qwen3 s 1,7 mld. vah, 3 441 MB) **bez doučení**. Soubor: `experiments/vetev/results/g20/w0/g20_t17s.json.gz`.

| Podmínka | Otázek | Hrubý před doučením | Hrubý s hromadou | Přesné dvojče bez doučení | Rozdíl (párově, pásmo 95 %) |
|---|---:|---:|---:|---:|---|
| znalosti s pamětí | 2 000 | 42,9 | 46,7 | 43,4 | +3,3 (+1,5 až +5,0) |
| dvě fakta z dodaných odstavců | 1 000 | 44,4 | 62,5 | 46,3 | +16,2 (+12,9 až +19,6); přísně 70,4 proti 52,2 |
| počty s pamětí řešených úloh | 500 | 68,6 | 75,6 | 79,6 (úloha sama) | −4,0 (−7,6 až −0,4) |
| znalosti bez paměti | 2 000 | 8,9 | 7,2 | 10,4 | −3,2 (−4,5 až −1,9) |
| počty, úloha sama | 500 | 73,0 | 73,6 | 79,6 | −6,0 (−9,6 až −2,4) |

Meze zapsané předem: H0 (platnost) splněna; **H1 (hlavní: na všech třech nejvýš 1 bod pod dvojčetem) nesplněna,
jen na počtech**; H2 (bez paměti nejvýš −2 body) splněna bodově (−1,7; −1,3; +0,6; kraj pásma u znalostí −2,6);
H4 nesplněna (počty); H3 (dvojče se stejným doučením nejvýš 3,3 bodu nad hrubým) čeká, rameno běží.

Dodatečné pohledy bez mezí: (a) proti převzatému přesnému čtenáři stejné velikosti (OCC, 3 441 MB) je hrubý
model s přídavkem na dvou faktech +2,7 bodu (−0,3 až +5,8) a na znalostech s pamětí +4,3; (b) část zisku na dvou
faktech je kratší odpověď (5,0 → 2,2 slova; dvojče 3,0), proto uvádíme i přísné hodnocení; (c) paměť řešených úloh
po doučení už neškodí (před −4,4, po +2,0; rozdíl rozdílů +6,4, pásmo +1,4 až +11,2), ale nepřidává: stejný obraz
jako G19t (+5,8).

**Náš výklad:** na čtení paměti a dodaného textu hromada u hrubého modelu funguje při 7× menším vypočteném
souboru; na počty u modelu s 1,7 mld. vah ne. **Co výsledek neříká:** megabajty jsou vypočtené (měří G21);
srovnání je s nedoučeným dvojčetem (H3 chybí); jedno doučení; učilo se na učicích částech stejných sad, přenos
na jiný obor změřen není; že se model naučí číst dodaný text, je známé. Zapsáno: slibné S2, pokyny U52 a U53.

## 3. Nový výsledek: G19c, dva modely ze čtyř (hrubý a přesný se 4 mld. vah; deník, kap. 31.3 a 31.6)

819 nových úloh, strop odpovědi 1 024 dílků místo 400. Soubor: `results/g19c/w0/g19c_t4.json.gz`.
D0 splněna (84,2 % jako v G2; stejný výsledek u 488 z 500 úloh). **D2 potvrzena:** celé odpovědi 88,3 proti
81,7 %, +6,6 bodu (+4,9 až +8,4), opraveno 54, pokaženo 0. D3 (první půlka) pro tento model: dotaz znovu tam, kde
chybí řádek s výsledkem, +3,4 bodu (+2,1 až +4,8). Paměť podobných řešení ani s celými odpověďmi: −1,2 (−3,4 až
+1,0). **Hlavní mez D1 (doplněno 12:02 UTC, soubor `g19c_q4.json.gz`):** přesný model se 4 mld. vah má s celými odpověďmi
91,1 %, hrubý 88,3 %: rozdíl 2,8 bodu (0,6 až 4,9; lepší v 52, horší ve 29 úlohách) proti 6,3 bodu (3,9 až 8,9) pod
starým stropem. Mez (nejvýš 3,0) je splněna bodově, nepotvrzena. Přesnému modelu celé odpovědi přidaly 3,1 bodu
(2,0 až 4,3). Kontrola hodnocení: přesný model píše výsledek často až pod slovo „Answer:“, 165 jeho správných
odpovědí se bralo z čísla v textu (u hrubého 5); stejné pravidlo čtení pro oba (deník, kap. 31.6). Kontrolní krok `again` (D7, D8)
poběží po čtyřech hlavních bězích.

## 4. Konečný stav G17: váha s více hodnotami podle dotazu (deník, kap. 31.1)

61 bloků, 0 spadlých, jedno losování; dva běhy uřízl pevný konec stroje a nejsou výsledkem. Při stejných
megabajtech je naučený výběr sad −0,2 až −16,6 bodu pod křivkou běžných sítí; nad křivkou jsou jen měkká směs
16 sad (+3,4) a sada podle buňky paměti (+3,2; +2,8), pod mezí +10. Při stejné šířce +1,2 až +11,4 bodu, ale
**ve světě bez oborů skoro stejně** (+3,1 proti +3,9; mez S5 nesplněna; běh bez oborů neustálen) a naučený výběr
sleduje obory jen ve 25 až 45 % (mez S7: 50 %). Úplné sady neuronů: 99,6 % při 0,262 MB, běžná síť stejných
megabajtů 99,7 %. Meze: S1, S2, S4, S5, S7 nesplněny; S3 a S6 splněny bodově.

**Co jsme zavřeli:** úsporu megabajtů v malé síti a „výběr sady podle druhu otázky“ v této konfiguraci (Z22).
**Co jsme nechali otevřené** a přesunuli ze „slibných“ do „stojí za pohled“ (L17): velká síť, kde sada stojí
zlomek procenta souboru; měkká směs. Sady adres do jedné tabulky se neměřily nikdy.

## 5. G14: pyramida po oborech, která roste, první losování (deník, kap. 31.2)

Umělý svět, 16 oborů (4 nové), síť šířky 64, díly po 16 neuronech. Číslo = odvození jednoho kroku.

| Běh | Nové obory | Staré obory |
|---|---:|---:|
| před růstem (8 dílů) | – | 97,3 |
| + 4 díly podle pravidla „provoz × chybovost“, staré zamčené, polovina otázek ze starých oborů | 46,7 | 88,5 |
| + 4 díly jen podle provozu (vybralo stejné díly; běh totožný) | 46,7 | 88,5 |
| + 4 náhodné díly | 55,5 | 85,0 |
| totéž bez opakování starých otázek (pravidlo / náhodně) | 64,4 / 82,5 | 7,4 / 8,7 |
| bez růstu: celá síť odemčená, doučená s polovinou starých otázek | 99,2 | 88,0 |
| síť konečné velikosti učená na všem od začátku | 98,1 | 97,4 |

Meze: R0 a R5 splněny. R1 až R3 a R6: růstové běhy nebyly doučené (mez R10; poslední dva body křivky +3,1 až
+3,6 bodu), bodově nesplněny (R1 −8,8; R2 0,0; R3 −8,8). R9 nesplněna (88,3 proti 89,2) a její předpoklad neplatil
(síť „malá na svůj svět“ se bez růstu doučila na 97,7 %). R7 nerozhodnuta: běh se 64 obory spadl na chybě programu
a oprava se na stroj už nedostala. R8 nesplněna (+14 % dílů místo +25 %).

**Co jsme udělali:** tuto podobu růstu jsme **zastavili, ne vyvrátili** (Z27) a další čtyři losování téže podoby
nepouštíme. Pyramida po oborech, šíře 64 oborů a růst paměti zavřené nejsou.

### 5b. Návrh před výsledkem: G14b (meze se zapíšou před během; prosíme o kritiku návrhu)

(1) Nový díl dostává otázky podle adresy oboru, stejné jako buňka paměti (společná adresa), a staré řádky
směrování jsou zamčené; (2) učení po blocích do ustálení; (3) laťkou je doučení celé sítě s opakováním při
stejných megabajtech navíc, ne náhodné přidání; (4) běh se 4, 16 a 64 obory. Otázka pro oponenta: je při takové
laťce vůbec co získat, když adresu oboru dodá program, a jakou kontrolu (zamíchaná adresa, adresa jako obyčejný
vstup) považuje za nutnou?

## 6. Dva svědci, čtenář na 1 bit po čtyřnásobném učení (procesor; deník, kap. 31.4)

Jediné předem povolené prodloužení (16 milionů otázek místo 4, stejné losování). Rozdíl hlášené jistoty od
skutečnosti mimo učení: 9,7 → **2,2 bodu** (přesná síť 1,7); souhlas dvou slabých svědků zvedá jistotu o 27,5 bodu
(skutečnost 27,2). Meze K2 až K5 splněny. Stahujeme větu „počítání jistoty ze dvou zdrojů patří malé přesné
hlavě“. Jedno losování, umělý svět: zůstává ve slibných (S8). Soubory: `results/g18/cpu2/v64b16.json`.

## 7. Návrh před výsledkem: čtenář zákonů na třech losováních (směr S11; deník, kap. 30)

Hotové běhy z procesoru (každý jedno losování; `results/g18/cpu2`): čtenář na 1 bit šířky 64 s postupy, které si
síť píše sama (0,0339 MB): jeden krok podle nového zákona 99,9 %, dva kroky 99,5 %, dva kroky podle nových zákonů
99,3 %, přepsaný zákon 99,9 % (starý 0,0 %), bez řádku zákona 6,6 %; šířka 16 na 2 bity (0,0087 MB) 100 % všude;
šířka 12 a 8 na 1 bit nefunguje (jeden krok 10 až 11,5 % a 8,5 až 9,7 %).

Meze M0 až M3 (zapsané v 11:29 UTC před prvním během): v **každém** ze tří losování jeden i dva kroky podle
nikdy neptaného zákona aspoň 95 %, zákon přepsaný po učení následován aspoň v 95 % a starý nejvýš v 5 %, bez
řádku zákona nejvýš 15 %; rozdíl mezi losováními ve dvou krocích nejvýš 5 bodů; kontrola, že nový běh stejného
losování se od starého liší nejvýš o 2 body. Dvě podoby: zákon jako řádek tabulky (šířka 16) a postup se psanými
kroky (šířka 64). Adresu zákona stále dodává program (to měří S6). Přiznané omezení: obyčejný program by tato
pravidla vykonal na 100 %.

## 8. Třídění teď

Potvrzeno 17 (7 našich: 5 skutečný model, 2 umělý svět; 6 po oponentovi; 10 převzatých) · slibné 10 · stojí za
pohled 17 · zavřeno 27 (z toho 3 „zastaveno, nevyvráceno“). Od části 6: S10 → L17; nové Z27; Z22 rozšířeno;
S2, S3, S7, S8 mají nový stav. Pořadí: S4 (G21), S3 (G19c), S2 (G20), S6, S11, S5, S9, S8, S12, S7.
Seznam: [dokument 18](../docs/18-soupis-pokusu-a-rozhodnuti.md). Předpis učení má 55 pokynů (nové U52 až U55).

## 8b. Co ze starších částí zůstává bez posudku (prosíme aspoň o větu ke každému)

| Položka seznamu | Co tvrdíme | Kde je doklad |
|---|---|---|
| Z9 | zavřeno: smyčka „návrh se přijme, když ho paměť obsahuje“ | dokument 18, Z9 |
| Z14 | zavřeno: předání výš podle toho, jestli odpověď potvrdí paměť podobných otázek | balíček části 3; dokument 18, Z14 |
| Z15 | zastaveno: šachovnice od prvního kroku v podobě „čtyři váhy = jedno políčko tabulky 256 položek“ (G3a), konečný stav | dokument 18, Z15; dokument 19 |
| Z19 | zavřeno: zákon jako postup s odpovědí naráz, bez mezikroků (G18, třetí vlna) | balíček části 4; dokument 18, Z19 |
| P17 | potvrzeno (převzaté): šachovnice v pracovní podobě, hotová síť převedená na tabulku | dokument 18, P17 |
| P4 (část) | výpočet megabajtů u modelu se třemi hodnotami váhy; skutečné megabajty měří G21 | dokument 18, P4; deník, kap. 28 |

## 8c. Drobné nové věci (bez mezí, nebo rozpracované)

- **G19t, vedlejší krok:** přesný model doučený na krátkých vzorech datové sady spadl ze 78,4 na 67,2 % (hrubý
  ze 73,0 na 61,2 %). Náš výklad: škodí cíl doučení, ne hrubost vah (deník, kap. 31.7; pokyn U42).
- **Čtenář zákonů, první ze tří losování** (mez M0 až M3 se čte až ze všech tří): nový zákon 99,6 %, dva kroky
  99,3 %, přepsaný zákon 99,7 % (starý 0,0 %), bez řádku zákona 6,4 %.
- **Strop jistoty záznamu (S12), meze T0 až T3 zapsané před během** (deník, kap. 32): 90 / 97 / 99 % / bez stropu,
  dvě nastavení hodnotitelů, tři losování. Běží; princip je převzatý, naše je jen výběr hodnoty.

## 8d. Doplněno ve 12:35 UTC: strop jistoty (S12) a upřesnění majitele k růstu

**Strop jistoty (deník 15, kap. 32 a 32.1; tabulky `results/s12/`, výpočet `s12_limits.py`).** 24 běhů, jedna
síť, tři losování hodnotitelů. Meze T0, T1, T3 splněny, T2 ne. Bez stropu 19,2 % mylných mezi záznamy „nejspíš
pravda“, se stropem 97 nebo 99 % 12,5 %, se stropem 90 % 13,7 % a 665 smazaných pravdivých záznamů proti 156.
97 a 99 % dávají stejná čísla. Prosíme o kontrolu: (a) jestli je shoda 97 a 99 % vlastnost světa (hrubý krok
opravy), nebo chyba programu; (b) jestli smí věta „90 % je moc nízko“ stát, když T2 jako celek splněna není.

**Upřesnění majitele (deník 15, kap. 32.2).** Zamčení starých dílů v G14 byla naše volba, ne myšlenka majitele.
Majitel: nezamykat, ale ztížit přepis toho, co je potvrzené, usnadnit opravu nejistého a růst až po zaplnění.
Zařazeno jako L18 (okrajová zkouška); princip u vah je známý (UCB, EWC), naše by bylo jen spojení s jednou stupnicí
jistoty pro paměť i váhy. Prosíme o názor, jestli je srovnání s „doučit celou síť s opakováním“ správná laťka.

**G21.** Dva stroje spadly v datovém kroku na chybějícím balíčku (chyba spouštěcího skriptu, žádné měření). Opraveno
(`adn/gpu/imports.py`), třetí start zadán ve 12:23 UTC. Meze E0 až E8 se nezměnily.

**G19c, třetí model** (deník 15, kap. 31.9): hrubý model s 1,7 mld. vah 72,6 % s celými odpověďmi (70,7 % oříznuté).

## 9. Co běží a není rozhodnuté

G19c (tři zbylé modely a kontrolní krok; meze D1, D3, D5, D6, D7) · G21 na novém stroji (první stroj spadl na mé
chybě ve skriptu, chyběl balíček; opraveno) · G20, rameno přesného dvojčete (H3) · G19t, vedlejší kroky bez mezí
· procesor: hledání zákona mezi čtyřmi podobnými řádky (S6) a tři losování čtenáře zákonů (S11).

## 10. Otázky

1. G20: co dalšího může zisk na dvou faktech vysvětlit jinak než „hrubý model se naučil číst“ (styl odpovědi,
   učení na stejných sadách)? Stačí jako kontrola přísné hodnocení a srovnání s OCC?
2. G14: je „zastaveno, nevyvráceno“ správný koš, když dvě ze tří srovnání nejsou doučená?
3. G17: stojí velká síť a měkká směs za pohled, nebo je to po S5 a S7 zavřené celé?
4. Dva svědci: stačí jedno prodloužení ke stažení věty o přesné hlavě, nebo až tři losování?
5. Co z nových výsledků nesmí do plánu stavby, dokud nebude druhé losování?
