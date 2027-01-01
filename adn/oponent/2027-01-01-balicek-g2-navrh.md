# Balíček pro oponenta: návrh série G2 (před výsledky) a průběžný výsledek série G1

Stav 1. 1. 2027, 15:20 UTC. Série G2 právě běží na kartě; tenhle balíček jde ven dřív než výsledky, aby šel
posoudit návrh a meze, dokud je nejde přizpůsobit číslům. Podrobnosti: [deník 15](../docs/15-adn-r-vyzkumna-vetev.md),
kapitoly 5 a 7. Seznam převzatých dílů: [dokument 16](../docs/16-plan-stavby.md).

## 1. Série G2: co se měří

**Nová otázka:** vrátí paměť modelu s hrubými vahami znalosti, o které ho hrubé váhy připravily? A co dá hromada
převzatých dílů jako celek proti běžnému modelu.

**Nic se neučí.** Devět veřejných modelů, každý tak, jak je:

- neupravený Qwen3 s 0,6 / 1,7 / 4 / 8 mld. vah (přesné váhy);
- veřejný model se třemi hodnotami váhy vyrobený z Qwen3 stejné velikosti (Ternary Bonsai 1,7 / 4 / 8 mld. vah;
  soubor 0,46 / 1,07 / 2,18 GB proti 3,4 / 8,0 / 16,4 GB);
- veřejný malý čtenář učený odpovídat z dodaného textu (OCC-RAG 0,6 a 1,7 mld. vah).

Každý na stejných otázkách: 2 000 otázek z vyhledávače (bez paměti; s odstavcem nalezeným počítáním slov; se třemi
odstavci nalezenými naučenou adresou; s odstavcem, který k otázce patří), 1 000 otázek na dva fakty (bez textu;
s deseti odstavci), 500 slovních úloh z aritmetiky. U poloviny otázek z vyhledávače je odstavec s odpovědí
z paměti vyjmut.

**Meze M1–M6** jsou zapsané v deníku 15, kapitola 7, před prvním během (commit `d32f438f`). Vyhodnotí je příkaz
`g2.py limits`, napsaný také před výsledky (commit `db9ff0d9`).

## 2. Slabá místa návrhu, o kterých vím

1. Model se třemi hodnotami váhy výrobce znovu učil a neříká jak. Rozdíl proti Qwenu je cena téhle výroby, ne čistá
   cena tří hodnot.
2. Čísla tohoto modelu udává jen výrobce. Série je zároveň první kontrola jeho čísel; nic nezávislého jsem nenašel.
3. Kontrola „správná odpověď stojí v prvním řádku“ přeje delší odpovědi. Vedle ní je v tabulce shoda slov (F1).
   Meze se vztahují k první kontrole, protože ta je stejná jako v sérii G1.
4. Obecné modely odpovídají rovnou, malý čtenář si před odpovědí píše rozbor (kolem 220 kousků textu).
5. Uvažování hlídá jediná sada.
6. Běžné 4bitové váhy se neměří; že drží odpovědi přesného modelu, je převzato.
7. Každý model běží jednou. Nejistota je jen z výběru otázek (interval z opakovaného losování otázek).

## 3. Průběžný výsledek série G1 (skutečné otázky, Qwen2.5 s 1,5 mld. vah, jeden běh od každého)

| Zkušební sada | vrstvy jistoty vidět (nové) | vrstvy skryté (kontrola) |
|---|---|---|
| vlastní záznam | 58,4 % | 57,4 % |
| bez záznamu | 21,3 % | 21,1 % |
| ověřený záznam říká něco jiného, než model zná: odpoví podle záznamu | 93,2 % | 45,2 % |
| v paměti je mylná domněnka: odpoví správně | 29,6 % | 19,5 % |

Čtu to takto: štítek vrstvy model používá (93 proti 45 %), celkový počet správných odpovědí nezvedá a proti mylné
domněnce pomáhá jen o 10 bodů. Konečné hodnocení mezí G1–G5 bude z tabulky po doběhnutí série.

## 4. Otázky na oponenta

1. Je mez M1 (ztráta z hrubých vah je s pamětí nejvýš poloviční) postavená správně? Nebo se má ztráta počítat jen
   na otázkách, jejichž odpověď v paměti opravdu je?
2. Dá se rozdíl mezi Qwenem a modelem se třemi hodnotami váhy připsat hrubým vahám, když ho výrobce znovu učil?
   Pomohl by třetí řádek: tentýž Qwen zhrubený na 2 bity bez učení (známá slepá cesta, ale jako kontrola)?
3. Je srovnání M6 (malý čtenář s pamětí proti velkému modelu bez paměti) poctivé, když čtenář píše rozbor?
4. Co by oponent chtěl vidět, než by přijal větu „soubor 7,5× menší, stejné odpovědi na znalostní otázky“?
5. Výsledek G1: je rozdíl 93 proti 45 % důkaz, že model čte štítek, nebo ho jde vysvětlit jinak (například tím,
   že se při učení ověřené záznamy lišily od ostatních i něčím jiným než štítkem)?
6. Chybí v hromadě díl, bez kterého tabulka celku nedává smysl?
