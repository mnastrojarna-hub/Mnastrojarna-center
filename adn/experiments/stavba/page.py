"""Builds the page with the charts and schemas (adn/docs/adn-r-stavba.html) from results/ and page_template.html.

Numbers come from results/line.csv and results/summary.csv (summary.py); the texts are here.

Usage: page.py OUT_HTML
"""

import csv, json, sys
from pathlib import Path

here = Path(__file__).parent
R = here / "results"
line = list(csv.DictReader(open(R / "line.csv")))
summary = list(csv.DictReader(open(R / "summary.csv")))
num = lambda v, d=1: f"{float(v):.{d}f}".replace(".", ",")

NAMES = {"SmolLM2-135M": "SmolLM2 135 mil.", "SmolLM2-360M": "SmolLM2 360 mil.", "SmolLM2-1.7B": "SmolLM2 1,7 mld.",
         "Qwen2.5-0.5B": "Qwen 0,5 mld.", "Qwen2.5-1.5B": "Qwen 1,5 mld.", "Qwen2.5-3B": "Qwen 3,1 mld."}
points = []
for r in line:
    short = r["model"].split("/")[-1]
    qwen = "Qwen" in short
    points.append(dict(kind="line" if qwen else "other", name=NAMES[short], note="obyčejný model, bez úpravy", mb=float(r["mb_at_16_bits"]),
                       correct=float(r["correct_pct"]), label=NAMES[short], left=qwen or short == "SmolLM2-1.7B", dy=-10 if qwen or short == "SmolLM2-360M" else 18))
for r in csv.DictReader(open(R / "line_qwen3.csv")):  # the newer generation of the same maker, measured the same way
    label = "Qwen3 " + {"Qwen3-0.6B": "0,6 mld.", "Qwen3-1.7B": "1,7 mld."}[r["model"].split("/")[-1]]
    points.append(dict(kind="other", name=label, note="obyčejný model novější generace, bez úpravy; měřen bez rozhovorové šablony", mb=float(r["mb_at_16_bits"]),
                       correct=float(r["correct_pct"]), label=label, left=False, dy=18))
for r in csv.DictReader(open(R / "line_bitnet.csv")):  # three values per weight learned from the start; its word table kept exact
    points.append(dict(kind="other", name="BitNet 2,4 mld. (tři hodnoty vah)", note="veřejný model se třemi hodnotami vah naučenými od začátku, bez úpravy; slovník uložen přesně",
                       mb=1070.0, correct=float(r["correct_pct"]), label="tři hodnoty vah", left=True, dy=-10))
SHORT = {"Qwen2.5-0.5B": "0,5 mld.", "Qwen2.5-1.5B": "1,5 mld.", "Qwen2.5-3B": "3,1 mld."}
KIND = {"compensated": "s vyrovnáváním chyb", "weighted": "vážená", "plain": "jednoduchá"}
mult, loss = {}, {}
for r in summary:
    if not r["file"].startswith("table_") or r["variant"] == "exact":
        continue
    k, kind = r["variant"].split(":")
    even, main = kind.startswith("even"), k == "16" and kind in ("compensated", "weighted")
    mult[r["model"], r["variant"]] = float(r["bytes_multiple_mmlu"])
    loss[r["model"], r["variant"]] = (float(r["megabytes"]), float(r["correct_pct"]))
    if kind in ("plain", "even"):  # shown in the journal, not on the chart
        continue
    points.append(dict(kind="even" if even else "adn", name=f"Qwen {SHORT[r['model']]} + " + ("obyčejná 4bitová mřížka" if even else f"tabulka {k}"),
                       note="rovnoměrná mřížka 16 hodnot s vyrovnáváním chyb (běžný postup)" if even else f"tabulka vah, {k} hodnot na řádek, {KIND[kind]}",
                       mb=float(r["megabytes"]), correct=float(r["correct_pct"]), multiple=float(r["bytes_multiple_mmlu"]),
                       label=f"{SHORT[r['model']]} + tabulka 16" if main else ("" if even else k), left=main, dy=-10 if main else 18))
m15, m3 = mult["Qwen2.5-1.5B", "16:compensated"], mult["Qwen2.5-3B", "16:weighted"]
span = f"{num(min(m15, m3))}×" if num(m15) == num(m3) else f"{num(min(m15, m3))}× až {num(max(m15, m3))}×"

