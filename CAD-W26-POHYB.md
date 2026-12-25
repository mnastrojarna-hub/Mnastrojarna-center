# CAD vlna 26 – stopa `pohyb`: předloha, pohyb, kolize, pokračování

Větev `claude/w26-pohyb`. Testy: `website/src/cad/w26pohyb/*.test.ts` (když není uvedeno jinak), e2e
`website/e2e/cad-w26-pohyb.e2e.cjs` – každý krok běží na PC (`pc-…`, 1440 × 900) i na telefonu (`tel-…`, 390 × 844).

| Bod | Stav | Co se změnilo (hlavní soubor) | Test | GUI: cesta v menu + e2e |
|---|---|---|---|---|
| N20-01 | hotovo | čísla a písmena zón rámečku předlohy nejsou kóty (`ref-frames.ts`) | `predloha-pdf` | Panel listu ▸ Kontrola podle předlohy – `predloha` |
| N20-02 | hotovo | rámečky tolerancí jako značky; R, úhly, Ø16H7, závity čtené celé (`ref-callouts.ts`) | `predloha-pdf` | stejný panel – `predloha` |
| N21-01 | hotovo | řez proti řezu modelu, detail s vlastním měřítkem, NESPÁROVÁNO místo CHYBÍ, `předloha pohled` (`view-pairs.ts`) | `view-pairs` | panel předlohy ▸ Přiřazení pohledů – `predloha` |
| N22-01 | hotovo | motor nad 180° na krok: řešič dělí krok na mezikroky (`motion-substeps.ts`) | `motion-steps` | panel Pohyb ▸ Spočítat – `pohyb` (0..400° ve 20 krocích) |
| N22-02 | hotovo | krajní poloha zdvihu = vlastní krok studie (`motion-extremes.ts`) | `motion-steps` | panel Pohyb, graf a posuvník kroků – bez vlastního e2e |
| N22-03, A7 | hotovo | kolize po částech: limit, pokrytí v %, pokračování, CSV (`clash-run.ts`, `pair-store.ts`, `motion-open.ts`) | `clash-engine`, `clash-big` | panel Kolize ▸ Pokračovat v kontrole, Tabulka CSV – `kolize` |
| N22-04 | hotovo | kolize studie jen ve skupině dílů, díly z vazeb se doplní (`motion-group.ts`) | `motion-group` | panel Pohyb ▸ Kolize jen ve skupině dílů – `pohyb` |
| N20-04 | hotovo | uložení deníku neshodí ověření STEP; deník se ověří zpětným čtením a otiskem (`journal-readback.ts`) | `journal-verified` | stejný příkaz `uložit` / `export deník` v konzoli – bez vlastního e2e |
| N20-07 | hotovo | dotaz na stav z jiné relace neprohlásí běžící kontrolu za ukončenou (`run-alive.ts`) | `run-watchdog` | jen CLI (dva procesy) |
| N22-13 | hotovo | hlídač pádu: příští běh ohlásí, na kterém řádku minulý skončil (`run-watchdog.ts`) | `run-watchdog` | jen CLI (proces systému) – v prohlížeči proces neexistuje |
| N20-03 | hotovo | `2d ověřit-pdf`: strany, papír, měřítko, texty s diakritikou (`draft-outcheck.ts`) | `draft-outcheck` | Tisk ▸ Ověřit PDF – `kresleni` |
| N21-05 | hotovo | šrafa po zrcadlení a přesunu zůstane na místě se stejnou plochou (`hatch-links.ts`) | `hatch-links` | 2D ▸ Zrcadlit – `kresleni` |
| N21-02 | hotovo | úhly skupin děr: totožná kóta skupiny jen jednou (`hole-groups.ts`) | `hole-groups` | výkres ▸ Dokótovat (stejná funkce) – bez vlastního e2e |
| N21-03 | částečně | limity poznámek ve 2D na rozvržení, ne na soubor (`draft-sheets.ts`); u výkresu dílu dál na celý dokument (pravidlo R4) | `draft-sheets` | `2d stav` v konzoli – bez vlastního e2e |
| N20-08 | hotovo | přesná kontrola hlásí průběh po plochách, jde zrušit (`exact-progress.ts`) | `exact-progress` | ukazatel průběhu – bez vlastního e2e |
| N20-06 | hotovo | `--continue` od opraveného řádku (`continue-run.ts`) | `continue-run` | konzole ▸ Pokračovat od řádku N – `pokracovani` |
| N22-14 | hotovo | `mncad davka`: skripty po jednom, pád jednoho nezastaví ostatní (`batch.ts`) | `batch` | jen CLI (více procesů a složek); v GUI pokračuje jednotlivý běh |
| Q26-07 | hotovo | otevřené body dílů v předání sestavy (`part-open.ts`) | `part-open` | stejný příkaz `předat` v konzoli – vlastní tlačítko nemá |
| N21-04 | hotovo | ⚠ `draft.radius-label`: „R12“ na oblouku R10 (`radius-label.ts`); texty v blocích a odkazy z rozvržení do modelu se nehlídají | `radius-label` | 2D ▸ Odkaz (stejný příkaz) – `kresleni` |
| N20-09 | hotovo | varování před nedostatkem paměti (`mem-start.ts`) | `batch` | jen CLI (paměť procesu) |
| N20-11 | částečně | hmotnost předlohy proti předpokládané hustotě: do 1 % CHYBÍ s vysvětlením, nad 1 % NESHODA; sestavy ne | `ref-mass` | protokol v panelu předlohy – bez vlastního e2e |
| N22-11 | hotovo | diagram kanálů do SVG (`motion-diagram.ts`) | `motion-diagram` | panel Pohyb ▸ Diagram kanálů – `pohyb` |
| N22-12 | hotovo | nakupovaný díl: revize, odkaz, připojovací plochy proti modelu dodavatele (`supply-check.ts`) | `supply-check` | Nástroje ▸ Porovnat s referencí – `nakup` |
| N22-15 | hotovo | kapitola návodu od sestavy po protokol, příklady se spouštějí v testu; `výkres poznámka přidat "…"` | `guide-w26` | jen text návodu |
| AU26-02 | hotovo | nepřečtený zbytek řádku je ✗, čárka mezi entitami skici oddělí entity (`unread.ts`) | `unread` | konzole – `carka` |
| AU26-04 | hotovo | datum razítka se nečte jako číslo materiálu | `stamp-date` | panel předlohy – bez vlastního e2e |
| AU26-08 | hotovo | klávesy + − × ÷ ( ) nad klávesnicí telefonu (`num-keys.tsx`) | – | každé číselné pole na telefonu – `tel-desetinna` |
| AU26-09 | hotovo | `--formats csv --all-docs` bez ✗ u dílů | `csv-all-docs` | jen CLI (`--formats`) |
| AU26-15 | hotovo | desetinná čárka i tečka ve všech polích, ve vzorcích a v příkazech; nejednoznačné ✗ (`decimal-text.ts`, `lib/decimal.ts`) | `decimal`, `w26gui/num-fields-guard` | prvek, výkres, kolize, web – `desetinna`, `web` |

