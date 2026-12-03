# Protokol TEXT/GUI (QA, 3. 12. 2026)

Funkční audit MN CADu: textové příkazy proti ovládání myší. Testovaná verze: produkce z 29. 11. 2026,
tedy bez oprav vlny 24 z kol 1–2. Část nálezů proto může být na aktuální větvi už opravená.
Každý řádek se nejdřív zkusí reprodukovat na aktuální verzi.

- `REPORT_TEXT_GUI.md`: zpráva auditu s nálezy TXT-01 až TXT-11. Odkazy na `beh/` a `mys/*.jpg|png` nejsou
  v repu (12 MB nativních odpovědí a snímků obrazovky); vývojář je má v pracovní kopii protokolu.
- `REJSTRIK_NALEZU_TEXT_GUI.csv`: **jediný zdroj stavu uzavírání**, se 177 řádky:
  - 11 hlavních nálezů,
  - 9 modelových prvků,
  - pořadí ve 2D,
  - 8 vazeb,
  - soukolí, akce, výkres, pohyb a 5 částečně ověřených řádků nabídky,
  - 137 ručních ovladačů bez potvrzené rovnocenné textové cesty (mapa rozhraní).
- `vstupy/*.txt`: přesné vstupy všech 173 běhů. Vložte je do konzole (Ctrl+Shift+K) nebo spusťte přes `npm run mncad -- run`.
- `reprodukce/`: modely `.mncad` uložené z myši, podklady pro předlohu (DXF, STEP, STL) a 2D pořadí.
- Tabulky `NABIDKA_TEXT.csv`, `2D_PRIKAZY.csv`, `MODELY.csv`, `ROZSIRENI.csv`, `SKICA.csv`, `VAZBY*.csv`, `SOUKOLI.csv`,
  `AKCE.csv`, `MAPA_ROZHRANI.csv`, `BEHY.csv` a `kontroly/`: verdikt auditu u každého řádku.

Data jsou syntetická (zkušební díly QA, TX4, QA3_*). Nejsou odvozená od podkladů zákazníků.
