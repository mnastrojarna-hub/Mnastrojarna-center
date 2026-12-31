# ADN R05 – co si síť udrží po změně pravidel?

**Vývojový směr** Pro další testy ponechat jednu architekturu. Použít variantu fixed-256-16 s pevnou maskou, vyváženým opakováním a oddělenými výstupy pro známé verze konfliktního pravidla. Volba 16 směrů má přímé ověření obou zásahů. Nepovažujeme ji za optimální počet směrů.

[Všech 44 variant a síla důkazů](BRANCHES.md) · [Metoda a limity](METHODS.md) · [Plán výběru](PLAN.md) · [Přehled 40 konfigurací](shortlist.csv) · [Srovnání 27 variant](fixed_comparison.csv) · [Úlohy odděleně](tasks.csv)

## Co bylo otestováno

Po pěti úlohách z veřejných dat přišlo sčítání, geometrie, porovnání součinů a dvě verze stejné kombinované úlohy. Model se učil postupně. Celkem 282 tréninků včetně kontrol. Počáteční výběr 40 konfigurací využíval tři semena. V následné sérii bylo 27 konfigurací na šesti nových semenech, z toho pět v plánované části a ostatní jako doplňující kontroly. Některé kontroly vznikly až během výzkumu. Verze úlohy je zadána a pět generovaných výpočtů má stejnou váhu jako pět reálných úloh.

## Nejsilnější výsledky

![Opakování starších úloh a oddělení výstupů](replay.svg)

### Co způsobilo zlepšení

U pevné masky s 16 směry původní přesnost 76,08 % vzrostla při pokračování na poslední úloze na 76,78 %. Stejných 80 kroků nad 32 příklady z každé dovednosti vedlo k 82,33 % a nad 256 příklady k 85,29 %. Proti opakování poslední úlohy činí rozdíl +8,51 bodu s párovým 95% intervalem od +6,24 do +10,77. U všech pěti hlavních konfigurací vyšel přínos vyváženého opakování kladně. Každý model potřeboval zpětnou vazbu v podobě uložených odpovědí. [Výsledky všech tří větví](sleep.csv)

### Kde se modelu pletou pravidla

Pevný model se 16 směry po konsolidaci řešil původní kombinované pravidlo na 65,89 % a novou verzi na 92,15 %. V samostatném dodatečném testu jsme nechali jádro beze změny a oddělili výstupy pro dvě známé verze. Následující tabulka je už z nových 8 192 příkladů pro každou verzi.

| Postup | Původní verze | Nová verze |
|---|---:|---:|
| Stav po konsolidaci | 67,11 % | 91,75 % |
| Dalších 80 kroků se společným výstupem | 84,66 % | 88,96 % |
| Stejných 80 kroků se dvěma výstupy | **89,18 %** | **92,70 %** |

Rozdělení přidá 514 parametrů. Proti stejnému tréninku se společným výstupem je rozdíl +4,52 bodu pro starou verzi a +3,74 pro novou. Párové 95% intervaly jsou +3,02 až +6,02 a +0,58 až +6,90 bodu. Při záměně verzí je přesnost jen asi 55 %. Při použití na skutečném problému musíme vědět, kterou verzi zvolit. [Původní test](conflict.csv) · [Nové příklady](fresh.csv)

Na původním desetiúlohovém testu je [výsledný průměr](repaired.csv) u této sítě **87,70 %** s oddělenými hlavami, 86,79 % po stejném počtu dodatečných kroků na jedné hlavě a 85,29 % bez těchto kroků. Prvních osm úloh se nemění, protože úprava nemění jejich hlavy ani sdílené vrstvy. Průměr zahrnuje dodatečný zásah a nelze ho přímo řadit do tabulky modelů bez dodatečných kroků.

## Porovnání větví

Na šesti nových semenech jsme znovu změřili všech 17 variant, které byly na validaci do jednoho procentního bodu od nejlepší. S dalšími kontrolami to dává 27 konfigurací. Vůči fixed-256-16 je 5 variant přesvědčivě horších o více než bod, 10 se celým intervalem vešlo do pásma ±1 bod a u 11 zůstává nejistota. Zbývajících 17 z celkových 44 konfigurací má pouze úvodní měření.

