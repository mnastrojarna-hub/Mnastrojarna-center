# R09 | Jak měříme jazykový model

[Pravidla zapsaná před hlavní sérií](PLAN.md) · [Kód](lm.py) · [GitHub Actions](../../../.github/workflows/adn-r09.yml)

## Jednotka měření

Vstup je okno 97 bajtů UTF-8 z titulku a obsahu jedné anglické zprávy AG News oddělených mezerou. Identifikátor tématu se zahodí. Na každé z 96 pozic predikujeme následující bajt pouze z předchozího kontextu. Kontrola příčinnosti změnou druhé poloviny okna proběhne před každým tréninkem. Testujeme průměrnou zápornou logaritmickou pravděpodobnost správného bajtu se základem 2. Nižší BPB je lepší. Rovnoměrný odhad dává 8 BPB. Nejde o přesnost klasifikace, slovní perplexitu ani o test odpovídání na instrukce.

## Data

Zdroj [AG News CSV](https://github.com/mhjabreel/CharCnn_Keras/tree/master/data/ag_news_csv). Kód kontroluje oba soubory dle SHA-256. Pevné promíchání a výběr jednoho náhodného okna z článku, seed 9001. Prvních 256 tréninkových článků po promíchání slouží pro validaci, indexy 512 až 9999 tvoří zásobník tréninkových oken. Test oddělený zdrojem, odstraněna přesná shoda celých zpráv s tréninkem, prvních 512 ze zamíchaného nezávislého testovacího souboru po filtrování. Kontroluje se také unikátnost všech vybraných oken. Podobné nebo převzaté věty napříč články mohou zůstat. AG News jsme dříve používali ke klasifikaci. Síť v tomto experimentu startuje pokaždé z náhodných vah.

Pro každý seed 901–903 je vybráno bez opakování 2 048 tréninkových oken. Každý model při stejném semeni dostane stejná okna ve stejném pořadí. 256 kroků × 8 oken × 96 pozic = 196 608 tréninkových cílů. Validace má 24 576 pozic, test 49 152. Hodnotíme poslední váhy bez vybírání nejlepší iterace. Testovací okna jsou společná všem semenům. Tři tréninky poskytují pouze omezený obraz variability.

## Architektury a rozpočet

Všechny modely jsou kauzální dekodéry se šířkou 256, osmi hlavami pozornosti širokými 32, pre-LayerNorm, reziduálními spoji, FFN 256 → 1 024 → 256 s GELU a naučenými pozicemi. Embedding a výstupní matice sdílejí váhy. Malý Transformer má šest bloků, velký třináct. ADN přidává v šesti blocích lokální směrový adaptér z R06 s 16 směry, výběrem dvou na pozici a 32 sdílenými složkami. Varianta loop aplikuje celou šestici podruhé se stejnými váhami. Při shodném semeni má ADN shodné počáteční společné váhy s malým Transformerem. Testujeme tuto konkrétní směrovou architekturu, bez strukturálních změn masek během učení.

AdamW s betami 0,9 a 0,95, weight decay 0,01, počáteční náběh na 20 kroků a kosinový pokles ze základního lr 0,001, limit normy gradientu 1. Stejné hyperparametry neznamenají vlastní optimum každé velikosti. Čas tréninku zahrnuje aktualizace modelu, nezahrnuje přípravu dat, validaci ani odvození paměti. Latence je medián 30 dopředných průchodů jedním celým oknem délky 96 po pěti zahřívacích průchodech. Bez KV cache, vzorkování dalšího bajtu a bez externí paměti. Měříme čas na stejném stroji, nikoli energii, peníze ani FLOPs. Srovnáváme stejný počet tokenů. Hlubší modely spotřebují více výpočtů.

## Příspěvek paměti

Z prvních 512 skutečně trénovaných oken vybereme po čtyřech pozicích, celkem 2 048 klíčů. Klíčem je normalizovaný poslední skrytý stav, hodnotou správný následující bajt. Testovací štítky slouží jen ke skórování. Knn míchá 75 % výstupních pravděpodobností sítě s 25 % hlasování osmi nejbližších klíčů podle kosinové podobnosti se softmaxem se škálou 20. Fast přičítá polovinu lineární korekce predikčních reziduí naučené hřebenovou regresí s regularizací 0,3. Both kombinuje oba postupy z R08. Pravděpodobnosti se zdola omezí na 10⁻⁸ a znovu normalizují. To může tvrdě trestat záporné korigované skóre. Jde o pevně danou implementaci, její neúspěch nevylučuje lepší kalibraci.

Klíče vyžadují navíc 2 MiB v FP32, tabulka hodnot v používaném one-hot FP32 další 2 MiB. Rychlá matice má 256 × 256 hodnot (0,25 MiB). Jde o pomocné stavy mimo počet parametrů jádra. Žádné tvrzení o ceně paměťové varianty z času samotné sítě.

## Reprodukce

Na Linuxu s Pythonem 3.12 a CPU verzí torch 2.8.0 stáhnout train.csv a test.csv dle workflow. Ze složky r09 spouštět postupně. Report bez přepínačů používá přiložené výsledky.

~~~bash
python lm.py . 256 6 256 3 small > small.log
python lm.py . 256 6 256 3 adn > adn.log
python lm.py . 256 6 256 3 big > big.log
python lm.py . 256 6 256 3 loop > loop.log
python report.py small.log adn.log big.log loop.log
~~~

Summary obsahuje průměry, pairs relativní rozdíly (model / reference − 1) v procentech po semenech a orientační párový 95% t-interval se dvěma stupni volnosti. Záporná změna BPB nebo času je lepší. Primární kritéria z plánu používají poměry průměrů a kontrolu jednotlivých semen.

## Doplňková kontrola po hlavním běhu

Skript ngram.py používá stejné články, stejná tréninková okna a stejných 196 608 cílů pro každé semeno. Predikuje bajt podle předchozích až pěti bajtů v jednom okně, bez přesahu. Začíná rovnoměrnou pravděpodobností 1/256 a od nejkratšího po nejdelší kontext interpoluje pomocí (počet výskytů cíle + D × kratší odhad) / (počet výskytů kontextu + D), kde D je počet různých následujících bajtů v tréninku. Neviděné kontexty přeskakuje. Kontrola nemá naladěné parametry na testu. Vznikla až po spuštění hlavního experimentu, nevstupuje do jeho kritérií. Výsledek vypovídá o krátkých textových vzorcích při malém rozpočtu. Uložení tabulky má vlastní náklady. Spuštění z adresáře s train.csv a test.csv příkazem python ngram.py .
