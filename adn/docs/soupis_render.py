"""The rendering half of adn/docs/soupis.py (kept apart so that the lists stay readable).  From the lists of
soupis_data.py it writes: the document 18, the blocks of the plan (README, chapters 6, 7 and 8) and the json for
the page with the schema.  Nothing here holds a research fact: every fact is in the data file."""
import json

STRENGTH = {
    "A": "skutečný model (naše měření)",
    "B": "umělý svět (naše měření)",
    "C": "převzato (cizí měření)",
}
HOW = {
    "M": "vyvráceno naším měřením",
    "C": "vyvráceno cizím měřením",
    "S": "zastaveno: výsledek nepříznivý, ale neustáleno (nevyvráceno)",
    "N": "nic o cíli neříká",
}


def table(head, rows, numbered=None):
    lines = ["| " + " | ".join((["č."] if numbered else []) + head) + " |", "|" + "---|" * (len(head) + (1 if numbered else 0))]
    for i, r in enumerate(rows, 1):
        lines.append("| " + " | ".join(([f"{numbered}{i}"] if numbered else []) + [str(x) for x in r]) + " |")
    return "\n".join(lines)


def number(rows, letter):
    return [dict(r, id=r.get("id") or f"{letter}{i}") for i, r in enumerate(rows, 1)]  # a number given in the data stays


def counts(d):
    p = d["P"]
    return dict(confirmed=len(p), real=sum(1 for x in p if x["sila"] == "A"), toy=sum(1 for x in p if x["sila"] == "B"), adopted=sum(1 for x in p if x["sila"] == "C"),
                reviewed=sum(1 for x in p if x["sila"] != "C" and x["oponent"].startswith("ano")), ours=sum(1 for x in p if x["sila"] != "C"),
                promising=len(d["S"]), running=sum(1 for x in d["S"] if x["stav"].startswith("běží")), look=len(d["L"]), closed=len(d["Z"]),
                refuted=sum(1 for x in d["Z"] if x["jak"] in ("M", "C")), stopped=sum(1 for x in d["Z"] if x["jak"] == "S"),
                total=len(p) + len(d["S"]) + len(d["L"]) + len(d["Z"]))


def bars(t):
    return t["skutecny"] + "\n\n" + table(["Díl", "Proti neupravenému modelu", "Proti běžnému modelu ve 4 bitech", "Stav"], t["latky"])


def funnel(c):
    return f"""| Koš | Počet | Co to znamená |
|---|---|---|
| **Potvrzeno: jde do plánu stavby** | **{c["confirmed"]}** | z toho **{c["ours"]} našich výsledků** ({c["real"]} na skutečném modelu, {c["toy"]} jen v umělém světě; oponentem prošlo {c["reviewed"]}) a **{c["adopted"]} převzatých dílů**, které ověřil někdo jiný a nejsou výsledky ADN-R. Výsledek z jediného losování sem nepatří (pokyn U50): je ve slibných |
| **Slibné: určitě se tím zabýváme** | **{c["promising"]}** | každý směr má pokus a mez, která ho rozhodne; {c["running"]} z nich právě běží |
| **Stojí za pohled: až po slibných** | **{c["look"]}** | dává smysl se na to podívat, ale ne teď; u každého je podmínka |
| **Zavřeno: tím se už nezabýváme** | **{c["closed"]}** | {c["refuted"]} vyvráceno měřením (naším nebo cizím), {c["stopped"]} zastaveno pro nepříznivý výsledek bez ustálení; vždy jen v podobě, ve které se měřilo |
| Celkem směrů | {c["total"]} | |"""


