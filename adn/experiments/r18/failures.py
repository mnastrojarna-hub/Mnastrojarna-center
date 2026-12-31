from prepare import *
from collections import Counter
import csv

counts = Counter()
for ln in next(root.glob("qa16_*test.txt")).read_text().lower().splitlines():
    n, s = ln.split(" ", 1)
    if n == "1":
        kinds = {}
        colors = {}
    if "?" in s:
        q, answer, _ = s.split("\t")
        name = q.split()[-1].strip("?")
        options = {
            color for person, color in colors.items() if kinds[person] == kinds[name]
        }
        counts[
            (
                "no_path"
                if not options
                else (
                    "ambiguous"
                    if len(options) > 1
                    else "right" if answer in options else "wrong"
                )
            )
        ] += 1
    else:
        z = s.strip(".").split()
        (kinds if len(z) == 4 else colors)[z[0]] = z[-1]
with open("failures.csv", "w") as f:
    w = csv.writer(f)
    w.writerow(["status", "count"])
    w.writerows(counts.items())
print(counts)
