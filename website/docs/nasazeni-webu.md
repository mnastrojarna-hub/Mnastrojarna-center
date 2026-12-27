# Automatické nasazení webu

Push do výchozí větve `claude/cnc-sales-os-ai-cbR2f`, který mění `website/`, web sám nasadí. Nic se nikde nevyplňuje, žádné heslo k FTP v GitHubu není.

1. GitHub Action `.github/workflows/web-deploy.yml` zkontroluje typy, lint, překlady a pustí celý vitest (8 souběžných dílů); když cokoli spadne, nic se nevydá. Pak sestaví web (`npm run build:ftp`) a vydá ho jako release `web-<číslo>`: `manifest.json`, `pack-NNN.bin` a `mnastrojarna-web.zip` pro ruční nahrání.
2. Action zavolá `https://www.mnastrojarna.cz/nasazeni/?krok`. Skript na hostingu (`public/nasazeni/index.php`) si vydání stáhne z tohoto repozitáře, ověří SHA-256 každého souboru a změněné soubory vymění. Stránky mění až po datech, na která odkazují.
3. Action ověří, že `cad/cli/latest.json` na webu ukazuje novou verzi, a že stránka CADu a sdílení odpovídají. Jinak skončí chybou.

**Tři pokusy z různých strojů:** hosting některé adresy GitHubu nepouští (27. 12. 2026 dvakrát po sobě). Aktivaci proto dělají úlohy `nasadit1` až `nasadit3` (`website/scripts/web-nasadit.sh`), každá na jiném stroji; další se spustí, jen když se předchozí na web nedovolala. Když se nedovolá žádná, běh skončí chybou a stačí otevřít `…/nasazeni/?krok` odjinud. Agent to má udělat sám: vydání je v tu chvíli hotové a otestované, chybí jen poslední krok.

**Pojistka:** GitHub se na hosting občas nedovolá. Stránka proto po načtení sama zavolá `?krok=auto` (`src/components/web-update.tsx`), takže vydání nainstaluje i první návštěvník; nejvýš jedno hledání za 10 minut. Action v tom případě skončí chybou, ne úspěchem. Noční úloha po nasazení volá `?krok` také a výsledek ověří přes `?stav`.

**První nasazení je ruční (hotovo 25. 12. 2026):** nahrát jednou celý obsah `mnastrojarna-web.zip` (i tečkové soubory), aby se na web dostala složka `nasazeni/`.

- **Stav:** `https://www.mnastrojarna.cz/nasazeni/?stav` (`installed` = commit v gitu, `cli` = verze MNCADu).
- **Ruční spuštění:** GitHub → Actions → Nasazení webu → Run workflow, nebo opakovaně otevírat `…/nasazeni/?krok`, dokud `state` není `hotovo` / `aktualni`.
- **Návrat ke starší verzi:** revertovat commit a pushnout.
- **Přenáší se jen změny:** soubory se porovnají otiskem; stahují se jen balíky, ve kterých se něco změnilo, a na webu se přepíšou jen odlišné soubory.
- **Stará verze se maže:** soubory z předminulého automatického vydání hned, zbytky starých ručních nahrání starší než 7 dní ve složkách, které vyrábí jen sestavení (`_next/`, `cad/cli/<verze>/`, `vendor/<knihovna>-<verze>/`). Předchozí vydání zůstává, aby fungovaly právě otevřené stránky.
- **Co se nemaže:** data sdílených odkazů a neznámé soubory jinde na webu (mohly být nahrané ručně).
- **Bezpečnost:** adresa je veřejná, zdroj je ale v kódu napevno. Volání nejvýš spustí instalaci posledního vydání. Kdo má zápis do repozitáře, může změnit web – stejně jako u každého automatického nasazení.
- **Pravidlo pro Claude i Codex:** do výchozí větve pushovat jen práci s projitou bránou. Rozdělaná práce patří na vlastní větev.
