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
    cost = "6 172 MB; násobení 1× (velký model)" if kind == "line" and cheaper == 1 else f"{num(mb, 0)} MB; násobení {num(cheaper, 0)}× méně než velký model"
    return dict(name=name, sub=sub, kind=kind, correct=float(r["correct_pct"]), ci=float(r["ci95_points"]), cost=cost)


control = {(r["task"], r["reads"].split()[0], r["stored_cases"]): r for r in csv.DictReader(open(R / "control.csv"))}


def plain(task, reads, n):
    """the control with no neural network (control.py)"""
    r = control[task, reads, str(n)]
    return dict(name="bez neuronové sítě: počítání " + ("slov a dvojic slov" if reads == "words" else "skupin písmen"), sub="jedna lineární vrstva nad počty, " + f"{n:,}".replace(",", " ") + " případů", kind="ctl",
                correct=float(r["correct_pct"]), ci=float(r["ci95_points"]), cost=f"{num(r['megabytes'], 0)} MB; {num(float(r['microseconds_per_item']) / 1000, 2)} ms na zprávu")


S135, Q05T, Q3, MINI = "HuggingFaceTB/SmolLM2-135M", "Qwen/Qwen2.5-0.5B=16:compensated", "Qwen/Qwen2.5-3B", "sentence-transformers/all-MiniLM-L6-v2"
news, requests, spam, news_eq = rows_of("routine_news"), rows_of("routine_requests"), rows_of("routine_spam"), rows_of("routine_news_taught")
e_news, e_requests, e_spam = rows_of("encoder_news"), rows_of("encoder_requests"), rows_of("encoder_spam")
routine = [
    dict(name="Zprávy do 4 rubrik", note="Novinové zprávy (AG News), 1 000 zkušebních zpráv. Žádný model není upravený ani se neučí; u modelů je směrový vektor adresa do paměti vyřešených případů a hlasuje 16 nejbližších. "
         "Zelený pruh je kontrola oponenta: žádná neuronová síť, jen počty slov a jedna lineární vrstva. Třídí stejně dobře.", rows=[
        plain("news", "words", 10000),
        bar(e_news, (MINI, "memory short 64", "10000"), "čtecí model 23 mil. + paměť 10 000 případů", "běžný malý nástroj na čtení, neumí psát", "adn"),
        bar(news, (S135, "memory short 64", "10000"), "jádro 135 mil. + paměť 10 000 případů", "nejmenší model, který umí psát", "adn"),
        bar(news, (S135, "memory short 64", "100"), "jádro 135 mil. + paměť 100 případů", "", "adn"),
        bar(news, (S135, "alone, evened", ""), "jádro 135 mil. samo", "bez paměti", "adn"),
        bar(news_eq, (Q3, "reader", "3000"), "Qwen 3,1 mld. + čtenář, 3 000 případů", "velký model se zkušeností; se stejnými 3 000 případy má jádro 135 mil. 89,0 %", "line"),
        bar(news, (Q3, "alone, evened", ""), "Qwen 3,1 mld. sám", "jen podle zadání, bez příkladů", "line")]),
    dict(name="Zákaznické požadavky (77 druhů)", note="Zprávy zákazníků banky (Banking77), 10 000 případů pro všechny. U 77 tříd hlasování sousedů nestačí; směr čte naučená lineární vrstva (čtenář).", rows=[
        plain("requests", "groups", 10000),
        plain("requests", "words", 10000),
        bar(e_requests, (MINI, "reader", "10000"), "čtecí model 23 mil. + čtenář", "běžný malý nástroj na čtení", "adn"),
        bar(requests, (Q05T, "reader", "10000"), "Qwen 0,5 mld. s tabulkou vah + čtenář", "", "adn"),
        bar(requests, (S135, "reader", "10000"), "jádro 135 mil. + čtenář", "", "adn"),
        bar(requests, (S135, "memory short 64", "10000"), "jádro 135 mil., jen hlasování sousedů", "bez čtenáře", "adn"),
        bar(requests, (Q3, "reader", "10000"), "Qwen 3,1 mld. + čtenář", "velký model se stejnou zkušeností", "line")]),
    dict(name="Spam v e-mailech", note="E-maily (Enron): spam, nebo běžná pošta. Malé modely a kontrola mají 5 000 případů, velký model jen 1 000; srovnání tu tedy není rovné. "
         "Se stejnými 800 případy: velký model 98,1 %, jádro 360 mil. 96,1 %, jádro 135 mil. 93,8 %, čtecí model 94,1 %.", rows=[
        plain("spam", "words", 5000),
        plain("spam", "words", 1000),
        bar(e_spam, (MINI, "memory short 64", "5000"), "čtecí model 23 mil. + paměť 5 000 případů", "běžný malý nástroj na čtení", "adn"),
        bar(spam, (S135, "reader", "5000"), "jádro 135 mil. + čtenář", "5 000 případů", "adn"),
        bar(spam, (Q05T, "reader", "5000"), "Qwen 0,5 mld. s tabulkou vah + čtenář", "5 000 případů", "adn"),
        bar(spam, (Q3, "reader", "1000"), "Qwen 3,1 mld. + čtenář", "velký model, 1 000 případů", "line"),
        bar(spam, (Q3, "alone, evened", ""), "Qwen 3,1 mld. sám", "jen podle zadání, bez příkladů", "line")]),
]

