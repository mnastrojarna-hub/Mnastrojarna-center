# Vlna 26 – stopa `menu` (větev `claude/w26-menu`)

Body AU26-03, AU26-05, AU26-06 a AU26-07 z CAD-PLAN-VLNA-26.md, kapitola 6.14.

## Stav bodů

| Bod | Stav | Test | Kde | GUI: cesta v menu + e2e |
|---|---|---|---|---|
| AU26-03 falešné „HOTOVO pro výrobu“ | hotovo | `src/cad/w26menu/verdict.kernel.test.ts` | `w26menu/refused-sheet.ts`, `engine/files.ts`, `drawing-openpoints.ts` | stejný verdikt v okně výkresu, exportu a Předání |
| AU26-05 akceptace CLI | hotovo | `scripts/cad-acceptance.mjs` 53 ok, 0 FAIL; `w25gui18/mem-relief.test.ts`, `w26menu/cli-banner.test.ts`, `w26menu/short-motion.test.ts` | `w25gui18/mem-relief.ts`, `cli/job.ts`, `scripts/cad-cli-banner.mjs`, `engine/protocol.ts` | netýká se (jen CLI) |
| AU26-06 B-1 až B-5 zakázka, zadání, předání, blokace, přísný režim | hotovo | `w26menu/panel-cmd.kernel.test.ts` | `components/cad/w26menu/job-panel.tsx` | Data › Zakázka / Předání, Soubor › Zakázka a zadání… / Předání výsledku…; `cad-w26-menu` PC i telefon |
| AU26-06 B-6 zdroje kót | hotovo | tamtéž | tamtéž | Výkres › Zdroje kót, okno výkresu; `cad-w26-menu` |
| AU26-06 B-7 až B-10 kontroly | hotovo | tamtéž | tamtéž | Nástroje › Kontroly; `cad-w26-menu` |
| AU26-06 B-11, B-12 předloha | hotovo | tamtéž | tamtéž | Výkres › Podle předlohy; `cad-w26-menu` |
| AU26-06 B-13 seznamy děr a válců | hotovo | tamtéž | tamtéž | Nástroje › Díry a válce; `cad-w26-menu` |
| AU26-06 B-14 díry na kružnici | hotovo | tamtéž | `bolt-circle-dialog.tsx` | Tvorba › Díry na kružnici; `cad-w26-menu` |
| AU26-06 hlídání: každý příkaz má cestu v menu | hotovo | `w26menu/command-paths.test.ts` | `w26menu/command-paths.ts` | 338 hlav příkazů, 11 zdůvodněných výjimek (jen výpisy a nápověda syntaxe) |
| AU26-07 hlášky s cestou v menu | hotovo | `w26menu/gui-advice-job.test.ts` | `w26menu/gui-advice-job.ts`, `gui-advice.ts` | hlášky okna, Výstupy, Kontrola kót, předloha, kusovník, platnost tělesa |
| B-15 N19-20, B-16 N20-06, B-17 M26-01 | jiné stopy (vykres, pohyb, gui) | zapsané v `command-paths.ts` jako očekávané | – | – |

## Návrh rozmístění (postup konstruktéra)

Konstruktér dostane zadání, vytvoří díl, zkontroluje ho, nakreslí výkres, doloží kóty a předá. Tlačítka jsou tam, kde
v daném kroku pracuje, a všechna otevírají jeden panel se záložkami v tomto pořadí:

1. **Data › Zakázka** (i Soubor › Zakázka a zadání…): začít, zadání, doplněk, stav, deník, konec.
2. **Výkres › Podle předlohy**: překreslit nebo vymodelovat podle výkresu zákazníka.
3. **Tvorba › Díry na kružnici**: hned za tlačítkem Díra, vlastní dialog.
4. **Výkres › Zdroje kót**; z okna výkresu odkazy Zdroje kót, Kontroly, Předání.
5. **Nástroje › Kontroly** a **Nástroje › Díry a válce**: za skupinou měření.
6. **Data › Předání** (i Soubor › Předání výsledku…): předat, zpráva, blokovat a odblokovat.

Přísný režim je přepínač dole v panelu a platí pro všechny záložky. Na PC je panel vpravo (420 px), na telefonu spodní list
na 70 % výšky. Panel nic nepočítá: každé tlačítko pošle tentýž textový příkaz jako agent (`CMD` v `w26menu/panel-cmd.ts`).

## Změny chování

- `mncad run` na Linuxu běží s jednou arénou paměti (`MALLOC_ARENA_MAX=1`, stejné PID); špička paměti normálního běhu akceptace klesla z 1796 na 1545 MB (limit 1638).
- Export, ověření výstupu i předání listu, na kterém byl příkaz zamítnut (✗), jsou PRACOVNÍ a jmenují ten příkaz.
- Hláška v okně aplikace radí tlačítko nebo cestu v menu; CLI, konzole a protokol mají dál přesný příkaz.

## Zkoušky na sestavené aplikaci

- `cad-w26-menu.e2e.cjs`: 93 ok, 0 FAIL (PC 1440 × 900, telefon 390 × 844, panel v en a de).
- `cad-w24r4-ux.e2e.cjs`: 112 ok, 0 FAIL. `cad-w25-gui18.e2e.cjs`: 42 ok, 0 FAIL.
- `cad-tips.e2e.cjs`: 361 z 363. Zbývají dva nálezy mimo tuto stopu: nabídka Vložit díl nemá návod u položek otevřeného dokumentu a souboru; kontrast bubliny na tmavém pozadí.

## Pro integraci

- Kolize se stopou `gui` je jen v generovaných slovnících `src/cad/i18n/{en,de}.ts`: vzít kteroukoli stranu a spustit `node scripts/cad-i18n-build.mjs`.
- Po sloučení může `command-paths.test.ts` ohlásit nový příkaz nebo přejmenované tlačítko jiné stopy: doplnit řádek v `command-paths.ts`.
- Zakázka založená až po modelování nedoloží původ dřívějších kroků (chování enginu); panel na to před začátkem upozorní.
