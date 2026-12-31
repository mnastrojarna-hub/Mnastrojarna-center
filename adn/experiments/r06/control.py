"""Offline diagnostic only. Rotated quotas depend on a finished training run."""

import core as c
from core import csv, sys, mp, ROOT

if __name__ == "__main__":
    with open(ROOT / "core.csv") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 1440
    jobs = []
    for d in (96, 256):
        for s in range(401, 407):
            r = {
                x["task"]: float(x["ratio"])
                for x in rows
                if x["mode"] == "adaptive"
                and x["arm"] == "equal"
                and int(x["seed"]) == s
                and int(x["width"]) == d
            }
            a = [r[t] for t in c.NAMES]
            jobs.append((d, "rotate", 16, 2, s, a[3:] + a[:3]))
    c.init()
    with mp.get_context("fork").Pool(int(sys.argv[1])) as pool, open(
        ROOT / "control.csv", "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow(c.HEADER)
        for rows in pool.imap_unordered(c.job, jobs):
            writer.writerows(rows)
            f.flush()
