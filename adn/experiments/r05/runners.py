"""Exploratory audit of runner-up families, separate from the primary comparison."""

from lifelong import *
import lifelong as l
from alternatives import Alternative
from plastic import Plastic
import pandas as pd

original = l.Net


def net(mode, d, D):
    if mode.startswith(("benefit", "count")):
        return Plastic(mode, d, D)
    if mode in ("shared", "compact", "top1", "top4"):
        return Alternative(mode, d, D)
    return original(mode, d, D)


def best(file, modes):
    df = pd.read_csv(ROOT / (file + ".csv"), usecols=["mode", "width", "D", "post_val"])
    sub = df[df["mode"].isin(modes)]
    return sub.groupby(["mode", "width", "D"]).post_val.mean().idxmax()


if __name__ == "__main__":
    group = sys.argv[1]
    if group == "main":
        # Include the strongest other stochastically rewired, restricted and larger fixed controls.
        extra = [
            ("random", 384, 8),
            ("fixed", 384, 8),
            ("local", 256, 8),
            ("grow", 384, 8),
        ]
    elif group == "alt":
        extra = [
            ("compact", 64, 8),
            ("compact", 64, 0),
            best("alternatives", ["shared"]),
            best("alternatives", ["top1", "top4"]),
            best("alternatives", ["small"]),
        ]
    else:
        extra = [
            best("plastic", ["count30"]),
            best("plastic", ["benefit10", "benefit30", "benefit50"]),
        ]
    print(extra, flush=True)
    l.Net = net
    l.execute(
        [
            (m, int(d), int(D), s, "balanced")
            for m, d, D in extra
            for s in range(201, 207)
        ],
        "extra_" + group,
        int(sys.argv[2]),
    )