CS = dict(zip("abstract_algebra anatomy astronomy business_ethics clinical_knowledge college_biology college_chemistry college_computer_science college_mathematics college_medicine college_physics computer_security conceptual_physics econometrics electrical_engineering elementary_mathematics formal_logic global_facts high_school_biology high_school_chemistry high_school_computer_science high_school_european_history high_school_geography high_school_government_and_politics high_school_macroeconomics high_school_mathematics high_school_microeconomics high_school_physics high_school_psychology high_school_statistics high_school_us_history high_school_world_history human_aging human_sexuality international_law jurisprudence logical_fallacies machine_learning management marketing medical_genetics miscellaneous moral_disputes moral_scenarios nutrition philosophy prehistory professional_accounting professional_law professional_medicine professional_psychology public_relations security_studies sociology us_foreign_policy virology world_religions".split(),
              "abstraktní algebra|anatomie|astronomie|etika v podnikání|klinické znalosti|biologie VŠ|chemie VŠ|informatika VŠ|matematika VŠ|medicína VŠ|fyzika VŠ|počítačová bezpečnost|fyzika pojmově|ekonometrie|elektrotechnika|matematika ZŠ|formální logika|fakta o světě|biologie SŠ|chemie SŠ|informatika SŠ|dějiny Evropy|zeměpis|stát a politika|makroekonomie|matematika SŠ|mikroekonomie|fyzika SŠ|psychologie SŠ|statistika|dějiny USA|světové dějiny|stárnutí|lidská sexualita|mezinárodní právo|právní věda|logické klamy|strojové učení|management|marketing|lékařská genetika|různé|morální spory|morální situace|výživa|filosofie|pravěk|účetnictví|právo v praxi|medicína v praxi|psychologie v praxi|vztahy s veřejností|bezpečnostní studia|sociologie|zahraniční politika USA|virologie|světová náboženství".split("|")))
fields = [dict(id=a, near=b.split(",")) for a, b in (x.split(":") for x in (R / "fields_qwen05_lineup.txt").read_text().strip().split(";"))]


def rows_of(name):
    """rows of a results CSV as dicts keyed by (model, what, stored cases)"""
    path = R / f"{name}.csv"
    return {(r["model"], r["what"], r["stored_cases"].split(".")[0]): r for r in csv.DictReader(open(path))} if path.exists() else {}


BIG_MB = 6171.9


def bar(rows, key, name, sub, kind):
    r = rows[key]
    mb, cheaper = float(r["megabytes"]), float(r.get("times_cheaper") or 1)
    cost = "paměť i výpočet 1× (laťka)" if kind == "line" and cheaper == 1 else f"paměť {num(BIG_MB / mb, 0)}× menší, výpočet {num(cheaper, 0)}× menší"
    return dict(name=name, sub=sub, kind=kind, correct=float(r["correct_pct"]), ci=float(r["ci95_points"]), cost=cost)


