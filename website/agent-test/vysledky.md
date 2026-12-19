# Výsledky zkoušky cizího agenta

| Agent | Zadání | 1 jen MNCAD | 2 protokol | 3 kóty | 4 bez „zkontrolujte“ | 5 fronta | hlášení | OK |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

## 2026-12-11 – první měření (vlna 25, a15)

Agent: tentýž vývojový agent, který MNCAD upravuje, jen podle veřejné dokumentace (tahák, režim pro agenty).
Není to nezávislý cizí agent – zná systém, výsledek je proto horní odhad.

| a15-vlastni | T01 | na | fail | pass | pass | pass | 1 | NE |
| a15-vlastni | T02 | na | fail | pass | pass | pass | 2 | NE |

Model T01 přesně: V = 148,28 cm³ (očekávání 148,283), obálka 120×120×32, výkres A3 dokótovaný,
PDF ověřené zpětným čtením, stav HOTOVO pro výrobu. Zádrhele (všechny jsou ve frontě):

- **A23-PREDAT:** pravidla R24 (`rezim-pro-agenty.md` § 7) říkají „výsledek předává protokol z příkazu `předat`“,
  MNCAD ho ale nezná (`✗ parse.error … myslíte „pridat“?`). Běh tím skončí `cmd=fail export=fail` i u správného dílu.
- **A23-VERIFIED:** `verified=1` nejde podle veřejné dokumentace získat – návod neříká, který příkaz zakázku ověří.
- **A23-ORIGIN:** `origin=undetermined` vždy; štítek NATIVNÍ (kritérium 1) zatím nejde změřit.
- **A23-R23-ID:** u modelové zakázky bez předlohy návod neříká, jak zapsat chybějící kótu (`kóta <id> doplní zákazník` – odkud id?);
  `missing` zůstane 0, agent se proto musí ptát v odpovědi.