## Změny chování

- `kolize` na velké sestavě smí skončit s ⚠ `clash.incomplete`; neúplný výsledek se nikdy nepíše jako „bez kolizí“.
- Pohybová studie může mít víc kroků, než bylo zadáno (doplněné krajní polohy zdvihu).
- Text za koncem příkazu, který se dřív tiše zahodil, je teď ✗ nebo ⚠ s návodem.
- Kóta z nespárovaného pohledu předlohy je NESPÁROVÁNO, ne CHYBÍ.
- `výkres poznámka "…"` poznámku dál nahrazuje, protokol nově nabídne `výkres poznámka přidat "…"`.

## Měření

- Syntetická sestava, 88 831 dvojic, 107 kolizí, pokrytí 100 %: rychlá fáze 1,43 s, s jemnou fází nad sítěmi 5,7 s.
- Přesná kontrola dílu se 447 plochami: vcelku 634 ms, po plochách s průběhem 868 ms.

## Co odhalilo klikání a regrese (opraveno)

- Pokračovat od řádku N v aplikaci navazovalo na stav po chybě (prvek dvakrát) – CLI bylo v pořádku.
- Lišta znamének na telefonu se neukázala u polí prvků, která přijímají i proměnné.
- `čtverec 50 střed` po AU26-02 falešně ✗; `obdélník 50 30 30 20` dostává radu „polohu napište slovem v“.
- Ověření PDF bez textů už netvrdí „diakritika v pořádku“.

## Zbývá

- N21-03: limit poznámek u výkresu dílu dál na celý dokument. N20-11: hmotnost sestav proti předloze.
- N21-04: popisky poloměru v blocích a z rozvržení do modelu.
- N22-03: změření sestavy 422 těles (`MNCAD_BIG=1`) skončilo na sdíleném stroji nedostatkem paměti a neopakovalo se.
- Body označené „bez vlastního e2e“ mají jen test jednotkový / se skutečným jádrem.
