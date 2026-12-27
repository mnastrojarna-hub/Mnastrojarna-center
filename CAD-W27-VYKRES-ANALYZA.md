# Výkres z 3D modelu – co se nastavuje, co umíme a co chybí (VM27-01)

Zjištěno 26. 12. 2026 klikáním v sestaveném webu (hřídel, frézovaný držák, svařenec; PC 1500 × 950 a telefon 390 × 844)
a čtením příkazů `výkres …`. Porovnání s běžnou výbavou ZW3D, SolidWorks a Inventoru.

**Umíme:** V = vidět na první pohled, S = schované (dlouhý panel, jen psaním nebo jen příkazem), – = neumíme.

## Hlavní zjištění

1. Všechno je v jednom levém sloupci: **4 470–4 600 px na PC (okno 794 px, tedy skoro 6 obrazovek)**, na telefonu 5 055–5 252 px
   v okně 489 px (přes 10 obrazovek). Je v něm 59–82 tlačítek a 58–68 polí. Pohledy, řezy a měřítko nejsou bez posouvání vidět.
2. Klik na kótu, značku nebo pohled na listu neotevře žádné nastavení. Tolerance je jen v seznamu kót pod malým „Tol.“.
3. Znaménka odchylek se píšou; mínus na telefonní číselné klávesnici často není.
4. ISO pohled má jedno pevné natočení, bez stylu a bez vlastního měřítka v menu.
5. Měřítko má jen list. Nárys v 1:5 a bokorys v 1:2 na jednom listu nejde.
6. Drsnost, tolerance a základna nemají obrázkovou paletu; svar a stav hrany se na výkres ručně vložit nedají.

## Pohledy (ISO 128-3, metoda 1 / 3)

| Co se nastavuje | P | Před | Bod | Po vlně 27 |
|---|---|---|---|---|
| Nárys, půdorys, bokorysy, zespodu, zezadu | P1 | S (zaškrtávátka) | VM27-02 | V: Promítnout z pohledu, smazání v okně pohledu; seznam zůstal v panelu |
| Promítnutý pohled tažením z jiného | P1 | – | VM27-02 | V: Promítnout, 2 kliky (pohled, strana) |
| Pomocný pohled kolmo na šikmou plochu | P1 | S | VM27-02 | V: Pomocný pohled (hrana, umístění) |
| Částečný pohled (výřez) | P1 | – | VM27-02 | V: Výřez, zrušení v okně pohledu |
| Přerušený pohled | P1 | S | VM27-02 | V: Přerušení |
| Metoda promítání 1 / 3 | P1 | S | VM27-02 | S: panel, skupina List |
| Posun jednoho pohledu tažením, se zarovnáním | P1 | – (jen celá skupina) | VM27-02 | V: tažením i šipkami, promítnuté pohledy drží v řadě |
| Skryté hrany, osy | P1 | S | VM27-09 | ISO V (Vzhled); ostatní pohledy S: panel, pro celý list |
| ISO: výběr natočení | P1 | – | VM27-03 | V: dlaždice směru v okně ISO |
| ISO: vlastní natočení podle 3D okna | P1 | – | VM27-03 | V: Převzít natočení z 3D okna |
| ISO: otočení na listu, styl, vlastní měřítko | P1 | – (měřítko jen příkazem `náhled`) | VM27-03 | V: otočení po 90° i číslem, tři vzhledy, měřítko |

## Řez a detail (ISO 128-3, 128-50)

| Co se nastavuje | P | Před | Bod | Po vlně 27 |
|---|---|---|---|---|
| Celý a poloviční řez | P1 | S | VM27-04 | V: 1 klik |
| Lomený, natočený, částečný řez | P1 | S | VM27-04 | V: vlastní tlačítka, druh jde přepnout v okně řezu |
| Směr šipek řezu lomenou čarou | P2 | S | VM27-04 | V: Pohled z druhé strany v okně řezu |
| Detail kruhem | P1 | V | VM27-04 | V |
| Detail oknem | P1 | – | VM27-04 | V: Detail oknem, 2 kliky |
| Vlastní měřítko detailu | P1 | S (jen řada) | VM27-04 | V: řada i vlastní hodnota |
| Kóta v řezu a v detailu, hodnota podle modelu | P1 | V | VM27-04 | V |
| Písmena bez kolize, oprava po smazání a přesunu | P1 | V | VM27-04 | V: písmeno navíc uhne kótě i obrysu |

## Měřítko (ISO 5455)

| Co se nastavuje | P | Před | Bod | Po vlně 27 |
|---|---|---|---|---|
| Měřítko listu z řady a automatické | P1 | S | VM27-05 | V: v okně pohledu a v panelu |
| Vlastní měřítko listu | P1 | – v menu | VM27-05 | V: volba Vlastní… |
| Měřítko jednoho pohledu, napsané u pohledu | P1 | – | VM27-05 | V: okno pohledu, zapíše se u pohledu |
| Měřítko v razítku | P1 | V | VM27-05 | V |

