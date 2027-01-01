# Balíček pro oponenta, část 2: co od první části přibylo (1. 1. 2027, 22:30 UTC)

Navazuje na [balíček části 1](2027-01-01-balicek-serie-na-kartach.md) (revize `f8bb6437`), na
[posudek](2027-01-01-posudek-serie-na-kartach-cast-1.md) a na [odpověď na něj](2027-01-01-odpoved-na-posudek-cast-1.md).
Tady je jen to, co oponent ještě neviděl. Úplné tabulky, meze a výklad: [deník 15](../docs/15-adn-r-vyzkumna-vetev.md).
Zadání k vložení oponentovi: [2027-01-01-zadani-oponent-cast-2.md](2027-01-01-zadani-oponent-cast-2.md).

Pravidla čtení: každé číslo říká, co měří. „Převzato“ = ověřil to někdo jiný a neměříme to znovu. „Nové“ = rešerše
nenašla, že by to někdo změřil. „Neupravený“ = cizí veřejný model tak, jak je. Závěry platí až po kontrole.

| Část | Co | Stav | Deník 15 |
|---|---|---|---|
| 1 | Vrstvy jistoty na skutečných otázkách (G1) | konečné | kap. 5 |
| 2 | Malý model s rostoucí pamětí proti většímu (G4), oba proudy | konečné | kap. 8 |
| 3 | Dva veřejné modely stejné velikosti, s pamětí a bez: 2, 3 a 4 kroky (dvojčata) | konečné | kap. 6, část B |
| 4 | Svět faktů znovu: stejný podíl odpovědí, opravy, strop jistoty 97 % | konečné | kap. 4 |
| 5 | Pyramida na cizích uložených odpovědích (velká rodina, široký záběr) | konečné | kap. 14 |
| 6 | Hromada převzatých dílů a hrubé váhy s pamětí (G2) | 8 modelů z 9 | kap. 7 |
| 7 | Šachovnice učená se sítí (G3a) | průběžné, jedno losování, 7 běhů ze 44 | kap. 11 |
| 8 | Fakta, nebo odvozování? (G1c, pokus navržený oponentem) | průběžné, šířka 64, tři losování | kap. 13 |
| 9 | Skládání dvou kroků po třikrát delším učení (mez N3b) | průběžné, jedno losování | kap. 6 |
| 10 | Provoz do paměti, nebo do vah (G4t) | běží, první čísla neupravených modelů | kap. 10 |
| 11 | Pyramida s naučeným „vím / nevím“ na velké rodině (G13) | návrh a meze V1 až V7 před výsledky; běží | kap. 15 |
| 12 | Kolik políček tabulky sčítat do váhy (G3b) | návrh a meze P1 až P5 před výsledky | kap. 11, oddíl G3b |
| 13 | Pyramida po oborech, která roste podle zaplnění (G14) | návrh bez mezí | kap. 16 |
| 14 | Pyramida paměti v naučené podobě (G15), šachovnice × pyramida (G16) | návrh bez mezí | kap. 17 |
| 15 | Změny plánu, pravidel a předpisu učení | zapsáno | README, dok. 16 a 17 |

## 1. Vrstvy jistoty na skutečných otázkách (G1, konečné)

Qwen2.5 s 1,5 mld. vah doučený s pamětí ve vrstvách jistoty; kontrola je stejný model doučený bez vrstev.

- Ověřenému záznamu, který odporuje vlastní znalosti, uvěří v 93,2 % případů (kontrola 45,2 %).
- Vlastní znalost proti mylné domněnce udrží v 81,0 % (kontrola 60,1 %).
- Správných odpovědí při nejvýš 3 % chyb nepřibylo: 30,7 proti 29,5 %.
- Účinek roste s velikostí modelu (0,5 / 1,5 / 3 mld. vah: 85 / 93 / 94 %).

**Co tvrdím:** vrstvy jistoty jsou pojistka důvěry, ne zdroj přesnosti. **Slabé místo:** jedno pořadí učení na
velikost; otázky jednoho druhu.

