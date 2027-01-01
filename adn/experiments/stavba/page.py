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


def routine_rows(name):
    """rows of results/routine_<name>.csv as dicts keyed by (model, what, stored cases)"""
    path = R / f"routine_{name}.csv"
    return {(r["model"], r["what"], r["stored_cases"].split(".")[0]): r for r in csv.DictReader(open(path))} if path.exists() else {}


def bar(rows, key, name, sub, kind, big_mb):
    r = rows[key]
    mb, cheaper = float(r["megabytes"]), float(r.get("times_cheaper") or 1)
    cost = "paměť i výpočet 1× (laťka)" if kind == "line" and cheaper == 1 else f"paměť {num(big_mb / mb, 0)}× menší, výpočet {num(cheaper, 0)}× menší"
    return dict(name=name, sub=sub, kind=kind, correct=float(r["correct_pct"]), ci=float(r["ci95_points"]), cost=cost)


S135, Q05T, Q3 = "HuggingFaceTB/SmolLM2-135M", "Qwen/Qwen2.5-0.5B=16:compensated", "Qwen/Qwen2.5-3B"
news, requests, spam, taught = routine_rows("news"), routine_rows("requests"), routine_rows("spam"), routine_rows("news_taught")
routine = []
if news:
    routine.append(dict(name="Zprávy do 4 rubrik", note="Novinové zprávy (AG News). Jádro se neučí; směrový vektor zkrácený na 64 čísel je adresa do paměti vyřešených případů, hlasuje 16 nejbližších.", rows=[
        bar(news, (Q3, "alone, evened", ""), "Qwen 3,1 mld. sám", "jen podle zadání, bez příkladů", "line", 6171.9),
        bar(news, (Q3, "memory short 64", "1000"), "Qwen 3,1 mld. + paměť 1 000 případů", "velký model se stejnou pamětí", "line", 6171.9),
        bar(news, (S135, "alone, evened", ""), "jádro 135 mil. samo", "bez paměti", "adn", 6171.9),
        bar(news, (S135, "memory short 64", "100"), "jádro 135 mil. + paměť 100 případů", "", "adn", 6171.9),
        bar(news, (S135, "memory short 64", "1000"), "jádro 135 mil. + paměť 1 000 případů", "", "adn", 6171.9),
        bar(news, (S135, "memory short 64", "10000"), "jádro 135 mil. + paměť 10 000 případů", "", "adn", 6171.9)]))
if requests:
    routine.append(dict(name="Zákaznické požadavky (77 druhů)", note="Zprávy zákazníků banky (Banking77). U 77 tříd hlasování sousedů nestačí; směr čte naučená lineární vrstva (čtenář). Jádro se neučí.", rows=[
        bar(requests, (Q3, "reader", "10000"), "Qwen 3,1 mld. + čtenář, 10 000 případů", "velký model se stejnou zkušeností", "line", 6171.9),
        bar(requests, (Q05T, "reader", "10000"), "Qwen 0,5 mld. s tabulkou vah + čtenář", "10 000 případů", "adn", 6171.9),
        bar(requests, (S135, "reader", "10000"), "jádro 135 mil. + čtenář", "10 000 případů", "adn", 6171.9),
        bar(requests, (S135, "reader", "1000"), "jádro 135 mil. + čtenář", "1 000 případů", "adn", 6171.9),
        bar(requests, (S135, "memory short 64", "10000"), "jádro 135 mil., jen hlasování sousedů", "10 000 případů, bez čtenáře", "adn", 6171.9)]))

