import csv, json, statistics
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
fig, (a, b) = plt.subplots(1, 2, figsize=(11, 4.4), layout="constrained")
fig.suptitle("ADN R09   /   Kvalita a čas na stejném CPU", weight="bold", size=15)
rows = [json.loads(line.split(" ", 1)[1]) for line in open("results.log")]
labels = ["Transformer 4,83 M", "ADN 4,96 M", "Transformer 10,36 M", "ADN 4,96 M × 2"]
colors = ["#235792", "#067860", "#235792", "#067860"]
for ax, metric, title in [
    (a, "bpb", "Test • bitů na bajt"),
    (b, "ms", "Čas na okno 96 bajtů • ms"),
]:
    for j, key in enumerate(["small", "adn", "big", "loop"]):
        values = [r[metric] for r in rows if r["model"] == key]
        ax.plot([min(values), max(values)], [j, j], lw=2, color=colors[j])
        ax.scatter(values, [j] * 3, marker="o", color=colors[j], s=30, zorder=3)
        ax.text(
            max(values) + (0.004 if metric == "bpb" else 0.5),
            j,
            format(
                statistics.mean(values), ".4f" if metric == "bpb" else ".2f"
            ).replace(".", ","),
            va="center",
            size=10,
        )
    ax.set_yticks(range(4), labels if ax == a else [""] * 4)
    ax.set_ylim(3.55, -0.55)
    ax.set_title(title, pad=12, weight="bold")
    ax.grid(axis="x", alpha=0.2)
    lo, hi = ax.get_xlim()
    ax.set_xlim(lo, hi + 0.25 * (hi - lo))
fig.supxlabel(
    "Nižší hodnoty jsou lepší. Body ukazují tři běhy, čísla jejich průměry.", size=10
)
fig.savefig("results.svg")
fig.savefig("/tmp/g9.png", dpi=80)
