import csv, numpy as np
from collections import defaultdict

groups = defaultdict(list)
for name in ["neural", "extended"]:
    for seed in [17, 41, 89]:
        for r in csv.DictReader(open(name + str(seed) + ".csv")):
            if name == "extended" and int(r["epoch"]) <= 12:
                continue
            groups[(r["model"], int(r["epoch"]))].append(
                [float(v) for v in list(r.values())[5:]]
            )
for r in csv.DictReader(open("raster.csv")):
    groups[(r["mode"], 0)].append([float(v) for v in list(r.values())[4:]])
with open("summary.csv", "w") as f:
    w = csv.writer(f)
    w.writerow("method epoch qa1 qa2 qa3 qa11 qa12 qa13 all".split())
    for (method, ep), a in groups.items():
        assert len(a) == 3
        w.writerow([method, ep, *np.round(np.mean(a, axis=0), 3)])
