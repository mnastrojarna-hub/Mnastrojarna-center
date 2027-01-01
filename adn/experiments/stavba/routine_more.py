"""Routine work, more readings of the vectors saved by routine.py (no model is run).

For every small core with saved vectors (OUT_PREFIX_<model>.npz of routine.py) and the last (biggest) model:
  reader N            the learned linear reader fitted on N solved cases
  reader short R      the reader fitted on the address cut to R numbers (principal directions of the store)
  pyramid sure S      the small core's reader answers when it gives its class at least probability S,
                      the other items go to the big model's reader; the bill is relative to the big model alone
Usage: routine_more.py TASK OUT_CSV BIG_NPZ SMALL_NPZ [...]
"""

import csv, sys
import numpy as np
from sklearn.decomposition import PCA
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

task, out, big_path = sys.argv[1:4]


def fit(keys, labels, short=None):
    steps = [StandardScaler()] + ([PCA(short, random_state=0)] if short else []) + [LogisticRegression(max_iter=300)]
    return make_pipeline(*steps).fit(keys, labels)


ci = lambda acc: round(196 * acc.std(ddof=1) / np.sqrt(len(acc)), 2)
big = np.load(big_path)
test_y, store_y = big["test_y"], big["store_y"]
big_model = fit(big["keys"].astype(np.float32), store_y)
big_choice = big_model.predict(big["vec"].astype(np.float32))
big_cost = float(big["cost"])
rows = [[task, big_path.split("/")[-1][:-4], "reader", len(store_y), "", len(test_y), round(100 * (big_choice == test_y).mean(), 2), ci(big_choice == test_y), 1.0, 1.0, ""]]
print(*rows[-1], flush=True)
for path in sys.argv[4:]:
    x = np.load(path)
    name, keys, vec, cost = path.split("/")[-1][:-4], x["keys"].astype(np.float32), x["vec"].astype(np.float32), float(x["cost"])
    y = x["store_y"]
    for n in [n for n in (300, 1000, 3000, len(y)) if n <= len(y)]:
        acc = fit(keys[:n], y[:n]).predict(vec) == test_y
        rows.append([task, name, "reader", n, "", len(test_y), round(100 * acc.mean(), 2), ci(acc), round(cost / big_cost, 3), round(big_cost / cost, 2), ""])
        print(*rows[-1], flush=True)
    for short in (16, 64, 256):
        acc = fit(keys, y, short).predict(vec) == test_y
        rows.append([task, name, f"reader short {short}", len(y), "", len(test_y), round(100 * acc.mean(), 2), ci(acc), round(cost / big_cost, 3), round(big_cost / cost, 2), f"the memory of an address: {2 * short} bytes"])
        print(*rows[-1], flush=True)
    model = fit(keys, y)
    prob = model.predict_proba(vec)
    choice, sure = model.classes_[prob.argmax(1)], prob.max(1)
    for s in (0.5, 0.7, 0.9, 0.97):
        own = sure >= s
        mixed = np.where(own, choice, big_choice) == test_y
        bill = cost / big_cost + (1 - own.mean())
        rows.append([task, f"{name} -> big", f"pyramid sure {s}", len(y), "", len(test_y), round(100 * mixed.mean(), 2), ci(mixed), round(bill, 3), round(1 / bill, 2),
                     f"the small core answers {100 * own.mean():.1f} % of items, right in {100 * (choice == test_y)[own].mean():.1f} % of them"])
        print(*rows[-1], flush=True)
with open(out, "w") as f:
    w = csv.writer(f)
    w.writerow("task model what stored_cases megabytes items correct_pct ci95_points bill_vs_big times_cheaper note".split())
    w.writerows(rows)