blocks = [
    dict(id="in", x=230, y=8, w=180, h=32, title="Vstup: text", status="good", what="Otázka nebo zadání.", measured="—", next="—"),
    dict(id="core", x=14, y=62, w=412, h=262, title="Centrum řeči (jádro)", status="good",
         what="Malý jazykový model: text dovnitř, text ven. Základ pro stavbu je rodina Qwen, na váhu nejlepší ze změřených.",
         measured="Čára obyčejných modelů: 0,5 mld. vah 50 %, 1,5 mld. 64 %, 3,1 mld. 70 % v testu. Jiná rodina (SmolLM2 1,7 mld.) má 51 %: "
                  "stejně velký model, o 13 bodů horší. Jak dobře je jádro naučené, dělá rozdíl 3,5× v ceně.",
         next="Vlastní trénink na zpětné vazbě velkých modelů. Adresování naučit už v prvním kole, dodatečně přidat nejde."),
    dict(id="table", x=30, y=100, w=186, h=92, title="1 Tabulka vah", lines=["16 hodnot na řádek,", "váha nese jen adresu", "šetří paměť"], status="good",
         what="Každý řádek vah má tabulku 16 hodnot. Váha už není číslo, ale 4bitová adresa do tabulky. Počet vah i výpočet zůstávají.",
         measured=f"Qwen 1,5 mld.: 3 087 → 798 MB, známka 64 → 60 %. Při stejné známce {num(m15)}× méně paměti. Qwen 3,1 mld.: 6 172 → 1 581 MB, 70 → 67 %, "
                  f"{num(m3)}×. Model 3,1 mld. s tabulkou je chytřejší než přesný model 1,5 mld. a zabírá polovinu. Výpočet tabulka nešetří.",
         next="Tabulku učit uvnitř sítě: cíl 8 hodnot (pětina paměti) se ztrátou do 2 bodů. Dnes 8 hodnot bez učení ztrácí 8 bodů."),
    dict(id="group", x=226, y=100, w=186, h=92, title="2 Aktivní skupina", lines=["počítá se jen část", "neuronů střední vrstvy", "šetří výpočet"], status="warn",
         what="U každého slova se spočítá jen skupina neuronů, ostatní dostanou uložené číslo.",
         measured="Qwen 0,5 mld.: s dokonalým výběrem stačí polovina neuronů beze ztráty (50 % proti 48 %), výpočet celého modelu 1,5× menší. "
                  "Čtvrtina už ztrácí 7 bodů. Žádná levná adresa nefunguje: naučený ukazatel 32 %, vypínače vrstvy 42 %, stejné neurony vždy 25 %, skupina pro obor 29 %.",
         next="Síť naučit řídkosti už při tréninku (neurony, které jsou většinou vypnuté). Na hotovou síť se levnou adresu nasadit nepodařilo žádným z pěti způsobů."),
    dict(id="out", x=30, y=214, w=186, h=92, title="Výstupní vrstva", lines=["skóre pro každé slovo", "slovníku: 27 % výpočtu", "malého modelu"], status="crit",
         what="Poslední krok: každé ze 152 tisíc slov slovníku dostane skóre. U modelu 0,5 mld. je to 27 % všech násobení.",
         measured="Slovník rozdělený do 512 skupin podle směru; počítá se desetina slovníku. Správné slovo je uvnitř jen v 84 % případů, text se zhorší o 52 %.",
         next="Menší slovník při vlastním tréninku nebo dvoustupňový výběr naučený s modelem."),
    dict(id="vector", x=226, y=214, w=186, h=92, title="Směr = adresa", lines=["podle směru se volí", "skupina, tabulka,", "paměť i centrum"], status="warn",
         what="Každé slovo je uvnitř sítě vektor. Jeho směr má říct, kterou skupinu vah počítat, který záznam paměti číst a které centrum úkol dostane.",
         measured="Směr adresu nese: výstup vrstvy závisí jen na něm. Hrubé čtení ale nestačí: 112 čísel místo 896 vybírá stejně špatně jako žádná adresa. "
                  "Dobře naučená síť využívá svůj směr celý.",
         next="Čtení směru učit společně se sítí (vrátný odborníků, řídké neurony)."),
    dict(id="mem", x=440, y=62, w=186, h=262, title="3 Paměť", status="warn",
         what="Fakta mimo váhy. Jádro je nevymýšlí, porovnává s nimi. Tři vrstvy podle jistoty.",
         measured="MEMORY_MEASURED", next="Paměť čtená adresou, ne jako text navíc: čtení textu stojí výpočet."),
    dict(id="m1", x=454, y=100, w=158, h=58, title="Pravdy", lines=["jen ke čtení"], status="none",
         what="Strojově ověřitelné záznamy: důkaz, který projde Leanem; konstanty z oficiální tabulky. Zápis: vzorec + odkaz.", measured="Návrh, neměřeno.",
         next="Zkouška: přebije nižší vrstva vyšší? Má být nula případů."),
    dict(id="m2", x=454, y=170, w=158, h=58, title="Znalosti", lines=["přepisovatelné"], status="none",
         what="Zákony, normy, fakta, která mohou zastarat. Každý záznam má zdroj a datum.", measured="Návrh, neměřeno.", next="Zkouška: změní přepsaný záznam odpověď bez učení?"),
    dict(id="m3", x=454, y=240, w=158, h=58, title="Domněnky", lines=["mění se průběžně"], status="none",
         what="Hypotézy a pracovní závěry.", measured="Návrh, neměřeno.", next="—"),
    dict(id="writer", x=440, y=346, w=186, h=70, title="Zapisovatel", lines=["velký model přes API,", "jen ověřená fakta"], status="none",
         what="Zvláštní agent, který dělá rešerši a zapisuje do paměti. Jádro do první vrstvy nezapisuje nikdy.",
         measured="Návrh. Pravidlo: do první vrstvy smí jen to, co ověří stroj; co neprojde, jde do druhé.", next="Postavit po ověření čtení z paměti."),
    dict(id="centres", x=14, y=346, w=412, h=84, title="Odborná centra (fáze B)", lines=["mnoho malých sítí seřazených podle příbuznosti oborů;", "na úkol pracuje jen několik; rostou, kde je přetíženo"], status="none",
         what="Malé přídavné sítě pro obory, navazující na centrum řeči.",
         measured="Mapa oborů existuje už v hotovém modelu: příbuzné obory používají podobné neurony (podobnost 0,42 proti 0,0 u nepříbuzných). "
                  "Jedna pevná skupina vah na obor ale nefunguje (29 % v testu). 68 % nejpoužívanějších neuronů je společných všem oborům.",
         next="Centra dělit podle naučené mapy, ne podle lidských názvů oborů. Vrátný učený společně."),
    dict(id="hemi", x=14, y=452, w=412, h=70, title="Dvě hemisféry (fáze B)", lines=["optimista a pesimista se dohodnou; kritici kroků"], status="none",
         what="Stejná zpráva jde dvěma malým modelům, které se přou.", measured="Neměřeno.", next="Měřit cenou za správnou odpověď proti jednomu modelu dvojnásobné velikosti."),
    dict(id="teach", x=440, y=452, w=186, h=70, title="Učitelé", lines=["velké modely dávají", "zpětnou vazbu"], status="none",
         what="Trénink jádra na zpětné vazbě několika špičkových modelů, později i z fyzikální simulace.",
         measured="Nepřímo: dvě rodiny obyčejných modelů se liší 3,5× v ceně za stejnou známku jen tím, jak jsou naučené.", next="První kolo na grafické kartě; ověřit podmínky poskytovatelů k učení na jejich výstupech."),
    dict(id="outp", x=230, y=548, w=180, h=32, title="Výstup: text", status="good", what="Odpověď.", measured="—", next="—"),
]
arrows = ["M320,40 L320,60", "M426,190 L438,190", "M220,324 L220,344", "M220,430 L220,450", "M320,522 L320,546", "M533,346 L533,326", "M440,487 L428,487"]

