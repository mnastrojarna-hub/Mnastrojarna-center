# Matice pokrytí příkazů (vlna 25, A18)

Generováno `node scripts/cad-matrix.mjs` (vitest; nezasahovat ručně). ✓N = N variant prošlo, ✗N = N selhalo, · = varianta pro šablonu nemá smysl.

Parser: 1721 buněk – prošlo 1721, selhalo 0. Jádro: 45 metamorfních zkoušek – prošlo 45, selhalo 0.

## Šablona × jazyk × druh varianty (parser)

| šablona | jazyk | základ | jednotka ° (přípona) | jednotka ° (slovo) | jednotka deg | jednotka rad | mezery navíc | bez diakritiky | velká písmena | synonymum | jiné pořadí | překlep | výchozí hodnoty (vynechané volby) | desetinná čárka | desetinná tečka | jednotka mm (přípona) | jednotka mm (slovo) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| pole-kruhove | cs | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓24 | ✓2 | ✓6 | · | · | · | · | · |
| pole-kruhove | en | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | · | ✓1 | ✓24 | ✓2 | ✓7 | · | · | · | · | · |
| pole-kruhove | de | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓24 | ✓2 | ✓8 | · | · | · | · | · |
| pole-kruhove-vychozi | cs | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓24 | ✓2 | ✓6 | ✓1 | · | · | · | · |
| pole-kruhove-vychozi | en | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | · | ✓1 | ✓24 | ✓2 | ✓7 | ✓1 | · | · | · | · |
| pole-kruhove-vychozi | de | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓24 | ✓2 | ✓8 | ✓1 | · | · | · | · |
| pole-linearni | cs | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓19 | ✓2 | ✓6 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| pole-linearni | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓19 | ✓2 | ✓5 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| pole-linearni | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓19 | ✓2 | ✓6 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| pole-linearni-2d | cs | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓19 | · | ✓6 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| pole-linearni-2d | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓19 | · | ✓5 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| pole-linearni-2d | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓19 | · | ✓6 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| rotovat | cs | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | · | ✓1 | ✓13 | · | ✓2 | · | · | · | · | · |
| rotovat | en | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | · | ✓1 | ✓13 | · | ✓4 | · | · | · | · | · |
| rotovat | de | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | · | ✓1 | ✓13 | · | ✓4 | · | · | · | · | · |
| rotovat-vychozi | cs | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | · | ✓1 | ✓8 | · | ✓2 | ✓1 | · | · | · | · |
| rotovat-vychozi | en | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | · | ✓1 | ✓8 | · | ✓2 | ✓1 | · | · | · | · |
| rotovat-vychozi | de | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | · | ✓1 | ✓8 | · | ✓2 | ✓1 | · | · | · | · |
| otocit | cs | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓9 | · | ✓4 | · | ✓1 | ✓1 | · | · |
| otocit | en | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | · | ✓1 | ✓9 | · | ✓4 | · | ✓1 | ✓1 | · | · |
| otocit | de | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | · | ✓1 | ✓9 | · | ✓4 | · | ✓1 | ✓1 | · | · |
| otocit-vychozi | cs | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓9 | · | ✓4 | ✓1 | · | · | · | · |
| otocit-vychozi | en | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | · | ✓1 | ✓9 | · | ✓4 | ✓1 | · | · | · | · |
| otocit-vychozi | de | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 | · | ✓1 | ✓9 | · | ✓4 | ✓1 | · | · | · | · |
| posunout | cs | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓9 | · | ✓2 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| posunout | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓9 | · | ✓2 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| posunout | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓9 | · | ✓2 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| zrcadlit | cs | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓11 | · | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| zrcadlit | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓11 | · | ✓3 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| zrcadlit | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓11 | · | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| kopie | cs | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓8 | · | ✓4 | · | · | · | ✓1 | ✓1 |
| kopie | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓8 | · | ✓4 | · | · | · | ✓1 | ✓1 |
| kopie | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓8 | · | ✓4 | · | · | · | ✓1 | ✓1 |
| vysunout | cs | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓16 | · | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| vysunout | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓16 | · | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| vysunout | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓16 | · | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| odebrat | cs | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓25 | ✓2 | ✓6 | · | · | · | ✓1 | ✓1 |
| odebrat | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓25 | ✓2 | ✓4 | · | · | · | ✓1 | ✓1 |
| odebrat | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓25 | ✓2 | ✓6 | · | · | · | ✓1 | ✓1 |
| dira | cs | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓13 | ✓2 | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| dira | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓19 | ✓2 | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| dira | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓19 | ✓2 | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| dira-skrz | cs | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓14 | ✓2 | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| dira-skrz | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓20 | ✓2 | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| dira-skrz | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓20 | ✓2 | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| zaoblit | cs | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓13 | · | ✓6 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| zaoblit | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓13 | · | ✓5 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| zaoblit | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓13 | · | ✓6 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| zkosit | cs | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓14 | · | ✓6 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| zkosit | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓14 | · | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| zkosit | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓14 | · | ✓6 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| pole-krivka | cs | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓2 | ✓2 | ✓8 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 |
| pole-krivka | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓2 | ✓2 | ✓9 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 |
| pole-krivka | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓2 | ✓2 | ✓10 | ✓1 | ✓1 | ✓1 | ✓1 | ✓1 |
| sablonovat | cs | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓4 | · | ✓4 | ✓1 | · | · | · | · |
| sablonovat | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓4 | · | ✓2 | ✓1 | · | · | · | · |
| sablonovat | de | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓4 | · | ✓4 | ✓1 | · | · | · | · |
| tazeni | cs | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓5 | · | ✓4 | ✓1 | · | · | · | · |
| tazeni | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓5 | · | ✓4 | ✓1 | · | · | · | · |
| tazeni | de | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓5 | · | ✓6 | ✓1 | · | · | · | · |
| skica | cs | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓9 | · | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| skica | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓9 | · | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| skica | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓9 | · | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| kvadr | cs | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓6 | · | ✓2 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| kvadr | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓12 | · | · | · | ✓1 | ✓1 | ✓1 | ✓1 |
| kvadr | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓12 | · | ✓2 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| valec | cs | ✓1 | · | · | · | · | ✓1 | ✓1 | ✓1 | ✓7 | · | ✓2 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| valec | en | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓7 | · | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |
| valec | de | ✓1 | · | · | · | · | ✓1 | · | ✓1 | ✓7 | · | ✓4 | · | ✓1 | ✓1 | ✓1 | ✓1 |