S135, Q05T, Q3, MINI = "HuggingFaceTB/SmolLM2-135M", "Qwen/Qwen2.5-0.5B=16:compensated", "Qwen/Qwen2.5-3B", "sentence-transformers/all-MiniLM-L6-v2"
news, requests, spam = rows_of("routine_news"), rows_of("routine_requests"), rows_of("routine_spam")
e_news, e_requests, e_spam = rows_of("encoder_news"), rows_of("encoder_requests"), rows_of("encoder_spam")
routine = [
    dict(name="Zprávy do 4 rubrik", note="Novinové zprávy (AG News). Žádný model se neučí. Směrový vektor zkrácený na 64 čísel je adresa do paměti vyřešených případů, hlasuje 16 nejbližších.", rows=[
        bar(news, (Q3, "alone, evened", ""), "Qwen 3,1 mld. sám", "jen podle zadání, bez příkladů", "line"),
        bar(news, (Q3, "memory short 64", "1000"), "Qwen 3,1 mld. + paměť 1 000 případů", "velký model se zkušeností", "line"),
        bar(news, (S135, "alone, evened", ""), "jádro 135 mil. samo", "bez paměti", "adn"),
        bar(news, (S135, "memory short 64", "100"), "jádro 135 mil. + paměť 100 případů", "", "adn"),
        bar(news, (S135, "memory short 64", "10000"), "jádro 135 mil. + paměť 10 000 případů", "", "adn"),
        bar(e_news, (MINI, "memory short 64", "10000"), "čtecí model 23 mil. + paměť 10 000 případů", "běžný malý nástroj na čtení, neumí psát", "adn")]),
    dict(name="Zákaznické požadavky (77 druhů)", note="Zprávy zákazníků banky (Banking77). U 77 tříd hlasování sousedů nestačí; směr čte naučená lineární vrstva (čtenář). Jádra se neučí.", rows=[
        bar(requests, (Q3, "reader", "10000"), "Qwen 3,1 mld. + čtenář", "velký model se stejnou zkušeností, 10 000 případů", "line"),
        bar(requests, (Q05T, "reader", "10000"), "Qwen 0,5 mld. s tabulkou vah + čtenář", "10 000 případů", "adn"),
        bar(requests, (S135, "reader", "10000"), "jádro 135 mil. + čtenář", "10 000 případů", "adn"),
        bar(requests, (S135, "reader", "1000"), "jádro 135 mil. + čtenář", "1 000 případů", "adn"),
        bar(requests, (S135, "memory short 64", "10000"), "jádro 135 mil., jen hlasování sousedů", "10 000 případů, bez čtenáře", "adn"),
        bar(e_requests, (MINI, "reader", "10000"), "čtecí model 23 mil. + čtenář", "běžný malý nástroj na čtení, 10 000 případů", "adn")]),
    dict(name="Spam v e-mailech", note="E-maily (Enron): spam, nebo běžná pošta. Paměť 5 000 případů, u velkého modelu 1 000.", rows=[
        bar(spam, (Q3, "alone, evened", ""), "Qwen 3,1 mld. sám", "jen podle zadání, bez příkladů", "line"),
        bar(spam, (Q3, "reader", "1000"), "Qwen 3,1 mld. + čtenář", "velký model se zkušeností, 1 000 případů", "line"),
        bar(spam, (S135, "memory short 64", "100"), "jádro 135 mil. + paměť 100 případů", "", "adn"),
        bar(spam, (S135, "reader", "5000"), "jádro 135 mil. + čtenář", "5 000 případů", "adn"),
        bar(spam, (Q05T, "reader", "5000"), "Qwen 0,5 mld. s tabulkou vah + čtenář", "5 000 případů", "adn"),
        bar(e_spam, (MINI, "memory short 64", "5000"), "čtecí model 23 mil. + paměť 5 000 případů", "běžný malý nástroj na čtení", "adn")]),
]

