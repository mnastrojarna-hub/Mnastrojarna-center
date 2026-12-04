# Další režimy výplně a úkony v editoru řídicích bodů

## Výplň · režimy v jediném poddialogu TV-029

Pod evidovanou funkcí Výplň jsou tři druhy rozmístění. Na stejné desce 100 × 60 × 10 mm se zdrojem Ø4 v (50,30), obdélníkem 64 × 44 mm, roztečí 15 mm a okrajem 4 mm jsme myší naměřili následující výsledky. Výsledné otvory mají společný průměr a hloubku 10 mm. Všechny výsledky mají přesně platné těleso.

| Režim | Naměřený výsledek | Důkaz |
|---|---|---|
| Mřížka | 9 otvorů, tři řady po třech. Objem 58,869 cm³. | Vypln_mereni.json |
| Střídavě | 11 otvorů ve třech řadách po 4, 3 a 4. Krajní řady jsou posunuty o 7,5 mm v X a mají Y = 17,010 a 42,990 mm. Objem 58,618 cm³. | Stridave_panel.txt, Stridave_mereni.json |
| Kruhově | 9 otvorů. Jeden ve středu, 6 v prvním kruhu R15 a 2 ve výřezu druhého kruhu R30, v (76,564; 16,058) a (76,564; 43,942). Objem 58,869 cm³. | Kruhove_panel.txt, Kruhove_mereni.json |

Mřížka a Kruhově mají v tomto vstupu stejný počet děr i stejný objem. Rozdíl prokazují až naměřené souřadnice. Výsledky tří režimů rozšiřují důkaz pro TV-029. Nemění počet hlavních tlačítek.

## SURF-36 · úkony v editoru PL-023

Původní deník na řádku 359 a nativní porovnání surf.cv v MODELY.csv doložily bod [4,5] posunutý Z+5 a řadu V3 posunutou Z−2. SURF-36 v původním CHECKLIST.csv uváděl u zjemnění, řady U, odebrání a neplatných indexů „ZBÝVÁ“. Na pracovní kopii původního souboru byly nyní skutečně provedeny čtyři zkoušky.

| Úkon přímo v GUI | Očekávání a prokazatelný výsledek | Důkaz |
|---|---|---|
| Přidat posun řady U | Přidána U4 Z+6. Výška vzrostla z 22,580 na 24,342 mm a plocha všech povrchů z 8425,089 na 8435,309 mm². Přesná kontrola platná. | CV_U4_pridano.txt, CV_pred.json, CV_U4.json |
| Odebrat již zadanou řadu | Odebrána pouze U4 tlačítkem vedle jejího záznamu. Výška a povrch se vrátily přesně na původní zobrazené hodnoty, díl zůstal platný. | CV_U4_odebrano.txt, CV_bezU.json |
| Zjemnit síť bez předepsaného pohybu bodů | Po odebrání obou původních posunů v GUI se síť zjemnila z 8 × 9 na 12 × 14. Nezávislé načtení obou souborů STEP v Open CASCADE na F9 potvrzuje skutečnou změnu počtu řídicích bodů, zachování stupňů 7 × 8 a shodu tvaru na 441 místech s maximální odchylkou 1,65 × 10⁻¹² mm. | CV_sit_nastaveni.txt, CV_sit_pred.step, CV_sit_po.step, CV_zjemneni_STEP.json |
| Zadat neplatný index | Po zadání U99 v síti 12 × 14 a potvrzení se prvek nepostavil. CAD uvedl „Řada u 99 neexistuje (plocha má řady u 1–12).“ Do výsledku sestavení byl zapsán neplatný prvek, samotná dostupná geometrie zůstala platná. | CV_index_99_panel.txt, CV_index_99.json |

Obecný popisek editoru zmiňuje „stupeň 3“. V testované B-spline ploše původně vyššího stupně export potvrzuje zachování 7 × 8. V předběžných měřicích protokolech byl také odmítnut doprovodný neúplný příkaz „měřit plochy“, zatímco řádky s přesnou kontrolou, měřením celého tělesa a výstupem STEP se provedly. Pro ověření povrchu byla použita data těchto provedených kroků. Jedno zadání U99 dokládá tento konkrétní mezní případ.

Přidat a Odebrat jsou dvě různá tlačítka ovládající seznam posunů v rámci PL-023. Směr U, požadovaná hustota sítě a neplatný index jsou režim, parametr a validační scénář. Všechny jsou rozepsané v podrobném inventáři SURF-36 a nepřidávají se paušálně k 772 hlavním ID.
