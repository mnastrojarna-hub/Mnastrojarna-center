import csv, itertools, numpy as np
from collections import defaultdict

groups = defaultdict(list)
for r in csv.DictReader(open("revised.csv")):
    if r["stage"] not in [
        "end",
        "load",
        "restored",
        "reloaded",
        "mixed_again",
        "digits",
    ]:
        continue
    key = (r["slots"], r["mode"], r["round"], r["stage"], r["writes"])
    a = [float(v or 0) for v in list(r.values())[7:]]
    groups[key].append([np.mean(a[:7]), *a])
with open("means.csv", "w") as f:
    w = csv.writer(f)
    w.writerow(
        ["slots", "mode", "round", "stage", "writes", "avg7", *list(r.keys())[7:]]
    )
    for key, vals in groups.items():
        assert len(vals) == 3
        w.writerow(
            [
                *key,
                *np.round(np.mean(vals, axis=0), 3)[
                    : (
                        None
                        if key[3] in ["load", "restored", "reloaded", "mixed_again"]
                        else -2
                    )
                ],
            ]
        )
with open("paired.csv", "w") as f:
    w = csv.writer(f)
    w.writerow(["left", "right", "mean_delta", "lo", "hi"])
    rng = np.random.default_rng(42)
    for l, r in [("16-2", "16-0"), ("128-2", "128-0"), ("128-2", "16-2")]:
        d = np.loadtxt("score" + l + ".txt") - np.loadtxt("score" + r + ".txt")
        assert len(d) == 7000
        b = np.concatenate([rng.choice(d, (100, len(d))).mean(1) for i in range(50)])
        w.writerow([l, r, d.mean(), *np.percentile(b, [2.5, 97.5])])
groups.clear()
for r in csv.DictReader(open("pressure.csv")):
    key = (r["slots"], r["mode"], r["round"], r["stage"])
    a = np.array([float(v or 0) for v in list(r.values())[7:]])
    groups[key].append([np.mean(a[:7]), a[0], a[-2]])
with open("stress.csv", "w") as f:
    w = csv.writer(f)
    w.writerow(["slots", "mode", "round", "stage", "mean7", "digits", "new_recall"])
    for key, vals in groups.items():
        assert len(vals) == 3
        w.writerow([*key, *np.round(np.mean(vals, axis=0), 3)])
