"""Puts the narrowing list (docs/soupis-stav.json, written by docs/soupis.py) into the page with the schema
(docs/adn-r-schema.html): the card "Kde jsme", the four baskets, the confirmed parts and where they go, the list of
series, the order of the next experiments and the honest sum.  Usage: python3 adn/docs/soupis_page.py"""
import html
import json
import os
import re

here = os.path.dirname(os.path.abspath(__file__))
L = json.load(open(os.path.join(here, "soupis-stav.json"), encoding="utf-8"))
page = os.path.join(here, "adn-r-schema.html")
s = open(page, encoding="utf-8").read()
c, now, T = L["counts"], L["now"], L["text"]

esc = lambda t: html.escape(str(t), quote=False)
bold = lambda t: re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", esc(t))
plain = lambda t: esc(str(t).replace("**", ""))
tag = lambda t: f' <span class="src">{esc(t)}</span>'
para = lambda t: "".join(f"<p>{bold(x.strip())}</p>\n" for x in t.split("\n\n") if x.strip())
GRADE = {"A": "naše, skutečný model", "B": "naše, umělý svět", "C": "převzaté"}
HOW = {"M": "vyvráceno měřením", "C": "vyvráceno cizím měřením", "S": "zastaveno, nevyvráceno", "N": "nic o cíli neříká"}


def opp(o):
    return "po oponentuře" if o.startswith("ano") else "oponent zčásti" if o.startswith("zčásti") else "před oponentem" if o.startswith("ne") else None


def li(head, tags, text):
    return f'<li><b>{plain(head)}{"".join(tag(t) for t in tags if t)}</b><span>{plain(text)}</span></li>'


def tbl(head, rows):
    return ('<div class="card scroll"><table><thead><tr>' + "".join(f"<th>{esc(h)}</th>" for h in head) + "</tr></thead><tbody>\n"
            + "\n".join("<tr>" + "".join(f"<td>{bold(x)}</td>" for x in r) + "</tr>" for r in rows) + "\n</tbody></table></div>\n")


def cut(text, starts, end, new):
    i = next(text.index(a) for a in starts if a in text)
    return text[:i] + new + text[text.index(end, i + 1):]


s = re.sub(r'<p class="sub">Výzkum ADN-R, stav k 2\. 1\. 2027, \d\d:\d\d UTC[^<]*',
           f'<p class="sub">Výzkum ADN-R, stav k 2. 1. 2027, {now} UTC, po zpětné kontrole všech sérií nad surovými výsledkovými soubory. Čísla s označením „naše“ váží víc, když už prošla oponentem; to u nich stojí.', s, count=1)

where = f"""<div class="card" style="margin-top:14px">
<p style="margin-top:0"><b>Kde jsme.</b> Všechny série z karet jsme prošli znovu nad surovými výsledkovými soubory a všech {c["total"]} směrů přetřídili. Každý je právě v jednom koši:</p>
<div class="cols4">
<div class="card"><div class="big">{c["confirmed"]}</div><b>potvrzeno: jde do plánu stavby</b><br><span class="sub">{c["adopted"]} převzatých, {c["real"]} našich na skutečném modelu, {c["toy"]} našich jen v umělém světě; z {c["ours"]} našich prošlo oponentem {c["reviewed"]}</span></div>
<div class="card"><div class="big">{c["promising"]}</div><b>slibné: tím se určitě zabýváme</b><br><span class="sub">každý směr má pokus a mez; {c["running"]} právě běží</span></div>
<div class="card"><div class="big">{c["look"]}</div><b>stojí za pohled</b><br><span class="sub">až po slibných; u každého je podmínka</span></div>
<div class="card"><div class="big">{c["closed"]}</div><b>zavřeno</b><br><span class="sub">vždy jen v podobě, ve které se měřilo</span></div>
</div>
{para(T["kam"])}{para(T["skutecny"])}{tbl(["Díl", "Proti neupravenému modelu", "Proti běžnému modelu ve 4 bitech", "Stav"], T["latky"])}{para(T["sance"])}{para(T["cas"])}<p style="margin-bottom:0" class="sub">Úplný soupis s konfiguracemi: dokument 18 v repozitáři (<code>adn/docs/18-soupis-pokusu-a-rozhodnuti.md</code>); co zpětná kontrola našla a opravila: dokument 19.</p>
</div>

"""
s = cut(s, ['<div class="card" style="margin-top:14px">\n<p style="margin-top:0"><b>Kde jsme'], '<div class="legend"', where)