## 2. Malý model s rostoucí pamětí proti většímu (G4, konečné)

Nic se neučí. Větší model Qwen3 se 14,8 mld. vah, student se třemi hodnotami váhy a 4 mld. vah, paměť 50 419 otázek
a odpovědí většího modelu.

- Student si s celou pamětí vezme 52,8 % otázek, ale celek je o 2,4 bodu pod větším modelem samotným (dolní okraj
  −3,4; mez −2,5). **Mez nevyšla.**
- Žádná brána nedá 90 % správných odpovědí; proti doslovně vrácené nejbližší odpovědi jen +6,2 bodu.
- Jen potvrzené záznamy dovolí vzít čtvrtinu otázek beze ztráty.

**Co tvrdím:** paměť odpovědí většího modelu malý model zvedá, ale nenahradí; bez učení je to slepá cesta pro tuto
konfiguraci. Naučenou podobu měří série G4t.

## 3. Dvojčata: model učený s fakty v paměti proti stejně velkému bez paměti (konečné)

Dva cizí veřejné modely s 382 mil. vah, oba doučené stejně na skládání faktů; pět pořadí učení. Číslo je podíl
správných odpovědí na pořadích vztahů, která v učení nebyla. Tabulky:
[`h3/twins.csv`](../experiments/vetev/results/g1b/h3/twins.csv), [`h4/twins.csv`](../experiments/vetev/results/g1b/h4/twins.csv).

| | s fakty v paměti | bez paměti | rozdíl |
|---|---|---|---|
| 2 kroky, na konci učení | 99,2 % | 99,9 % | −0,7 bodu |
| 3 kroky, průměr během učení (mez N5) | 57,6 % | 45,0 % | +12,6 bodu (všech pět) |
| 3 kroky, na konci | 66,3 % | 60,3 % | +6,0 bodu (všech pět) |
| 4 kroky, průměr během učení | 61,8 % | 48,2 % | +13,6 bodu (všech pět) |
| 4 kroky, na konci | 73,9 % | 62,4 % | +11,4 bodu (všech pět) |

**Co tvrdím:** náskok modelu s fakty v paměti roste s délkou řetězu (0 / +6 / +11 bodů na konci učení).
**Slabá místa:** modely se liší i jinak než pamětí (čtyři zvláštní značky, jiný výpočet chyby při učení); oba na
konci ještě rostou; u čtyř kroků vychází vyšší čísla než u tří, úlohy tedy nejsou stejně těžké a řady se nedají
číst jako jedna křivka.

## 4. Svět faktů znovu na třech pořadích učení (konečné)

Odpověď na námitku oponenta „část zisku je z odmítnutých odpovědí“: srovnání při stejném podílu zodpovězených otázek.

- Síť učená s občas rušenou pamětí proti síti učené s nerušenou, špatných odpovědí při stejném podílu zodpovězených:
  při 60 % 0,71 proti 1,65 %; při 70 % 1,32 proti 2,30 %; při 75 % 2,00 proti 2,85 %; od 85 % bez rozdílu.
- Opravy zvednou paměť z 56 na 96 %; verdikty bez oprav ne.
- Strop jistoty záznamu 97 %: mylných záznamů ve vrstvě „pravděpodobné“ 2,81 proti 10,67; s opravami 0,18 proti 1,70.

**Co tvrdím:** síť učená s rušenou pamětí ví líp, kdy neví, ale jen v pásmu, kde odpovídá na 60 až 75 % otázek.

## 5. Pyramida na cizích uložených odpovědích (konečné)

Veřejné záznamy odpovědí rodiny Qwen1.5 (0,5 až 110 mld. vah) na 14 042 otázkách z 57 oborů; nic jsme nepočítali
sami. Skript [`pyramid_records.py`](../experiments/vetev/pyramid_records.py), tabulky ve složce
`adn/experiments/vetev/results/pyramid_records/`.