D = 64  # the schema below the gatekeeper is shifted down by this much
blocks = [
    dict(id="in", x=230, y=8, w=180, h=32, title="Vstup: text", status="good", what="Zpráva, otázka nebo zadání.", measured="—", next="—"),
    dict(id="gate", x=14, y=54, w=612, h=58, title="Vrátný: směr zprávy je adresa", lines=["malý čtecí model a čtenář směru; známé případy vyřídí z paměti, ostatní pošle dál"], status="warn",
         what="První patro pyramidy. Zprávu přečte malý model a dá jí směrový vektor. Podle směru se pozná, jestli jde o něco, co už se řešilo. "
              "Pokud ano, odpověď se vezme z paměti vyřešených případů a nic dalšího se nepočítá.",
         measured="Tři úlohy třídění (rubriky, 77 druhů požadavků, spam): 90 až 97 % správně. Stejně dobře ale třídí i počítání slov bez neuronové sítě (90 %, 98 %, 91 %), a levněji. "
                  "Není to tedy úspora ADN-R, je to známý postup. Pyramida stojí c + (1 − p): cena malého modelu děleno cenou velkého, plus podíl zpráv, které jdou k velkému.",
         next="Vrátného použít tam, kde nejlevnější kontrola nestačí: u otázek, kde rozhoduje, jestli odpověď už stojí v ověřené paměti."),
    dict(id="core", x=14, y=62 + D, w=412, h=262, title="Centrum řeči (jádro)", status="good",
         what="Jazykový model: text dovnitř, text ven. Píše odpovědi a řeší, co vrátný nezná. Základ pro stavbu je rodina Qwen, na váhu nejlepší ze změřených.",
         measured="Čára obyčejných modelů: 0,5 mld. vah 50 %, 1,5 mld. 64 %, 3,1 mld. 70 % v testu. Jiná rodina (SmolLM2 1,7 mld.) má 51 %: "
                  "stejně velký model, o 13 bodů horší. Jak dobře je jádro naučené, dělá rozdíl 3,5× v ceně.",
         next="Vlastní trénink na zpětné vazbě velkých modelů. Adresování naučit už v prvním kole, dodatečně přidat nejde."),
    dict(id="table", x=30, y=100 + D, w=186, h=92, title="1 Tabulka vah", lines=["16 hodnot na řádek,", "váha nese jen adresu", "šetří paměť"], status="good",
         what="Každý řádek vah má tabulku 16 hodnot. Váha už není číslo, ale 4bitová adresa do tabulky. Počet vah i výpočet zůstávají.",
         measured=f"Qwen 1,5 mld.: 3 087 → 798 MB, známka 64 → 60 %. Dopočet z čáry: asi {num(m15)}× méně paměti při stejné známce (odhad, ne změřená rovnost). Proti běžnému zmenšení na 4 bity je tabulka lepší jen málo (+2,5 bodu, nejistota ±3,1). Qwen 3,1 mld.: 6 172 → 1 581 MB, 70 → 67 %, "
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
         what="Fakta a zkušenosti mimo váhy. Jádro je nevymýšlí, porovnává s nimi. Tři vrstvy podle jistoty. V plánu výzkumné větve je paměť druhá hemisféra: má jinou informaci než model.",
         measured="Encyklopedie vložená jako text před otázku: škodí, −3,9 a −4,7 bodu u modelů 0,5 a 1,5 mld., a stojí 2,7× víc výpočtu. MEMORY_TEXT",
         next="Změřit na skutečných otázkách: kolik odpovědí paměť opraví, kolik vymyšlených odpovědí zastaví, a zvlášť na otázkách, které se v paměti neopakují."),
    dict(id="m1", x=454, y=100 + D, w=158, h=58, title="Pravdy", lines=["jen ke čtení"], status="none",
         what="Strojově ověřitelné záznamy: důkaz, který projde Leanem; konstanty z oficiální tabulky. Zápis: vzorec + odkaz.", measured="Návrh, neměřeno.",
         next="Zkouška: přebije nižší vrstva vyšší? Má být nula případů."),
    dict(id="m2", x=454, y=170 + D, w=158, h=58, title="Znalosti a případy", lines=["přepisovatelné"], status="warn",
         what="Zákony, normy, fakta, která mohou zastarat, a případy potvrzené člověkem. Každý záznam má zdroj a datum.",
         measured="Paměť případů u třídění funguje (sto případů zvedne nejmenší jádro z 69 na 82 %), ale dorovná ji i kontrola bez sítě. "
                  "Paměť textů oboru (5,8 mil. slov, 95 MB): u zpráv, jejichž kus v paměti stojí doslova, zlepší předpověď o 13 až 39 %; u nových zpráv jen o 1,4 až 4 %.",
         next="Zkouška: změní přepsaný záznam odpověď bez učení? U paměti případů ano z principu; změřit na otázkách."),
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
    dict(id="hemi", x=14, y=452 + D, w=412, h=70, title="Dvě hemisféry (fáze B)", lines=["model a paměť ověřených faktů; smyčka zpět přes model"], status="warn",
         what="Původně: stejná zpráva jde dvěma malým modelům, které se přou. Nově (myšlenka majitele): jedna hemisféra je model, druhá je paměť ověřených faktů, a odpověď jde přes model ještě jednou.",
         measured="Dva modely stejného druhu: chybují na stejných otázkách a zprávách, i když jsou z různých rodin (u třídění oba špatně u 5 % zpráv; nezávisle by to bylo 0,8 %). "
                  "Druhý model přidá nanejvýš 1,6 bodu. Paměť jako druhá hemisféra má jinou informaci než model; HEMI_MEASURED",
         next="Měřit na skutečných otázkách: správné odpovědi, vymyšlené odpovědi a cena proti jednomu většímu modelu."),
    dict(id="teach", x=440, y=452 + D, w=186, h=70, title="Velký model", lines=["učitel a řešitel", "výjimek"], status="warn",
         what="Poslední patro pyramidy. Dostane jen to, co si nižší patra netroufnou. Jeho odpovědi se ukládají do paměti. Při tréninku jádra dává zpětnou vazbu.",
         measured="Pyramida u třídění, s prahem vybraným předem a stejnou zkušeností pro všechny: předem danou toleranci 2 body splnily dvě pyramidy z osmi, obě u požadavků (7× méně násobení). "
                  "Dřívější „7× až 11× při stejné kvalitě“ mělo práh vybraný na zkušebních zprávách a neplatí. "
                  "Pyramida na zkouškových otázkách nešetří: malý model jistě zvládne jen 7 až 9 % a vyjde to o 9 až 32 % dráž.",
         next="Velký model jako učitel při tréninku malého. Ověřit podmínky poskytovatelů k učení na jejich výstupech."),
    dict(id="outp", x=230, y=548 + D, w=180, h=32, title="Výstup: text", status="good", what="Odpověď.", measured="—", next="—"),
]
arrows = ["M320,40 L320,52", "M220,112 L220,124", "M533,112 L533,124", f"M426,{190 + D} L438,{190 + D}", f"M220,{324 + D} L220,{344 + D}", f"M220,{430 + D} L220,{450 + D}",
          f"M320,{522 + D} L320,{546 + D}", f"M533,{346 + D} L533,{326 + D}", f"M440,{487 + D} L428,{487 + D}"]

