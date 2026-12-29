---
description: Zkontroluje rozdělanou zakázku MCADu a předá ji (podepsaná zpráva, odkaz a QR)
argument-hint: [poznámka k předání]
---

Dokonči běžící zakázku MCADu. Poznámka uživatele: $ARGUMENTS

1. Nástrojem `stav` zjisti, co zakázce chybí, a doplň to jen příkazy MCADu (`run`).
2. Spusť `předat` (poznámku uživatele vlož jako text `předat "…"`). Při BLOKOVÁNO oprav uvedené body a předej znovu; co opravit nejde, nahlas nástrojem `nahlasit`.
3. Tvoje odpověď = předávací zpráva MCADu (`predani.txt`) beze změny a nic jiného.
4. Bez běžící zakázky napiš jen, že žádná není, a nabídni `/mcad-start`.
