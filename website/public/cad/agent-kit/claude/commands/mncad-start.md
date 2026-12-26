---
description: Založí zakázku v MNCADu a dodělá ji až do předání (model, výkres, odkaz s QR)
argument-hint: [co nakreslit, např. deska 100×60×10 s dírou Ø8 a výkres]
---

Zadání uživatele: $ARGUMENTS

Pracuj jen v MNCADu podle dovednosti „mncad“ (nástroje MCP serveru `mncad`):

1. Je-li zadání prázdné, zeptej se jednou větou, co se má nakreslit, a dál nic nedělej.
2. Zavolej `start` (druh model / výkres / sestava / překreslení a krátký název) a přečti celý vrácený text.
3. `run` se skriptem: `zadání "…"` doslova slova uživatele, pak model, `výkres auto`, kontroly. Chybějící kótu označ „?“, nehádej ji.
4. Každou chybu a zádrhel nahlas nástrojem `nahlasit` a pokračuj jen v MNCADu.
5. Chce-li uživatel konstrukci sledovat, zavolej `live` (operace start) a pošli mu odkaz s QR hned.
6. Skonči příkazem `předat`. Tvoje odpověď = předávací zpráva MNCADu beze změny a nic jiného.