## Řádky registru příkazů × jazyk

| příkaz (registr) | cs | en | de |
|---|---|---|---|
| `kvádr X Y Z [střed] [v x y z \| na …] [osa …] [přidat\|odebrat\|průnik\|nové] [těleso "Název"]` | prošlo | prošlo | prošlo |
| `válec D H [v x y z \| na …] [osa …] [obráceně] [přidat\|odebrat\|průnik\|nové]` | prošlo | prošlo | prošlo |
| `skica XY\|XZ\|YZ [odsazení N]: entita; entita… · skica počátek x y z normála nx ny nz [osax ` | prošlo | prošlo | prošlo |
| `vysunout H\|výška H [směr x y z\|směr +X\|směr hrana E3\|směr osa "Osa 1"\|směr plocha F2\|směr ` | prošlo | prošlo | prošlo |
| `rotovat [úhel] [osa X\|Y\|Z] [odebrat\|přidat\|průnik\|nové]` | prošlo | prošlo | prošlo |
| `díra D [hloubka H [dno ploché \| hrot 118]\|skrz [obousměrně]\|k tělesu] v x y [z] [v x2 y2 [` | prošlo | prošlo | prošlo |
| `zaoblit R [hrany vše\|horní\|spodní\|svislé\|vodorovné\|kruhové\|rovné\|+Z…\|E2;E5] [poloměr N] [d` | prošlo | prošlo | prošlo |
| `zaoblit R hrany <pravidlo> setback S [vrchol V3 S2 \| vrchol x y z S2]` | prošlo | prošlo | prošlo |
| `srazit C [hrany …\|E2;E5]` | prošlo | prošlo | prošlo |
| `pole N rozteč P [směr X] [N2 rozteč P2 směr Y] · pole kruhové N [úhel 360] [osa Z] [v cx c` | prošlo | prošlo | prošlo |
| `zrcadlit XY\|XZ\|YZ [odsazení N]` | prošlo | prošlo | prošlo |
| `otočit [těleso N] o A [kolem X\|Y\|Z] · posunout [těleso N] o dx dy dz · posunout o 10 směr ` | prošlo | prošlo | prošlo |
| `pole po křivce "Skica 1" N [rozteč P] [pevně] [prvek "Válec 1"]` | prošlo | prošlo | prošlo |
| `šablonovat "Skica 1" "Skica 2" ["Skica 3" …] [uzavřené] [přímkové] [odebrat\|nové] · tažení` | prošlo | prošlo | prošlo |
| `těleso N · rozdělit XY\|XZ\|YZ [odsazení N] [jako Název] · kopie [těleso N] [posun dx dy dz]` | prošlo | prošlo | prošlo |
| `rotovat [úhel] osa hrana E3\|plocha F7\|"Osa 1"\|body V1 V5 [symetricky] · pole N rozteč P sm` | prošlo | prošlo | prošlo |

Nezkoušeno variantami (jen jednotkové testy parseru): 189 z 205 řádků registru.

## Metamorfní zkoušky na jádře

