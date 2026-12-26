# CAD vlna 26 – stopa `vyroba` (AU26-11, N19-19a, zbytky N19-20 a N22-08, AU26-10)

Větev `claude/w26-vyroba`. Kód: `website/src/cad/w26vyroba/`, panely `website/src/components/cad/dfm-panel.tsx`
a `tech-panel.tsx`. Zkouška v prohlížeči (PC i telefon 390 × 844): `website/e2e/cad-w26-vyroba.e2e.cjs`.

| Bod | Stav | Test (`website/src/cad/w26vyroba/`) | Cesta v menu, příkaz |
|---|---|---|---|
| AU26-11 kontrola vyrobitelnosti (obrábění, drát, laser, plech, 3D tisk) | hotovo | `dfm-*.test.ts` včetně sady správných dílů bez planých poplachů | Nástroje › Analýza › **Vyrobitelnost**; `vyrobitelnost …`, CLI `mncad vyrobitelnost`, MCP `vyrobitelnost` |
| N19-19a technické podmínky | hotovo | `tech.test.ts` | Nástroje › Analýza › **Technické podmínky**, pravé tlačítko na ploše, panel výkresu; `podmínka …` (i `podmínka F3, F5 "…"`), `podmínky`, `výkres podmínky ano / ne / list` |
| N19-20 původ samostatného 2D výkresu | hotovo | `draft-origin.test.ts` | `mncad overit <PDF, DXF, DWG, SVG nebo PNG> <soubor.mncad>`; štítek zapíše tisk i export z příkazu i z tlačítek |
| N22-08 odkaz pozice přes jiný díl | hotovo | `balloon-through.test.ts` | panel výkresu › Pozice; `výkres pozice stav` |
| Poznámky v přísném režimu zakázky | hotovo | `note-strict.test.ts` | `výkres poznámka …`, `2d text …` |
| AU26-10 prompty pro Codex a závěrečný test | hotovo, bez spuštění v samotném Codexu | příkazy vyzkoušené ručně | `website/docs/prompt-codex.md` |

## Co se změnilo v chování

- **Technické podmínky:** má-li model podmínky, první list výkresu je sám nakreslí jako tabulku a k plochám dá odkaz `TP n`.
  Vypne je `výkres podmínky ne`, na samostatný list s místem pro výsledek je dá `výkres podmínky list`.
- **2D výkres v zakázce:** `2d tisk` a `2d export dxf` zapisují do souboru štítek původu. Na papíře vidět není. V PDF je i zadání
  tisku, takže ověření vytiskne totéž a porovná celou kresbu. Dřív `overit` 2D výkres vždy odmítlo hláškou o chybějícím listu.
- **Štítek původu ve všech formátech 2D (vlna 27, `origin-file.ts`):** textové DXF poznámka 999, binární DXF totéž za hlavičkou, DWG vlastnost
  výkresu `MNCAD_ORIGIN` (R2004 a novější), SVG `<metadata id="mncad-origin">`, PNG blok `tEXt`. DWG R2000 vlastnosti výkresu nemá, MNCAD to
  při exportu napíše. DWG a SVG se při ověření znovu vyrobí a porovnají; PNG obsahem porovnat nejde, ověří se štítek, deník a revize.
  Tisk a export z tlačítek ve 2D dřív štítek neměl vůbec, teď ho má stejný jako z příkazu.
- **Podmínka na více plochách (vlna 27, `tech-faces.ts`):** `podmínka F3, F5 "…"` nebo víc vybraných ploch v panelu (nejvýš 12). Na listu má
  odkaz `TP n` každá plocha, v tabulce je jeden řádek; po změně modelu se dohledá každá plocha zvlášť.
- **Dávka 2D příkazů:** tisk a export se v dávce řádků `2d …` provádějí samostatně, aby štítek počítal přesně řádky před nimi.
- **Pozice sestavy:** zkrácení dlouhého odkazu už ho nevede přes jiný díl a pozice zkusí vzdálenější řadu i jiný pohled.
  Když čisté místo neexistuje (díl je ve všech pohledech obklopený), stav pozic to napíše a poradí řez nebo další pohled.
  Zlaté snímky `79b` a `79f` jsou proto nové: odkazů přes jiný díl je v prvním rozmístění `79b` 1 místo 3, na listu se
  100 pozicemi (`79f`) 56 místo 68; křížení a nevešlých pozic je dál 0.
- **Tolerance jednoho rozměru v poznámce** („24,5 ±0,05“, „30° ±0,2°“) už se nebere jako nepředepsaná tolerance do razítka.
- **Hák agent kitu** během zakázky pouští i nástroj `vyrobitelnost`.

## Co zbývá

- Kontrola vyrobitelnosti jen upozorňuje. Nikdy netvrdí „vyrobitelné“ a neurčitelný případ tak označí.
- Binární DXF, DWG, PNG a SVG 2D výkresu štítek původu nenesou.
- PDF 2D výkresu z verzí před touto změnou štítek nemá, takže `overit` vrátí NEOVĚŘENO. Stačí ho znovu vytisknout ze zakázky.
- Prompty pro Codex čekají na spuštění v Codexu (v prostředí stopy není nainstalovaný).
