"""Generate summary tables and graph from recorded runs only."""

import pandas as pd
import matplotlib.pyplot as plt


def read(n):
    return pd.read_csv(n + ".csv")


labels = ["digits", "fashion", "letter", "motion", "news"]
a = read("multitask")
b = read("joint")
c = read("robust")
u = read("transfer")
r = read("routing")
assert [len(x) for x in (a, b, c, u, r)] == [21, 24, 45, 36, 27]
for x in (a, b, c, u, r):
    assert x.notna().all().all()
for _, row in c[c.condition == "without_new"].iterrows():
    z = b[
        (b["mode"] == row["mode"])
        & (b.width == row.width)
        & (b.seed == row.seed)
        & (b.memory == "raw")
    ]
    assert z.new.item() == row.removed
for x, groups, cols in [
    (a, ["mode", "directions"], ["live", *labels, "mean"]),
    (
        b,
        ["width", "mode", "memory"],
        ["params", "live", "new", "all5", "rule", "learned"],
    ),
    (c, ["width", "mode", "condition"], ["mean", "all5", "learned"]),
    (u, ["width", "mode", "per_class"], ["raw", "pixels", "features", "mix"]),
    (r, ["width", "mode", "layer"], ["effective", "domain_bits"]),
]:
    print(x.groupby(groups)[cols].mean().round(5).to_string())
plt.rcParams.update({"svg.fonttype": "none", "svg.hashsalt": "adnr04", "font.size": 10})
fig, axs = plt.subplots(2, 1, figsize=(9, 7), layout="constrained")
for k, (mode, d, label, color) in enumerate(
    [
        ("dense", 256, "Hustá 256", "#59677e"),
        ("fixed", 256, "Pevná 256", "#9c6434"),
        ("grow", 256, "ADN 256", "#008477"),
        ("grow", 384, "ADN 384", "#674bb2"),
    ]
):
    sub = c[(c.width == d) & (c["mode"] == mode)]
    clean = sub[sub.condition == "complete"]
    miss = sub[sub.condition == "missing"]
    vals = [
        clean["mean"].mean(),
        clean.all5.mean(),
        clean.learned.mean(),
        miss.all5.mean(),
    ]
    axs[0].bar(
        [i + 0.19 * (k - 1.5) for i in range(4)],
        [v * 100 for v in vals],
        width=0.18,
        label=label,
        color=color,
    )
    sub = u[(u.width == d) & (u["mode"] == mode)]
    v = [sub.raw.mean(), *sub.groupby("per_class").mix.mean().to_list()]
    axs[1].plot(
        range(4), [z * 100 for z in v], color=color, lw=2, marker="o", label=label
    )
axs[0].set_xticks(
    range(4),
    [
        "Průměr pěti úloh",
        "Všech pět správně",
        "Řetězec pěti kroků",
        "Všech pět správně\npři ztrátě 25 % vstupu",
    ],
)
axs[0].set(ylim=(0, 103))
axs[0].set_title(
    "Pět různých úloh  ·  bez přesných shod s tréninkem", loc="left", weight="bold"
)
axs[0].legend(frameon=False, ncol=4, loc="lower center", bbox_to_anchor=(0.5, -0.35))
axs[1].set_xticks(
    range(4),
    ["Bez paměti", "1 vzor na číslici", "8 vzorů na číslici", "32 vzorů na číslici"],
)
axs[1].set_title(
    "Přenos na USPS  ·  pevné váhy a přidané příklady v paměti",
    loc="left",
    weight="bold",
)
for ax in axs:
    ax.set_ylabel("Správně (%)")
    ax.spines[["right", "top"]].set_visible(False)
    ax.set_axisbelow(True)
    ax.grid(axis="y", alpha=0.2)
fig.savefig("results.svg", metadata={"Date": None})