- Strop úspory (kdyby každou otázku vzalo nejmenší patro, které ji umí): 2,4× u vrcholu se 14 mld. vah, 7,6× až
  11× u vrcholu se 110 mld. vah.
- Prostý práh podle jistoty neučených modelů z toho vytěží 1,5× až 2×.

**Co tvrdím:** strop roste s velikostí vrcholu; neučená patra ho nevytěží, proto série G13 s naučeným „vím /
nevím“. **Slabá místa:** jistota je z pravděpodobnosti písmen odpovědi; vrcholy odpovídaly s pěti příklady v zadání.

## 6. Hrubé váhy s pamětí (G2, 8 modelů z 9)

Neupravený veřejný model se třemi hodnotami váhy: soubor 7,4× menší, znalosti s pamětí 42,9 proti 43,4 %,
počítání horší (73,0 proti 79,6 %). Největší hrubý model se pouští znovu.

## 7. Šachovnice učená se sítí (G3a, průběžné)

Svět pravidel s pamětí, 32 milionů otázek, losování 0. Číslo je podíl správně odvozených odpovědí na dvojicích,
které síť v učení neviděla. Data: větev `claude/adn-g1-karta`, složka `adn/experiments/vetev/results/g3a/w0`.

| síť | megabajty | odvodí |
|---|---|---|
| šachovnice, jedna položka na 4 váhy (2 bity), šířka 64 / 80 / 96 | 0,057 / 0,082 / 0,112 | 30,1 / 31,7 / 46,3 % |
| šachovnice, 1 bit na váhu, šířka 64 / 80 | 0,036 / 0,050 | 16,6 / 17,4 % |
| tři hodnoty váhy (známá podoba), šířka 64 / 80 | 0,046 / 0,066 | 30,7 / 38,4 % |
| přesná síť, šířka 24 / 32 / 64 | 0,069 / 0,111 / 0,369 | 33,7 / 44,0 / 94,1 % |

**Co tvrdím:** mez K2 v losování 0 nevyšla (+2,3 bodu místo 15 při stejných megabajtech). Šachovnice s jednou
položkou megabajty nešetří; známé tři hodnoty váhy jsou na megabajt lepší. **Slabá místa:** jedno losování a 7
běhů ze 44; povinné srovnání s přesnou sítí zhrubenou po učení na 4 bity ještě není spočítané; u takto malých
sítí tvoří velkou část souboru měřítka řádků a slovník.

## 8. Fakta, nebo odvozování? (G1c, průběžné)

Pokus, který navrhl oponent. Síť šířky 64, 48 milionů otázek, tři losování. Síť bez paměti se nejdřív učila fakta,
potom pravidla. Číslo je odvození na neviděných dvojicích, když síť dostane správné vlastnosti. Data: větev
`claude/adn-g1-karta`, složky `adn/experiments/vetev/results/g1c/w0` až `w2`.

| síť, počet věcí | zná fakta | odvodí (losování 0 / 1 / 2) |
|---|---|---|
| bez paměti, 2 000 | 100 % | 98,9 / 95,6 / 97,9 % |
| bez paměti, 5 000 | 99,9 až 100 % | 59,3 / 58,8 / 47,9 % |
| bez paměti, 10 000 | 99,8 až 99,9 % | 18,9 / 18,7 / 12,5 % |
| bez paměti, 2 000, vše naráz od prvního kroku | 100 % | 87,5 / zatím není / zatím není |
| s pamětí, 2 000 | čte | 94,8 / zatím není / zatím není |
| s pamětí, 20 000 | čte | 99,9 / 99,6 / 99,8 % |
| s pamětí, 60 000 | čte | 99,3 / 99,5 / 99,9 % |

