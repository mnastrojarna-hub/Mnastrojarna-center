import pandas as pd
import matplotlib as mpl

mpl.use("Agg")
import matplotlib.pyplot as plt

mpl.rcParams.update(
    {
        "svg.fonttype": "none",
        "font.size": 10,
        "text.color": "#122641",
        "axes.edgecolor": "#cbd5e1",
        "axes.spines.right": False,
        "axes.spines.top": False,
    }
)
fig, axs = plt.subplots(2, 2, figsize=(12, 8), layout="constrained")
fig.suptitle(
    "ADN  /  R07     •     Kdy měnit spoje a kdy obnovovat paměť",
    weight="bold",
    size=16,
)
a, b, c, d = axs.flat
ink = "#235792"
red = "#bd561f"
teal = "#087e72"
x = pd.read_csv("intervals.csv")
for i, (mode, label, color) in enumerate(
    [("grow", "Běžná", ink), ("adaptive", "Adaptivní", teal), ("low", "Nízká", red)]
):
    z = x[
        (x.group == "post") & x.pair.isin([mode + "-" + str(w) for w in [96, 256, 448]])
    ]
    a.errorbar(
        [v + (i - 1) * 0.08 for v in range(3)],
        z["mean"],
        yerr=z.high - z["mean"],
        color=color,
        marker="o",
        label=label,
        capsize=3,
    )
a.axhline(0, color="#8793a6", lw=1)
a.set_xticks(range(3), ["96", "256", "448"])
a.set_xlabel("Šířka sítě")
a.set_ylabel("Rozdíl vůči pevné síti v bodech")
a.legend(
    ncol=3, fontsize=8, loc="lower center", bbox_to_anchor=(0.5, 1.0), frameon=False
)
a.set_title("Osm úloh po konsolidaci • 95% intervaly", pad=30, weight="bold")
s = pd.read_csv("edge_summary.csv")
for regime, label, color in [
    ("stable", "Stálé vztahy", ink),
    ("drift", "Změny vztahů", red),
]:
    z = s[(s.regime == regime) & (s.budget == 8)]
    b.plot(range(3), z.adaptive - z.freeze8, "o-", label=label, color=color)
b.set_xticks(range(3), ["32", "128", "512"])
b.set_xlabel("Počet vstupů při osmi spojích na výstup")
b.set_ylabel("Rozdíl vůči zmrazení v bodech")
b.legend(frameon=False, loc="center")
b.set_title("Syntetická úloha • průběžná výměna", weight="bold")
u = pd.read_csv("sleep_summary.csv", index_col=0)
labels = {
    "before": "Bez opakování",
    "recent1": "Poslední úloha",
    "recent3": "Poslední tři",
    "block": "Vše po blocích",
    "all": "Vše promíchané",
}
v = u.loc[list(labels), "256"]
bars = c.barh(list(labels.values()), v, color=[ink, ink, ink, red, teal])
c.bar_label(bars, fmt="%.2f", padding=3)
c.set_xlim(70, 84)
c.set_xlabel("Přesnost (%) • detail od 70 %")
c.set_title("Sekvenční učení • šířka 256", weight="bold")
q = pd.read_csv("board_summary.csv", index_col=0, header=[0, 1])
for k, label, color in [
    ("votes", "Hlasování", ink),
    ("latest", "Poslední zápis", red),
    ("auto", "Automatická volba", teal),
]:
    d.plot(
        range(3),
        [q.loc[k, (v, "0.2")] for v in ["0.0", "0.01", "0.08"]],
        "o-",
        label=label,
        color=color,
    )
d.set_xticks(range(3), ["0 %", "1 %", "8 %"])
d.set_xlabel("Pravděpodobnost změny faktu za cyklus")
d.set_ylabel("Přesnost (%)")
d.set_ylim(20, 105)
d.legend(frameon=False, loc="lower left")
d.set_title("Paměť • 20 % chybných zápisů", weight="bold")
for ax in axs.flat:
    ax.grid(axis="y", alpha=0.15)
fig.savefig("results.svg")
fig.savefig("/tmp/g7.png", dpi=70)
