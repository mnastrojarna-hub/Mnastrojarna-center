import pandas as pd
import matplotlib as mpl

mpl.use("Agg")
import matplotlib.pyplot as plt

mpl.rcParams.update(
    {
        "svg.fonttype": "none",
        "font.size": 10,
        "text.color": "#142844",
        "axes.edgecolor": "#cbd5e1",
        "axes.spines.right": False,
        "axes.spines.top": False,
    }
)
fig, axs = plt.subplots(1, 2, figsize=(12, 4.7), layout="constrained")
p = pd.read_csv("contrasts.csv")
a = p[(p.scope == "all") & (p.width == "256") & (p.B == "fixed16k2_equal")].set_index(
    "A"
)
b = pd.read_csv("compression.csv")
b = b[(b.D == 16) & (b.width == 32)].set_index("task")
for ax, x, labels, title in [
    (
        axs[0],
        a,
        {
            "fixed0k2_equal": "Bez adaptéru",
            "fixed4k2_equal": "4 směry",
            "fixed64k2_equal": "64 směrů",
            "fixed16k4_equal": "4 aktivní ze 16",
            "low16k2_equal": "Nízká výměna",
            "grow16k2_equal": "Běžná výměna",
            "random16k2_equal": "Náhodný růst",
            "adaptive16k2_equal": "Adaptivní výměna",
            "fixed16k2_by_loss": "Paměť podle chyby",
        },
        "Šířka 256 vůči pevné síti se 16 směry",
    ),
    (
        axs[1],
        b,
        {
            "motion": "Pohyb",
            "fashion": "Oděvy",
            "combined": "Složené pravidlo",
            "interaction": "Interakce",
            "letter": "Písmena",
        },
        "Menší specialista vůči většímu · 16 směrů",
    ),
]:
    ax.axvspan(-1, 1, color="#e0f2ed")
    ax.axvline(0, color="#496878", lw=1)
    for i, k in enumerate(labels):
        r = x.loc[k]
        color = "#037965" if r.low >= -1 and r.high <= 1 else "#af4714"
        ax.plot([r.low, r.high], [i, i], color=color, lw=2)
        ax.plot(r.delta, i, "o", color=color)
    ax.set_yticks(range(len(labels)), labels.values())
    ax.set_ylim(len(labels) - 0.5, -0.5)
    ax.set_title(title, fontsize=12, weight="bold", pad=14)
    ax.set_xlabel("Rozdíl přesnosti v procentních bodech")
fig.suptitle(
    "ADN R06    /    Párové 95% intervaly pro šest semen    ·    pásmo ±1 bod",
    fontsize=14,
    weight="bold",
)
fig.savefig("results.svg")
fig.savefig("/tmp/fig6.png", dpi=70)
