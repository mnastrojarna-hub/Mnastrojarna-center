# MNCAD: seznam oken, panelů a hlášek (vlna 27, OK27)

Stav k předělání podle bodů OK27-01 až 06. Snímky „před“ a „po“ jsou na počítači, kde práce proběhla, ve složce `scratchpad/w27-okna/` (`pred`, `pred-tel`, `po`, `po-tel`), do repozitáře se nedávají.

**Společný základ** je ve `website/src/components/cad/w27okna/`: `command-window.tsx` (okno příkazu), `win.tsx` (panel, dialog, řádek údaje), `parts.tsx` (vysvětlivky, štítky výběru, ukončení obrázky), `filter-pick.tsx` (filtr a zámek), `vis-bar.tsx` (lišta zobrazení), `view-cube.tsx` (kostka), `okna.css` (vzhled, světlý i tmavý).

Stupně: **A** = nová stavba okna (hlavička, volby obrázkem, velká pole, stálé OK), **B** = společný panel nebo dialog a společné ovládací prvky, vnitřní rozložení zůstalo, **C** = jen sjednocený povrch, okraj a stín, **–** = nepředěláno, důvod je u řádku.

## Okna příkazů (vlevo u stromu, na telefonu spodní list)

| Okno | Kde se otevře | Soubor | Stupeň |
| --- | --- | --- | --- |
| Vysunout, Rotovat, Žebro, Rozříznout, Zesílit, Zrcadlit, Rovina, Import | Tvorba | `props.tsx` | A |
| Kvádr, Válec, Koule, Kužel, Trubka, Osa, Bod, Souřadný systém, Přesunout / otočit, Skořepina, Úkos, Závit, Text, Pružina | Tvorba | `forms/more-forms.tsx` | A |
| Díra | Tvorba | `props.tsx`, `forms/hole-fields.tsx` | A |
| Zaoblit, Srazit | Tvorba → Úpravy | `forms/fillet-form.tsx` | A |
| Pole, Díry na kružnici | Tvorba | `forms/pattern-form.tsx`, `w26menu/bolt-circle-dialog.tsx` | A / B |
| Tažení, Šablonování | Tvorba | `forms/sweep-loft-form.tsx` | A |
| Odsadit, odstranit plochu, Vytáhnout / Zatlačit | Tvorba → Přímé úpravy | `props.tsx` | A |
| Rozdělit, zkopírovat, sloučit tělesa | Tvorba | `props.tsx` | A |
| Plochy, plech, svařence, pokročilé prvky | Plochy, Plech, Svařence | `props.tsx` (`ExtForm`), `ext/*-ui.tsx` | A hlavička, pole a patička; vlastní pole rozšíření B |
| Entita skici | klik na čáru ve skice | `cad-app.tsx`, `props.tsx` (`EntityProps`) | A |
| Komponenta (poloha, vazby, zrcadlení) | klik na díl v sestavě | `asm-panel.tsx` | A hlavička a patička, vnitřek B; oprava přetékání do šířky |

## Panely nad modelem (otevřou se na volném místě vlevo, údaje o výběru vpravo dole; nepřekrývají se)

| Okno | Kde se otevře | Soubor | Stupeň |
| --- | --- | --- | --- |
| Měření | Nástroje, `M` | `cad-app.tsx` | A |
| Údaje o ploše, hraně, bodu, tělese, komponentě | klik v modelu | `cad-app.tsx` | A |
| Řez modelem | Nástroje, `X`, lišta zobrazení | `section-panel.tsx` | A |
| Rozložený pohled | Zobrazení v sestavě | `cad-app.tsx` | A |
| Technické podmínky | Nástroje | `tech-panel.tsx` | B |
| Vyrobitelnost | Nástroje | `dfm-panel.tsx` | B |
| Porovnat s referencí | Nástroje | `compare-dialog.tsx` | B |
| Formařské nástroje | Nástroje | `mold-panel.tsx` | B |
| Návaznost a křivost hran | Plochy | `ext/surface-a-ui.tsx` | B |
| Kolize | Sestava | `clash-panel.tsx` | B |
| Pohybová studie | Sestava | `motion-panel.tsx` | B |
| Pružina mezi díly | Sestava | `springs/spring-between.tsx` | B |
| Značka svaru v sestavě | Svařence v sestavě | `asm-weld-dialog.tsx` | B |

## Dialogy

