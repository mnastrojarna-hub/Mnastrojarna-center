from chains import run
import csv

with open("transfer.csv", "w") as f:
    w = csv.writer(f)
    w.writerow(
        ["noise", "exceptions", "mode", "total", "correct", "novel", "correct_novel"]
    )
    for noise, exceptions in [(0, 0), (0.05, 0), (0.2, 0), (0, 0.05), (0, 0.2)]:
        rows = [
            r
            for s in range(904, 907)
            for r in run(s, 2, 0.75, noise, exceptions)
            if r[2] == 12 and r[4] == 1
        ]
        for mode in ("inferred", "inferred_clean"):
            a = [r for r in rows if r[3] == mode]
            w.writerow(
                [
                    noise,
                    exceptions,
                    mode,
                    6000,
                    *[sum(r[j] for r in a) for j in (6, 7, 8)],
                ]
            )
