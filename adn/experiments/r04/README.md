# ADN R04 – společné učení na pěti datových sadách

Jedna síť se učí číslice, módu, písmena, pohyb a témata anglických zpráv. Dvě série obsahují 33 tréninků a dohromady 18 816 000 předložení příkladů s opakováním. Samostatná šestá sada ověřuje přenos se zmrazenými vahami. [Podrobná metoda, zdroje, význam sloupců a omezení](METHODS.md).

## 1. Srovnání sedmi modelů

Průměr pěti přesností, každá úloha má stejnou váhu. Tři semena pro každou variantu, 2 000 kroků. Směrované varianty používají dva z osmi směrů. Směrodatná odchylka mezi běhy v procentních bodech měří jen vliv inicializace a vzorkování. Data jsou v [multitask.csv](multitask.csv).

| Model | Uložené parametry | Nezamaskované | Přesnost | Sm. odchylka |
|---|---:|---:|---:|---:|
| Hustý bez routeru | 1 894 008 | 1 894 008 | 93,318 % | 0,127 |
| Hustý s routerem | 1 950 096 | 1 950 096 | 93,334 % | 0,090 |
| Užší hustý s routerem | 1 360 272 | 1 360 272 | 93,197 % | 0,079 |
| Pevná maska | 1 950 096 | 1 360 272 | 93,246 % | 0,035 |
| Nové spoje podle gradientu | 1 950 096 | 1 360 272 | 93,187 % | 0,069 |
| Náhodné doplnění spojů | 1 950 096 | 1 360 272 | 93,181 % | 0,129 |
| Omezené hledání ve skupinách | 1 950 096 | 1 360 272 | 93,241 % | 0,040 |

Přepojování nepřineslo přesvědčivou výhodu. Pevná maska i menší hustý model dosáhly velmi podobných výsledků. Změny v topologii se týkají jen vnitřních matic. Přenos zrychlení z R03 do celé sítě se neprokázal.

## 2. Kombinované testy

![Výsledky R04](results.svg)

Druhá série používá nová semena a kratší trénink 1 400 kroků. Hodnoty z první tabulky nejsou přímo srovnatelné s touto sérií. Pětice vznikají z nezávislých příkladů a spojuje je zadaná matematická operace. Jde o kontrolovaný test skládání předpovědí. Obecné uvažování ani přirozený vztah mezi modalitami jsme tím neověřili.

| Varianta | Průměr | Všech pět správně | Správný konečný stav | Všech pět po výpadku 25 % vstupů |
|---|---:|---:|---:|---:|
| Hustá 256 | 92,85 % | 69,07 % | 70,06 % | 38,83 % |
| Pevná 256 | 92,83 % | 69,11 % | 70,08 % | 38,43 % |
| Obnova 256 | 92,76 % | 68,71 % | 69,86 % | 38,66 % |
| Obnova 384 | 92,80 % | 68,82 % | 69,88 % | 38,61 % |

Tabulka vychází z [robust.csv](robust.csv). Po vyřazení shod zůstalo 10 000 číslic, 10 000 obrázků oblečení, 3 597 písmen, 2 947 pohybových záznamů a 7 575 zpráv. Hodnotíme 20 000 pětic s vracením na běh. Největší model má 3 262 376 uložených a 1 935 272 nezamaskovaných parametrů. Vrací se podobná přesnost jako u nejmenšího. U standardní sady [joint.csv](joint.csv) přidání paměti ze známé trénovací distribuce změnilo skóre všech pěti správně o méně než 0,3 procentního bodu oběma směry.

### Pomohly nově vytvořené spoje?

Při šířce 384 se v průměru 142 155 živých pozic nacházelo mimo původní masku. Vyřazení všech těchto vah snížilo úspěch pětic z 68,82 % na 62,20 %. Odebrání stejného množství náhodných živých vah vedlo k 63,40 %. Při šířce 256 byl rozdíl mezi zásahy pouze 0,27 bodu. Nové váhy nesou část funkce modelu. Přínos samotného procesu přepojování vůči trénování pevné sítě se nepotvrdil.

Z [četností směrování](routing.csv) vychází pro obměňovanou síť efektivně 7,40 až 7,66 z 8 směrů a pro větší síť 10,95 až 12,61 z 16. Vazba směru na identitu úlohy je u většího modelu vyšší. Větší šířka i počet směrů se měnily současně.

## 3. Přenos na jiný rukopis

[USPS](transfer.csv), 2 007 testovacích vzorků. Váhy se při přenosu nemění. Sloupce s ukázkami uvádějí průměr předpovědi původního klasifikátoru a hlasování nejbližších naučených vektorů ze samostatné trénovací části USPS.

| Model | Bez paměti | 1 vzor na číslici | 8 vzorů | 32 vzorů |
|---|---:|---:|---:|---:|
| Hustá 256 | 87,34 % | 87,89 % | 90,78 % | 92,09 % |
| Pevná 256 | 86,76 % | 87,09 % | 90,65 % | 91,98 % |
| Obnova 256 | 86,76 % | 86,98 % | 90,47 % | 92,01 % |
| Obnova 384 | 87,74 % | 87,58 % | 90,67 % | 92,01 % |

Při 32 vzorech na číslici dosáhlo samotné hlasování nad pixely 90,00 %. Samotné hlasování v příznacích husté sítě dosáhlo 92,56 %. Dodatečná informace má hodnotu při změně zdroje, není výhradní výhodou ADN. Zkoušeli jsme tři semena. Malé rozdíly nelze chápat jako potvrzenou převahu.

**Doporučení.** Před dalším škálováním srovnat paměť vektorů, trvalou změnu vah a jejich kombinaci při postupném příchodu dat a při návratu staré úlohy. Měřit i zapomínání a rychlost při stejném rozpočtu. Na kompletní statické pětici zde chybí důvod platit režii obnovy.

## Reprodukce

Linux, Python 3.12. Použili jsme lokální CPU PyTorch 2.8.0, po jednom vlákně na proces. Data potřebují připojení k internetu. Trénování ani testy nepoužívají placená API. Z této složky v čistém prostředí spusť postupně následující příkazy. Skripty přepíšou odpovídající CSV a lokální modely. Časy a pořadí výsledků se liší podle stroje.

```bash
python -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements.txt
export MKL_NUM_THREADS=1 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
bash fetch.sh
python prepare.py
python check.py
python audit.py
python model.py 2000 6
python joint.py 3
python replay.py
python robust.py
python routing.py
python transfer.py
python report.py
```

[Kontrola na GitHubu](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52937533491) spouští malé testy obou verzí. Plné tréninky proběhly samostatně. Váhy a převzatá data jsou mimo repozitář. Pro přehrání čtyř modelů v samostatném balíčku se semenem 71 slouží [REPLAY.md](REPLAY.md).