| Okno | Kde se otevře | Soubor | Stupeň |
| --- | --- | --- | --- |
| Hmotnost dílu, hmotnost sestavy | Nástroje | `cad-app.tsx`, `asm-mass-dialog.tsx` | B |
| Kusovník | Sestava | `cad-app.tsx` | B |
| Rám vstřikovací formy | Sestava | `cad-app.tsx` | B |
| Oznámení (delší hlášky) | podle události | `cad-app.tsx` | B |
| Nastavení | Soubor, `Ctrl+,` | `settings-dialog.tsx` | B |
| Knihovna normálií | Tvorba, `Ctrl+L` | `library-dialog.tsx` | B |
| Ozubení, pružiny | Tvorba | `gears/gear-wizard.tsx`, `springs/spring-wizard.tsx` | B |
| Sdílet odkazem, Otevřít sdílený, Otevřít na jiném zařízení | hlavička, Soubor | `share-dialog.tsx`, `share-code-dialog.tsx`, `w26-cloud.tsx` | B |
| Živá spolupráce | hlavička | `live/live-panel.tsx` | B |
| Textové příkazy | `Ctrl+Shift+K` | `agent-console.tsx` | B |
| Vybrat ze seznamu (plochy, hrany, body) | pole výběru | `pick-list.tsx`, `entity-multi-pick.tsx` | B |
| Import DXF do skici | Skica | `sketch-dxf-import.tsx` | B |
| Dotaz na hodnotu, potvrzení | podle příkazu | `ask-dialog.tsx` | A |
| Změnit rozměr na výkrese | dvojklik na kótu | `w26rodina/dim-value.tsx` | C |

## Malá okna, hlášky a pomocné panely

| Okno | Kde se otevře | Soubor | Stupeň |
| --- | --- | --- | --- |
| Měření, promítnutí hran a souřadnice ve skice | Skica | `sketcher.tsx` | C |
| Tečny splinu, podklad skici | Skica | `spline-tangent-ui.tsx`, `sketch-underlay.tsx` | C |
| Výstupy, zakázka, reference, stav cloudu | řada souborů, Soubor | `outputs-panel.tsx`, `w26menu/job-panel.tsx`, `reference-panel.tsx`, `w26-cloud.tsx` | C |
| Průběh výpočtu a exportu | dole uprostřed | `compute-chip.tsx`, `run-chip.tsx` | C, ustoupí oknu příkazu |
| Verze programu | stavový řádek | `w25gui18/version-badge.tsx` | C |
| Nastavení pohledu, řezu, detailu, ISO, kóty, tolerance, drsnosti, svaru a dalších značek | klik na výkrese | `w27vykres/view-win.tsx`, `ann-win.tsx`, `tol-edit.tsx` | A – na počítači v levém sloupci, na telefonu společný spodní list |
| Pole kóty a poznámky na výkrese, volba měřítka | Výkres | `drawing-workspace.tsx`, `drawing-views-panel.tsx` | C |
| Hladiny a text ve 2D výkrese | 2D | `draft/draft-panels.tsx`, `draft/ui-annot.tsx` | C |
| Opravit měřítko, PDF, Převést výkres, Skica do 3D, Tabulka (2D) | 2D, karta Výkres | `draft/w27vykres2d/win2d.tsx` | B – společný základ okna |
| Kontextová nabídka, mini lišta u kurzoru, rozbalovací nabídky | pravé tlačítko, klik | `ribbon.tsx` | – součást horní lišty, tu dělá souběžná větev |
| Strom historie, Proměnné, Stavy | vlevo | `manager.tsx`, `cad-app.tsx` | – nejsou vyskakovací okna; mění je souběžná větev |
| Boční panel výkresu, plechu a rozvinu | Výkres | `drawing-workspace.tsx` | – mění ho souběžná větev výkresů |
| Rozvin plochy | karta Plech | `w27rozvin/face-panel.tsx` | B |
| Hranol, jehlan, klín, prstenec, Vložit díl, Umístit, Odečíst, Sloučit, Měřítko | karty Tvorba a Tělesa | `w27tvary/shape-form.tsx`, `body-forms.tsx` | A – formuláře příkazů, jsou ve společném okně |
| Průvodce Rozvin tvaru (velké okno) | karta Plech | `w27rozvin/shape-form.tsx` | C – formulář Stáčený tvar je ve společném okně, velké okno náhledu zůstává přes celou plochu |
| Úvodní obrazovka | start | `start-screen.tsx` | – mění ji souběžná větev |
| Paleta příkazů, mikronávody | `Ctrl+K`, najetí | `command-palette.tsx`, `micro-tip.tsx` | – vzhled z vlny 26 vyhovuje |
| Krátké hlášky dole | podle události | `cad-app.tsx` | – vyhovují, jen na stejném místě |

## Další části

* **Kostka pohledů:** `w27okna/view-cube.tsx`, `cube-cam.ts`, výpočty `src/cad/w27okna/cube.ts`.
* **Lišta zobrazení:** `w27okna/vis-bar.tsx`; příkazy bere z pásu, žádné vlastní nezakládá.
* **Filtr výběru a zámek:** `src/cad/w27okna/filter-state.ts`, `w27okna/use-pick-filter.ts`.
* **Víc oken na telefonu:** vidět je jeden list, ostatní jsou záložky v jeho hlavičce (`sheet-stack.ts`, `sheet-tabs.tsx`); zavření vrátí předchozí.
* **Chyby a varování:** hlášení v okně nese `data-vystraha="chyba|pozor"` (nebo `role="alert"`). V nízkém okně zůstane vidět i s tlačítky, sbalená hlavička a záložka mají značku „!“ (`alerts.tsx`). Nové hlášení bez značky zachytí `okna.test.ts`.
* **Zkoušky:** `src/cad/w27okna/okna.test.ts`, `e2e/cad-w27-okna.e2e.cjs` (i kontrola přetékání do šířky a velikosti tlačítek na telefonu).