def doc18(d, now):
    c = counts(d)
    P, S, L, Z = d["P"], d["S"], d["L"], d["Z"]
    part = lambda k: [x for x in P if x["sila"] == k]
    prow = lambda x: (x["id"], x["co"], x["odkud"], x["cislo"], x["omezeni"], x["oponent"], x["stavba"])
    phead = ["č.", "Díl", "Odkud", "Co je změřeno (číslo a co měří)", "Co změřeno není", "Oponent", "Kde ve stavbě a v učení"]
    return f"""# Soupis všech pokusů a rozhodnutí (2. 1. 2027, {now} UTC; po zpětné kontrole všech sérií)

> **Jeden seznam, který se zužuje.** Každý směr výzkumu je právě v jednom ze čtyř košů: **potvrzeno** (jde do plánu
> stavby), **slibné** (určitě se tím zabýváme; má pokus a mez), **stojí za pohled** (až po slibných), **zavřeno**
> (už se tím nezabýváme). Tento stav vznikl zpětnou kontrolou všech sérií nad surovými výsledkovými soubory
> (2. 1. 2027; [dokument 19](19-zpetna-kontrola-vysledku.md)) a zapracováním posudků oponenta, části 5 a 6
> (po části 6 přešly výsledky z jediného losování z „potvrzeno“ do „slibných“: P8 → S12, P9 a P11 → S11, P10 → S8).
> „Převzato“ = ověřil to někdo jiný a neměříme to znovu. „Naše“ = nové, změřené tady; u každého stojí, na čem
> (skutečný model, nebo jen umělý svět) a jestli to prošlo oponentem.
> Vytvořeno programem z jednoho zdroje (`docs/soupis.py`, `docs/soupis_data.py`), ze kterého se plní i plán
> (`README.md`, kap. 6 až 8) a stránka se schématem.

## 1. Trychtýř

{funnel(c)}

{d["TEXT"]["kam"]}

{bars(d["TEXT"])}

## 2. POTVRZENO: jde do plánu stavby

Tři stupně síly důkazu. Nejvíc váží díl převzatý a zopakovaný jinými a naše měření na skutečném modelu, které
prošlo oponentem. Naše měření z umělého světa je rozhodnutí o návrhu: do stavby jde, ale jeho přenos na
skutečný model je vždy uveden jako pokus v koši „slibné“.

**2a. Naše, změřeno na skutečném modelu ({c["real"]})**

{table(phead, [prow(x) for x in part("A")])}

**2b. Naše, změřeno jen v umělém světě ({c["toy"]})**

{table(phead, [prow(x) for x in part("B")])}

**2c. Převzaté díly ({c["adopted"]}; ověřil je někdo jiný, neměříme je znovu)**

{table(phead, [prow(x) for x in part("C")])}

## 3. SLIBNÉ: tím se určitě zabýváme (v tomto pořadí)

{table(["č.", "Směr", "Co už víme", "Co rozhodne (pokus a mez)", "Cena", "Stav"], [(x["id"], x["co"], x["vime"], x["rozhodne"], x["cena"], x["stav"]) for x in S])}

## 4. STOJÍ ZA POHLED: až po slibných

{table(["č.", "Směr", "Proč se na to podívat", "Co by to rozhodlo", "Kdy"], [(x["id"], x["co"], x["proc"], x["rozhodne"], x["kdy"]) for x in L])}

## 5. ZAVŘENO: tím se už nezabýváme

Zavřeno je vždy jen to, co stojí ve sloupci „v jaké podobě“. Sloupec „jak zavřeno“ rozlišuje, jestli podobu
vyvrátilo měření, nebo jsme ji zastavili pro nepříznivý výsledek dřív, než se ustálila (to vyvrácení není a
stojí to tam). Poslední sloupec říká, co zavřené není a kde to v seznamu žije dál.

{table(["č.", "Co", "Výsledek", "V jaké podobě", "Jak zavřeno", "Co zavřené není", "Oponent"], [(x["id"], x["co"], x["vysledek"], x["podoba"], HOW[x["jak"]], x["neni"], x["oponent"]) for x in Z])}

## 6. Co běží právě teď

{table(["Pokus", "Kde", "Stav", "Kdy skončí"], d["RUNNING"])}

{d["TEXT"]["stop"]}

## 7. Myšlenky majitele jedna po druhé

{table(["Myšlenka", "V jaké podobě se zkoušela", "Výsledek", "Kde je teď", "Co zbývá"], d["IDEAS"])}

## 8. Soupis sérií (po zpětné kontrole)

{table(["Série", "Kdy", "Rozsah", "Otázka", "Čí podnět", "Výsledek podle surových souborů", "Verdikt", "Oponent"], d["SERIES"])}

Podrobné tabulky, meze zapsané před během a křivky učení: [deník 15](15-adn-r-vyzkumna-vetev.md) (kapitola podle
série); měření na hotových modelech: [deník 14](14-adn-r-stavba-denik.md); co zpětná kontrola našla a opravila:
[dokument 19](19-zpetna-kontrola-vysledku.md); pokyny pro učení: [předpis učení](17-predpis-uceni.md); převzaté
díly se zdroji: [plán stavby](16-plan-stavby.md).

## 9. Poctivě: kde jsme

{d["TEXT"]["poctive"]}

{d["TEXT"]["sance"]}

{d["TEXT"]["cas"]}
"""


