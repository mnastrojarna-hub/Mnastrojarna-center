"""Routine work, two small models side by side ("two hemispheres"), from the vectors saved by routine.py / routine_encoder.py.

Both small models read the item, each has its own learned reader over the same solved cases.  No model is run here.
  reader                 each model alone
  joint address          the two vectors side by side, one reader over both
  joint vote             the two readers' probabilities averaged
  agree -> answer        the item is answered when both readers choose the same class, the other items go to the big
                         model's reader; the bill = both small models for every item + the big model for the rest
  agree and sure S       as above, and the averaged probability of the class must be at least S
The bill is relative to the big model alone (the last column: how many times cheaper).
Usage: routine_pair.py TASK OUT_CSV BIG_NPZ A_NPZ+B_NPZ [A_NPZ+B_NPZ ...]
"""

import csv, sys
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

task, out, big_path = sys.argv[1:4]
short = lambda path: path.split("/")[-1][:-4].replace(f"routine_{task}_", "").replace(f"encoder_{task}_", "")
ci = lambda acc: round(196 * acc.std(ddof=1) / np.sqrt(len(acc)), 2)
fit = lambda keys, labels: make_pipeline(StandardScaler(), LogisticRegression(max_iter=300)).fit(keys, labels)
cache = {}


def side(path):
    """-> stored vectors, test vectors, the cost of reading one item, the reader's probabilities on the test items"""
    if path not in cache:
        x = np.load(path)
        keys, vec = x["keys"].astype(np.float32), x["vec"].astype(np.float32)
        cache[path] = (keys, vec, float(x["cost"]), fit(keys, x["store_y"]).predict_proba(vec))
    return cache[path]


big = np.load(big_path)
test_y, store_y = big["test_y"], big["store_y"]
classes = np.unique(store_y)
_, _, big_cost, big_prob = side(big_path)
big_choice = classes[big_prob.argmax(1)]
rows = []


def row(pair, what, right, bill, note=""):
    rows.append([task, pair, what, len(test_y), round(100 * right.mean(), 2), ci(right), round(bill, 4), round(1 / bill, 2), note])
    print(*rows[-1], flush=True)


row(short(big_path), "reader", big_choice == test_y, 1.0)
for pair in sys.argv[4:]:
    a, b = pair.split("+")
    (ka, va, ca, pa), (kb, vb, cb, pb) = side(a), side(b)
    name, both = f"{short(a)} + {short(b)}", (ca + cb) / big_cost
    choice_a, choice_b = classes[pa.argmax(1)], classes[pb.argmax(1)]
    row(name, "reader, first alone", choice_a == test_y, ca / big_cost)
    row(name, "reader, second alone", choice_b == test_y, cb / big_cost)
    joint = fit(np.hstack([ka, kb]), store_y).predict(np.hstack([va, vb]))
    row(name, "joint address", joint == test_y, both)
    mean = (pa + pb) / 2
    vote = classes[mean.argmax(1)]
    row(name, "joint vote", vote == test_y, both, f"both wrong on {100 * ((choice_a != test_y) & (choice_b != test_y)).mean():.1f} % of items, "
        f"if their errors were independent it would be {100 * (choice_a != test_y).mean() * (choice_b != test_y).mean():.1f} %")
    agree = choice_a == choice_b
    for s in (0.0, 0.7, 0.9):
        own = agree & (mean.max(1) >= s)
        mixed = np.where(own, vote, big_choice) == test_y
        row(name, "agree -> answer" if s == 0 else f"agree and sure {s}", mixed, both + (1 - own.mean()),
            f"the pair answers {100 * own.mean():.1f} % of items, right in {100 * (vote == test_y)[own].mean():.1f} % of them")
with open(out, "w") as f:
    w = csv.writer(f)
    w.writerow("task pair what items correct_pct ci95_points bill_vs_big times_cheaper note".split())
    w.writerows(rows)
