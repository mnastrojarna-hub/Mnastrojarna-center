from chains import run
import csv

with open("stress.csv", "w") as f:
    w = csv.writer(f)
    w.writerow(
        [
            "coverage",
            "noise",
            "mode",
            "total",
            "correct",
            "novel",
            "correct_novel",
            "computed",
            "cached",
        ]
    )
    for frac, noise in [
        (0.10, 0),
        (0.25, 0),
        (0.5, 0),
        (0.75, 0),
        (0.75, 0.05),
        (0.75, 0.2),
    ]:
        rows = [
            r
            for s in range(901, 904)
            for r in run(s, 2, frac, noise)
            if r[2] == 12 and r[4] == 1
        ]
        for mode in ("exact", "shared", "inferred", "inferred_cache", "inferred_clean"):
            a = [r for r in rows if r[3] == mode]
            w.writerow(
                [
                    frac,
                    noise,
                    mode,
                    6000,
                    *[sum(r[j] for r in a) for j in (6, 7, 8, 9, 10)],
                ]
            )
