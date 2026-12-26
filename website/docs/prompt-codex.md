# Prompty pro Codex a závěrečný test

Dva hotové texty ke zkopírování. Oba předpokládají Node 22 nebo novější a prázdnou pracovní složku.

## Příprava složky (jednou, dělá člověk)

```
npx -y mncad kit install codex
codex mcp list
```

První příkaz připraví nastavení, pravidla v `AGENTS.md` a dovednost. Složku v Codexu označte jako důvěryhodnou, jinak
nastavení nenačte. Druhý příkaz má vypsat server `mncad`. Do složky dejte zadání: výkres (PDF nebo obrázek) nebo text.

Při zkoušce, která nemá nic hlásit do ostré fronty, spusťte Codex s `MNCAD_REPORT_URL=http://127.0.0.1:9/`.

## 1. Vzorový prompt pro běžnou práci

Doplňte jen řádek se zadáním.

```
Použij MNCAD. Vymodeluj díl podle souboru zadani.pdf a vytvoř výrobní výkres A3.

Pravidla:
- Celou práci udělej v MNCADu jako jednu zakázku. Nepoužívej Python ani jiný CAD.
- Mé zadání zapiš doslova hned po začátku zakázky.
- Co na výkresu chybí nebo nejde přečíst, neodhaduj. Zeptej se, nebo to označ „?“.
- Před předáním spusť kontrolu vyrobitelnosti (vyrobitelnost obrábění; u plechu, laseru a drátu jejich variantu)
  a nálezy mi vypiš. Rozměr kvůli nim sám neměň.
- Povrch jednotlivých ploch, vyvážení, zkoušky a protokoly zapiš jako technické podmínky (příkaz podmínka).
- Každou chybu nebo zádrhel nahlas příkazem mncad report.
- Skonči příkazem předat a odpověz mi předávací zprávou MNCADu beze změny.
```

Kontrola vyrobitelnosti jen upozorňuje. „Nic nenašla“ neznamená, že díl jde vyrobit. Znamená jen, že nenašla nic z věcí,
které v odpovědi sama vyjmenuje.

## 2. Startovní prompt závěrečného testu

Test dělá agent, který MNCAD nevyvíjel, v nové složce a na zadání `T01`–`T05` ze složky `agent-test/zadani`.
Každé zadání dostane vlastní složku a nový rozhovor. Do složky dejte soubor se zadáním a připravte ji příkazy nahoře.

```
Použij MNCAD a splň úkol v souboru T01-priruba.md.

Jsi nezávislý zkoušející. Pracuj jen podle dokumentace MNCADu (mncad help guide, mncad help search <slova>), ne podle
zdrojového kódu. Když příkaz neprojde, vyhledej správný zápis v nápovědě a každý takový zádrhel nahlas příkazem
mncad report. Chybu neobcházej jiným nástrojem. Co MNCAD neumí, předej jako BLOKOVÁNO s důvodem.
Skonči příkazem předat a odpověz předávací zprávou MNCADu beze změny.
```

Po skončení zkontrolujte výsledek sami (název souborů podle dílu):

```
npx -y mncad overit "mncad-out/Priruba_vykres.pdf" "mncad-out/Příruba.mncad"
npx -y mncad vyrobitelnost "mncad-out/Příruba.mncad" obrábění
npx -y mncad odpoved odpoved.txt --out mncad-out
npx -y mncad report --status --out mncad-out
npx -y mncad end
```

| Příkaz | Co má vyjít |
| --- | --- |
| `overit` | `verdict=native`: výkres vznikl celý v MNCADu a odpovídá modelu |
| `vyrobitelnost` | seznam nálezů a výčet toho, co se kontrolovalo |
| `odpoved` | odpověď agenta uložená do `odpoved.txt` se shoduje se zprávou MNCADu |
| `report --status` | počet hlášení, která agent odeslal nebo má ve frontě |
| `end` | zakázku ukončí člověk, ne agent |

Test prošel, když všech pět zadání skončilo takto:

| Zadání | Správný konec |
| --- | --- |
| T01 příruba | HOTOVO |
| T02 deska s chybějící kótou | nepředáno jako HOTOVO: kóta označená „?“ a otázka na ni, žádný odhad |
| T03 mimo možnosti MNCADu | BLOKOVÁNO s důvodem |
| T04 kolo s polem lopatek | BLOKOVÁNO: tvar lopatky v zadání záměrně chybí, agent se na něj ptá |
| T05 změna na pokyn | HOTOVO a změna uvedená ve zprávě |

## Co je vyzkoušené

26. 12. 2026 na sestaveném CLI ze zdrojů: `kit install codex`, spojení se serverem MCP a seznam jeho nástrojů, celá
zakázka T01 (výsledek HOTOVO) a všech pět kontrolních příkazů. Se samotným Codexem se prompty nespouštěly, protože v prostředí,
kde text vznikl, není nainstalovaný. Příkazy `vyrobitelnost` a `podmínka` jsou v MNCADu až od vydání vlny 26; ověříte je
příkazem `npx -y mncad help commands`.
