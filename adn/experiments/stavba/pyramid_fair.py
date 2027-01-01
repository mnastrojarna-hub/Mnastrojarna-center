"""The pyramid on routine tasks measured the way the review of 1 January 2027 asked: nothing is chosen on the test items.

From the vectors saved by routine.py / routine_encoder.py (no model is run).  B = the number of solved cases the big
model has vectors for.  The last fifth of those B cases is put aside.  Every reader, big or small, is fitted on the
same first four fifths (equal experience for everybody).
The rule, fixed before looking:  TOLERANCE = 2 points.  Of the certainties 0.5 ... 0.99 the lowest is taken at which,
on the cases put aside, the pyramid (the small reader answers when it gives its class at least that probability, the
other items go to the big reader) is at most TOLERANCE/2 worse than the big reader alone.  If none is, every item goes
to the big model.  That certainty is then used once on the test items.
Reported: the big reader, the small reader alone and the pyramid on the test items; the loss against the big reader
(points) with its paired 95 % interval (items resampled 2000 times); "within tolerance" only if the upper end of
that interval is at most TOLERANCE; the compute bill relative to the big model (blocks x tokens, rebill.py) and the
megabytes (both models have to be kept).

Usage: pyramid_fair.py TASK OUT_CSV BILL_MODELS_CSV BIG_NPZ SMALL_NPZ [...]
"""

import csv, sys
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

TOLERANCE, GRID = 2.0, (0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 0.97, 0.99)
task, out, bills, big_path = sys.argv[1:5]
models = {r["model"].replace("/", "_"): r for r in csv.DictReader(open(bills))}


def cost(path, x):
    """multiply-adds for reading one item: blocks x tokens for a generative model, as saved for a model that only reads"""
    for name, r in models.items():
        if name in path:
            return float(r["blocks_madds_per_token"]) * float(r[f"tokens_per_item_{task}"])
    return float(x["cost"])


def fit(keys, labels):
    return make_pipeline(StandardScaler(), LogisticRegression(max_iter=300)).fit(keys, labels)


def loss(a, b, rng=np.random.default_rng(0)):
    """points by which b is worse than a, and the 95 % interval of that over resampled items"""
    pick = rng.integers(0, len(a), (2000, len(a)))
    d = 100 * (a[pick].mean(1) - b[pick].mean(1))
    return round(100 * (a.mean() - b.mean()), 2), round(float(np.quantile(d, 0.025)), 2), round(float(np.quantile(d, 0.975)), 2)


big = np.load(big_path)
test_y, B = big["test_y"], len(big["keys"])
aside = np.arange(B - B // 5, B)
big_model = fit(big["keys"][: B - B // 5].astype(np.float32), big["store_y"][: B - B // 5])
big_aside = big_model.predict(big["keys"][aside].astype(np.float32)) == big["store_y"][aside]
big_test = big_model.predict(big["vec"].astype(np.float32)) == test_y
big_cost, big_mb = cost(big_path, big), float(big["megabytes"])
rows = [[task, big_path.split("/")[-1][:-4], "big reader alone", B - B // 5, "", round(100 * big_test.mean(), 2), int((~big_test).sum()), "", "", "", "", 1.0, 1.0, round(big_mb, 1), ""]]
print(*rows[-1], flush=True)
for path in sys.argv[5:]:
    x = np.load(path)
    name, y = path.split("/")[-1][:-4], x["store_y"]
    keep = np.arange(B - B // 5)
    model = fit(x["keys"][keep].astype(np.float32), y[keep])
    share = cost(path, x) / big_cost

    def answers(vectors):
        prob = model.predict_proba(vectors.astype(np.float32))
        return model.classes_[prob.argmax(1)], prob.max(1)

    choice, sure = answers(x["keys"][aside])
    right_aside = choice == y[aside]
    chosen = next((s for s in GRID if 100 * (big_aside.mean() - np.where(sure >= s, right_aside, big_aside).mean()) <= TOLERANCE / 2), None)
    choice, sure = answers(x["vec"])
    small_test = choice == test_y
    d = loss(big_test, small_test)
    rows.append([task, name, "small reader alone", len(keep), "", round(100 * small_test.mean(), 2), int((~small_test).sum()), *d, "yes" if d[2] <= TOLERANCE else "no",
                 round(share, 4), round(1 / share, 2), round(float(x["megabytes"]), 1), ""])
    print(*rows[-1], flush=True)
    own = sure >= chosen if chosen else np.zeros(len(test_y), bool)
    mixed = np.where(own, small_test, big_test)
    d, bill = loss(big_test, mixed), share + 1 - own.mean()
    rows.append([task, f"{name} -> big", "pyramid, certainty chosen on the cases put aside", len(keep), chosen or "never", round(100 * mixed.mean(), 2), int((~mixed).sum()), *d,
                 "yes" if d[2] <= TOLERANCE else "no", round(bill, 4), round(1 / bill, 2), round(float(x["megabytes"]) + big_mb, 1),
                 f"the small reader answers {100 * own.mean():.1f} % of items" + (f", right in {100 * small_test[own].mean():.1f} % of them" if own.any() else "")])
    print(*rows[-1], flush=True)
with open(out, "w") as f:
    w = csv.writer(f)
    w.writerow("task model what cases_fitted_on certainty correct_pct errors loss_vs_big_points loss_low95 loss_high95 within_2_points bill_vs_big times_cheaper megabytes note".split())
    w.writerows(rows)