setups = [
    dict(name="A: větší jádro s hrubou tabulkou", status="good", blocks=["in", "core", "table", "outp"],
         text="Změřeno dnes na současných modelech. Místo malého přesného modelu větší model s tabulkou vah.",
         rows=[["Paměť", f"{span} menší při stejné známce"], ["Výpočet", "žádná úspora; při stejné známce asi 1,4× víc než obyčejný model"],
               ["Příklad", "Qwen 3,1 mld. s tabulkou: 1,6 GB a 67 %. Přesný Qwen 1,5 mld.: 3,1 GB a 64 %."], ["Trénink", "není potřeba"]]),
    dict(name="B: malé jádro + paměť oboru", status="good", blocks=["in", "core", "table", "mem", "m2", "outp"],
         text="Změřeno dříve na starších modelech GPT-2 a novinových textech. Malé jádro s tabulkou vah a pamětí zkušeností z textů oboru.",
         rows=[["Paměť", "9× menší než model stejné kvality na textu oboru"], ["Platí pro", "text podobný uloženému; na nepodobném paměť nepomáhá"],
               ["Obecné otázky", "MEMORY_SETUP"], ["Trénink", "není potřeba"]]),
    dict(name="C: jádro učené s adresou (cíl)", status="none", blocks=[],
         text="Cílová stavba. Všechny díly, ale adresování se učí společně se sítí. Dnešní měření říká proč: skupina vah může být poloviční, jen ji hotová síť neumí levně najít.",
         rows=[["Paměť", "tabulka učená uvnitř: cíl 5× (dnes 2,8× bez učení)"], ["Výpočet", "strop dnešní sítě 1,5×; víc jen se sítí naučenou řídkosti"],
               ["Znalosti", "paměť ve třech vrstvách, zapisuje zvláštní agent"], ["Trénink", "nutný, na grafické kartě; základ Qwen, zpětná vazba od velkých modelů"]]),
]
combos = [
    ["tabulka vah × větší jádro", "Qwen, test z 57 oborů", f"{span} méně paměti při stejné známce", "good"],
    ["tabulka vah × aktivní skupina (dokonalý výběr)", "Qwen 0,5 a 1,5 mld.", "COMBO_GROUP", "warn"],
    ["tabulka vah × paměť z encyklopedie", "Qwen 1,5 mld.", "COMBO_MEMORY", "warn"],
    ["tabulka vah × paměť zkušeností (rastr)", "GPT-2, novinové texty", "9× méně paměti při stejné kvalitě textu oboru", "good"],
    ["paměť zkušeností × velikost jádra", "GPT-2, novinové texty", "paměť posouvá malé i velké jádro; malé s pamětí dorovná 4× až 6× větší bez ní", "good"],
    ["aktivní skupina × tabulka uložených čísel podle slova", "GPT-2", "ztráta při čtvrtině neuronů klesne 3×, ale tabulka zabere víc než model", "warn"],
    ["skupina vah × obor", "Qwen 0,5 mld.", "pevná skupina na obor: 29 % v testu, skoro hádání", "crit"],
    ["směrový vektor × výstupní vrstva", "Qwen 0,5 mld.", "desetina slovníku: správné slovo uvnitř jen v 84 %", "crit"],
    ["odborná centra × hemisféry × kritici", "—", "fáze B", "none"],
]
patterns = [
    "<b>Jak je model naučený, dělá 3,5×.</b> SmolLM2 s 1,7 mld. vah má stejnou známku jako Qwen s 0,5 mld. Trénink je páka stejně velká jako všechny úpravy dohromady.",
    "<b>Několik velkých vah nese většinu práce.</b> Tabulka, která je zanedbá, zhorší nejmenší model o 150 % místo 27 %.",
    "<b>Větší síť s hrubou tabulkou poráží menší přesnou.</b> Platí na starých i současných modelech, při stejné paměti.",
    "<b>Polovina neuronů stačí, jen se neví která.</b> Dokonalý výběr poloviny je beze ztráty na GPT-2 i na Qwenu. Levné adresy na současném modelu selhávají všechny.",
    "<b>Čím lépe naučená síť, tím méně volného místa.</b> Na starém GPT-2 hrubé adresy částečně fungovaly, na Qwenu ne. Totéž u tabulky: malý současný model snese méně.",
    "<b>Obory mají v síti mapu.</b> Fyzika, chemie a matematika na jednom konci, právo a management na druhém. Síť si ji vytvořila sama.",
    "<b>Společné jádro je větší než oborová část.</b> 68 % nejpoužívanějších neuronů sdílejí i nepříbuzné obory; oborově zvláštní je menšina.",
    "<b>Dva teploměry se mezi rodinami neshodnou.</b> SmolLM2 360 mil. předpovídá text líp než Qwen 0,5 mld., ale na otázky jen hádá. Inteligenci měří otázky.",
    "<b>Paměť pomáhá tolik, kolik se nové podobá uloženému.</b> Na textu oboru hodně, na obecných otázkách MEMORY_PATTERN.",
    "<b>Tabulka šetří paměť, ne výpočet.</b> Při stejné známce stojí upravený model asi 1,4× víc výpočtu než obyčejný, protože je to větší síť.",
]
data = dict(stamp="Stav k 31. 12. 2026. Měřeno na 4 procesorových jádrech bez grafické karty. Známka = podíl správných odpovědí v testu 1 140 otázek z 57 oborů.",
            verdict="VERDICT", tiles=[[f"{num(m15)}×", "méně paměti při stejné známce (tabulka vah, model 1,5 mld. vah)"], ["1×", "výpočet: zatím žádná skutečná úspora; strop s dokonalou adresou 1,5×"],
                                      ["9×", "méně paměti na textu oboru (tabulka vah + paměť zkušeností, starší modely)"], ["3,5×", "rozdíl mezi dvěma obyčejnými rodinami jen tréninkem"]],
            chartNote="Číslo u oranžového bodu je počet hodnot v tabulce u modelu 0,5 mld. Šedý kroužek je běžná 4bitová mřížka pro srovnání.", points=points, routine=routine, blocks=blocks, arrows=arrows, setups=setups, combos=combos, fields=fields, cs=CS, patterns=patterns)
text = json.dumps(data, ensure_ascii=False)
for key, value in json.loads((R / "page_texts.json").read_text()).items():
    assert key in text, key
    text = text.replace(key, value)
Path(sys.argv[1]).write_text((here / "page_template.html").read_text().replace("/*DATA*/null", text))
print("points", len(points), "fields", len(fields), "bytes", len(text))
