# Rozsah samostatného 2D editoru

**Výkresový editor má v registru 772 příkazů vlastní oddíl s 235 ID.** Podrobný checklist uvádí 1 569 jeho řádků s prefixem 2D včetně kroků, konfigurací a okrajových případů. V samostatné textové konzoli tohoto editoru bylo napočítáno 100 pojmenovaných příkazů. Hlavní textová nabídka modeláře má vlastní soupis.

Při opětovné inventuře byl v MN CADu 4. 12. 2026 založen nový samostatný 2D výkres. V jeho sedmi kartách bylo pozorováno 110 pojmenovaných tlačítek pásu a společná volba aktuální hladiny. Rozpad podle karet: Kreslení 16, Úpravy 31, Hladiny 11, Poznámky 24, Bloky 10, Rozvržení 8, Výstup 10. U každého tlačítka se podařilo najít jedno nebo více původních ID. V počtu tlačítek jsou i rozbalovací skupiny a dvě cesty k vložení textu. [MAPA_PASU_2D.csv](MAPA_PASU_2D.csv) je přehled popisků a odpovídajících ID. [pasy.json](pasy.json) uchovává znění živého rozhraní.

V prověřených podnabídkách jsou **čtyři funkčně odlišitelné postupy s novým přímým důkazem**, které dosud chyběly jako samostatný výsledek ve zkráceném registru. Tři mají starší detailní řádek, opakování posledního příkazu z kontextové nabídky nemá jmenný řádek ani v něm. [DOPLNENI_2D.csv](DOPLNENI_2D.csv) uvádí vstupy, výsledky a názvy přiložených projektů. Tato nová zkouška zalomené kóty se vztahuje na nativní model, předchozí vady DXF zůstávají platné pro dokumentovaná předání.

Přezkoumány byly i rozbalovací nabídky křivek, řazení, šrafy, úklidu, založení listu, exportu DWG/DXF, výřezů, kontextové menu po vybrání úsečky a panely stylů, tisku a stránky. Pokrytí pásu je přesně vymezené. Jde o výběr kontextů a podnabídek, další kombinace stavů v dalších dialozích mohou obsahovat další skutečně odlišné funkce.