P, S, LK, Z = L["P"], L["S"], L["L"], L["Z"]
group = lambda k: "\n".join(li(f'{x["id"]} · {x["co"]}', [GRADE[k], opp(x["oponent"])], f'{x["cislo"]}. Změřeno není: {x["omezeni"]}.') for x in P if x["sila"] == k)
promising = "\n".join(li(f'{x["id"]} · {x["co"]}', [x["stav"].split(":")[0].split(" (")[0]], f'Víme: {x["vime"]}. Rozhodne: {x["rozhodne"]}. Cena: {x["cena"]}.') for x in S)
look = "\n".join(li(f'{x["id"]} · {x["co"]}', [], f'{x["proc"]}. Kdy: {x["kdy"]}.') for x in LK)
ideas = "\n".join(li(r[0], [], f"{r[2]}. Kde je teď: {r[3]}. Zbývá: {r[4]}.") for r in L["ideas"])
closed = "\n".join(f'<li><b>{plain(x["id"] + " · " + x["co"])}</b>{tag(HOW[x["jak"]])}{tag(opp(x["oponent"])) if opp(x["oponent"]) else ""}<br>{plain(x["vysledek"])}. <span class="sub">Podoba: {plain(x["podoba"])}. Zavřené není: {plain(x["neni"])}.</span></li>' for x in Z)
baskets = f"""<h2>Čtyři koše: potvrzeno, slibné, stojí za pohled, zavřeno</h2>
<div class="cols2">
<div class="card"><div class="colhead"><i class="mk good"></i>Potvrzeno: jde do plánu stavby ({c["confirmed"]})</div>
<h3>Naše, změřeno na skutečném modelu ({c["real"]})</h3>
<ul class="list">
{group("A")}
</ul>
<h3>Naše, změřeno jen v umělém světě ({c["toy"]})</h3>
<ul class="list">
{group("B")}
</ul>
<h3>Převzaté díly ({c["adopted"]})</h3>
<ul class="list">
{group("C")}
</ul></div>
<div class="card"><div class="colhead"><i class="mk prom"></i>Slibné: tím se určitě zabýváme, v tomto pořadí ({c["promising"]})</div>
<ul class="list">
{promising}
</ul>
<div class="colhead" style="margin-top:18px"><i class="mk plan"></i>Stojí za pohled: až po slibných ({c["look"]})</div>
<ul class="list">
{look}
</ul></div>
</div>
<details class="card" style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">Myšlenky majitele jedna po druhé: jak dopadly ({len(L["ideas"])})</summary>
<ul class="list">
{ideas}
</ul></details>
<details class="card" style="margin-top:12px" open><summary style="cursor:pointer;font-weight:700">Zavřeno: tím se už nezabýváme ({c["closed"]}; vždy jen v uvedené podobě)</summary>
<ul>
{closed}
</ul></details>
<h3>Co běží právě teď</h3>
{tbl(["Pokus", "Kde", "Stav", "Kdy skončí"], L["running"])}
"""
s = cut(s, ["<h2>Čtyři koše"], "<h2>Schéma zapojení</h2>", baskets)

use = "<h2>Co z výsledků víme a jak to použijeme</h2>\n<p>Každý potvrzený díl má své místo ve stavbě modelu a pokyn v předpisu učení.</p>\n" + tbl(
    ["Potvrzený díl", "Důkaz", "Kde ve stavbě a v učení"], [(f'{x["id"]} · {x["co"]}', GRADE[x["sila"]], x["stavba"]) for x in P])
s = cut(s, ["<h2>Co z výsledků víme a jak to použijeme</h2>"], "<h2>Soupis sérií", use)

series = "<h2>Soupis sérií: co se měřilo a jak to dopadlo</h2>\n<p>Výsledky jsou přepsané podle zpětné kontroly nad surovými soubory.</p>\n" + tbl(
    ["Série", "Otázka", "Výsledek podle surových souborů", "Verdikt", "Oponent"], [(r[0], r[3], r[5], r[6], r[7]) for r in L["series"]])
s = cut(s, ["<h2>Soupis sérií"], "<h2>Kombinace, které stojí za pokus</h2>" if "<h2>Kombinace, které stojí za pokus</h2>" in s else "<h2>Pořadí dalších pokusů</h2>", series)

order = "<h2>Pořadí dalších pokusů</h2>\n" + para(T["stop"]) + tbl(["č.", "Směr", "Co rozhodne (pokus a mez)", "Cena", "Stav"], [(x["id"], x["co"], x["rozhodne"], x["cena"], x["stav"]) for x in S])
s = cut(s, ["<h2>Kombinace, které stojí za pokus</h2>", "<h2>Pořadí dalších pokusů</h2>"], "<h2>Poctivý součet</h2>", order)

total = f'<h2>Poctivý součet</h2>\n<div class="card">\n{para(T["poctive"])}{para(T["sance"])}{para(T["cas"])}</div>\n'
s = cut(s, ["<h2>Poctivý součet</h2>"], "</main>", total)
open(page, "w", encoding="utf-8").write(s)
print("page updated:", page, len(s), "characters")
