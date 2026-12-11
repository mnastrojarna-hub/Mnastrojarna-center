# Matice pokrytí příkazů a metamorfní zkoušky (vlna 25, A18)

Jedním příkazem přepočítá matici „příkaz × jazyk × lidská varianta zadání“ a zkoušky na skutečném jádře:

```
npm run cad:matice          # = node scripts/cad-matrix.mjs (vitest s MAT_WRITE=1 + složení matice.md)
node scripts/cad-matrix.mjs --no-run   # jen složí matice.md z hotových JSON
```

Výstupy (bez zákaznických dat, jen syntetická geometrie):

| soubor | obsah |
|---|---|
| `testdata/matice/varianty.json` | každá buňka parseru: šablona, jazyk, varianta, řádek, prošlo / selhalo, detail |
| `testdata/matice/metamorf.json` | metamorfní zkoušky na jádře (id, příkaz, vlastnost, stav) |
| `testdata/matice/matice.md` | souhrn: šablona × jazyk × druh varianty, řádky registru příkazů × jazyk (prošlo / selhalo / nezkoušeno), zkoušky jádra |

## Generátor lidských variant (`src/cad/w25mat/matrix-variants.ts`)

Šablona = kanonický řádek ve třech jazycích rozdělený na úseky (`{cnt:6}` číslo, `{ang:90}` úhel, `{len:10,5}` délka,
`?…` volitelný úsek s výchozí hodnotou). Z každé šablony vzniknou varianty:
desetinná čárka / tečka, jednotky (mm, °, deg, rad – rad se převede na stupně), mezery navíc, bez diakritiky, velká
písmena, synonyma z registru parseru (`synonymsOf`), jiné pořadí voleb, vynechané výchozí hodnoty a překlepy
(prohozená / vynechaná písmena v klíčových slovech).

Pravidlo hodnocení: varianta „same“ musí dát přesně stejné operace jako základ; překlep musí skončit **srozumitelnou
chybou** (✗ „myslíte …?“, nic se neprovede) nebo stejným výsledkem – nikdy tiše jiným. Test
`src/cad/w25mat/mat-matice.test.ts` spadne na každé selhané buňce, která není ve výčtu `OTEVRENE`.

## Metamorfní zkoušky (`src/cad/w25mat/mat-metamorf.test.ts`)

Běží na skutečném jádře v procesu (`kernel-harness.ts`: `runScript` + `summarize`), u každé zkoušky platnost tělesa
(BRepCheck) a počet těles. Vlastnosti: N× objem u pole, těžiště na ose, otočení o 360° = totožnost, α a −α, dvojí
zrcadlení, posun a zpět, uložení a načtení, STEP tam a zpět; pole kruhové / lineární (různé osy, počet 1 / 2 / velký,
záporný úhel a rozteč), rotace profilu, otočení / posun tělesa, otočení entity skici, kopie, vysunutí, odebrání,
díra, zaoblení, sražení, šablonování, tažení, pole a otočení komponenty v sestavě, lidské zápisy.

## Lidské zápisy v parseru (`src/cad/agent-human.ts`, `agent-xform.ts`, `agent-loft.ts`)

- `kruhové pole 6`, `pole kruhové 6 90°`, `kolem osy Z`, `úhel 1,5 rad`, `rozteč 25 mm`, `pole 4x`, `rozteč -25`
  (= opačný směr), `zaoblit R2`, `srazit 1x45°`, rozkazovací tvary `rotuj`, `zrcadli`, `vysuň`, `zaobli`, `sraz`, `vyvrtej`.
- `otočit [těleso N] o 90 [kolem X|Y|Z]`, `posunout [těleso N] o 10 0 5` / `o 10 směr X` – prvek Přesun (`transform`).
- `šablonovat "Skica 1" "Skica 2" …`, `tažení "Profil" po "Dráha"` – prvky loft / sweep.
- Překlep klíčového slova = ✗ s návrhem, nic se neprovede. Neznámá rovina zrcadlení = ✗.

## GUI

`e2e/cad-w25-mat.e2e.cjs` – dialog Pole (kruhové, lineární) a Otočit / Rotovat myší i klávesnicí (čárka v čísle,
Enter, Tab, Esc); objem a počet těles se musí shodovat s textovou cestou.
