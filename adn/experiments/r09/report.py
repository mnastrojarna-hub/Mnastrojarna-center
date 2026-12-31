"""Recompute the decisions from captured GitHub log lines."""

import json, csv, statistics, math, sys
from pathlib import Path
from statistics import mean

raw = []
for arg in sys.argv[1:] or ["results.log"]:
    for line in Path(arg).read_text().splitlines():
        if "R09DATA {" in line:
            row = json.JSONDecoder().raw_decode(line.split("R09DATA ", 1)[1])[0]
            raw.append(row)
modes = ["small", "adn", "big", "loop"]
seeds = [901, 902, 903]
by = {(row["model"], row["seed"]): row for row in raw}
assert len(by) == len(raw) == 12
for key, r in by.items():
    expected = (
        90624
        + 789760 * r["depth"]
        + (21008 * r["depth"] if r["model"] in ["adn", "loop"] else 0)
    )
    assert r["params"] == expected and r["tokens"] == 196608 and r["width"] == 256
    assert all(v > 0 and math.isfinite(v) for k, v in r.items() if k != "model")


def avg(m, k):
    return mean(by[m, s][k] for s in seeds)


def differences(a, b, k="bpb"):
    return [(by[a, s][k] / by[b, s][k] - 1) * 100 for s in seeds]


fields = [
    "params",
    "tokens",
    "train_sec",
    "ms",
    "half_val",
    "val",
    "bpb",
    "knn",
    "fast",
    "both",
]
with open("summary.csv", "w") as f:
    w = csv.writer(f)
    w.writerow(["model", *fields, "bytes_per_s"])
    for m in modes:
        vals = [round(avg(m, k), 6) for k in fields]
        w.writerow([m, *vals, round(avg(m, "tokens") / avg(m, "train_sec"))])
        print(m, *vals)
with open("pairs.csv", "w") as f:
    w = csv.writer(f)
    w.writerow(
        ["model", "base", "metric", "901", "902", "903", "mean_pct", "low95", "high95"]
    )
    for m, b in [
        ("adn", "small"),
        ("big", "small"),
        ("adn", "big"),
        ("loop", "big"),
        ("loop", "adn"),
    ]:
        for k in ["bpb", "train_sec", "ms", "knn", "fast", "both"]:
            x = differences(m, b, k)
            h = statistics.stdev(x) * 4.302653 / math.sqrt(3)
            w.writerow(
                [
                    m,
                    b,
                    k,
                    *[round(v, 5) for v in x + [mean(x), mean(x) - h, mean(x) + h]],
                ]
            )
            if k == "bpb":
                print(m, b, [round(v, 3) for v in x])
routing = (
    avg("adn", "bpb") <= 0.99 * avg("small", "bpb")
    and max(differences("adn", "small")) < 0
)
strong = avg("big", "bpb") <= 0.99 * avg("small", "bpb")
print("routing", routing, "stronger reference", strong)
for m in ("adn", "loop"):
    print(
        m,
        "ratio",
        avg("big", "params") / avg(m, "params"),
        "compression",
        strong
        and avg("big", "params") >= 2 * avg(m, "params")
        and max(differences(m, "big")) <= 1,
    )