## Kóty a tolerance (ISO 129-1, 286, 14405)

| Co se nastavuje | P | Před | Bod | Po vlně 27 |
|---|---|---|---|---|
| Souměrná ± | P1 | S (psaním) | VM27-06 | V: 2 kliky a číslo |
| Horní / dolní +/−, +/+, −/−, 0/− | P1 | S (znaménko psaním) | VM27-06 | V: pět tvarů obrázkem a přepínač znaménka u každé meze |
| Kontrola horní > dolní | P1 | S (tiché prohození) | VM27-06 | V: hlášení a tlačítko Prohodit meze |
| Uložení H7 / g6 s úchylkami | P1 | S | VM27-06 | V: nejčastější pole na klik, jiné psaním; úchylky vypsané |
| Mezní rozměry | P1 | S | VM27-06 | V |
| Teoretický rozměr v rámečku | P1 | – | VM27-06 | V |
| Pomocný rozměr v závorce | P1 | jen příkazem | VM27-06 | V |
| Kontrolní rozměr | P2 | – | VM27-06 | V |
| Počet desetinných míst | P1 | – | VM27-06 | V: 0 až 3 nebo podle hodnoty |
| Předpona, přípona, text | P1 | S (přípona) | VM27-06 | V |

## Značky (ISO 21920 / 1302, 1101, 5459, 2553, 13715)

| Co se nastavuje | P | Před | Bod | Po vlně 27 |
|---|---|---|---|---|
| Drsnost Ra / Rz na čáru | P1 | V (psaním do pole) | VM27-07 | V: řada hodnot na klik |
| Bez úběru / s úběrem / libovolně | P1 | – (vždy s úběrem) | VM27-07 | V: obrázky značek |
| Směr stop, způsob výroby, dokola | P2 | – | VM27-07 | V |
| Drsnost na kótu | P1 | jen příkazem | VM27-07 | V: klik na kótovací nebo odkazovou čáru |
| Souhrnná drsnost u razítka | P1 | V | VM27-07 | V |
| Geometrická tolerance, 12 značek | P1 | V (seznam slov) | VM27-07 | V: obrázky všech 14 značek |
| Tvar čáry, celkové házení | P1 | – | VM27-07 | V |
| Ø, Ⓜ, Ⓛ a až tři základny | P1 | – | VM27-07 | V |
| Základna | P1 | V | VM27-07 | V |
| Svar ze 3D | P1 | V (sám) | VM27-07 | V |
| Svar ručně na čáru | P1 | – (jen v modelu) | VM27-07 | V: 15 druhů obrázkem, rozměr, délka, úseky, metoda |
| Stav hrany na jedné hraně | P1 | – (jen celý list) | VM27-07 | V |
| Text s odkazem | P1 | V | VM27-07 | V |

## Vazba na model a ovládání

| Co se nastavuje | P | Před | Bod | Po vlně 27 |
|---|---|---|---|---|
| Kóta / značka → místo ve 3D | P1 | – | VM27-08 | V: Ukázat v modelu |
| Plocha ve 3D → její kóty | P1 | – | VM27-08 | V: hrana, plocha i krok historie → Ukázat na výkrese |
| Oprava po změně modelu | P1 | V (Přepočítat) | VM27-08 | V |
| Označení změněných kót | P1 | S (jen výpis) | VM27-08 | V: žlutý pruh „80 → 100“ a rámeček na listu, Vzít na vědomí |
| Pás s velkými ikonami | P1 | – | VM27-09 | V |
| Nastavení klikem na pohled / kótu / značku | P1 | – | VM27-09 | V |
| Razítko, kusovník, revize, vydání (ISO 7200) | P1 | V / S | VM27-09 | V / S beze změny |

## Tři výkresy celé klikáním

Po vlně 27 změřeno klikáním na sestaveném webu (PC 1500 × 950, telefon 390 × 844; na obou stejný počet). Do počtu jde každý klik
i jedno vyplněné číslo. **Sloupec „Před“ je spočítaný z tehdejšího rozložení panelu, ne naměřený**; posouvání dlouhého panelu
se nepočítá, i když bylo u většiny úkonů potřeba.

| Výkres | Úkon | Před | Po |
|---|---|---|---|
| Všechny | Nový výkres | 2 | 2 |
| Hřídel | Poloviční řez | 1 a posun panelu | 1 |
| Hřídel | Stínovaný ISO pohled | nešlo | 2 |
| Hřídel | Ø24 h6 | 2 a psaní | 3, bez psaní |
| Hřídel | Drsnost Ra 0,8 s úběrem | 3 a psaní | 4, bez psaní |
| Držák | Pomocný pohled na šikmou plochu | 3 a posun panelu | 3 |
| Držák | Detail oknem 1:1 | nešlo | 3 |
| Držák | 50 −0,05/−0,1 | 2 a psaní se znaménky | 3, bez psaní |
| Držák | Teoretický rozměr 40 | nešlo | 2 |
| Držák | Základna A | 3 | 3 |
| Držák | Poloha 0,1 | 5 | 4 |
| Svařenec | Koutový svar a5 | nešlo (jen v modelu) | 5 |
| Svařenec | Stav hrany | nešlo | 3 |
| Svařenec | ISO zleva | nešlo | 2 |
| Svařenec | Řez | 1 a posun panelu | 1 |