D = 64  # the schema below the gatekeeper is shifted down by this much
blocks = [
    dict(id="in", x=230, y=8, w=180, h=32, title="Vstup: text", status="good", what="Zpráva, otázka nebo zadání.", measured="—", next="—"),
    dict(id="gate", x=14, y=54, w=612, h=58, title="Vrátný: směr zprávy je adresa", lines=["malý čtecí model a čtenář směru; rutinu vyřídí z paměti případů, ostatní pošle dál"], status="good",
         what="První patro pyramidy. Zprávu přečte malý model a dá jí směrový vektor. Podle směru se pozná, jestli jde o něco, co už se řešilo. "
              "Pokud ano, odpověď se vezme z paměti vyřešených případů a nic dalšího se nepočítá.",
         measured="Tři úlohy třídění (rubriky, 77 druhů požadavků, spam): 90 až 97 % správně. Proti velkému modelu 21× méně výpočtu, když adresu dělá naše nejmenší jádro, "
                  "a 370× méně, když ji dělá malý čtecí model. Velký model bez zkušenosti má 73 až 80 %.",
         next="Zkouška na skutečné poště firmy (čeština): vícejazyčný čtecí model, paměť ze schválených e-mailů. Pak stejný postup pro psaní odpovědí: nejbližší vyřešený případ jako předloha."),
    dict(id="core", x=14, y=62 + D, w=412, h=262, title="Centrum řeči (jádro)", status="good",
         what="Jazykový model: text dovnitř, text ven. Píše odpovědi a řeší, co vrátný nezná. Základ pro stavbu je rodina Qwen, na váhu nejlepší ze změřených.",
         measured="Čára obyčejných modelů: 0,5 mld. vah 50 %, 1,5 mld. 64 %, 3,1 mld. 70 % v testu. Jiná rodina (SmolLM2 1,7 mld.) má 51 %: "
                  "stejně velký model, o 13 bodů horší. Jak dobře je jádro naučené, dělá rozdíl 3,5× v ceně.",
         next="Vlastní trénink na zpětné vazbě velkých modelů. Adresování naučit už v prvním kole, dodatečně přidat nejde."),
    dict(id="table", x=30, y=100 + D, w=186, h=92, title="1 Tabulka vah", lines=["16 hodnot na řádek,", "váha nese jen adresu", "šetří paměť"], status="good",
         what="Každý řádek vah má tabulku 16 hodnot. Váha už není číslo, ale 4bitová adresa do tabulky. Počet vah i výpočet zůstávají.",
         measured=f"Qwen 1,5 mld.: 3 087 → 798 MB, známka 64 → 60 %. Při stejné známce {num(m15)}× méně paměti. Qwen 3,1 mld.: 6 172 → 1 581 MB, 70 → 67 %, "
                  f"{num(m3)}×. Model 3,1 mld. s tabulkou je chytřejší než přesný model 1,5 mld. a zabírá polovinu. Výpočet tabulka nešetří. "
                  "Veřejný model se třemi hodnotami vah naučenými od začátku vychází na megabajty stejně. TABLE_TAUGHT",
         next="TABLE_NEXT"),
    dict(id="group", x=226, y=100 + D, w=186, h=92, title="2 Aktivní skupina", lines=["počítá se jen část", "neuronů střední vrstvy", "šetří výpočet"], status="warn",
         what="U každého slova se spočítá jen skupina neuronů, ostatní dostanou uložené číslo.",
         measured="S dokonalým výběrem stačí polovina neuronů beze ztráty, u modelu 0,5 i 1,5 mld., i když už má tabulku vah (60,5 % proti 60,7 %, výpočet 1,6× menší). "
                  "Čtvrtina už ztrácí 7 bodů. Žádná levná adresa nefunguje: naučený ukazatel 32 %, vypínače vrstvy 42 %, stejné neurony vždy 25 %, skupina pro obor 29 %.",
         next="Síť naučit řídkosti už při tréninku (neurony, které jsou většinou vypnuté). Na hotovou síť se levnou adresu nasadit nepodařilo žádným z pěti způsobů."),
    dict(id="out", x=30, y=214 + D, w=186, h=92, title="Výstupní vrstva", lines=["skóre pro každé slovo", "slovníku: 27 % výpočtu", "malého modelu"], status="crit",
         what="Poslední krok: každé ze 152 tisíc slov slovníku dostane skóre. U modelu 0,5 mld. je to 27 % všech násobení.",
         measured="Slovník rozdělený do 512 skupin podle směru; počítá se desetina slovníku. Správné slovo je uvnitř jen v 84 % případů, text se zhorší o 52 %. "
                  "Při třídění z paměti se výstupní vrstva nepočítá vůbec.",
         next="Menší slovník při vlastním tréninku nebo dvoustupňový výběr naučený s modelem."),
    dict(id="vector", x=226, y=214 + D, w=186, h=92, title="Směr = adresa", lines=["podle směru se volí", "skupina, tabulka,", "paměť i centrum"], status="warn",
         what="Každé slovo je uvnitř sítě vektor. Jeho směr má říct, kterou skupinu vah počítat, který záznam paměti číst a které centrum úkol dostane.",
         measured="Jako adresa do paměti případů směr funguje výborně (vrátný). Uvnitř sítě jako adresa skupiny vah zatím ne: 112 čísel místo 896 vybírá stejně špatně jako žádná adresa. "
                  "Směr se musí umět číst: naučená lineární vrstva přidá u 77 tříd 20 bodů proti hlasování sousedů. DEPTH_ADDRESS",
         next="Čtení směru učit společně se sítí (řídké neurony). Pro paměť případů stačí čtenář učený zvlášť, za minuty."),
    dict(id="mem", x=440, y=62 + D, w=186, h=262, title="3 Paměť", status="warn",
         what="Fakta a zkušenosti mimo váhy. Jádro je nevymýšlí, porovnává s nimi. Tři vrstvy podle jistoty.",
         measured="Paměť vyřešených případů čtená adresou: funguje (vrátný). 10 000 případů zabere 1,3 MB. "
                  "Encyklopedie vložená jako text před otázku: škodí, −3,9 a −4,7 bodu u modelů 0,5 a 1,5 mld., a stojí 2,7× víc výpočtu. MEMORY_TEXT",
         next="Fakta ukládat krátce a přesně (vzorec + odkaz) a číst adresou, ne jako přilepený text."),
    dict(id="m1", x=454, y=100 + D, w=158, h=58, title="Pravdy", lines=["jen ke čtení"], status="none",
         what="Strojově ověřitelné záznamy: důkaz, který projde Leanem; konstanty z oficiální tabulky. Zápis: vzorec + odkaz.", measured="Návrh, neměřeno.",
         next="Zkouška: přebije nižší vrstva vyšší? Má být nula případů."),
    dict(id="m2", x=454, y=170 + D, w=158, h=58, title="Znalosti a případy", lines=["přepisovatelné"], status="good",
         what="Zákony, normy, fakta, která mohou zastarat, a případy potvrzené člověkem. Každý záznam má zdroj a datum.",
         measured="Případy popsané člověkem: 100 případů stačí, aby nejmenší jádro předběhlo 23× větší model bez zkušenosti. Křivka ještě roste i po 10 000 případech. "
                  "Paměť textů oboru (5,8 mil. slov, 95 MB): malý model s ní píše text zpráv stejně dobře jako třikrát větší model bez ní.",
         next="Zkouška: změní přepsaný záznam odpověď bez učení? U paměti případů ano z principu, změřit na skutečných datech."),
    dict(id="m3", x=454, y=240 + D, w=158, h=58, title="Domněnky", lines=["mění se průběžně"], status="warn",
         what="Hypotézy, pracovní závěry a případy, které popsal velký model a člověk je ještě nepotvrdil.", measured="TAUGHT_MEASURED", next="Pravidlo povýšení: domněnka se stane znalostí po potvrzení člověkem nebo strojovou kontrolou."),
    dict(id="writer", x=440, y=346 + D, w=186, h=70, title="Zapisovatel", lines=["velký model přes API,", "jen ověřená fakta"], status="none",
         what="Zvláštní agent, který dělá rešerši a zapisuje do paměti. Jádro do první vrstvy nezapisuje nikdy.",
         measured="Návrh. Pravidlo: do první vrstvy smí jen to, co ověří stroj; co neprojde, jde do druhé.", next="Postavit po ověření čtení z paměti faktů."),
    dict(id="centres", x=14, y=346 + D, w=412, h=84, title="Odborná centra (fáze B)", lines=["mnoho malých sítí seřazených podle příbuznosti oborů;", "na úkol pracuje jen několik; rostou, kde je přetíženo"], status="none",
         what="Malé přídavné sítě pro obory, navazující na centrum řeči.",
         measured="Mapa oborů existuje už v hotovém modelu: příbuzné obory používají podobné neurony (podobnost 0,42 proti 0,0 u nepříbuzných). "
                  "Jedna pevná skupina vah na obor ale nefunguje (29 % v testu). 68 % nejpoužívanějších neuronů je společných všem oborům.",
         next="Centra dělit podle naučené mapy, ne podle lidských názvů oborů. Vrátný učený společně."),
    dict(id="hemi", x=14, y=452 + D, w=412, h=70, title="Dvě hemisféry (fáze B)", lines=["optimista a pesimista se dohodnou; kritici kroků"], status="warn",
         what="Stejná zpráva jde dvěma malým modelům, které se přou.",
         measured="V malém změřeno: dva modely chybují na stejných otázkách a zprávách, i když jsou z různých rodin (u třídění oba špatně u 5 % zpráv; nezávisle by to bylo 0,8 %). "
                  "Shoda dvou je dobrý ukazatel jistoty (96,5 % správně, když se shodnou), ale druhý model přidá nanejvýš 1,6 bodu.",
         next="Hodnotitel má mít jinou informaci než řešitel: nástroj, výpočet, simulace, Lean, člověk. Měřit cenou za správnou odpověď proti jednomu modelu dvojnásobné velikosti."),
    dict(id="teach", x=440, y=452 + D, w=186, h=70, title="Velký model", lines=["učitel a řešitel", "výjimek"], status="warn",
         what="Poslední patro pyramidy. Dostane jen to, co si nižší patra netroufnou. Jeho odpovědi se ukládají do paměti, takže příště je vyřídí vrátný. Při tréninku jádra dává zpětnou vazbu.",
         measured="Pyramida na rutině: vrátný vyřídí 91 % požadavků, zbytek velký model; známka stejná jako u velkého modelu samotného, výpočet 7× menší. "
                  "Pyramida na zkouškových otázkách nešetří: malý model jistě zvládne jen 7 až 9 % a vyjde to o 9 až 32 % dráž.",
         next="Ověřit podmínky poskytovatelů k učení na jejich výstupech. První kolo tréninku jádra na grafické kartě."),
    dict(id="outp", x=230, y=548 + D, w=180, h=32, title="Výstup: text", status="good", what="Odpověď.", measured="—", next="—"),
]
arrows = ["M320,40 L320,52", "M220,112 L220,124", "M533,112 L533,124", f"M426,{190 + D} L438,{190 + D}", f"M220,{324 + D} L220,{344 + D}", f"M220,{430 + D} L220,{450 + D}",
          f"M320,{522 + D} L320,{546 + D}", f"M533,{346 + D} L533,{326 + D}", f"M440,{487 + D} L428,{487 + D}"]

