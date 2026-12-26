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
| Nárys, půdorys, bokorysy, zespodu, zezadu | P1 | S (zaškrtávátka) | VM27-02 | |
| Promítnutý pohled tažením z jiného | P1 | – | VM27-02 | |
| Pomocný pohled kolmo na šikmou plochu | P1 | S | VM27-02 | |
| Částečný pohled (výřez) | P1 | – | VM27-02 | |
| Přerušený pohled | P1 | S | VM27-02 | |
| Metoda promítání 1 / 3 | P1 | S | VM27-02 | |
| Posun jednoho pohledu tažením, se zarovnáním | P1 | – (jen celá skupina) | VM27-02 | |
| Skryté hrany, osy | P1 | S | VM27-09 | |
| ISO: výběr natočení | P1 | – | VM27-03 | |
| ISO: vlastní natočení podle 3D okna | P1 | – | VM27-03 | |
| ISO: otočení na listu, styl, vlastní měřítko | P1 | – (měřítko jen příkazem `náhled`) | VM27-03 | |

## Řez a detail (ISO 128-3, 128-50)

| Co se nastavuje | P | Před | Bod | Po vlně 27 |
|---|---|---|---|---|
| Celý a poloviční řez | P1 | S | VM27-04 | |
| Lomený, natočený, částečný řez | P1 | S | VM27-04 | |
| Směr šipek řezu lomenou čarou | P2 | S | VM27-04 | |
| Detail kruhem | P1 | V | VM27-04 | |
| Detail oknem | P1 | – | VM27-04 | |
| Vlastní měřítko detailu | P1 | S (jen řada) | VM27-04 | |
| Kóta v řezu a v detailu, hodnota podle modelu | P1 | V | VM27-04 | |
| Písmena bez kolize, oprava po smazání a přesunu | P1 | V | VM27-04 | |

## Měřítko (ISO 5455)

| Co se nastavuje | P | Před | Bod | Po vlně 27 |
|---|---|---|---|---|
| Měřítko listu z řady a automatické | P1 | S | VM27-05 | |
| Vlastní měřítko listu | P1 | – v menu | VM27-05 | |
| Měřítko jednoho pohledu, napsané u pohledu | P1 | – | VM27-05 | |
| Měřítko v razítku | P1 | V | VM27-05 | |

## Kóty a tolerance (ISO 129-1, 286, 14405)

| Co se nastavuje | P | Před | Bod | Po vlně 27 |
|---|---|---|---|---|
| Souměrná ± | P1 | S (psaním) | VM27-06 | |
| Horní / dolní +/−, +/+, −/−, 0/− | P1 | S (znaménko psaním) | VM27-06 | |
| Kontrola horní > dolní | P1 | S (tiché prohození) | VM27-06 | |
| Uložení H7 / g6 s úchylkami | P1 | S | VM27-06 | |
| Mezní rozměry | P1 | S | VM27-06 | |
| Teoretický rozměr v rámečku | P1 | – | VM27-06 | |
| Pomocný rozměr v závorce | P1 | jen příkazem | VM27-06 | |
| Kontrolní rozměr | P2 | – | VM27-06 | |
| Počet desetinných míst | P1 | – | VM27-06 | |
| Předpona, přípona, text | P1 | S (přípona) | VM27-06 | |

## Značky (ISO 21920 / 1302, 1101, 5459, 2553, 13715)

| Co se nastavuje | P | Před | Bod | Po vlně 27 |
|---|---|---|---|---|
| Drsnost Ra / Rz na čáru | P1 | V (psaním do pole) | VM27-07 | |
| Bez úběru / s úběrem / libovolně | P1 | – (vždy s úběrem) | VM27-07 | |
| Směr stop, způsob výroby, dokola | P2 | – | VM27-07 | |
| Drsnost na kótu | P1 | jen příkazem | VM27-07 | |
| Souhrnná drsnost u razítka | P1 | V | VM27-07 | |
| Geometrická tolerance, 12 značek | P1 | V (seznam slov) | VM27-07 | |
| Tvar čáry, celkové házení | P1 | – | VM27-07 | |
| Ø, Ⓜ, Ⓛ a až tři základny | P1 | – | VM27-07 | |
| Základna | P1 | V | VM27-07 | |
| Svar ze 3D | P1 | V (sám) | VM27-07 | |
| Svar ručně na čáru | P1 | – (jen v modelu) | VM27-07 | |
| Stav hrany na jedné hraně | P1 | – (jen celý list) | VM27-07 | |
| Text s odkazem | P1 | V | VM27-07 | |

## Vazba na model a ovládání

| Co se nastavuje | P | Před | Bod | Po vlně 27 |
|---|---|---|---|---|
| Kóta / značka → místo ve 3D | P1 | – | VM27-08 | |
| Plocha ve 3D → její kóty | P1 | – | VM27-08 | |
| Oprava po změně modelu | P1 | V (Přepočítat) | VM27-08 | |
| Označení změněných kót | P1 | S (jen výpis) | VM27-08 | |
| Pás s velkými ikonami | P1 | – | VM27-09 | |
| Nastavení klikem na pohled / kótu / značku | P1 | – | VM27-09 | |
| Razítko, kusovník, revize, vydání (ISO 7200) | P1 | V / S | VM27-09 | |
