# Díl, dokumenty, data a nastavení · 4. prosince 2026

Samostatná karta MN CAD. Použitý soubor je kopie vestavěné Příruby DN50 s objemem 406,6 cm³. Živý přehled přinesl 19 ovladačů na pásu Zobrazení; každý lze přiřadit ZO-001 až ZO-019. Seznam souborových a datových cest mj. zahrnuje osm exportů, tři akce pro sestavy a šest ukázkových dokumentů. Přesměrování z nabídky Soubor k výrobnímu výkresu a normáliím už zastupují VY-001 a TV-040. Průchod sedmi panely Nastavení je v surových výpisech. V OVLADACE.csv je kontrola vnějších ovladačů a vztah ke staršímu registru. Naměřená změna výchozího stylu po přepnutí z pásu potvrzuje, že tyto dvě cesty pracují se společnou volbou.

**Pět samostatných ovladačů má nový funkční důkaz a žádný přesně nazvaný řádek v původních 772.** Podrobnosti jsou v NOVE_TESTY.csv. Tři akce na záložkách již měly textový scénář pod dvěma řádky textové nápovědy (2 a 148). Přiblížit a Oddálit jsou opačné příkazy 3D náhledu. Při počítání rodin nástrojů tvoří oba zoomy jednu rodinu. Na skutečný celkový počet všech kontextových akcí aplikace nelze z této větve usuzovat.

Doplňující zjištění pro stávající PART-UI-002: označení „1.4301 nerez“ se uložilo do nativního projektu, ale automatické rozpoznání zůstalo na obyčejné oceli 7,85 g/cm³ a hmotnosti 3,192 kg. CAD zobrazil varování. Po zadání samotného „nerez“ se skutečně přepnula třída na 7,95 g/cm³ a hmotnost na 3,233 kg. Tato vstupní varianta doplňuje známý příkaz pro určení materiálu a nepřidává nový příkaz.

Čísla pixelů pro zoom jsou spočítána jako počet pixelů s rozdílem přes 30 alespoň v jednom kanálu RGB ve výřezu modelu. Kontrola opačným krokem odděluje účinek příkazu od drobných změn v obraze.
