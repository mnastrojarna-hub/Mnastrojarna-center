# Vlna 26 – stopa KLIK (klikací cesty na PC a telefonu)

Větev `claude/w26-klik`. Zkoušky: `website/e2e/*.e2e.cjs`, seznam pro GitHub `website/e2e/ci-seznam.txt` (řádek smí nést volbu `PROM=hodnota`).

## 1. AU26-13 – klikací cesty se zkouškou skutečným klikáním (PC 1440×900, telefon 390×844)

| Cesta v menu | Zkouška | Ověřuje |
| --- | --- | --- |
| Skica: kreslení, úpravy, vazby, kóty, čísla, vysunutí, DXF | `cad-w26-klik-skica` | souřadnice prvků, vazby, objem |
| Plochy (23 příkazů) | `cad-w26-klik-dily` (`pc-plochy`, `tel-plochy`) | stav stromu bez ✗/⚠, objem po zesílení |
| Plech (15 příkazů, Rozvinout, DXF, SVG) | `cad-w26-klik-dily` (`plech`) | strom, objem, soubor |
| Svařence (11 příkazů, Kusovník řezů) | `cad-w26-klik-dily` (`svarence`) | strom, objem, délky |
| Soubor › Export STL, 3MF, OBJ, GLB, WRL | `cad-w26-klik-vystup` (`export`) | objem a rozměry přečtené ze souboru nezávisle |
| Výkres › Nový výkres › Vydat list | `cad-w26-klik-vystup` (`vydani`) | revize A → pruh po změně modelu → B → zrušení |
| Pohyb: motor, výpočet, časová osa, CSV | `cad-w26-klik-vystup` (`pohyb`) | kroky a soubor CSV |

Opraveno v aplikaci:

- Volná plocha viděná z rubu nebyla vidět a klik ji minul (3D okno, softwarový náhled, výběr oknem, sestava, porovnání). Nese `MeshData.open` a kreslí se z obou stran; uzavřená tělesa beze změny. Testy `src/cad/w26klik/open-face.test.ts`, `src/cad/ext/surface.test.ts`.
- Telefon: formulář zakrýval model, takže nešla klepnout plocha ani hrana. Tlačítko „Klepat v modelu“ v hlavičce formuláře ho sbalí na proužek s počtem vybraných a tlačítkem „Zpět do formuláře“.
- Telefon: lišta kláves pro vzorec zakrývala OK; Enter teď pole potvrdí a lišta zmizí.
- Telefon, skica: lišta s čísly a dalším krokem (Pokračovat, Dokončit čáru, Konec čáry, Zrušit krok); panel Entita skici se při nástroji schová; dotaz na hodnotu (zaoblení, sražení, kóta) se už sám nepotvrdí tímtéž klepnutím.
- `skica XY 30: …` bere číslo za rovinou jako odsazení (dřív se ztratilo); číslo navíc je ✗.
- Chybějící soubor v prohlížeči: hláška radí tlačítko „Připojit soubor…“.

## 2. N20-05 – pád karty při vložení celého modelu

Zkouška `cad-w26-klik-vystup` (`davka`): 24 prvků najednou včetně závitu, bez WebGL, PC i telefon. Pád se na syntetickém modelu NEPODAŘILO vyvolat: karta žije, odpovídá i během výpočtu, ukazuje průběh, nejvyšší paměť karty 755 MB (PC) a 726 MB (telefon). Oprava proto není; zkouška hlídá mez 2000 MB. Zbývá: ověřit na modelu, který kartu shodil, nebo na stroji s málo pamětí.

## 3. Zastaralé zkoušky

Všech 18 jmenovaných je upravených na dnešní ovládání a v seznamu pro GitHub. Chyba v aplikaci byla jen u `cad-w15-reference` (hláška bez rady). Důvody úprav: koncové lomítko adres statického webu, řádek o frontě neodeslaných hlášení, Esc ve formuláři je dnes Storno, výkaz `NEHLÁŠENO` v přísném běhu, větší rozpočet protokolu s poznámkami, vedlejší vlastnosti dokumentu, přesnější název souboru v ohlášení.

`cad-w24r5-live*` vynechány: potřebují skutečný Supabase Realtime.

## 4. GitHub

10 dílů prohlížeče. `cad-w25-a18` nevisela, trvá přes 17 minut (134 scénářů po sobě); běží na dvě části (`A18_DIL=1/2`, `2/2`).

## Doplnění po sloučení (26. 12.)

- Telefon, „Klepat v modelu“: sbalený formulář skryje i řádek se stavem prvku a místo něj je v proužku „Doplňte výběr: …“ (chybí-li něco). Dřív proužek zakryl spodek modelu a plochu styčníku ani čelo profilu nešlo klepnout.
- Výkres: výsledek dopočítaný ve chvíli, kdy list mezitím změnil textový příkaz, se už do listu neslučuje a odložené uložení počká na načtení změny (pojistka, taková ztráta dat se v testech neukázala).
- Občasný pád `cad-w26-vykres` u „Potvrdit návrhy“: tlačítko na stránce bylo a data také, ale okno po zavření druhého okna CADu ve stejném prohlížeči 19–33 s neodpovídalo (naměřeno 4× ze 149 pokusů, vždy na stroji bez grafické karty). Pravděpodobně sdílený grafický proces; na počítači s kartou neověřeno. Srovnávací okno má teď vlastní prohlížeč a test měří, že okno výkresu odpoví do 5 s.
- Popisky ploch a hran (Ctrl+Shift+L): hrana na horním okraji plochy popisek neměla, když byla za ní jiná plocha. Zakrývá už jen to, co je před bodem.
