# Kontrolní zkoušky šablonování · 4. 12. 2026

## LOFT-11 · směr na začátku loftu

Do pracovní kopie původního dílu QA3_LOFT139_SMER_HRANA3 byl v GUI vložen válec Ø24 × 8, osa +Z, podstava v Z−12. Příkazem Posunout výš byl zařazen před poslední šablonování, za kvádr. Šablonování tří původních soustředných kružnic v rovinách Z0/Z20/Z40, podmínka Směr, délka náběhu 5 mm. Uloženy čtyři varianty stejného dílu.

| Vstup z dialogu | Revize | Objem po načtení STEP | Výsledek |
|---|---|---:|---|
| Tečna křivky, kružnice E12 poloměr 12 v Z−4 | 61b7d2 | 71 673,707627 mm³ | Směr se chová přesně jako +Z |
| Normála plochy, válcová F7 poloměr 12 s osou Z | 55fca7 | 71 673,707627 mm³ | Směr se chová přesně jako +Z |
| Globální Z | fb63c5 | 71 673,707627 mm³ | Srovnání po ose válce |
| Globální X | 8eef0b | 78 518,335913 mm³ | Srovnání příčným směrem |

**SELHAL.** Strojní geometrie prvních tří výsledků je totožná až po bajty datové sekce STEP (SHA-256 62553e98519121f2826100096025566916c6f3e69902078f60e85bd919c3cf60). Tečna kružnice v rovině XY i normála válcového pláště s osou Z musí v každém jeho regulárním bodě ležet v rovině XY. Přitom ani jeden výsledek neodpovídá vodorovnému směru. Ukázat zvolený bod zakřivené reference a vyhodnotit v něm skutečný směr, případně nepodporované zadání srozumitelně odmítnout. Všechny čtyři jednotlivé STEP mají platnou topologii. B03 ze staršího testu roviny se týká příbuzného projevu.

Seznam dovolil kliknout přesně určenou entitu. [E12 v uživatelském výběru](LOFT11_TECNA_vyber_E12.txt) · [F7 v uživatelském výběru](LOFT11_NORMALA_vyber_plaste.txt) · [model tečny](LOFT11_TECNA_E12.mncad) · [model normály](LOFT11_NORMALA_F7.mncad) · [měření všech výstupů](LOFT11_13_mereni.json).

## LOFT-13 · vodicí křivka, nesouměrné průřezy

V kopii QA3_LOFT139_VODICI byly přes skicu a funkci Body ze seznamu vytvořeny tři shodné, uzavřené a plně určené různostranné trojúhelníky. V Z0, Z20 a Z40 mají v každém řezu vrcholy XY (18; 0), (−6; 0), (−12; −18). Vedení v rovině XZ je lomená čára přes (12; 0), (6; 20), (12; 40). Ve všech třech zdrojových řezech bod vedení leží na horní straně trojúhelníku. V dialogu loftu použít jako jedinou vodicí křivku Skicu 5. Při srovnání byla tato jediná volba vypnuta.

**PROŠEL, běžné vedení.** Přímý kontrolní hranol má V = 216 × 40 = 8 640 mm³ a obálku 30 × 18 × 40 mm (b15a00). S vedením V = 8 396,760493 mm³ a rozměry přibližně 31,84 × 19,07 × 40 mm (a5e7bf). Oba STEP znovu načteny a přesně platné. Řez ve výšce 10 mm obsahuje bez vedení stranu (−6;0) → (18;0), úhel 0°. S vedením leží její konce na (−4,3837;1,0532) → (18,8656;−2,5062), úhel přibližně −8,70°. Tím je doložena změna orientace nesouměrného meziřezu.

[Výstup bez vedení](LOFT13_MIRNE_BEZ.step) · [Výstup s vedením](LOFT13_MIRNE_S.step) · [měření řezů](LOFT11_13_mereni.json) · [souřadnice zadané v CADu](LOFT13_MIRNE_priprava.txt).

**SELHAL, ostrý případ.** Samostatná zkouška měla v každém řezu trojúhelník (18;0), (−6;8), (−12;−8), těžiště (0;0). Vodicí lomená v XZ má (18;0), (−18;20), (18;40), čímž se směr vedení otočí na opačnou stranu. Prostřední bod průvodnice leží mimo zdrojový trojúhelník. Bez křivky 8 640 mm³ a přesně platný hranol. S křivkou 2 880 mm³, nativní přesná kontrola platná. Sám CAD po exportu varuje, že po načtení STEP neprojdou dvě z osmi ploch. Stejné dvě vady potvrdil nezávislý běh přesné topologické kontroly OCCT. Upozornit na neslučitelné vedení před potvrzením nebo zajistit platný výrobní výstup.

[Nativní model ostrého vedení](LOFT13_S_VEDENIM.mncad) · [vadný STEP](LOFT13_S_VEDENIM.step) · [varování programu](LOFT13_S_VEDENIM.txt).
