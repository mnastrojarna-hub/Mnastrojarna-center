# Ověření tří závislostí na WebGL

Na pracovní kopii ukázkové příruby DN50 byl stejný pohled přepnut ručně, poté byl jako samostatný díl vytvořen zkušební pastorek.

* **ZO-014, Perspektiva — blokováno prohlížečem.** Po kliknutí na Perspektiva přepne CAD popisek z „mm · pravoúhlá“ na „mm · pravoúhlá (perspektiva jen ve WebGL)“. V části s modelem je vidět nadále stejná ortografická příruba. Snímky 01 a 02 a oba výpisy UI.
* **ZO-016, Mřížka a osy — blokováno prohlížečem.** Přepnuto do opačného stavu a zpět s pohledem i dílem na stejném místě. V ploše modelu ani v prostoru za ním nepřibyla žádná mřížka. V omezeních CAD výslovně uvádí, že softwarový náhled mřížku ani prostorové osy nekreslí. Rohový indikátor směru pohledu je jiná pomůcka. Snímky 02–04.
* **GEAR-UI-001, 3D náhled v generátoru — blokováno prohlížečem.** Čelní přímé kolo m=2, x=0,3, b=10. Tlačítko 3D náhled při 12 zubech vypsalo „Náhled 3D vyžaduje WebGL – vložit lze i tak.“ Po změně na 24 zubů grafika 2D i číselné údaje změnu zachytily (d z 24 na 48 mm, dₐ z 28,8 na 52,8 mm), avšak požadované 3D uvnitř dialogu se nezobrazilo. Samostatnou cestou Jako nový díl → Vytvořit vznikl model Ozubené kolo m2 z24, potvrzená stavba a náhled 11 900 trojúhelníků. Snímky 05–07.
