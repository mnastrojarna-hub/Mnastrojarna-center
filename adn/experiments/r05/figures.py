"""Generate two figures from the recorded CSV, no training or checkpoint access."""

from analysis import *
import matplotlib.pyplot as plt

plt.rcParams.update({"svg.fonttype": "none", "svg.hashsalt": "adn-05", "font.size": 10})
teal = "#087965"
blue = "#375274"
red = "#B65431"
gray = "#697283"


def decorate(ax):
    ax.spines[["top", "right"]].set_visible(False)
    ax.set_axisbelow(True)
    ax.grid(axis="y", alpha=0.2)


def first():
    fig, axes = plt.subplots(2, 1, figsize=(10, 7.5), layout="constrained")
    s = replay(read("confirm", 90))
    a = axes[0]
    for j, (arch, label, c) in enumerate(
        [
            ("dense-256-0", "Hustá síť", gray),
            ("grow-256-16", "Obnova spojů", blue),
            ("fixed-256-16", "Pevná maska", teal),
        ]
    ):
        p = s[s.id == arch].set_index("policy")
        heights = [
            p.pre.iloc[0],
            p.loc["recent", "post"],
            p.loc["tiny", "post"],
            p.loc["balanced", "post"],
        ]
        bars = a.bar(
            np.arange(4) + (j - 1) * 0.25, heights, width=0.235, label=label, color=c
        )
        a.bar_label(bars, fmt="%.1f", padding=3, fontsize=9)
    a.set_xticks(
        range(4),
        [
            "Bez dalších kroků",
            "Poslední úloha",
            "32 z každé úlohy",
            "256 z každé úlohy",
        ],
    )
    a.set(ylim=(0, 100), ylabel="Přesnost (%)")
    a.set_title(
        "Konsolidace  ·  80 kroků navíc, průměr deseti úloh", loc="left", weight="bold"
    )
    a.legend(frameon=False, loc="lower center", ncol=3, bbox_to_anchor=(0.5, -0.25))
    decorate(a)
    a = axes[1]
    sub = (
        pd.read_csv(ROOT / "fresh.csv")
        .query("mode=='fixed'")
        .groupby("arm")
        .mean(numeric_only=True)
    )
    for i, (name, col, c) in enumerate(
        [("Původní pravidlo", "old", blue), ("Nové pravidlo", "changed", teal)]
    ):
        y = sub.loc[["unchanged", "shared", "split"], col].values * 100
        x = np.arange(3)
        bars = a.bar(x + 0.1 + i * 0.33, y, width=0.31, label=name, color=c)
        a.bar_label(bars, fmt="%.1f", padding=3, fontsize=9)
    a.set_xticks(
        np.arange(3) + 0.265,
        ["Po konsolidaci", "Další společný trénink výstupu", "Dva samostatné výstupy"],
    )
    a.set(ylim=(0, 105), ylabel="Přesnost (%)")
    a.set_title(
        "Stará a nová verze  ·  8 192 stejných vstupů, síť zná verzi pravidla",
        loc="left",
        weight="bold",
    )
    a.legend(frameon=False, loc="lower center", ncol=2, bbox_to_anchor=(0.5, -0.25))
    decorate(a)
    fig.savefig(ROOT / "replay.svg", metadata={"Date": None})
    return fig


def second():
    a = pd.read_csv(ROOT / "fixed_comparison.csv").sort_values("delta")
    fig, ax = plt.subplots(figsize=(10, 10), layout="constrained")
    ax.axvspan(-1, 1, color="#DCEEEA")
    ax.axvline(0, color=teal, lw=1)
    for i, r in enumerate(a.itertuples()):
        c = red if r.high < -1 else teal if r.low >= -1 and r.high <= 1 else blue
        ax.plot([r.low, r.high], [i, i], color=c, lw=2)
        ax.scatter(r.delta, i, color=c, s=28)
        ax.text(2.4, i, f"{r.post_test:.2f} %", va="center", ha="left", fontsize=9)
    ax.set_yticks(range(len(a)), a.id)
    ax.set_xlim(min(a.low) - 0.25, 3.8)
    ax.set_ylim(-0.9, len(a) + 0.2)
    ax.set_title(
        "Rozdíl vůči pevné síti se 16 směry  ·  šest párových běhů",
        loc="left",
        weight="bold",
    )
    ax.set_xlabel(
        "Rozdíl v procentních bodech  ·  úsečky ukazují 95% interval, pásmo ±1 bod"
    )
    ax.text(2.4, len(a) - 0.15, "Přesnost", fontsize=9, weight="bold")
    decorate(ax)
    fig.savefig(ROOT / "comparison.svg", metadata={"Date": None})
    return fig


if __name__ == "__main__":
    first()
    second()