Celkem hřídel 12, držák 20, svařenec 13 kliků.

## Co zůstává

- Skryté hrany a osy se zapínají pro celý list, ne pro jeden pohled. Metoda promítání 1 / 3 je dál v panelu listu.
- Razítko, kusovník a revize mají dosavadní formuláře v panelu, jen je nad ním pás a okno vybraného prvku.
- Vložený pohled se staví na volné místo, ale ne podle obsahu: u řídkého listu může zůstat prázdná část.
- Písmeno základny a písmeno detailu se můžou shodovat (oboje začíná A); písmeno základny jde přepsat v jejím okně.

## Druhé kolo po prohlídce listů (27. 12. 2026)

- **Nic přes sebe.** Kontrola překryvů nově zná pohled × pohled, kótu × jiný pohled a značku × pohled, značku, text, kótu,
  tabulku i rám. Tatáž kontrola běží už při vložení: nový pohled, kóta a značka si najdou nejbližší volné místo. Po změně
  formátu, měřítka nebo sady pohledů se rozestaví znovu. Otevření starého listu ani změna modelu nic nepřesouvá.
- Co uživatel posune sám, zůstane. Když tím vznikne překryv, list to řekne a tlačítko **Uspořádat** (`výkres uspořádat`) ho odstraní.
- **Měřítko.** Nový výkres volí 1:1, dokud se díl vejde na A4 nebo A3, až pak menší měřítko. Hřídel 120 mm je tak na A4 v 1:1.
- **Pás výkresu** je tentýž pás karet jako u modelu a u 2D výkresu: ikony 48 px, vedlejší 32 px ve dvou řadách, skupiny, posun.
- Základna a šipka tolerance stojí na hraně v místě kliknutí, dřív se chytaly nejbližšího vrcholu nebo konce osy.
- Po změně formátu se celý list znovu vejde na obrazovku.
- Horní kóta sestavy stojí o 6 mm dál od rámu listu, je-li na výšku místo.

## Co ještě chybí proti běžným CAD (druhá analýza)

P1 = dílna to potřebuje často, P2 = občas, P3 = výjimečně.

| Co chybí | P | Jak to jde dnes |
|---|---|---|
| Skryté a tečné hrany zvlášť pro každý pohled | – | **HOTOVO 27. 12.:** okno pohledu, `výkres pohled přední skryté ano tečné tence`, `výkres pohled vše …` |
| Osy zvlášť pro každý pohled | P2 | jen pro celý list |
| Nový výkres okótuje úhel a polohu šikmé plochy | – | **HOTOVO 27. 12.:** hned při založení, smazaná kóta se nevrací |
| Vynesený a sklopený průřez (ISO 128-3) | – | **HOTOVO 27. 12.:** dva kliky přes díl, `výkres řez vynesený|sklopený přední x 50` |
| Styl kót a písma podniku uložený jako šablona | – | **HOTOVO 27. 12.:** okno Vzhled kót, `výkres styl kót …`, výchozí pro nové listy, soubor |
| Kóta délky oblouku a lomená kóta velkého poloměru | – | **HOTOVO 27. 12.:** tlačítko Délka oblouku, dlaždice Zalomený v okně kóty; `výkres kóta oblouk …`, `výkres kóta poloměr zalomený …` |
| Rozložená sestava jako pohled na listu | – | **HOTOVO 27. 12.:** tlačítko Rozložený pohled, `výkres pohled iso rozložit 100 osa auto`; díly se odsunou po ose, čerchované osy, pozice u dílů |
| Složený rámeček geometrické tolerance (víc řad) | – | **HOTOVO 27. 12.:** okno tolerance, Přidat řádek; v příkazu řádky oddělené `/` |
| Revizní obláček kolem změny | – | **HOTOVO 27. 12.:** dva kliky, písmeno poslední revize samo; `výkres obláček …` |
| Úhel a rozteč šraf po řezech ručně | – | **HOTOVO 27. 12.:** okno řezu, `výkres pohled řez šrafy úhel 30 rozteč 4,5`, zpět „Podle listu“ |
| Hromadné zarovnání vybraných kót do řady | – | **HOTOVO 27. 12.:** vybrat oknem, V jedné řadě / Řady nad sebou s roztečí; `výkres kóty zarovnat …`, `výkres kóty rozestoupit … po 7` |
| Značky pájených a lepených spojů | – | **HOTOVO 27. 12.:** okno svaru, Pájený plošný / šikmý, metoda a pájka; `výkres značka svar pájený metoda 912 pájka "Ag 156" …` |
