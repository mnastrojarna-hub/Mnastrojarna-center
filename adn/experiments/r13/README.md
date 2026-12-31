# ADN-R R13 | Společný rastr, lokální opravy a široká pyramida

[Ověření na GitHubu](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52961611775) · [90 variant](sweep.csv) · [20 kombinací šířky](wide.csv) · [párové srovnání](pairs.csv) · [opakované měření provozu](repeat.csv)

## Závěr

Největší přínos má uložení společného základu jednou s malými opravami podle oboru a stylu a s kopírováním z nedávné historie. Širší pyramida zlepšuje kvalitu jen mírně. Čas na generování vzrostl. Úspora nákladů na obecný jazykový model prokázána nebyla.

| Model na 9 948 dalších oknech | BPB ↓ | Přesnost první volby | Data v procesu (MB) | 448 000 generovaných bajtů (s) |
|---|---:|---:|---:|---:|
| Micro 8 |1,77383|63,48 %|8,41|0,070|
| Micro 8 + opravy a paměť |1,73255|64,74 %|9,44|0,264|
| Totéž + pyramida 2×2 |1,72649|64,92 %|10,56|0,487|

Čas je průměr dvou mediánů po třech opakováních v opačném pořadí na jednom CPU. Měří se samostatně na 7 000 výzvách z R12, 32 vstupních a 64 losovaných bajtů, bez načítání modelu. Rychlá implementace balí opravy při startu do 4 B s indexem skupin klíčů a před hledáním ve stromě testuje existenci stavu. Kontrola hashů ověřila shodu generovaných posloupností s nezrychlenou verzí. [Původní čas](speed.csv) · [rychlá verze](fast.csv). Data v procesu zahrnují tabulky, index oprav, řadič a případný strom s pomocnou maskou, bez režie alokátoru. Skutečné peak RSS včetně programu bylo 10,39 / 11,39 / 12,27 MiB. R12 se všemi čtyřmi samostatnými experty limitu 8 měl 13,73 MB tabulek. R13 tedy šetří 31 % bez stromu a 23 % se stromem proti této variantě. V R12 se měřila také menší varianta načítaná po částech. Na disku se v R13 stále ukládají rozbalené opravy.

## Jak byl test postaven

AG News. Stejných 110 000 trénovacích oken jako R12. Z 119 948 unikátních trénovacích oken bylo 9 948 odděleno před učením. Každé má 32 bajtů vstupu a 65 hodnocených cílů. První průzkum 90 variant proběhl na starších 7 000 + 590 testovacích oknech. Pyramida používá Micro 8 a práh z=0. Její srovnání šířek na dalších 9 948 oknech je průzkumné. Párový bootstrap má 2 000 výběrů oken, nezohledňuje výběr variant ani jiný trénink. Modely hodnotí předpověď textu s krátkou historií. Výsledky nelze přepočítat na parametry LLM, cenu GPU nebo inteligenci.

Společné přechody a rozdělení se ukládají jednou. Odchylka ukládá jen preferovaný bajt a váhu u stavu s dostatkem pozorování. Práh je heuristický. Obor vybírá řadič R12 každých osm bajtů. Styl rozlišuje číselný text, četná velká písmena, interpunkci a ostatní. Kopírování hledá dřívější pokračování nejdelší shody posledních 3–16 bajtů. Každá oprava přimíchává bodovou pravděpodobnost. Nejde o bezeztrátové odstranění shodných vah. Princip mění přímo odhad pravděpodobností.

Ve sweep.csv jsou režimy 0–6 bitové kombinace oboru (1), stylu (2) a kopie (4). Režimy 7/8/9 vyberou maximálně jednu, dvě, tři nejsilnější skupiny těchto oprav. [Dílčí dovednosti](skills.csv) mají režimy 0–5 stejné, 6 kombinuje vše bez pyramidy a 7 přidává 2×2. Úlohy 0–2 vybírají mezi velkým a malým písmenem při znalosti písmene, mezi číslicemi a mezi interpunkčními znaky při známé třídě. Úloha 3 je neomezená první volba. Jsou to řezy textovou predikcí, bez obrázků nebo výpočtů matematiky.

## Pyramida a šířka

Každý ze čtyř trénovacích oborů se rozdělí do 16 skupin pomocí k-means nad dvaceti příznaky. Pod každou ze 64 skupin vzniká 16 lokálních skupin. Při učení známe téma, při testování jej odhaduje řadič. Na obou úrovních se vybírají nejbližší středy a váhy podle vzdálenosti. Šířka 0 volí podle rozestupů 1, 2 nebo 4. Druhá úroveň −1 vypíná spodní dodatečné opravy. 2×2 aktivuje dvě horní a čtyři spodní oblasti. Průměrný rozdíl proti 1×1 činí 0,13 % BPB. Rozdíl 4×4 proti 2×2 je v mezích šumu. Přínos samotných spodních oblastí při 2×2 byl 0,051 %, na 3 901 oknech pomohly a na 5 839 uškodily. Zbytek je shoda. Větší jednotlivé zisky převážily častější drobné ztráty.

[Uzly](nodes.csv) · [využití](usage.csv). Spodní úroveň má 25 630 dodatečných pravidel. Z 1 024 oblastí jich 24 nezískalo žádné a 295 mělo pod deset. U adaptivní šířky zasáhlo 994 oblastí, u 819 byl izolovaný součet přínosů kladný. Není to test individuální statistické významnosti.

## Kontext a růst

[Kontext](context.csv). Hodnotíme stejné poslední 32 bajty v úsecích po osmi. Na začátku každého úseku je dostupných 8, 16, 32 nebo 64 bajtů, kratší vstup do 32bajtového popisu se zleva doplňuje mezerami. Oborový řadič používá celý dostupný prefix. Proti horní vrstvě samotné mění spodní úroveň BPB o +0,027 %, +0,022 %, −0,060 % a −0,064 %. Přechod z 32 na 64 tedy zatím nepřinesl výrazně větší příspěvek spodních oblastí.

[Růst](growth.csv) a [redukce](prune.csv). Z prvních 500, 2 000 či 5 000 dalších oken přibyly za provozu zapamatované nejčastější výstupy, vždy po získání správného pokračování. Úroveň 0 sdílí vše, 1 ukládá podle vedoucí horní skupiny, 2 podle vedoucí spodní skupiny. Počet nových pravidel se řídí opakováním a limitem rozpočtu. Roste paměť uzlů, počet uzlů zůstává stejný. Test je na posledních 4 948 oknech bez dalšího učení. Nejlepší z 27 nastavení dosáhlo pouze 0,0017 % zlepšení. Při 5 000 oknech a 4 096 nových pravidlech utrpěla sdílená paměť zhoršení 0,51 %. Redukce vybírá spodní oblasti podle počtu shod (0) nebo přínosu na prvních 5 000 oknech (1). Ponechání 256 podle přínosu by snížilo samotné spodní záznamy z 205 040 na 75 776 B při zhoršení celku o 0,024 %. Jde o simulaci maskou, nikoliv naměřené snížení RSS.

## Reprodukce

Z adresáře r13, Linux, g++, Python a NumPy, data dle [workflow](../../../.github/workflows/adn-r13.yml). Čistý adresář bez starých binárních souborů. GitHub provedl první příkaz, další měření proběhla lokálně. Pro jiné CPU upravit afinitu v repeat.sh.

```bash
bash run.sh ../r04/data
bash local.sh
```

Další směr výzkumu je podmíněná aktivace jen tam, kde překoná společný základ, dále zmenšení a zrychlení společných oprav a ověření lokálního učení na opakovaném provozu s nezávislou kontrolou.