def readme_blocks(d, now):
    """The three generated blocks of the plan: chapter 6 (where we are), chapter 7 (closed), chapter 8 (what runs next)."""
    c = counts(d)
    P, S, L, Z = d["P"], d["S"], d["L"], d["Z"]
    six = f"""### Kde jsme: čtyři koše po zpětné kontrole (2. 1. 2027, stav {now} UTC)

Jeden seznam, který se zužuje. Každý směr je právě v jednom koši. Stav je po zpětné kontrole všech sérií nad
surovými soubory ([dokument 19](docs/19-zpetna-kontrola-vysledku.md)) a po posudku oponenta, část 5. Úplné znění
s čísly, konfiguracemi, myšlenkami majitele a soupisem sérií:
**[docs/18-soupis-pokusu-a-rozhodnuti.md](docs/18-soupis-pokusu-a-rozhodnuti.md)** (tento oddíl je jeho krátká podoba;
oba se tvoří z jednoho zdroje, ručně se nepřepisují).

{funnel(c)}

{d["TEXT"]["kam"]}

{bars(d["TEXT"])}

**Potvrzeno: jde do plánu stavby** (stupeň důkazu: A = naše měření na skutečném modelu, B = naše měření jen
v umělém světě, C = převzato)

| č. | Díl | Důkaz | Číslo | Oponent | Kde ve stavbě a v učení |
|---|---|---|---|---|---|
""" + "\n".join(f'| {x["id"]} | {x["co"]} | {x["sila"]} | {x["cislo"]} | {x["oponent"]} | {x["stavba"]} |' for x in P) + f"""

**Slibné: tím se určitě zabýváme** (pořadí = priorita)

| č. | Směr | Co rozhodne | Stav |
|---|---|---|---|
""" + "\n".join(f'| {x["id"]} | {x["co"]} | {x["rozhodne"]} | {x["stav"]} |' for x in S) + f"""

**Stojí za pohled: až po slibných**

| č. | Směr | Kdy |
|---|---|---|
""" + "\n".join(f'| {x["id"]} | {x["co"]} | {x["kdy"]} |' for x in L) + f"""

**Zavřeno** je v kapitole 7 ({c["closed"]} položek).

**Poctivě, kde jsme.**

{d["TEXT"]["poctive"]}

{d["TEXT"]["sance"]}

{d["TEXT"]["cas"]}

"""
    seven = f"""Tím se už nezabýváme. Zavřeno je vždy jen to, co stojí ve sloupci „v jaké podobě“. „Jak zavřeno“ rozlišuje
vyvrácení měřením od zastavení pro nepříznivý výsledek bez ustálení (to vyvrácení není). Tabulka se tvoří ze
stejného zdroje jako [dokument 18](docs/18-soupis-pokusu-a-rozhodnuti.md); ručně se nepřepisuje. Převzaté slepé
cesty z rešerše (cizí měření) jsou v [dokumentu 16](docs/16-plan-stavby.md), oddíly „Slepé cesty“.

{table(["č.", "Co", "Výsledek", "V jaké podobě", "Jak zavřeno", "Co zavřené není", "Oponent"], [(x["id"], x["co"], x["vysledek"], x["podoba"], HOW[x["jak"]], x["neni"], x["oponent"]) for x in Z])}

"""
    eight = f"""Pořadí a stav pokusů. Tvoří se ze stejného zdroje jako [dokument 18](docs/18-soupis-pokusu-a-rozhodnuti.md).
{d["TEXT"]["stop"]}

**Běží**

{table(["Pokus", "Kde", "Stav", "Kdy skončí"], d["RUNNING"])}

**Další pokusy v pořadí priority** (každý má rešerši, meze zapsané před prvním během a zkoušku v malém; u každého
stojí, co je převzaté a co nové, v deníku 15)

{table(["č.", "Směr", "Co už víme", "Co rozhodne (pokus a mez)", "Cena", "Stav"], [(x["id"], x["co"], x["vime"], x["rozhodne"], x["cena"], x["stav"]) for x in S])}

**Potom (stojí za pohled)**

{table(["č.", "Směr", "Co by to rozhodlo", "Kdy"], [(x["id"], x["co"], x["rozhodne"], x["kdy"]) for x in L])}

"""
    return six, seven, eight


def page_json(d, now):
    return dict(now=now, counts=counts(d), P=d["P"], S=d["S"], L=d["L"], Z=d["Z"], running=d["RUNNING"], ideas=d["IDEAS"], series=d["SERIES"],
                text=d["TEXT"], strength=STRENGTH, how=HOW)


def write_all(d, now, out18, blocks_path=None, json_path=None):
    for k, letter in (("P", "P"), ("S", "S"), ("L", "L"), ("Z", "Z")):
        d[k] = number(d[k], letter)
    open(out18, "w", encoding="utf-8").write(doc18(d, now))
    if blocks_path:
        six, seven, eight = readme_blocks(d, now)
        json.dump(dict(six=six, seven=seven, eight=eight), open(blocks_path, "w", encoding="utf-8"), ensure_ascii=False)
    if json_path:
        json.dump(page_json(d, now), open(json_path, "w", encoding="utf-8"), ensure_ascii=False)
    c = counts(d)
    print("written", out18, "|", " ".join(f"{k}={v}" for k, v in c.items()))