setups = [
    dict(name="1: Rutina z paměti", status="warn", blocks=["in", "gate", "mem", "m2", "m3", "teach", "outp"],
         text="Praktická větev, známý postup. Změřeno na třech úlohách třídění. Funguje, ale stejně dobře třídí i počítání slov bez neuronové sítě, takže to není úspora ADN-R a k cíli „velký model na malém počítači“ nepřispívá.",
         steps=["Zprávu přečte malý model. Výsledek je jeden vektor.", "Směr vektoru je adresa do paměti případů. Čtenář směru nebo 16 nejbližších případů určí třídu a jistotu.",
                "Jistá odpověď jde rovnou ven.", "Nejistá zpráva jde k velkému modelu nebo k člověku.",
                "Jeho odpověď se uloží jako nový případ: nejdřív do domněnek, po potvrzení člověkem do znalostí."],
         rows=[["Úspěšnost", "90 až 97 %; kontrola bez neuronové sítě 90 až 98 %"], ["Cena proti velkému modelu", "24× méně násobení s nejmenším jádrem, 340× s malým čtecím modelem; kontrola bez sítě je ještě levnější"],
               ["Pyramida", "cena c + (1 − p); megabajty se sčítají. Poctivě změřeno: tolerance splněna u dvou pyramid z osmi."], ["Skutečný čas na zprávu", "kontrola bez sítě 0,05 ms, čtecí model 8 ms, nejmenší jádro 56 ms, velký model 311 ms"],
               ["Co z toho zůstává", "vzory: adresa se musí učit; zkušenost dělá víc než velikost; práh se vybírá předem"]]),
    dict(name="2: Větší jádro s hrubými vahami", status="good", blocks=["in", "core", "table", "mem", "m2", "outp"],
         text="Praktická větev, změřeno na zkouškových otázkách. Místo malého přesného modelu větší model, jehož váhy jsou 4bitové adresy do tabulek. Paměť vedle modelu přidá jen tam, kde se text opakuje.",
         steps=["Vezme se hotový model o třídu větší, než by se vešel.", "Každý řádek vah dostane tabulku 16 hodnot; chyba se přitom vyrovnává na dalších vahách.",
                "Váhy se uloží jako 4bitové adresy. Model je 3,9× menší a ztratí 3 až 4 body.", "Protože je o třídu větší, je i tak chytřejší než malý přesný model stejné velikosti."],
         rows=[["Změřeno", "model 3,9× menší za 3 až 4 body známky; zabalení adres beze ztráty dalších 1,2×"],
               ["Dopočet z čáry", f"asi {span} méně paměti při stejné známce (odhad, ne změřená rovnost)"], ["Proti běžné praxi", "běžné zmenšení na 4 bity: 249 MB a 44,0 %; tabulka: 262 MB a 46,6 % (rozdíl uvnitř nejistoty)"],
               ["Výpočet", "žádná úspora; při stejné známce asi 1,4× víc než obyčejný model"],
               ["Příklad", "Qwen 3,1 mld. s tabulkou: 1,6 GB a 67 %. Přesný Qwen 1,5 mld.: 3,1 GB a 64 %."],
               ["Paměť textu vedle modelu", "u nového textu 1,4 až 4 %; 13 až 39 % jen tam, kde kus textu v paměti stojí doslova"], ["Strop dnes", "SETUP2_CEILING"]]),
    dict(name="3: Cílová stavba (výzkumná větev)", status="none", blocks=[],
         text="Síť, která se od začátku učí s tabulkou vah uvnitř a s výběrem neuronů, a vedle ní paměťová hemisféra s ověřenými fakty. To je původní myšlenka ADN-R. SETUP3_STATE",
         steps=["Tabulka vah se učí společně se sítí, ne až potom.", "Výběr neuronů se učí společně se sítí; počítá se jen vybraná část.",
                "Vedle sítě je paměť faktů ve třech vrstvách podle jistoty, čtená adresou; zapisuje ji zvláštní agent.", "Odpověď jde přes paměť a zpět přes síť; co paměť nepotvrdí, síť netvrdí."],
         rows=[["Proč trénink", "co síť při učení neznala, to na ní dodatečně nefunguje: výběr neuronů, hrubší tabulka i adresa dodatečně selhaly"],
               ["Co ukazuje, že to jde", "cizí veřejný model se třemi hodnotami vah učený od začátku drží čáru; dokonalý výběr poloviny neuronů je beze ztráty"],
               ["Na čem", "malé pokusy na procesoru; velký model (Qwen) až na grafické kartě"], ["Stav", "SETUP3_ROWS"]]),
]
combos = [
    ["malý model × paměť vyřešených případů", "3 úlohy třídění", "90 až 97 % správně; stejně dobře ale třídí počítání slov bez neuronové sítě (90 až 98 %), a levněji. Známý postup, ne úspora ADN-R", "warn"],
    ["malý model × velký model (pyramida u třídění)", "požadavky 77 druhů, spam", "cena c + (1 − p). S prahem vybraným předem a stejnou zkušeností splnily toleranci 2 body dvě pyramidy z osmi, obě u požadavků (jádro 360 mil. → velký: 7× méně násobení). U spamu je velký model se stejnou zkušeností o 2 až 4 body lepší", "warn"],
    ["malý model × velký model (pyramida na zkouškových otázkách)", "Qwen 0,5 → 1,5 → 3,1 mld.", "nešetří: o 9 až 32 % dráž při stejné známce; malý model si je jistý a má pravdu jen u 7 až 9 % otázek", "crit"],
    ["paměť případů × popisky od velkého modelu místo člověka", "WHERE_TAUGHT", "COMBO_TAUGHT", "warn"],
    ["tabulka vah × paměť případů", "jádro 135 mil., rubriky", "COMBO_TABLE_MEMORY", "warn"],
    ["mělké čtení × paměť případů", "jádro 135 mil., rubriky", "COMBO_DEPTH_MEMORY", "warn"],
    ["tabulka vah × větší jádro", "Qwen, test z 57 oborů", f"model 3,9× menší za 3 až 4 body známky; dopočet z čáry asi {span} při stejné známce; proti běžnému zmenšení na 4 bity jen o málo lepší", "good"],
    ["tabulka vah × aktivní skupina (dokonalý výběr)", "Qwen 1,5 mld.", "skládají se beze ztráty navíc: 60,5 % proti 60,7 %, paměť 3,9× a výpočet 1,6× menší než přesný model; dokonalý výběr v provozu není, je to strop", "warn"],
    ["tabulka vah × doučení učitelem", "Qwen 0,5 mld., 8 hodnot", "COMBO_TUNE", "warn"],
    ["hloubka podle potřeby × znalostní jádro", "Qwen 1,5 mld.", "odpověď vzniká až ve 22. až 24. vrstvě z 28; dřívější zastavení ušetří nanejvýš 12 % výpočtu za 0,7 bodu", "crit"],
    ["paměť z encyklopedie jako text × jádro", "Qwen 0,5 a 1,5 mld.", "škodí: −3,9 a −4,7 bodu, výpočet 2,7× větší", "crit"],
    ["paměť čtená směrovým vektorem × jádro", "Qwen 0,5 mld., předpověď textu", "text encyklopedie o 3,0 % lépe za 79 MB (600 tisíc záznamů); u zpráv 5,2 %, ale tam se text s pamětí zčásti doslova překrývá; adresa zkrácená z 896 na 64 čísel skoro beze ztráty", "warn"],
    ["tabulka vah × paměť zkušeností (předpověď textu zpráv)", "Qwen 0,5, 1,5 a 3,1 mld.", "dřívější „6,9× při stejné kvalitě“ je staženo: na zprávách bez doslovné shody s pamětí je menší sestava o 7,7 % horší než velký model; velký model se stejnou pamětí je lepší o 9 %", "crit"],
    ["skupina vah × obor", "Qwen 0,5 mld.", "pevná skupina na obor: 29 % v testu, skoro hádání", "crit"],
    ["směrový vektor × výstupní vrstva", "Qwen 0,5 mld.", "desetina slovníku: správné slovo uvnitř jen v 84 %", "crit"],
    ["dva malé modely vedle sebe × paměť případů (hemisféry v malém)", "požadavky, 77 druhů", "chybují na stejných zprávách i z různých rodin (oba špatně u 4,9 %, nezávisle by to bylo 0,8 %); shoda dvou = 96,5 % správně; druhý model přidá nanejvýš 1,6 bodu", "warn"],
    ["dva modely × rozhodčí (druhý názor)", "Qwen a SmolLM2", "modely chybují na stejných otázkách; druhý názor přidá tolik co model, který hádá", "warn"],
    ["odborná centra × hemisféry × kritici", "—", "fáze B", "none"],
]
patterns = [
    "<b>Co síť při učení neznala, to na ní dodatečně nefunguje.</b> Výběr části neuronů, hrubší tabulka vah, adresa do skupin vah, dřívější výstup: dodatečně na hotové síti selhalo všechno nebo stálo body. Přitom dokonalý výběr poloviny neuronů je beze ztráty a cizí model učený s hrubými vahami od začátku čáru drží. Proto další práce patří tréninku.",
    "<b>Paměť ušetří tolik, kolik se věc opakuje doslova.</b> Text, jehož kus v paměti stojí: 13 až 39 %. Nový text stejného druhu: 1,4 až 4 %. Pasáže vložené jako text před zkouškovou otázku: zhoršení. Paměť faktů je třeba měřit na otázkách a zvlášť na těch, které se v paměti neopakují.",
    "<b>Výsledek bez nejlevnější kontroly nic neříká.</b> U třídění dorovnalo všechny modely počítání slov bez neuronové sítě. Každý další pokus má předem danou nejlevnější kontrolu a dovolenou ztrátu a nic nevybírá na zkušebních datech.",
    "<b>Adresa se musí učit.</b> Hlasování sousedů stačí u 4 tříd, u 77 ne; naučený čtenář směru přidá 20 bodů. Model učený na čtení (23 mil. vah) dělá lepší adresu než jádro 3,1 mld. "
    "Uvnitř sítě totéž: levné neučené adresy skupin vah selhaly všechny.",
    "<b>Pyramida stojí c + (1 − p).</b> Šetří jen tam, kde většinu práce vyřídí levné patro. Na zkouškových otázkách malý model jistě zvládne 7 až 9 % a pyramida prodělá. Megabajty pyramida nešetří, oba modely musí být uložené.",
    "<b>Modely chybují na stejných položkách, i když jsou z různých rodin.</b> Dva různé malé modely se u třídění mýlí společně u 5 % zpráv; nezávisle by to bylo 0,8 %. Druhá hemisféra má mít jinou informaci než první: ověřenou paměť faktů, nástroj, výpočet, simulaci.",
    "<b>Učitel.</b> PATTERN_TAUGHT",
    "<b>Vložený text ruší.</b> Pasáže z encyklopedie před otázkou zhoršily oba modely. Paměť čtená adresou text nezhoršuje a nestojí průchod modelem.",
    "<b>Jak je model naučený, dělá 3,5×.</b> SmolLM2 s 1,7 mld. vah má stejnou známku jako Qwen s 0,5 mld. Trénink je páka větší než všechny úpravy hotového modelu dohromady.",
    "<b>Větší síť s hrubou tabulkou poráží menší přesnou.</b> Platí na starých i současných modelech, při stejné paměti. Tři hodnoty naučené od začátku vycházejí na megabajty stejně jako 16 hodnot nasazených dodatečně.",
    "<b>Několik velkých vah nese většinu práce.</b> Tabulka, která je zanedbá, zhorší nejmenší model o 150 % místo 27 %. Běžná rovnoměrná mřížka je proto horší než tabulka hodnot.",
    "<b>Polovina neuronů stačí, jen se neví která.</b> Dokonalý výběr poloviny je beze ztráty na GPT-2 i na Qwenu, i s tabulkou vah. Levné adresy na současném modelu selhávají všechny.",
    "<b>Čím lépe naučená síť, tím méně volného místa.</b> Na starém GPT-2 hrubé adresy částečně fungovaly, na Qwenu ne. Totéž u tabulky: malý současný model snese méně.",
    "<b>Obory mají v síti mapu, ale společné jádro je větší.</b> Fyzika, chemie a matematika na jednom konci, právo a management na druhém. 68 % nejpoužívanějších neuronů sdílejí i nepříbuzné obory.",
    "<b>Dva teploměry se mezi rodinami neshodnou.</b> SmolLM2 360 mil. předpovídá text líp než Qwen 0,5 mld., ale na otázky jen hádá. Inteligenci měří otázky.",
    "PATTERN_DEPTH",
]
plan = dict(blocks=[
    dict(id="q", x=230, y=8, w=180, h=32, title="Otázka", status="good", what="Otázka nebo zadání.", measured="—", next="—"),
    dict(id="addr", x=14, y=58, w=612, h=52, title="Adresa: kam se podívat", lines=["malá naučená část: vybere, co v síti počítat a co v paměti číst"], status="warn",
         what="Podle směru otázky určí dvě věci: kterou část sítě počítat a které záznamy v paměti číst.",
         measured="Jako adresa do paměti případů funguje (třídění 90 až 97 %), to ale umí i jednodušší nástroje. Jako adresa do částí sítě přidaná dodatečně nefunguje (pět způsobů selhalo): musí se učit se sítí.",
         next="Pokus B: výběr učený společně se sítí."),
    dict(id="net", x=14, y=130, w=300, h=230, title="Hemisféra A: síť", status="warn", first=True,
         what="Jazykový model. Proti obyčejnému je širší, ale váhy má hrubé a u každého slova počítá jen část. Má tak zabrat stejně megabajtů a stát stejně výpočtu jako malá přesná síť, a být chytřejší.",
         measured="Na hotových modelech: větší síť s hrubými vahami poráží menší přesnou (Qwen 3,1 mld. s tabulkou: 1,6 GB a 67 %; přesný Qwen 1,5 mld.: 3,1 GB a 64 %). Učená takhle od začátku zatím změřená není.",
         next="Pokus C: širší síť s tabulkou i výběrem proti malé přesné síti při stejných megabajtech i stejném výpočtu. PLAN_NET"),
    dict(id="tab", x=28, y=166, w=272, h=58, title="Váhy jako adresy do tabulek", lines=["tabulka vzniká při učení; šetří megabajty"], status="warn",
         what="Každá váha je 4bitová adresa do malé tabulky hodnot. Tabulka vzniká při učení sítě, ne až potom.",
         measured="Přidaná dodatečně na hotový model: 3,9× menší za 3 až 4 body známky, o málo lepší než běžné zmenšení. Cizí veřejný model učený se třemi hodnotami vah od začátku drží čáru s 1,5× až 2,8× menší pamětí.",
         next="Pokus A: tabulka učená se sítí proti tabulce přidané potom. PLAN_TABLE"),
    dict(id="grp", x=28, y=234, w=272, h=58, title="Počítá se jen vybraná část", lines=["výběr se učí se sítí; šetří výpočet"], status="warn",
         what="Síť je širší, ale u každého slova se spočítá jen několik skupin neuronů, které vybere adresa.",
         measured="Na hotovém modelu stačí polovina neuronů beze ztráty, ale jen s dokonalým výběrem, který v provozu není. Levné výběry přidané dodatečně selhaly všechny.",
         next="Pokus B: výběr učený se sítí proti husté síti při stejném počtu násobení. PLAN_GROUP"),
    dict(id="loop", x=28, y=302, w=272, h=46, title="Druhé kolo přes síť", lines=["s faktem, který našla paměť"], status="none",
         what="Když paměť s návrhem odpovědi nesouhlasí, jde otázka přes síť ještě jednou, tentokrát s nalezeným faktem.",
         measured="Zatím neměřeno.", next="Pokus D. PLAN_LOOP"),
    dict(id="mem", x=326, y=130, w=300, h=230, title="Hemisféra B: paměť", status="warn",
         what="Druhá hemisféra není další model, ale paměť. Má jinou informaci než síť, proto ji může opravit. Čte se adresou; samotné čtení nestojí průchod sítí.",
         measured="Dva modely vedle sebe chybují na stejných otázkách a druhý přidá nanejvýš 1,6 bodu; proto paměť místo druhého modelu. Paměť textu pomáhá tolik, kolik se věc opakuje: u nového textu 1,4 až 4 %, jinak 13 až 39 %. PLAN_MEMORY",
         next="Pokus D: skutečné otázky z internetu; u poloviny je odpověď v paměti, u poloviny není."),
    dict(id="f1", x=340, y=166, w=272, h=52, title="1 Tvrdá fakta", lines=["ověřená strojem; jen ke čtení"], status="none",
         what="Konstanty, definice, dokázané věty, ověřené údaje. Smí sem jen to, co projde strojovou kontrolou. Má jich být velmi mnoho a napříč obory: matematika, fyzika, algebra, prostorové úlohy.",
         measured="Návrh, zatím neměřeno.", next="Začít úzkým oborem, změřit, potom přidávat další obory."),
    dict(id="f2", x=340, y=228, w=272, h=52, title="2 Znalosti se zdrojem a datem", lines=["přepisovatelné"], status="none",
         what="Zákony, normy a fakta, která mohou zastarat. Každý záznam má zdroj a datum.", measured="Zatím neměřeno na otázkách.", next="Pokus D používá jako tuto vrstvu odstavce encyklopedie."),
    dict(id="f3", x=340, y=290, w=272, h=52, title="3 Domněnky", lines=["pravděpodobné; čekají na ověření"], status="none",
         what="Hodně pravděpodobné hypotézy a pracovní závěry. Nesmí přebít vrstvu 1 ani 2.", measured="Zatím neměřeno.", next="Pravidlo povýšení: domněnka se stane znalostí až po ověření."),
    dict(id="chk", x=14, y=380, w=400, h=58, title="Kontrola návrhu proti paměti", lines=["souhlasí → ven · nesouhlasí → druhé kolo · nic → „nevím“"], status="none",
         what="Síť navrhne odpověď a paměť ji porovná se záznamy. Souhlasí: odpověď jde ven. Nesouhlasí: druhé kolo přes síť s nalezeným faktem. V paměti nic není a síť si není jistá: odpověď je „nevím“. Tohle má snížit vymyšlené odpovědi.",
         measured="PLAN_CHECK", next="Pokus D počítá tři čísla: správně, špatně (vymyšleno) a „nevím“, proti samotnému modelu a proti většímu modelu."),
    dict(id="wr", x=426, y=380, w=200, h=58, title="Zapisovatel", lines=["rešerše + strojová kontrola"], status="none",
         what="Zvláštní agent dělá rešerši a zapisuje do paměti. Do první vrstvy smí jen to, co ověří stroj: Lean pro matematiku, simulace pro techniku.",
         measured="Návrh.", next="Postavit po pokusu D."),
    dict(id="out", x=230, y=458, w=180, h=32, title="Odpověď, nebo „nevím“", status="good", what="Odpověď, nebo poctivé „nevím“.", measured="—", next="—"),
], arrows=["M320,40 L320,56", "M164,110 L164,128", "M476,110 L476,128", "M164,360 L164,378", "M326,330 L302,330", "M476,360 L400,378", "M526,380 L526,362", "M320,438 L320,456"],
    steps=["<b>Pokus A, tabulka vah učená se sítí.</b> Malá síť učená od nuly na procesoru. Tabulka od začátku proti tabulce přidané potom a proti malé přesné síti při stejných megabajtech.",
           "<b>Pokus B, výběr neuronů učený se sítí.</b> Širší síť, z níž se u každého slova počítá čtvrtina, proti husté síti při stejném počtu násobení.",
           "<b>Pokus C, obojí dohromady.</b> Širší síť s tabulkou i výběrem proti malé přesné síti, stejné megabajty i stejný výpočet. To je původní myšlenka šachovnice v malém.",
           "<b>Pokus D, paměťová hemisféra na skutečných otázkách z internetu.</b> Model sám, model s pamětí, druhé kolo přes model. Počítá se správně, špatně (vymyšleno) a „nevím“; zvlášť otázky, jejichž odpověď v paměti je, a ty, kde není.",
           "<b>Potom:</b> přenést na velký model (Qwen) na grafické kartě; tento stroj ji nemá. Obory přidávat postupně, od úzkého k širokému."])