Pět ztrát přes bod tvoří dva kompaktní modely, sdílený úzký blok bez routeru, obměna podle četnosti kladného přínosu s poměrem 30 % a hustá síť šířky 256 bez routeru. U této konkrétní zkoušky je odkládáme. Obměna podle velikosti přínosu s 30 % dosáhla 84,66 %, s 10 % pak 84,94 %. Pořadí neurčuje obecné optimum. R02 počítala poměr dočasných vazeb jinak.

Jako následující test ponechat známé a skryté verze úlohy proti sobě. Hodnotit i cenu chyby při volbě výstupu. Další zvyšování šířky má smysl až po překonání této překážky.

![Párové intervaly proti síti fixed 256 16](comparison.svg)

- **Ponechat pevné jádro.** V plánované části dosáhla fixed-256-16 přesnosti 85,29 %. Hustá reference bez routeru měla 82,62 %. Rozdíl +2,66 bodu má interval +1,38 až +3,95. Při shodných směrech vedlo průběžné přepojování k 84,91 %, rozdíl proti pevné masce je uvnitř pásma ±1 bod. Upevňování těchto spojů nebylo nutné pro srovnatelnou přesnost.
- **Nezvětšovat síť automaticky.** Pevná šířka 384 se 16 směry dosáhla 85,55 %, avšak vyžaduje 3 276 592 uložených parametrů místo 1 966 512. Rozdíl vůči šířce 256 byl +0,26 bodu, interval −0,40 až +0,93. Před konsolidací si vedla hůře o šest bodů. Varianta 256 s osmi směry dosáhla 85,36 %. U 256 bez routeru vyšlo 84,73 %, interval rozdílu proti 16 směrům překračuje praktickou mez. Samostatný přínos routeru zůstává otevřený.
- **Odložit silnou kompresi pro univerzální použití.** Compact se směrováním má 186 648 parametrů, tedy asi 10,5× méně než fixed-256-16. U pěti početních úloh dosáhl 90,21 % proti 90,06 %, u pěti veřejných úloh 71,10 % proti 80,51 %. Největší ztráta byla u zpráv. Měnil se také slovník, šířka a sdílení. Dopad nelze přiřadit pouze počtu parametrů.
- **Nevyřazovat hypotézu podle samotného pořadí.** Obnova spojů, pilotní výběr skupin a některé úzké modely nemají pro tento rozpočet přesvědčivou výhodu. Některé intervaly jsou dost široké na to, aby skutečné pořadí zůstalo otevřené. Podrobný stav každé varianty obsahuje [přehled větví](BRANCHES.md).

Intervaly jsou přes semena a dvě pořadí při pevných datech. Pásmo ±1 bod bylo zvoleno jako praktická hranice. Nejde o důkaz obecné rovnocennosti ani o současné intervaly pro všechna porovnání. [Proti husté síti](reference.csv) · [Proti nejvýše umístěné konfiguraci z úvodní validace](challengers.csv)

## Co ukázala oddělená RAM

Pro pevný model se 16 směry vedlo přímé přimíchání hlasů 256 uložených příkladů na úlohu po konsolidaci k 85,79 % oproti 85,29 % bez přimíchání. Na rukopisu USPS dosáhl model bez doplňkových příkladů 70,76 %. S 32 příklady na číslici a kombinací klasifikátoru a hlasování ve vektorové paměti dosáhl 85,06 %. Hlasování pouze nad původními pixely dosáhlo 89,14 %. Zlepšení tedy není výlučnou vlastností ADN. [Paměť nad původními úlohami](memory.csv) · [Přenos na USPS](usps.csv)

## Jak experiment zopakovat

Linux, Python 3.12 a PyTorch 2.8 pro CPU. Po naklonování větve spusťte z této složky v čistém prostředí následující příkazy. Přepíší lokální CSV a modely. Data veřejných sad se stahují pouze při přípravě.

```bash
python -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements.txt
(cd ../r04 && bash fetch.sh && python prepare.py)
bash run.sh 4
```

[Automatická kontrola na GitHubu](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52941414041) ověřila základní funkce na malých datech, včetně oddělení testovacích štítků a kopie stavu před konsolidací. Plné běhy byly na CPU samostatně. Uložené stavy a převzatá data jsou mimo repozitář. [Návod pro archiv vah](REPLAY.md)