**Co tvrdím:** čím víc faktů síť drží ve vahách, tím hůř odvozuje, i když fakta zná; chyba je v odvození samém.
**Slabá místa:** chybí šířka 128 (mez C3: místo, nebo potíž učení) a kontrola, že učení doběhlo (C5). Síť
s pamětí při 2 000 věcech je zatím z jednoho losování (94,8 %, tedy o 4 body méně než síť bez paměti). Síť bez paměti prošla dvěma fázemi; pokles může být i tím, že fáze faktů ztížila pozdější
učení pravidel.

## 9. Skládání dvou kroků po delším učení (N3b, průběžné)

Přesná síť šířky 128, losování 0: po 96 milionech otázek místo 32 odvodí dva kroky za sebou v 99,9 % případů
(předtím 25,0 %). Dvě losování ještě běží. V sérii G1c (šířka 64, 48 milionů otázek) vyšly dva kroky od 12,9 do
99,3 % podle losování; se správně podaným prvním výsledkem vychází totéž, nedoučená síť tedy neumí druhý krok sám.

## 10. Provoz do paměti, nebo do vah (G4t, běží)

Zatím jen neupravené modely (řádky, proti kterým se bude měřit učení). Otázky z vyhledávače: student bez paměti
10,3 %, s pamětí 1 000 / 3 000 / 10 000 záznamů 10,8 / 11,2 / 13,9 %, s náhodnými záznamy 9,3 %, se správným
odstavcem 20,8 %. Data: větev `claude/adn-g4-karta`, složky `adn/experiments/vetev/results/g4t/a` a `b`.

## 11. Pyramida s naučeným „vím / nevím“ (G13, návrh a meze před výsledky)

Patra Qwen1.5 s 0,5 až 14 mld. vah doučená převzatým receptem říkat „jsem si jistý / nejsem“; vrcholy 14 až 110
mld. vah z veřejných záznamů; dvojí křížové dělení otázek; pět podob. Meze V1 až V7 a upřesnění jsou v deníku,
kapitola 15, zapsané před prvním během. První část běží od 22:15 UTC. První číslo: neupravené patro se 14 mld.
vah má 65,98 % správných odpovědí a jeho jistota třídí správné od špatných na 0,797 (0,5 = náhoda).

**Slabá místa, o kterých vím:** vrcholy odpovídaly s pěti příklady, naše patra bez; doučený model viděl otázky
stejného druhu; jen otázky s výběrem ze čtyř možností; patra jsou hotové modely doučené zvlášť, ne jedna síť.

## 12. Kolik políček tabulky sčítat do váhy (G3b, návrh a meze před výsledky)

Skupina 8 vah = součet 2, 4, 6, 8, 12 nebo 20 položek tabulky (1 až 10 bitů na váhu); vedle toho víc menších
seznamů při 2 bitech a přesná síť zhrubená v posledních 0,05 % učení. Meze P1 až P5 v deníku, kapitola 11, oddíl
G3b, zapsané před prvním během.

**Slabá místa:** meze se opírají o přesné sítě jednoho losování; zhrubení po učení je náš vlastní postup, ne
běžný nástroj, a může být slabší soupeř, než má být.

## 13. a 14. Návrhy bez mezí (G14, G15, G16)

- **G14** (kap. 16): síť z dílů po oborech, počet dílů podle jistoty, růst podle zátěže dílů. Pravidlo majitele:
  díl plný z 80 % si vyžádá nový; mezi dvěma plnými sousedy do strany, pod jedním plným dolů. Kód
  [`world3.py`](../experiments/vetev/world3.py) je rozpracovaný.
- **G15** (kap. 17): pyramida paměti v naučené podobě. Stará zkouška (kola R12 až R16) byla bez učené sítě; slepá
  cesta je proto opravená jen na tu podobu.
- **G17** (kap. 18): váha s více hodnotami podle dotazu a koeficient směru, původní myšlenka majitele. Kdysi
  zkoušená jen na sítích do 5 milionů vah učených minuty (kola R01 až R09); slepá cesta je opravená na tu
  konfiguraci. Nové proti světu: koeficient vybíraný dotazem u sítě učené od začátku; sady jako adresy do tabulky.
