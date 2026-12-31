import csv, numpy as np
from collections import defaultdict


def gather(name):
    for seed in [17, 41, 89]:
        yield from csv.DictReader(open(name + str(seed) + ".csv"))


def write(file, fields, rows):
    with open(file, "w") as f:
        w = csv.writer(f)
        w.writerow(fields)
        for key, a in rows.items():
            assert len(a) == 3
            w.writerow([*key, *np.round(np.mean(a, axis=0), 3)])


g = defaultdict(list)
for name in ["long", "wide", "small", "big"]:
    for r in gather(name):
        scores = [
            float(r[k])
            for k in "digits fashion activity letters news czech topics".split()
        ]
        g[name, r["mode"], r["slots"], r["stage"], r["round"]].append(
            [
                float(r.get("leaves", 65536)),
                np.mean(scores),
                float(r["all_new"] or 0),
                *scores,
            ]
        )
write(
    "results.csv",
    "run mode slots stage round leaves old7 new digits fashion activity letters news czech topics".split(),
    g,
)
g.clear()
for r in gather("cycle"):
    g[r["policy"], r["phase"], r["query"]].append(
        [float(r[k]) for k in "before after A B C leaves bytes added removed".split()]
    )
write(
    "cycles.csv",
    "policy phase query before after A B C leaves bytes added removed".split(),
    g,
)
g.clear()
for r in gather("sleep"):
    g[r["mode"], r["phase"], r["region"]].append(
        [
            float(r[k])
            for k in "daylight before_fit after_fit live_bytes disk_bytes added_cells removed_cells restored_ms".split()
        ]
    )
write(
    "nights.csv",
    "mode phase region daylight before_fit after_fit live_bytes disk_bytes added_cells removed_cells restored_ms".split(),
    g,
)
g.clear()
for r in gather("local"):
    g[r["policy"], r["night"], r["active"]].append(
        [
            float(r[k])
            for k in "pre_active post_active post_full extra_cells freed created".split()
        ]
    )
write(
    "depth.csv",
    "policy night active pre_active post_active post_full extra_cells freed created".split(),
    g,
)
g.clear()
for r in gather("subtree"):
    g[(r["policy"],)].append([float(v) for v in list(r.values())[2:]])
write("archive.csv", list(r.keys())[1:], g)
