"""Generate figures from analysed CSV files."""

import matplotlib as mpl

mpl.use("Agg")
import matplotlib.pyplot as plt
from analysis import read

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
fig, axs = plt.subplots(2, 2, figsize=(13, 9), layout="constrained")
fig.suptitle("ADN  /  R08     •     Které kombinace pomáhají?", weight="bold", size=16)
a, b, c, d = axs.flat
ink = "#235792"
red = "#bd561f"
teal = "#087e72"
x = read("test_summary")
z = x[x.replay == "mix"].sort_values("plain")
a.plot(z.plain, z.name, "o", color=ink, label="Samotná síť")
a.plot(z.policy, z.name, "D", color=teal, label="Volba paměti dle úlohy", ms=4)
a.hlines(z.name, z.plain, z.policy, color="#b5c5ce", zorder=-1)
a.set_xlabel("Přesnost (%) • 128 příkladů na úlohu")
a.legend(
    frameon=False, fontsize=8, ncol=2, loc="lower center", bbox_to_anchor=(0.5, 1.0)
)
a.set_title("18 konfigurací • míšení uvnitř dávek", pad=25, weight="bold")
s = read("sizes_summary")
for method, label, color in [
    ("plain", "Síť", ink),
    ("fast", "Rychlé váhy", red),
    ("both", "Obě paměti", teal),
]:
    w = s[s["train"] == s["read"]]
    b.plot(range(3), w[method], "o-", label=label, color=color)
b.set_xticks(range(3), ["32", "128", "512"])
b.set_xlabel("Příklady na úlohu pro opakování i čtení")
b.set_ylabel("Přesnost (%)")
b.legend(frameon=False, loc="lower right")
b.set_title("Stejný rozsah obou pamětí • čtyři sítě", weight="bold")
v = s.pivot(index="train", columns="read", values="both")
c.imshow(v, cmap="Blues", aspect="auto", vmin=v.min().min() - 1, vmax=v.max().max() + 1)
for i in range(3):
    for j in range(3):
        c.text(
            j,
            i,
            f"{v.iloc[i,j]:.2f}".replace(".", ",") + " %",
            ha="center",
            va="center",
            color="white" if v.iloc[i, j] > v.values.mean() else "#122641",
            weight="bold",
            fontsize=12,
        )
c.set_yticks(range(3), v.index)
c.set_xticks(range(3), v.columns)
c.set_ylabel("Příklady pro konsolidaci")
c.set_xlabel("Příklady pro čtení při odpovědi")
c.set_title("Kombinace rychlých vah a sousedů", weight="bold")
u = read("large_tasks")
u = u[u["read"] == 2048].set_index("task")
labels = {
    "change": "Změna pravidla",
    "combined": "Složené pravidlo",
    "digits": "Číslice",
    "fashion": "Oděvy",
    "letter": "Písmena",
    "motion": "Pohyb",
    "news": "Zprávy",
    "interaction": "Interakce",
}
delta = (u.both - u.plain).sort_values()
bars = d.barh(
    [labels[k] for k in delta.index],
    delta,
    color=[teal if v >= 0 else red for v in delta],
)
d.axvline(0, color="#8793a6", lw=1)
d.bar_label(bars, fmt="%+.2f", padding=3)
d.margins(x=0.18)
d.set_xlabel("Rozdíl vůči vlastní síti bez čtení v bodech")
d.set_title("Přínos obou pamětí • čtení 2 048, dvě sítě", weight="bold")
for ax in [a, b, d]:
    ax.grid(axis="x", alpha=0.15)
fig.savefig("results.svg")
fig.savefig("/tmp/g8.png", dpi=75)
