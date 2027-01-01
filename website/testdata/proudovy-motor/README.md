# Velký proudový motor – zkušební sestava MCADu

Smyšlený dvouproudový motor pro zkoušky velkých sestav (plán VE28, MO28). Rozměry jsou vymyšlené, nejde o výrobek žádné firmy.

- `dily/NN.txt` – 111 různých dílů, každý samostatným textem
- `sestavy/*.txt` – 12 podsestav a celek `motor.txt` (3 558 kusů, 12 980 kg, 0 kolizí k 29. 12. 2026; po pozdějších úpravách dílů a hladké gondole 13 135 kg k 31. 12.)
- `vykresy/*.txt` – výkresy podsestav

Sestavení: `bash sestavit.sh <cesta k mcad.mjs> <výstupní složka>`. Trvá asi 25 minut, z toho kolize celku 6 minut při 3,3 GB paměti.