- **G16** (kap. 17): šachovnice uvnitř dílů pyramidy. Majitel: i když šachovnice sama megabajty nešetří, může mít
  přínos až v pyramidě (víc dílů při stejných megabajtech, společná tabulka, zaplnění jako měřidlo růstu).

## 15. Změny plánu a pravidel

- Pravidlo 14: každý výsledek se hned zaplánuje do stavby a do učení ([README](../README.md), kap. 5d, tabulka F;
  [předpis učení](../docs/17-predpis-uceni.md), 35 pokynů: 14 platí, 10 předběžně, 11 otevřených).
- Nové díry a převzaté díly ([dokument 16](../docs/16-plan-stavby.md)): B-8, E-15, E-16, E-17; E20 až E23.
- Měřidlo zaplnění tabulky v každém novém běhu se šachovnicí (`world2.py`).

## Souhrn: co je vyloučené, co potvrzené a kam jdeme hlouběji

Úplně v plánu: [README](../README.md), kapitola 6, oddíly B (potvrzeno), C (zavřeno), D (nerozhodnuto) a G (kam
jdeme hlouběji); slepé cesty s konfigurací v kapitole 7.

- **Potvrzeno od minula (předběžně, čeká na oponenta):** fakta ve vahách berou síti odvozování a paměť ho vrací
  (G1c, průběžně); náskok modelu s fakty v paměti roste s délkou řetězu faktů (dvojčata); síť učená s rušenou
  pamětí ví líp, kdy neví, v pásmu 60 až 75 % zodpovězených otázek; vrstvy jistoty jsou pojistka důvěry; skládání
  dvou kroků přijde po třikrát delším učení.
- **Vyloučeno od minula (pro uvedenou konfiguraci):** šachovnice s jednou položkou na skupinu vah jako úspora
  megabajtů; paměť odpovědí většího modelu bez učení jako náhrada většího modelu.
- **Znovu otevřeno:** pyramida na paměti (stará zkouška byla bez učené sítě).
- **Kam jdeme hlouběji:** malé jádro s pamětí (G1c šířka 128, G12); pyramida s naučeným „vím / nevím“ (G13), po
  oborech a rostoucí (G14), pro paměť (G15); šachovnice jako součet více políček (G3b) a uvnitř dílů pyramidy
  (G16); učení z provozu (G4t).

## Co z posudku části 1 zůstává otevřené

- Čtyři kombinace samoopravné paměti na třech pořadích učení.
- Skutečná velikost přesné tabulky s rejstříkem.
- Energie a cena na tisíc správných odpovědí (zapisuje se paměť, velikost a rychlost; energie ne).
- Srovnání šachovnice s přesnou sítí zhrubenou po učení na 4 bity.
- Hlavní osa „přesnost vah × paměť“ (série G12): meze ještě nejsou napsané.

## Otázky na oponenta

1. G1c: stačí návrh k tomu, aby oddělil „místo ve vahách“ od „potíže učení“? Která kontrola chybí?
2. G3a: je správné zavřít podobu „jedna položka na skupinu vah“ po jednom losování, když mez musela vyjít ve
   všech třech? Je srovnání při stejných megabajtech u takto malých sítí poctivé?
3. G3b: jdou meze P1 až P5 nesplnit? Je zhrubení po učení dost silný soupeř?
4. G13: jsou meze V1 až V7 postavené tak, aby šly nesplnit? Co chybí, aby výsledek říkal něco o pyramidě učené
   v jedné síti?
5. Dvojčata: jde z řady 0 / +6 / +11 bodů cokoli tvrdit o příčině, když se modely liší i jinak než pamětí?
6. G14: je „zaplnění dílu“ měřitelné jinak než chybou? Navrhni mez, která může nevyjít.
7. G15 a G16: co z toho existuje pod jiným jménem? Je oprava slepé cesty R11–R16 správná?
8. Předpis učení: je některý pokyn označený „platí“ bez dostatečného dokladu?
