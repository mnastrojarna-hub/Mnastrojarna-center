"""Do two models fail on the same questions?  (the ceiling for a second opinion: hemispheres, critics)

Reads the per-question results that yardstick.py leaves next to its CSV (OUT_<model>.npz) and, for every pair of
models, writes how often both are right, how often at least one is right (what a perfect judge between the two
would reach) and what at least one right would be if the second model only guessed (first + (1 - first) / 4).

Usage: pairs.py LINE_CSV OUT_CSV
"""

import csv, itertools, sys
import numpy as np

names = [r["model"].split("/")[-1] for r in csv.DictReader(open(sys.argv[1]))]
right = {n: np.load(sys.argv[1].replace(".csv", f"_{n}.npz"))["right"] for n in names}
rows = []
for a, b in itertools.combinations(names, 2):
    if right[a].mean() < right[b].mean():
        a, b = b, a
    ra, rb = right[a], right[b]
    rows.append([a, b, round(100 * ra.mean(), 2), round(100 * rb.mean(), 2), round(100 * (ra * rb).mean(), 2), round(100 * np.maximum(ra, rb).mean(), 2),
                 round(100 * (ra.mean() + (1 - ra.mean()) / 4), 2), round(float(np.corrcoef(ra, rb)[0, 1]), 3)])
with open(sys.argv[2], "w") as f:
    w = csv.writer(f)
    w.writerow("better_model other_model better_correct_pct other_correct_pct both_correct_pct at_least_one_correct_pct at_least_one_if_other_guessed_pct correlation_of_errors".split())
    w.writerows(rows)
for r in rows:
    print(*r)