fixes = [
    ["„Rutinní třídění 21× až 370× úsporněji“", "Staženo jako výsledek ADN-R. Na třídění není jazykový model potřeba: počítání slov s jednou lineární vrstvou, bez neuronové sítě, třídí stejně dobře (90 % / 98 % / 91 %) a stojí setiny milisekundy na zprávu."],
    ["„Pyramida 7× až 11× při stejné kvalitě“", "Neprokázáno. Práh byl vybraný na zkušebních zprávách. S prahem vybraným předem a se stejnou zkušeností pro všechny splnily toleranci dvě pyramidy z osmi."],
    ["„Psaní textu oboru 6× až 7× při stejné kvalitě“", "Staženo. Neměřilo se psaní, ale předpověď dalšího slova. Zisk byl hlavně tam, kde kus textu stál v paměti doslova (390 z 600 zpráv). Na zbylých 210 je menší sestava o 7,7 % horší než velký model."],
    ["„Znalosti 2,8× méně paměti při stejné známce“", "Odhad z čáry, ne změřená rovnost. Změřeno: model 3,9× menší a známka o 3 až 4 body nižší. Proti běžnému zmenšení na 4 bity jen o málo lepší."],
    ["„Polovina neuronů stačí“", "Jen s dokonalým výběrem, který v provozu není. Je to strop, ne výsledek."],
    ["Účet výpočtu", "Opravena chyba: výstupní vrstva se účtovala za každé slovo zprávy. Velký model tím vyšel o 11 % dražší. Tabulky jsou přepočítané. Změřený čas ukázal menší rozdíly než počet násobení: nejmenší jádro je proti velkému modelu 5,5× rychlejší, ne 24×."],
]
data = dict(stamp="Stav k 1. 1. 2027, opraveno po nezávislé oponentuře. Měřeno na 4 procesorových jádrech bez grafické karty, na nezměněných veřejných modelech. Známka = podíl správných odpovědí v testu 1 140 otázek z 57 oborů.",
            verdict="VERDICT", tiles=[["3,9× menší", "model s vahami v tabulce 16 hodnot, za cenu 3 až 4 bodů známky. O málo lepší než běžné zmenšení hotového modelu."],
                                      ["90 až 98 %", "zpráv zatřídí správně počítání slov bez neuronové sítě, stejně jako jazykové modely. Titulek „21× až 370×“ je stažen."],
                                      ["1,4 až 4 %", "pomůže paměť u nového textu; 13 až 39 % jen tam, kde se text v paměti doslova opakuje. Titulek „6× až 7×“ je stažen."],
                                      ["další krok", "trénink: tabulka vah a výběr neuronů učené společně se sítí, paměťová hemisféra měřená na otázkách. Původní myšlenku ADN-R zatím žádný pokus neověřil."]],
            fixes=fixes, plan=plan,
            chartNote="Číslo u oranžového bodu je počet hodnot v tabulce u modelu 0,5 mld. Šedý kroužek je běžná 4bitová mřížka pro srovnání.", points=points, routine=routine, blocks=blocks, arrows=arrows, setups=setups, combos=combos, fields=fields, cs=CS, patterns=patterns)
text = json.dumps(data, ensure_ascii=False)
for key, value in json.loads((R / "page_texts.json").read_text()).items():
    assert key in text, key
    text = text.replace(key, value)
Path(sys.argv[1]).write_text((here / "page_template.html").read_text().replace("/*DATA*/null", text))
print("points", len(points), "fields", len(fields), "bytes", len(text))