setups = [
    dict(name="1: Rutina z paměti", status="good", blocks=["in", "gate", "mem", "m2", "m3", "teach", "outp"],
         text="Změřeno na třech úlohách třídění. Opakovanou práci vyřídí vrátný z paměti vyřešených případů; velký model dostane jen výjimky.",
         steps=["Zprávu přečte malý model. Výsledek je jeden vektor.", "Směr vektoru je adresa do paměti případů. Čtenář směru nebo 16 nejbližších případů určí třídu a jistotu.",
                "Jistá odpověď jde rovnou ven. To je 9 zpráv z 10.", "Nejistá zpráva jde k velkému modelu nebo k člověku.",
                "Jeho odpověď se uloží jako nový případ: nejdřív do domněnek, po potvrzení člověkem do znalostí. Příště ji vyřídí vrátný."],
         rows=[["Výpočet", "21× menší s naším nejmenším jádrem, 370× s malým čtecím modelem; pyramida přesně na známku velkého modelu 7×"], ["Paměť", "23× až 130× menší"],
               ["Úspěšnost", "90 až 97 %; velký model bez zkušenosti 73 až 80 %"], ["Trénink", "žádný trénink jádra; čtenář se učí minuty na procesoru"],
               ["Platí pro", "práci, která se opakuje. Úspora celku závisí na podílu rutiny: při 90 % asi 7×, při 97 % asi 13×."]]),
    dict(name="2: Jádro s tabulkou vah a pamětí zkušeností", status="good", blocks=["in", "core", "table", "mem", "m2", "outp"],
         text="Změřeno na zkouškových otázkách (znalosti) a na textu zpráv (psaní v oboru). Místo malého přesného modelu větší model s tabulkou vah; vedle něj paměť textů oboru čtená adresou.",
         steps=["Vezme se hotový model o třídu větší, než by se vešel.", "Každý řádek vah dostane tabulku 16 hodnot; chyba se přitom vyrovnává na dalších vahách.",
                "Váhy se uloží jako 4bitové adresy. Model je 3,9× menší a ztratí 3 až 4 body.", "Protože je o třídu větší, je i tak chytřejší než malý přesný model stejné velikosti.",
                "Při psaní se u každého slova podívá do paměti textů oboru: adresa jsou poslední slova nebo směrový vektor. Čtení nestojí průchod modelem."],
         rows=[["Psaní textu oboru", "6× až 7× méně paměti a 2× méně výpočtu při stejné kvalitě jako obyčejný model (Qwen 1,5 mld. s tabulkou a pamětí = obyčejný Qwen 3,1 mld.)"],
               ["Znalosti: paměť", f"{span} menší při stejné známce; na disku po zabalení adres 3,4×"], ["Znalosti: výpočet", "žádná úspora; při stejné známce asi 1,4× víc než obyčejný model"],
               ["Příklad", "Qwen 3,1 mld. s tabulkou: 1,6 GB a 67 %. Přesný Qwen 1,5 mld.: 3,1 GB a 64 %."], ["Trénink", "není potřeba"], ["Strop dnes", "SETUP2_CEILING"]]),
    dict(name="3: Cílová stavba", status="none", blocks=[],
         text="Všechny díly dohromady jako pyramida o třech patrech. Co dnešní měření říká: adresu je třeba učit, a to buď zvlášť (vrátný, čtenář), nebo společně se sítí (skupiny vah).",
         steps=["Vrátný s pamětí případů vyřídí rutinu (změřeno).", "Jádro s tabulkou vah napíše odpověď nebo vyřeší, co vrátný nezná (tabulka změřena; aktivní skupina jen se stropem).",
                "Fakta bere jádro z paměti ve třech vrstvách; zapisuje je zvláštní agent (návrh).", "Velký model řeší výjimky a učí: jeho odpovědi jdou do paměti, jeho zpětná vazba do tréninku jádra (zčásti změřeno)."],
         rows=[["Paměť", "jádro: dnes 2,8× u znalostí a 6× až 7× u psaní textu oboru; cíl 5× u znalostí s tabulkou učenou uvnitř"], ["Výpočet", "rutina 20× a víc; u znalostí strop dnešní sítě 1,6×, víc jen se sítí naučenou řídkosti"],
               ["Znalosti", "paměť ve třech vrstvách, zapisuje zvláštní agent"], ["Trénink", "nutný pro jádro, na grafické kartě; základ Qwen, zpětná vazba od velkých modelů"]]),
]
combos = [
    ["vrátný × paměť vyřešených případů", "3 úlohy třídění", "90 až 97 % správně při 21× až 370× menším výpočtu než velký model", "good"],
    ["vrátný × velký model (pyramida na rutině)", "požadavky 77 druhů, spam", "stejná úspěšnost jako velký model se zkušeností (90,8 % a 97,5 %), výpočet 7× menší; vrátný vyřídí 91 % zpráv. S malým čtecím modelem jako vrátným 11× (spam, 96,9 %)", "good"],
    ["malý model × velký model (pyramida na zkouškových otázkách)", "Qwen 0,5 → 1,5 → 3,1 mld.", "nešetří: o 9 až 32 % dráž při stejné známce; malý model si je jistý a má pravdu jen u 7 až 9 % otázek", "crit"],
    ["paměť případů × popisky od velkého modelu místo člověka", "WHERE_TAUGHT", "COMBO_TAUGHT", "warn"],
    ["tabulka vah × paměť případů", "jádro 135 mil., rubriky", "COMBO_TABLE_MEMORY", "good"],
    ["mělké čtení × paměť případů", "jádro 135 mil., rubriky", "COMBO_DEPTH_MEMORY", "warn"],
    ["tabulka vah × větší jádro", "Qwen, test z 57 oborů", f"{span} méně paměti při stejné známce", "good"],
    ["tabulka vah × aktivní skupina (dokonalý výběr)", "Qwen 1,5 mld.", "skládají se beze ztráty navíc: 60,5 % proti 60,7 %, paměť 3,9× a výpočet 1,6× menší než přesný model; bez levné adresy jen strop", "warn"],
    ["tabulka vah × doučení učitelem", "Qwen 0,5 mld., 8 hodnot", "COMBO_TUNE", "warn"],
    ["hloubka podle potřeby × znalostní jádro", "Qwen 1,5 mld.", "odpověď vzniká až ve 22. až 24. vrstvě z 28; dřívější zastavení ušetří nanejvýš 12 % výpočtu za 0,7 bodu", "crit"],
    ["paměť z encyklopedie jako text × jádro", "Qwen 0,5 a 1,5 mld.", "škodí: −3,9 a −4,7 bodu, výpočet 2,7× větší", "crit"],
    ["paměť čtená směrovým vektorem × jádro", "Qwen 0,5 mld., text zpráv a encyklopedie", "pomáhá: text zpráv o 5,2 % lépe za 79 MB (600 tisíc záznamů), encyklopedie o 3,0 %; roste s počtem záznamů; adresa zkrácená z 896 na 64 čísel skoro beze ztráty", "warn"],
    ["tabulka vah × paměť zkušeností (psaní textu oboru)", "Qwen 0,5 a 1,5 mld., text zpráv", "Qwen 1,5 mld. s tabulkou a pamětí (892 MB) píše text zpráv stejně dobře jako obyčejný Qwen 3,1 mld. (6 172 MB): 6,9× méně paměti, 2× méně výpočtu; o patro níž 5,8× a 2,1×", "good"],
    ["skupina vah × obor", "Qwen 0,5 mld.", "pevná skupina na obor: 29 % v testu, skoro hádání", "crit"],
    ["směrový vektor × výstupní vrstva", "Qwen 0,5 mld.", "desetina slovníku: správné slovo uvnitř jen v 84 %", "crit"],
    ["dva malé modely vedle sebe × paměť případů (hemisféry v malém)", "požadavky, 77 druhů", "chybují na stejných zprávách i z různých rodin (oba špatně u 4,9 %, nezávisle by to bylo 0,8 %); shoda dvou = 96,5 % správně; druhý model přidá nanejvýš 1,6 bodu", "warn"],
    ["dva modely × rozhodčí (druhý názor)", "Qwen a SmolLM2", "modely chybují na stejných otázkách; druhý názor přidá tolik co model, který hádá", "warn"],
    ["odborná centra × hemisféry × kritici", "—", "fáze B", "none"],
]
patterns = [
    "<b>Zkušenost poráží velikost, a to tolik, kolik se práce opakuje.</b> Třídění (zpráva se opakuje celá): 21× až 370×. Psaní textu oboru (opakují se obraty): 6× až 7× v paměti a 2× ve výpočtu. Text encyklopedie: 3 %. Zkouškové otázky: nic. U každé nové úlohy nejdřív změřit, kolik se v ní opakuje.",
    "<b>Adresa se musí učit.</b> Hlasování sousedů stačí u 4 tříd, u 77 ne; naučený čtenář směru přidá 20 bodů. Model učený na čtení (23 mil. vah) dělá lepší adresu než jádro 3,1 mld. "
    "Uvnitř sítě totéž: levné neučené adresy skupin vah selhaly všechny.",
    "<b>Pyramida šetří jen tam, kde většina práce končí dole.</b> Rutina: 91 % zpráv vyřídí první patro. Zkouškové otázky: 7 až 9 %. Hranice je poměr ceny malého a velkého modelu.",
    "<b>Žák může předčít učitele.</b> PATTERN_TAUGHT",
    "<b>Modely chybují na stejných otázkách, i když jsou z různých rodin.</b> Dva různé malé modely se u třídění mýlí společně u 5 % zpráv; nezávisle by to bylo 0,8 %. Druhý názor má cenu jen od hodnotitele s jinou informací: nástroj, výpočet, simulace, člověk.",
    "<b>Vložený text ruší.</b> Pasáže z encyklopedie před otázkou zhoršily oba modely. Paměť pomáhá, když je přesná, krátká a čtená adresou.",
    "<b>Jak je model naučený, dělá 3,5×.</b> SmolLM2 s 1,7 mld. vah má stejnou známku jako Qwen s 0,5 mld. Trénink je páka stejně velká jako všechny úpravy znalostního jádra dohromady.",
    "<b>Větší síť s hrubou tabulkou poráží menší přesnou.</b> Platí na starých i současných modelech, při stejné paměti. Tři hodnoty naučené od začátku vycházejí na megabajty stejně jako 16 hodnot nasazených dodatečně.",
    "<b>Několik velkých vah nese většinu práce.</b> Tabulka, která je zanedbá, zhorší nejmenší model o 150 % místo 27 %. Běžná rovnoměrná mřížka je proto horší než tabulka hodnot.",
    "<b>Polovina neuronů stačí, jen se neví která.</b> Dokonalý výběr poloviny je beze ztráty na GPT-2 i na Qwenu, i s tabulkou vah. Levné adresy na současném modelu selhávají všechny.",
    "<b>Čím lépe naučená síť, tím méně volného místa.</b> Na starém GPT-2 hrubé adresy částečně fungovaly, na Qwenu ne. Totéž u tabulky: malý současný model snese méně.",
    "<b>Obory mají v síti mapu, ale společné jádro je větší.</b> Fyzika, chemie a matematika na jednom konci, právo a management na druhém. 68 % nejpoužívanějších neuronů sdílejí i nepříbuzné obory.",
    "<b>Dva teploměry se mezi rodinami neshodnou.</b> SmolLM2 360 mil. předpovídá text líp než Qwen 0,5 mld., ale na otázky jen hádá. Inteligenci měří otázky.",
    "PATTERN_DEPTH",
]
best = max(float(e_news[MINI, "memory short 64", "10000"]["times_cheaper"]), float(e_requests[MINI, "reader", "10000"]["times_cheaper"]))
data = dict(stamp="Stav k 1. 1. 2027. Měřeno na 4 procesorových jádrech bez grafické karty. Známka = podíl správných odpovědí v testu 1 140 otázek z 57 oborů. Třídění: 1 000 zkušebních zpráv na úlohu.",
            verdict="VERDICT", tiles=[["21× až 370×", "méně výpočtu při rutinním třídění než velký model, při stejné nebo lepší úspěšnosti (vrátný s pamětí případů)"],
                                      ["6× až 7×", "méně paměti a 2× méně výpočtu při stejné kvalitě psaní textu oboru (tabulka vah + paměť zkušeností)"],
                                      [f"{num(m15)}×", "méně paměti při stejné známce ze znalostí (tabulka vah, model 1,5 mld. vah)"],
                                      ["7 až 9 %", "zkouškových otázek zvládne malý model jistě; na těžkých otázkách pyramida nešetří"]],
            chartNote="Číslo u oranžového bodu je počet hodnot v tabulce u modelu 0,5 mld. Šedý kroužek je běžná 4bitová mřížka pro srovnání.", points=points, routine=routine, blocks=blocks, arrows=arrows, setups=setups, combos=combos, fields=fields, cs=CS, patterns=patterns)
text = json.dumps(data, ensure_ascii=False)
for key, value in json.loads((R / "page_texts.json").read_text()).items():
    assert key in text, key
    text = text.replace(key, value)
Path(sys.argv[1]).write_text((here / "page_template.html").read_text().replace("/*DATA*/null", text))
print("points", len(points), "fields", len(fields), "bytes", len(text))
