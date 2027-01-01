"""How much of the test text already stands in the store word for word, and what the results are without it
(the split the review of 1 January 2027 asked for).

An item "overlaps" when a run of at least 32 bytes of it stands somewhere in the stored items.
  text   experience.py: the 600 test news items against the 110 000 stored ones.  From the saved bits per item
         (EXPERIENCE_NPZ: alone, mixed, size) the bits per byte of every model alone and with the store, on the items
         that overlap and on those that do not, and pairs of setups compared item by item (difference of their bits
         per byte with a 95 % interval from resampling the items 2000 times).
  news   routine.py: the 1000 test items against the 10 000 stored cases; share right on each part for the saved
         answers (ANSWERS: a list of True/False per test item saved by control.py, or the vectors saved by
         routine.py as PATH.npz@N = memory of N cases, address cut to 64 numbers).

Usage: overlap.py text AG_DIR OUT_CSV N_STORE N_TEST NAME=EXPERIENCE_NPZ [...] [A_NAME:B_NAME ...]
       overlap.py news AG_DIR OUT_CSV N_STORE N_TEST NAME=ANSWERS [...]
"""

import csv, sys
import numpy as np
import pandas as pd

RUN = (32, 64, 96)


def longest(store, test):
    """-> for every test text the longest of RUN (or 0) such that a run of that many bytes of it stands in a stored text."""
    found = np.zeros(len(test), dtype=int)
    for run in RUN:
        windows = {}
        for i, x in enumerate(test):
            for j in range(len(x) - run + 1):
                windows.setdefault(x[j : j + run], []).append(i)
        for x in store:
            for j in range(len(x) - run + 1):
                hit = windows.get(x[j : j + run])
                if hit:
                    found[hit] = run
        if not (found == run).any():
            break
    return found


def answers(path):
    """-> True/False per test item: a saved list (.npy), or the vote of the 16 nearest of N stored cases over the address
    cut to 64 numbers, computed from the vectors routine.py saved (PATH.npz@N)."""
    if "@" not in path:
        return np.load(path)
    import torch as t
    import routine
    path, n = path.split("@")
    x = np.load(path)
    k, vec, y = t.tensor(x["keys"][: int(n)].astype(np.float32)), t.tensor(x["vec"].astype(np.float32)), x["store_y"][: int(n)]
    mean = k.mean(0)
    turn = t.linalg.eigh(((k - mean).T @ (k - mean)) / len(k))[1].flip(1)[:, :64]
    return routine.vote((k - mean) @ turn, y, (vec - mean) @ turn, int(y.max()) + 1)[0] == x["test_y"]


def both(ag, seed=0):
    read = lambda name: pd.read_csv(f"{ag}/{name}.csv", header=None).sample(frac=1, random_state=seed)
    return read("train"), read("test")


if __name__ == "__main__":
    kind, ag, out, n_store, n_test = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
    train, test = both(ag)
    text = lambda rows: [f"{a} {b}".encode() for a, b in zip(rows[1], rows[2])]
    store, items = text(train.head(n_store)), text(test.head(n_test))
    run = longest(store, items)
    same = len(set(items) & set(store))
    parts = {"all items": run >= 0, "no run of 32 bytes in the store": run == 0, "a run of 32+ bytes in the store": run >= 32, "a run of 64+ bytes in the store": run >= 64}
    print({k: int(v.sum()) for k, v in parts.items()}, "96+:", int((run >= 96).sum()), "identical:", same, flush=True)
    rows, rng = [], np.random.default_rng(0)
    named = dict(a.split("=") for a in sys.argv[6:] if "=" in a)
    if kind == "news":
        for name, path in named.items():
            right = answers(path)
            for part, m in parts.items():
                rows.append([name, part, int(m.sum()), round(100 * right[m].mean(), 2), round(196 * right[m].std(ddof=1) / np.sqrt(m.sum()), 2)])
                print(*rows[-1], flush=True)
        head = "setup part items correct_pct ci95_points"
    else:
        data = {name: np.load(path) for name, path in named.items()}
        for name, x in data.items():
            for part, m in parts.items():
                alone, mixed = x["alone"][m].sum() / x["size"][m].sum(), x["mixed"][m].sum() / x["size"][m].sum()
                rows.append([name, part, int(m.sum()), round(alone, 4), round(mixed, 4), round(100 * (mixed / alone - 1), 2), "", "", ""])
                print(*rows[-1], flush=True)
        for pair in [a for a in sys.argv[6:] if "=" not in a]:
            a, b = pair.split(":")
            get = lambda name: data[name.split("+")[0]]["mixed" if name.endswith("+store") else "alone"]
            size = data[a.split("+")[0]]["size"]
            for part, m in parts.items():
                xa, xb, s = get(a)[m], get(b)[m], size[m]
                pick = rng.integers(0, len(s), (2000, len(s)))
                diff = (xa[pick].sum(1) - xb[pick].sum(1)) / s[pick].sum(1)
                rows.append([f"{a} minus {b}", part, int(m.sum()), round(xa.sum() / s.sum(), 4), round(xb.sum() / s.sum(), 4), round(100 * (xa.sum() / xb.sum() - 1), 2),
                             round((xa.sum() - xb.sum()) / s.sum(), 4), round(float(np.quantile(diff, 0.025)), 4), round(float(np.quantile(diff, 0.975)), 4)])
                print(*rows[-1], flush=True)
        head = "setup part items bpb_alone_or_first bpb_with_store_or_second change_pct difference_bpb low95 high95"
    with open(out, "w") as f:
        w = csv.writer(f)
        w.writerow(head.split() + ["overlap_counts"])
        for i, row in enumerate(rows):
            w.writerow(row + ([f"32+: {int((run >= 32).sum())}, 64+: {int((run >= 64).sum())}, 96+: {int((run >= 96).sum())}, identical: {same}, of {len(items)}"] if i == 0 else [""]))