| id | příkaz | vlastnost | stav |
|---|---|---|---|
| A01 | sestava pole | pole komponenty kruhové 4 = 4 × objem komponenty | prošlo |
| A02 | sestava otočení | komponenta otočená o 360° = neotočená (obálka sestavy) | prošlo |
| C01 | kopie | kopie tělesa s posunem = 2 × objem, 2 tělesa | prošlo |
| E01 | vysunout | obdélník 20 × 10 × 5 = 1000; čárka, mm, „vysuň“ = stejné | prošlo |
| E02 | odebrat | vysunutí s odebráním = deska − kapsa | prošlo |
| F01 | zaoblit | zaoblení svislých hran r2 = kvádr − 4·(r² − πr²/4)·h; R2 = 2 | prošlo |
| F02 | zaoblit | neznámé pravidlo hran (překlep) = chyba, ne tiše jiné hrany | prošlo |
| H01 | díra | díra skrz = kvádr − πr²h; Ø, čárka, bez diakritiky stejné; překlep = chyba | prošlo |
| K01 | zkosit | sražení svislých hran 1 = kvádr − 4·(c²/2)·h; zkosit = srazit = 1x45° | prošlo |
| L01 | pole | 4 kusy rozteč 20 = 4 × objem, těžiště posunuté o 1,5 rozteče | prošlo |
| L02 | pole | záporná rozteč = směr −X = „směr -X“ (dřív chyba) | prošlo |
| L03 | pole | mřížka 3 × 2 = 6 × objem, 6 těles | prošlo |
| L04 | pole | lidské varianty (čárka, mm, 4x, bez diakritiky, DE, EN) = kanonický zápis | prošlo |
| L05 | pole | nejasný zápis „pole 3 rozteč 20 2 rozteč 15“ = chyba s radou (dřív tiše jen 3 kusy) | prošlo |
| L06 | pole | pole díry v desce = deska − N × díra | prošlo |
| L07 | pole × pole | pole pole (lineární 3, pak kruhové 4) zatím jádro neumí → srozumitelná chyba, model beze změny (otevřené MAT-O1) | prošlo |
| M01 | zrcadlit | zrcadlení s originálem bez překryvu = 2 × objem, těžiště v rovině | prošlo |
| M02 | zrcadlit | dvojí zrcadlení bez originálu = původní | prošlo |
| M03 | zrcadlit | neznámá rovina = chyba (dřív tiše YZ); „zrcadli podle XY“ = zrcadlit XY | prošlo |
| P01 | pole kruhové | 6 kusů bez překryvu = 6 × objem, 6 těles, těžiště v ose Z | prošlo |
| P02-X | pole kruhové | osa X: 4 kusy = 4 × objem, těžiště na ose X | prošlo |
| P02-Y | pole kruhové | osa Y: 4 kusy = 4 × objem, těžiště na ose Y | prošlo |
| P02-Z | pole kruhové | osa Z: 4 kusy = 4 × objem, těžiště na ose Z | prošlo |
| P03 | pole kruhové | počet 2 a 60 (velký) = N × objem | prošlo |
| P04 | pole kruhové | úhel −90 = zrcadlový obraz úhlu +90 (dřív tiše +90) | prošlo |
| P05 | pole kruhové | úhel 360 = výchozí = 2π rad = 360° (jednotky) | prošlo |
| P06 | pole kruhové | pole díry na kotouči = kotouč − 6 × díra (pole prvku) | prošlo |
| P07 | pole kruhové | počet 1 a 0 = srozumitelná chyba, nic se nepostaví | prošlo |
| Q01 | pole po křivce | rovná dráha 40, 3 kusy pevně = lineární pole 3 × 20 (objem, obálka, těžiště) | prošlo |
| Q02 | pole po křivce | rozteč 10 po dráze 40: kusy po 10 mm (těžiště v 1 rozteči od zdroje) | prošlo |
| Q03 | pole po křivce | překlep slova křivky / chybějící skica = ✗, model se nezmění (nikdy tiše lineární pole) | prošlo |
| R01 | rotovat | 360° = Pappus, těžiště v ose; 90° = čtvrtina | prošlo |
| R02 | rotovat | −90° s osou = zrcadlový obraz +90°; bez osy = srozumitelná chyba (dřív ✗ až v jádře s radou na GUI) | prošlo |
| R03 | rotovat | lidské zadání: 90°, 90 deg, π/2 rad, „rotuj“, bez diakritiky = rotovat 90 | prošlo |
| R04 | rotovat | osa slovy „kolem osy X“ = „osa X“ (dřív tiše neexistující pomocná osa „osy“) | prošlo |
| R05 | rotovat | překlep v ose = srozumitelná chyba, nic se nepostaví | prošlo |
| S01 | uložit / načíst | uložení (JSON .mncad) a načtení = stejný model | prošlo |
| S02 | export step | STEP export a zpětné načtení = platné těleso, stejný objem a obálka | prošlo |
| T01 | otočit | otočení o 360° = totožnost (X, Y, Z) | prošlo |
| T02 | otočit | otočení o α a pak o −α = původní (α = 37°, 90°, 1 rad) | prošlo |
| T03 | otočit | otoč o 90 = těžiště otočené o 90° kolem Z; lidské varianty stejné | prošlo |
| T04 | posunout | posun a zpět = původní; posun = těžiště posunuté | prošlo |
| T05 | otočit | otočení skici × otočení tělesa: stejný objem a obálka | prošlo |
| W01 | šablonovat | dva čtvercové průřezy = komolý jehlan h/3·(A1+A2+√(A1A2)); text = prvek loft; lidské tvary | prošlo |
| W02 | tažení | kruh Ø10 po úsečce 50 = π·25·50; „tažení … po …“ = prvek sweep | prošlo |
