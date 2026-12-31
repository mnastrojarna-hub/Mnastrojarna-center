# ADN R05 – šest natrénovaných sítí se dvěma výstupy pro dvě pravidla

Jde o kontrolní sérii fixed, šířka 256, 16 dostupných směrů a dva aktivní. Semena 201–206. Síť dostává explicitní číslo úlohy. Zvolení správné verze pravidla provádí volající program. Model má pevnou masku ve dvou maticích každého bloku a dvě oddělené výstupní hlavy pro poslední dvojici úloh. Tento balíček není jazykový model.

V čistém Pythonu 3.12 nainstalujte PyTorch pro CPU. Po rozbalení archivu zachovejte sousední adresáře r04 a r05. Z kořene archivu spusťte následující příkazy.

```bash
python -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu
cd r05
python export.py
```

Po instalaci není potřeba další připojení. Program načte šest uložených stavů, znovu vygeneruje stejných 8 192 vstupů a ověří všech 12 výsledků proti fresh.csv. Tolerance je 0,02 procentního bodu. Očekávejte dvanáct řádků PASS. Nespouštějte volbu --build, pokud jste neprovedli kompletní trénink v repozitáři.

Každý vstup obsahuje dvanáct čísel v intervalu [0,1], jež program před predikcí převede do [−1,1]. Stará podmínka je kladné znaménko součtu A + G + T a nová A − G + T. Člen A porovnává dva součty, G dvě čtvercové vzdálenosti od počátku a T dva součiny připomínající momenty sil. Jde o syntetickou úlohu s přesným řešením. Váhy slouží pro inferenci, neobsahují stav optimalizátoru. Pět úloh s veřejnými daty lze znovu připravit podle návodu v repozitáři.

[Zdrojové kódy, výzkumný protokol a ostatní výsledky](https://github.com/mnastrojarna-hub/Mnastrojarna-center/tree/adn-experiment-r01/adn/experiments/r05)
