# ADN-R R12 | Jeden řadič pro více oblastí

[GitHub Actions – první série](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52959865285) · [200 kombinací](sweep.csv) · [průběžné řízení](update.csv) · [obory a intervaly](pairs.csv) · [generování](gen.csv) · [tlak na paměť](pressure.csv)

## Verdikt

Směs více oblastí zlepšuje lokální předpověď při správném vážení. Samotné tematické rozdělení zdvojuje část znalostí a šetří paměť procesu až při postupném načítání. Generování se zpomalilo. Za průlom v ceně provozu výsledek nepovažujeme.

Stejných 110 000 oken AG News jako [R11](../r11/README.md), 7 000 hlavních a 590 doplňkových oken. R12 poskytne 32 bajtů a skóruje dalších 65 (455 000 hlavních cílů). V R11 se hodnotilo všech 96 předpovědí. Kontrola Micro 4 byla proto přeměřena. Výchozí soubor se shoduje po bajtech. Nižší BPB je lepší. Nejde o hodnocení konverzace nebo vědeckého úsudku.

## Kvalita a aktivní velikost

Čtyři samostatné rastry podle trénovacího štítku zprávy (svět, sport, obchod, věda a technika). Řadič používá četnosti trojic až pětic bajtů po převodu na malá písmena ve 32 768 přihrádkách a vyhlazené součty logaritmů pravděpodobností. Váhy jsou softmax se zvolenou teplotou 9. Adaptivní výběr vezme nejmenší počet oblastí s alespoň 85 % součtu vah a přenormalizuje je. Váhy nejsou kalibrovaná pravděpodobnost. Jedna výpočetní větev obsluhuje oblasti postupně.

| Varianta s limitem 4 | BPB | Doplňková BPB | Průměr aktivních dat MB |
|---|---:|---:|---:|
| Společná Micro 4 |1,75271|1,72150|10,37|
| Jeden odhad |1,88537|1,86301|4,76|
| Předaný správný štítek, pouze diagnostika |1,73753|1,70661|4,22|
| Dva odhady |1,76532|1,72517|8,97|
| Tři odhady |1,74112|1,70757|13,18|
| Čtyři s vahami |1,73350|1,70129|17,41|
| Čtyři rovnoměrně |1,84531|1,81308|16,88|
| Adaptivně jednou |1,75155|1,71990|9,84|
| Adaptivně každých 8 bajtů |1,73264|1,69589|7,58|
| Dvě oblasti každých 8 bajtů |1,73205|1,69537|8,97|

U průběžného výběru řadič vždy vidí jen dostupnou minulost. Při skórování přibývají skutečné předchozí bajty a při generování vlastní výstup. Přehodnocení každých osm bajtů snížilo průměr z 2,21 na 1,67 oblastí. Vedoucí oblast se změnila v 7,27 % aktualizací. Porovnání s Micro je ovlivněno i delší historií řadiče. Randomizovaná kontrola dělí promíchaný trénink po čtyřech bez témat. Rovnoměrná směs náhodných částí dosáhla 1,76821 BPB a překonala rovnoměrnou tematickou směs. Přínos není automatický.

Nejnižší BPB z první série měla směs 50 % Micro 4 a 50 % adaptivních specialistů s limitem 1. Dosáhla 1,69265 BPB při 28,29 MB aktivních a 42,39 MB na disku. Je to výběr po porovnání mnoha konfigurací. Doplňkových 590 oken již bylo použito v R11 a zobrazovalo se i během průzkumu. Párový bootstrap používá 2 000 výběrů článků s vracením. Intervaly nepostihují výběr konfigurací ani rozptyl mezi tréninky. U průběžného výběru je pokles BPB 1,15 % (95% interval 0,83 až 1,41 %), u samotné techniky interval obsahuje nulu.

## Kolik RAM skutečně potřebujeme

Celá sada čtyř oborů s řadičem zabírá 17,41 MB při limitu 4. Aktivní MB jsou součet velikostí právě vybraných tabulek. Při normálním načtení zůstávají všechny v RAM. Druhá strategie vyhradí jen místo na největšího specialistu a postupně do něj čte potřebná data. Pro každou pozici se požadavky seskupí podle oblasti. Losování z vážené směsi nejdřív zvolí obor a následně bajt z dané distribuce. Shoda výstupů mezi režimy načítání ověřena kontrolními součty. CPU, 7 000 výzev najednou, 64 generovaných bajtů na výzvu, medián tří měření bez inicializace.

| Model | Tabulky v procesu MB | Peak RSS MiB | Čas s |
|---|---:|---:|---:|
| Micro 4 |10,37|13,77|0,096|
| Průběžný 4, vše načteno |17,41|20,55|0,199|
| Průběžný 4, jeden prostor |4,94|8,66|0,271|
| Průběžný 8, jeden prostor |3,96|7,64|0,266|

Limit 8 zhoršil BPB proti Micro 4 o 0,55 %. Paměť procesu vynechává systémovou souborovou cache. Při zahřátí čte aplikace z cache, při vynuceném zahazování stránek po každém čtení přenesl limit 4 na virtuálním disku 1,064 GB za test a generoval za 0,766 s. Jednorázová zátěžová simulace. Samotné skórování s jedním prostorem a aktualizací po 8 bajtech při dávce 256 kopírovalo 4,56 GB, při dávce 32 již 36,17 GB. U jednotlivých interaktivních dotazů nelze čekat výhodu velké dávky. Energie, GPU a účtovaná cena neměřeny.

## Reprodukce

První série proběhla lokálně i na GitHubu, navazující testy lokálně. Linux, g++, Python a pro bootstrap NumPy. Stejná CSV jako R11, kontrolní součty ověřuje příprava. V adresáři r12 se skripty spouštějí v tomto pořadí.

```bash
bash run.sh ../r04/data
bash update.sh
bash gen.sh
bash pressure.sh
python pairs.py
python audit.py
```

V sweep.csv je t téma, r náhodná skupina. Kód k=-1 předává pravý štítek, 0 znamená adaptivní výběr, 1–4 pevný počet s vahami, 5 rovnoměrnou směs. Base je práh vyřazování společného rastru, base_weight jeho podíl. V update.csv k=-2 značí společný model, step 65 ponechá původní rozhodnutí. Kód slot 1 označuje opakované čtení do jediného vyhrazeného prostoru. Při vyhodnocení kombinací se předpočítávají pravděpodobnosti jednotlivých cílů bez použití budoucího textu pro rozhodování. Čas a RAM se měří zvlášť v provozních testech.
