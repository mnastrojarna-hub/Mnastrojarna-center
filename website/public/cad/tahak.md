# Tahák pro AI agenty – Mnástrojárna CAD

Pravidla (začni: zakázka začít model "název"): https://www.mnastrojarna.cz/cad/rezim-pro-agenty.md · návod: https://www.mnastrojarna.cz/cad/schema-pro-ai.md · `nápověda hledat záložky` · `prvek nápověda díra`
CLI: `mncad run skript.txt --out out` (`--strict`, `--formats step,pdf`, `--json`, `--timeout 300`, `--max-mem 2048`; /cad/cli/) · v prohlížeči `await window.mncad.run(text)`
Protokol MNCAD/1: ✗ chyba · ⚠ varování · ℹ poznámka · = výpis · D dokument · F soubor · O odkaz. mm a °, Z nahoru, `#` komentář, řádky a JSON lze míchat.
Příkazy spusť jako jeden skript. Úseky „Jinde:“ jsou samostatné příklady.

## Dokumenty a záložky
`nový díl "Deska"` · `nová sestava "Nástroj"` · `záložky` · `záložka "Deska"` (další řádky patří jí) – každý díl = záložka; sestava vkládá jen otevřené záložky (další vložení = další instance). Jinde: `zavřít záložku`
Velká sestava: všechny díly jako bloky `nový díl "…"`, pak v sestavě `vložit "…" v 100 0 0` pro každou instanci.

## Díl (záložka „Deska“)
`kvádr 100 60 12` · `skica XY: obdélník 30 18 roh 60 36` · `vazba pevně e1.c0` · `kóta délka e1.s0 30` → `vysunout 4 odebrat`
`zaoblit 2 hrany svislé` · `srazit 1 hrany horní` · `materiál 1.2379` · `proměnná t = 12` · úpravy: `upravit "Zaoblení 1" radius=3` · `potlačit "Sražení 1"` · `smazat poslední`
Jinde: `válec 20 30 v 50 30 12` · `skica XZ: obdélník 10 30 roh 0 0` → `rotovat 360 osa Z` · `pole kruhové 6 osa Z v 50 30 0` · `zrcadlit YZ` · `normálie M8x30` · `pružina tlačná d 2 De 20 L0 50 n 8` · `zpět` (jen mezi běhy, celý běh)

## Díry a závity
`díra 21 hloubka 8 dno ploché v 25 30` · `díra 9 skrz v 50 10` · `díra závit M8 hloubka 10 v 50 50` · `díra 6,8 skrz v 10 10 zahloubení 11 6,5` · `pole 2 rozteč 80 směr X` · `díra 16,5 skrz v 75 20` · `závit M18×1,5 délka 12 v 75 20 12 vnitřní`
Kontrola dílu: `stav` · `skica stav` · `měřit těleso` · `měřit díry` · `kontrola step`

## Sestava (záložka „Nástroj“)
`nový díl "Čep"` · `válec 20 30` · `materiál 1.0503` · `záložka "Nástroj"` · `vložit "Deska" v 0 0 0 ukotvit jako "D1"` · `vložit "Čep" v 25 30 40` · `sestava komponenta #2 přezdívka "K48" číslo "MN-2"` · `sestava komponenta "D1" číslo "MN-1"` · `sestava` (komponenty, počet) · `sestava plochy "K48"`
`sestava vazba souosost "K48" Ø20 "D1" Ø21` · `sestava vazba vzdálenost "K48" -Z "D1" horní hodnota 20` · `sestava vazby` · `kolize` · `kusovník` · `kontrola sestava`. Jinde: `sestava vazba kontakt "K48" -Z "D1" horní` · `sestava svar "K48" "D1" a3` (značka svaru)

## Pružiny a pohyb
`sestava pružina nová d 2 De 20 L0 35 n 6 mezi "D1" Ø21 "K48" spodní` („do děr vzoru“ = do všech děr) · `sestava pružiny`
`pohyb motor lineární vazba 2 20..12 krok 4 kolize` (vazba 2 = Vzdálenost; motor nejde na Kontakt) · `pohyb stav` · `pohyb dynamika čas 0,1 gravitace -Z` · `pohyb hmotnost "K48" 2,5` · `pohyb kinematika`
Šroub do díry až po dynamice (volný díl by spadl): `sestava šroub "D1" Ø9`. Jinde: `pohyb motor rotační "K48" 0..360 krok 5`

## Výkres (záložka dílu)
`záložka "Deska"` · `výkres A3 měřítko 1:1 pohledy přední,horní,iso` · `výkres řez XZ odsazení -30` (rovina Y = 30; bez odsazení leží na stěně) · `kótovat chytře funkční 100` · `výkres tolerance 100 ±0,05` · `výkres tolerance Ø21 H7`
`výkres dokótovat` (jinak export ✗) · `výkres razítko šablona=iso7200` · `výkres nepředepsané ISO 2768-mK` (+ drsnost, hrany: jinak export ✗) · `výkres razítko tvrdost="58 HRC" drsnost="Ra 3,2"` (do razítka; nad ním ≤ 5 řádků, plochy odkazem) · `výkres list nový "Detail"` · `kótovat nic` · `výkres detail přední v 25 8 poloměr 6` · `výkres kóta svisle pohled detail A 25 4 25 12` · `výkres stav vše` (Duplicity ⚠, Překryvy) · `výkres přepočítat` (po změně modelu) · `výkres export pdf vše` · `výkres ověřit výstup` (HOTOVO / PRACOVNÍ + otevřené body). Jinde (výkres sestavy): `výkres kusovník ano`

## Výstupy a odkazy
`uložit` · `export step` · `export skript` · `sdílet` · `odkaz` (⚠ share.stale → sdílet znovu) · v CLI `--formats step,pdf,dxf`, `--share`, `--live`. Jinde (úložiště): `sdílet dní 30` · `export step odkaz`

## 2D výkres
`2d nový "Profil"` · `2d čára 0,0 100,0 @0,50` · `2d kružnice 50,25 20` · `2d export dwg`

## Kontrola proti předloze
Jinde (CLI --files): `porovnat "ref.step"` · R12 `předloha "z.dwg"` · `předloha soupis` · `předloha kontrolní výkres` · `předloha položka P3 kóta a5` · `předloha protokol` · `výkres výkresy 1`

## Přísný režim a nápověda
`přísně` (každé ⚠ zastaví běh) · `přísně vyp` · `nápověda hledat pružina mezi díly` · `nápověda hledat pravidla výkresu` (R8–R22) · `nápověda tahák` · `nápověda hledat oříznout` · `nastavení výpis` · `analýza skrýt`
